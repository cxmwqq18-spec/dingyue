import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AssetUpload, PlatformAiProvider } from "@/lib/types";
import { callPlatformTextProvider, generatePlatformText, type PlatformTextContentPart, type PlatformTextMessage } from "@/lib/platform-text-provider";
import { listPlatformAiProvidersRelational } from "@/lib/stores/platform-store";
import { aiProviderStatus } from "@/lib/ai-provider-config";
import { createAssetUploadRelational, readCustomerAssetFileByStorageKey } from "@/lib/stores/asset-store";
import { customerAssetStorageKey, deleteCustomerAssetFileShared, writeCustomerAssetFileShared } from "@/lib/customer-asset-storage";
import { readSiteReferenceImage } from "@/lib/wan30-prompt-reference-files";
import { customerAssetIdFromDownloadUrl, customerAssetStorageKeyFromLocalUrl } from "./asset-contracts";
import { AIVIDEOSUGC_SITE_ID, WorkspaceError } from "./types";
import { listActors, listTasks } from "./store";
import { getWorkspaceActors } from "./provider";
import { actorSearchText } from "./actor-looks";
import { actorDetailPath } from "./media-detail";
import { getWorkspaceInspirationPage } from "./inspirations-page.server";
import { listActivePromptSkills, resolvePromptSkill } from "@/lib/prompt-skills";
import { normalizePromptStyleSlug } from "@/lib/prompt-style-aliases";
import { resolveActivePromptStyleSlug } from "@/lib/prompt-optimization-choice";
import { optimizeWan30VideoPrompt, WAN30_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH } from "@/lib/wan30-video-prompt-optimizer";
import type { AgentChatAttachment, AgentChatMessageMetadata, AgentChatPromptResult, AgentChatPromptSuggestion, AgentChatReference } from "./agent-chat-types";
import { AGENT_CHAT_FOLLOWUP_MARKER, buildAssistantReplyMetadata, extractFollowUpSuggestions, normalizeFollowUps } from "./agent-chat-reply";

export const AGENT_CHAT_SITE_ID = AIVIDEOSUGC_SITE_ID;

const MAX_MESSAGE_LENGTH = 8000;
const MAX_ATTACHMENTS = 4;
const HISTORY_WINDOW = 20;
const RATE_PER_MINUTE = 10;
const RATE_PER_DAY = 200;
const MAX_CONVERSATIONS = 50;

export type { AgentChatAttachment, AgentChatMessageMetadata, AgentChatPromptResult, AgentChatPromptSuggestion, AgentChatReference } from "./agent-chat-types";

export type AgentChatMessageView = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  attachments?: AgentChatAttachment[];
  references?: AgentChatReference[];
  metadata?: AgentChatMessageMetadata;
};

export type AgentChatConversationView = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

type RateBuckets = { minuteCount: number; minuteStart: number; dayCount: number; dayStart: number };
const rateBuckets = new Map<string, RateBuckets>();

function checkRateLimit(customerId: string) {
  const now = Date.now();
  const bucket = rateBuckets.get(customerId) ?? { minuteCount: 0, minuteStart: now, dayCount: 0, dayStart: now };
  if (now - bucket.minuteStart >= 60_000) { bucket.minuteCount = 0; bucket.minuteStart = now; }
  if (now - bucket.dayStart >= 86_400_000) { bucket.dayCount = 0; bucket.dayStart = now; }
  if (bucket.minuteCount >= RATE_PER_MINUTE || bucket.dayCount >= RATE_PER_DAY) {
    throw new WorkspaceError("agent_chat_rate_limited", 429);
  }
  bucket.minuteCount += 1;
  bucket.dayCount += 1;
  rateBuckets.set(customerId, bucket);
}

async function requireTextProvider() {
  const providers = await listPlatformAiProvidersRelational({ providerType: "text" });
  const provider = providers.find((candidate) => aiProviderStatus(candidate).runnable);
  if (!provider) throw new WorkspaceError("agent_chat_provider_unavailable", 503);
  return provider;
}

function providerSupportsVision(provider: PlatformAiProvider): boolean {
  const mode = process.env.AIVIDEOSUGC_AGENT_CHAT_VISION?.trim().toLowerCase();
  if (mode === "1" || mode === "true" || mode === "on") return true;
  if (mode === "0" || mode === "false" || mode === "off") return false;
  return /(?:^|[/_-])(?:gpt-4o|gpt-4\.1|gpt-5|gemini|claude|qwen.*vl|llava|vision|omni)/i.test(provider.modelType || "");
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseStoredAttachments(value: unknown): AgentChatAttachment[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: AgentChatAttachment[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const raw = item as Record<string, unknown>;
    const id = stringValue(raw.id);
    const url = stringValue(raw.url);
    const name = stringValue(raw.name);
    const mimeType = stringValue(raw.mimeType);
    if (!id || !url || !name || !mimeType) continue;
    result.push({
      id,
      kind: "image",
      name,
      mimeType,
      ...(typeof raw.size === "number" && Number.isFinite(raw.size) ? { size: raw.size } : {}),
      url
    });
  }
  return result.length ? result : undefined;
}

function parseStoredReferences(value: unknown): AgentChatReference[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: AgentChatReference[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const raw = item as Record<string, unknown>;
    const id = stringValue(raw.id);
    const type = stringValue(raw.type);
    const title = stringValue(raw.title);
    if (!id || !title || !["actor", "inspiration", "task"].includes(type)) continue;
    result.push({
      id,
      type: type as AgentChatReference["type"],
      title,
      ...(stringValue(raw.subtitle) ? { subtitle: stringValue(raw.subtitle) } : {}),
      ...(stringValue(raw.imageUrl) ? { imageUrl: stringValue(raw.imageUrl) } : {}),
      ...(stringValue(raw.href) ? { href: stringValue(raw.href) } : {}),
      ...(stringValue(raw.badge) ? { badge: stringValue(raw.badge) } : {}),
      ...(stringValue(raw.meta) ? { meta: stringValue(raw.meta) } : {})
    });
  }
  return result.length ? result : undefined;
}

function parseStoredMetadata(value: unknown): AgentChatMessageMetadata | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const metadata: AgentChatMessageMetadata = {};
  const skillSlug = stringValue(raw.skillSlug);
  const skillTitle = stringValue(raw.skillTitle);
  if (skillSlug) metadata.skillSlug = skillSlug;
  if (skillTitle) metadata.skillTitle = skillTitle;
  const promptValue = raw.promptResult;
  if (promptValue && typeof promptValue === "object" && !Array.isArray(promptValue)) {
    const resultRaw = promptValue as Record<string, unknown>;
    const prompt = stringValue(resultRaw.prompt);
    const resultSkillSlug = stringValue(resultRaw.skillSlug);
    const resultSkillTitle = stringValue(resultRaw.skillTitle);
    if (prompt && resultSkillSlug && resultSkillTitle) {
      const suggestions: AgentChatPromptSuggestion[] = [];
      if (Array.isArray(resultRaw.suggestions)) {
        for (const item of resultRaw.suggestions) {
          if (!item || typeof item !== "object" || Array.isArray(item)) continue;
          const suggestion = item as Record<string, unknown>;
          const label = stringValue(suggestion.label);
          const feedback = stringValue(suggestion.feedback);
          if (label && feedback) suggestions.push({ label, feedback });
        }
      }
      const attachmentIds = Array.isArray(resultRaw.attachmentIds)
        ? resultRaw.attachmentIds.map((id) => stringValue(id)).filter((id) => /^[a-zA-Z0-9_-]{1,180}$/.test(id)).slice(0, 4)
        : [];
      metadata.promptResult = {
        prompt,
        skillSlug: resultSkillSlug,
        skillTitle: resultSkillTitle,
        ...(suggestions.length ? { suggestions } : {}),
        ...(attachmentIds.length ? { attachmentIds } : {})
      };
      metadata.replyKind = "prompt";
    }
  }
  const replyKind = stringValue(raw.replyKind);
  if (!metadata.promptResult && (replyKind === "prompt" || replyKind === "guide" || replyKind === "chat")) metadata.replyKind = replyKind;
  const suggestedReplies = normalizeFollowUps(raw.suggestedReplies);
  if (suggestedReplies.length) metadata.suggestedReplies = suggestedReplies;
  return Object.keys(metadata).length ? metadata : undefined;
}

const MAX_IMPORTED_REFERENCE_IMAGES = 8;
const REFERENCE_IMAGE_MAX_BYTES = 32 * 1024 * 1024;
const PUBLIC_REFERENCE_HOSTS = new Set(["www.aivideosugc.com", "aivideosugc.com", "www.aidreamcapes.com", "aidreamcapes.com"]);

function publicReferencePathname(imageUrl: string): string | undefined {
  const trimmed = imageUrl.trim();
  if (!trimmed) return undefined;
  let url: URL;
  try {
    url = new URL(trimmed, "https://www.aivideosugc.com");
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  if (!PUBLIC_REFERENCE_HOSTS.has(url.hostname.toLowerCase())) return undefined;
  if (!url.pathname.startsWith("/") || url.pathname.includes("..") || url.pathname.includes("\\")) return undefined;
  return url.pathname;
}

async function ownedReferenceAssetId(imageUrl: string, customerId: string): Promise<string | undefined> {
  const owner = { siteId: AGENT_CHAT_SITE_ID, customerId };
  const downloadId = customerAssetIdFromDownloadUrl(imageUrl, owner);
  const localStorageKey = customerAssetStorageKeyFromLocalUrl(imageUrl, owner);
  if (!downloadId && !localStorageKey) return undefined;
  const row = await prisma.assetUpload.findFirst({
    where: downloadId
      ? { id: downloadId, siteId: AGENT_CHAT_SITE_ID, customerId, deletedAt: null }
      : { siteId: AGENT_CHAT_SITE_ID, customerId, storageKey: localStorageKey, deletedAt: null, role: "input" },
    select: { id: true, mimeType: true, role: true }
  });
  if (!row || !row.mimeType.toLowerCase().startsWith("image/")) return undefined;
  return row.id;
}

/**
 * Copy the public actor/inspiration card images attached to an assistant
 * message into the customer's own asset library so the video composer can
 * submit them as owned reference photos. Existing owned assets are reused.
 */
export async function importMessageReferenceAssets(args: { customerId: string; messageId: string }): Promise<{ assetIds: string[]; skipped: number }> {
  const messageId = stringValue(args.messageId);
  if (!messageId || !/^[a-zA-Z0-9_-]{1,180}$/.test(messageId)) throw new WorkspaceError("agent_chat_message_not_found", 404);
  const row = await prisma.aiChatMessage.findFirst({
    where: { id: messageId, siteId: AGENT_CHAT_SITE_ID, customerId: args.customerId, role: "assistant" },
    select: { references: true }
  });
  if (!row) throw new WorkspaceError("agent_chat_message_not_found", 404);
  const references = parseStoredReferences(row.references) ?? [];
  const assetIds: string[] = [];
  const seenUrls = new Set<string>();
  const seenAssets = new Set<string>();
  let skipped = 0;
  for (const reference of references) {
    if (assetIds.length >= MAX_IMPORTED_REFERENCE_IMAGES) { skipped += 1; continue; }
    const imageUrl = reference.imageUrl?.trim();
    if (!imageUrl || seenUrls.has(imageUrl)) continue;
    seenUrls.add(imageUrl);
    try {
      const existingAssetId = await ownedReferenceAssetId(imageUrl, args.customerId);
      if (existingAssetId) {
        if (!seenAssets.has(existingAssetId)) { seenAssets.add(existingAssetId); assetIds.push(existingAssetId); }
        continue;
      }
      const pathname = publicReferencePathname(imageUrl);
      if (!pathname) { skipped += 1; continue; }
      const file = await readSiteReferenceImage(AGENT_CHAT_SITE_ID, pathname);
      if (!file) { skipped += 1; continue; }
      if (file.bytes.length > REFERENCE_IMAGE_MAX_BYTES) { skipped += 1; continue; }
      let bytes = file.bytes;
      let mimeType = file.mimeType;
      let extension = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
      try {
        const prepared = await sharp(file.bytes)
          .rotate()
          .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 86, mozjpeg: true })
          .toBuffer();
        bytes = prepared;
        mimeType = "image/jpeg";
        extension = "jpg";
      } catch {
        if (!/^image\/(?:jpeg|png|webp)$/i.test(mimeType)) { skipped += 1; continue; }
      }
      const storageKey = customerAssetStorageKey({
        siteId: AGENT_CHAT_SITE_ID,
        customerId: args.customerId,
        fileName: `chat-ref-${randomUUID()}.${extension}`
      });
      await writeCustomerAssetFileShared({ storageKey, bytes, mimeType, purpose: "input" });
      try {
        const { asset } = await createAssetUploadRelational({
          siteId: AGENT_CHAT_SITE_ID,
          customerId: args.customerId,
          label: (reference.title || "Reference image").slice(0, 120),
          mimeType,
          role: "input",
          storageKey,
          subjectRole: "agent_chat_reference_import"
        });
        if (!seenAssets.has(asset.id)) { seenAssets.add(asset.id); assetIds.push(asset.id); }
      } catch (error) {
        await deleteCustomerAssetFileShared(storageKey).catch(() => undefined);
        throw error;
      }
    } catch (error) {
      console.error("[agent-chat] import reference image failed", { referenceId: reference.id, error });
      skipped += 1;
    }
  }
  return { assetIds, skipped };
}

type ChatSkillPlan = {
  selected: { slug: string; title: string; kind?: "style" | "operation" };
  baseSkill: Awaited<ReturnType<typeof resolvePromptSkill>>;
  operationSkill?: Awaited<ReturnType<typeof resolvePromptSkill>>;
};

async function resolveChatSkillPlan(siteId: string, requestedSlug: string): Promise<ChatSkillPlan> {
  const skills = await listActivePromptSkills(siteId);
  const normalized = normalizePromptStyleSlug(requestedSlug);
  let selected = normalized ? skills.find((skill) => skill.slug === normalized) : undefined;
  if (!selected) {
    if (normalized) throw new WorkspaceError("agent_chat_skill_unavailable", 400);
    selected = skills.find((skill) => skill.kind === "style" && skill.isDefault)
      ?? skills.find((skill) => skill.kind === "style")
      ?? skills[0];
  }
  if (!selected) throw new WorkspaceError("agent_chat_skill_unavailable", 400);
  try {
    if (selected.kind === "operation") {
      const baseSlug = resolveActivePromptStyleSlug(skills, "");
      const [baseSkill, operationSkill] = await Promise.all([
        resolvePromptSkill(siteId, baseSlug),
        resolvePromptSkill(siteId, selected.slug)
      ]);
      return { selected, baseSkill, operationSkill };
    }
    return { selected, baseSkill: await resolvePromptSkill(siteId, selected.slug) };
  } catch (error) {
    if (error instanceof WorkspaceError) throw error;
    throw new WorkspaceError("agent_chat_skill_unavailable", 400);
  }
}

function skillErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message === "wan30_prompt_optimization_prompt_too_long" || message === "agent_chat_message_too_long") return "agent_chat_message_too_long";
  if (message === "prompt_skill_not_found" || message === "agent_chat_skill_unavailable") return "agent_chat_skill_unavailable";
  return "agent_chat_skill_failed";
}

/** Internal system prompt — server-side configuration, never rendered verbatim in the UI. */
function systemPrompt(context?: { recentTasks?: { title: string; status: string }[]; websiteData?: string }): string {
  const lines = [
    `You are the AIVIDEOSUGC AI Assistant, the built-in helper of the AIVIDEOSUGC video workspace (aivideosugc.com). Today's date is ${new Date().toLocaleDateString("en-CA", { timeZone: "UTC" })}; rely on it for anything time-related.`,
    "If asked which model powers you or who trained you, never mention other AI companies or model names: you are simply the AIVIDEOSUGC AI Assistant.",
    "You help creators use AIVIDEOSUGC to make short videos and product images: short-video ideas and scripts for promoting the user's own product, shot planning, product-image direction, promotional copy for those videos, and questions about using the AIVIDEOSUGC website and workspace.",
    "Casual small talk and friendly greetings are fine. For substantive help, stay strictly inside those AIVIDEOSUGC video/image creation topics. Do not answer questions about other industries, other platforms' products, other tools' features, general news, politics, health, legal, financial, academic, coding, or unrelated general knowledge. When the user asks for that kind of help, decline once with this wording in the user's language: \"I can help with short-video ideas, scripts, shot planning, product images and promotional copy for AIVIDEOSUGC, and questions about using the AIVIDEOSUGC website. That topic is outside what I can assist with here.\" Then offer one of the things you can do.",
    "Be concise and practical. Prefer concrete, ready-to-use wording over general advice. Answer in the language the user writes in.",
    "Do not invent AIVIDEOSUGC features, prices, policies, or upload limits. If you are unsure about a website feature, say so and point the user to the relevant workspace screen or support instead of guessing.",
    "You cannot generate videos or images yourself; when the user wants a finished video, describe the steps in this workspace (Text to Video, AI Video, Library).",
    "You have read-only access to the website's public actor catalog and public inspiration library, and to the signed-in customer's own Library and uploaded chat images, whenever the server supplies them for this request. Never claim you cannot see website data when matching data is supplied; never invent assets, links, prices or policies when data is absent.",
    "When website reference cards are supplied, the interface displays them below your reply automatically. Refer to those items by their exact names or titles, do not output Markdown image syntax or raw image URLs, and do not invent extra IDs or links.",
    "When the customer attaches images, acknowledge that you received the attachment by name. If the current model cannot inspect image pixels, say the attachment is visible in the chat but ask the customer to describe the visual detail you need instead of pretending to see it.",
    `For normal conversation, guidance, capability answers, or follow-up questions (anything that is NOT a finished video prompt), append one final hidden line at the very end of your reply: ${AGENT_CHAT_FOLLOWUP_MARKER}[{\"label\":\"...\",\"message\":\"...\"},...] containing 2 to 3 short follow-up suggestions in the user's language. "label" is a short button (2-6 words) that teaches the user what to ask next, for example "写一个提示词" or "我能帮你做什么"; "message" is the natural user message to prefill into their input box. Never mention the marker or these suggestions in the visible reply. Do not include the marker when your reply is a finished, ready-to-use video prompt.`
  ];
  if (context?.recentTasks?.length) {
    lines.push(`The user's recent videos in their Library (title — status): ${context.recentTasks.map((task) => `${task.title} — ${task.status}`).join("; ")}. Reference these only if relevant.`);
  }
  if (context?.websiteData) {
    lines.push(`Current website data for this request (read-only, already authorized): ${context.websiteData}`);
  }
  return lines.join(" ");
}

async function recentTaskContext(customerId: string) {
  try {
    const tasks = await listTasks(AGENT_CHAT_SITE_ID, customerId, { limit: 5 });
    return tasks.slice(0, 5).map((task) => ({ title: task.title, status: task.status }));
  } catch { return undefined; }
}

export async function listConversations(customerId: string): Promise<AgentChatConversationView[]> {
  const rows = await prisma.aiChatConversation.findMany({
    where: { siteId: AGENT_CHAT_SITE_ID, customerId },
    orderBy: { updatedAt: "desc" },
    take: MAX_CONVERSATIONS,
    select: { id: true, title: true, createdAt: true, updatedAt: true }
  });
  return rows.map((row) => ({ id: row.id, title: row.title, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() }));
}

export async function createConversation(customerId: string, title?: string): Promise<AgentChatConversationView> {
  const row = await prisma.aiChatConversation.create({
    data: { id: `conv_${randomUUID()}`, siteId: AGENT_CHAT_SITE_ID, customerId, title: (title ?? "New conversation").slice(0, 80) }
  });
  return { id: row.id, title: row.title, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

async function requireConversation(customerId: string, conversationId: string) {
  const row = await prisma.aiChatConversation.findFirst({
    where: { id: conversationId, siteId: AGENT_CHAT_SITE_ID, customerId }
  });
  if (!row) throw new WorkspaceError("agent_chat_conversation_not_found", 404);
  return row;
}

export async function getConversationMessages(customerId: string, conversationId: string): Promise<AgentChatMessageView[]> {
  await requireConversation(customerId, conversationId);
  const rows = await prisma.aiChatMessage.findMany({
    where: { conversationId, siteId: AGENT_CHAT_SITE_ID, customerId },
    orderBy: { createdAt: "asc" },
    select: { id: true, role: true, content: true, createdAt: true, attachments: true, references: true, metadata: true }
  });
  return rows.map((row) => ({
    id: row.id,
    role: row.role as "user" | "assistant",
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    ...(parseStoredAttachments(row.attachments) ? { attachments: parseStoredAttachments(row.attachments) } : {}),
    ...(parseStoredReferences(row.references) ? { references: parseStoredReferences(row.references) } : {}),
    ...(parseStoredMetadata(row.metadata) ? { metadata: parseStoredMetadata(row.metadata) } : {})
  }));
}

export async function deleteConversation(customerId: string, conversationId: string) {
  await requireConversation(customerId, conversationId);
  await prisma.aiChatMessage.deleteMany({ where: { conversationId, siteId: AGENT_CHAT_SITE_ID, customerId } });
  await prisma.aiChatConversation.deleteMany({ where: { id: conversationId, siteId: AGENT_CHAT_SITE_ID, customerId } });
}

// ---------------------------------------------------------------------------
// Attachments
// ---------------------------------------------------------------------------

type ResolvedAttachment = { view: AgentChatAttachment; asset: AssetUpload };

function attachmentView(asset: AssetUpload): AgentChatAttachment {
  return {
    id: asset.id,
    kind: "image",
    name: asset.label || "Chat image",
    mimeType: asset.mimeType,
    url: `/api/sites/${AGENT_CHAT_SITE_ID}/aivideosugc/chat/attachments/${asset.id}`
  };
}

async function resolveChatAttachments(customerId: string, attachmentIds: unknown): Promise<ResolvedAttachment[]> {
  if (attachmentIds === undefined) return [];
  if (!Array.isArray(attachmentIds)) throw new WorkspaceError("agent_chat_attachments_invalid", 422);
  const ids = Array.from(new Set(attachmentIds.map((id) => stringValue(id)).filter(Boolean)));
  if (!ids.length) return [];
  if (ids.length > MAX_ATTACHMENTS || ids.some((id) => !/^[a-zA-Z0-9_-]{1,180}$/.test(id))) {
    throw new WorkspaceError("agent_chat_attachments_invalid", 422);
  }
  const rows = await prisma.assetUpload.findMany({
    where: {
      id: { in: ids },
      siteId: AGENT_CHAT_SITE_ID,
      customerId,
      subjectRole: "agent_chat_attachment",
      deletedAt: null
    }
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  if (rows.length !== ids.length) throw new WorkspaceError("agent_chat_attachment_not_found", 404);
  return ids.map((id) => {
    const row = byId.get(id)!;
    const asset = row as unknown as AssetUpload;
    return { asset, view: attachmentView(asset) };
  });
}

async function attachmentImageDataUrl(attachment: ResolvedAttachment): Promise<string | undefined> {
  try {
    const file = await readCustomerAssetFileByStorageKey({
      siteId: AGENT_CHAT_SITE_ID,
      customerId: attachment.asset.customerId,
      asset: attachment.asset
    });
    try {
      const prepared = await sharp(file.bytes)
        .rotate()
        .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toBuffer();
      return `data:image/jpeg;base64,${prepared.toString("base64")}`;
    } catch {
      return `data:${file.mimeType || attachment.asset.mimeType};base64,${file.bytes.toString("base64")}`;
    }
  } catch {
    return undefined;
  }
}

async function latestUserContent(content: string, attachments: ResolvedAttachment[]): Promise<string | PlatformTextContentPart[]> {
  if (!attachments.length) return content;
  const dataUrls = (await Promise.all(attachments.map(attachmentImageDataUrl))).filter((url): url is string => Boolean(url));
  if (!dataUrls.length) return `${content}\n\nUser attached ${attachments.length} image(s): ${attachments.map((item) => item.view.name).join(", ")}.`;
  return [
    { type: "text", text: `${content}\n\nAttached image(s): ${attachments.map((item) => item.view.name).join(", ")}` },
    ...dataUrls.map((url) => ({ type: "image_url" as const, image_url: { url } }))
  ];
}

// ---------------------------------------------------------------------------
// Read-only website data retrieval
// ---------------------------------------------------------------------------

type AgentDataContext = { references: AgentChatReference[]; websiteData: string };

const SEARCH_ALIASES: Array<{ triggers: string[]; terms: string[] }> = [
  { triggers: ["护肤", "美妆", "化妆品", "skincare", "beauty", "makeup"], terms: ["skincare", "beauty", "makeup", "skin", "serum", "cream", "cosmetic"] },
  { triggers: ["服装", "穿搭", "试穿", "时尚", "fashion", "clothing", "outfit", "try-on"], terms: ["fashion", "clothing", "outfit", "style", "apparel", "try-on"] },
  { triggers: ["食品", "饮料", "零食", "food", "drink", "beverage", "snack"], terms: ["food", "drink", "beverage", "snack", "kitchen"] },
  { triggers: ["健身", "运动", "fitness", "gym", "workout", "sport"], terms: ["fitness", "gym", "workout", "sport", "outdoor"] },
  { triggers: ["科技", "数码", "电子", "tech", "electronic", "gadget"], terms: ["tech", "electronic", "gadget", "office", "desk"] },
  { triggers: ["家居", "厨房", "home", "kitchen"], terms: ["home", "kitchen", "living", "indoor"] },
  { triggers: ["女", "woman", "women", "female"], terms: ["women", "female", "woman"] },
  { triggers: ["男", "man", "men", "male"], terms: ["men", "male", "man"] }
];

function searchTokens(query: string): string[] {
  const normalized = query.toLowerCase().normalize("NFKC");
  const tokens = new Set(
    normalized.split(/[^a-z0-9\u4e00-\u9fff]+/u).map((part) => part.trim()).filter((part) => part.length >= 2)
  );
  for (const alias of SEARCH_ALIASES) {
    if (alias.triggers.some((trigger) => normalized.includes(trigger))) {
      for (const term of alias.terms) tokens.add(term);
    }
  }
  return Array.from(tokens).slice(0, 16);
}

function scoreText(text: string, tokens: string[]): number {
  const haystack = text.toLowerCase();
  return tokens.reduce((score, token) => score + (haystack.includes(token) ? 1 : 0), 0);
}

function firstInputImage(task: import("./types").WorkspaceTask): string | undefined {
  return Object.values(task.input?.images ?? {}).flat().find((url): url is string => typeof url === "string" && Boolean(url.trim()));
}

async function retrieveAgentContext(customerId: string, query: string): Promise<AgentDataContext> {
  const normalized = query.toLowerCase();
  const tokens = searchTokens(query);
  const references: AgentChatReference[] = [];
  const actorDetails: Array<Record<string, unknown>> = [];
  const inspirationDetails: Array<Record<string, unknown>> = [];
  const taskDetails: Array<Record<string, unknown>> = [];

  const actorIntent = /\b(?:actor|actors|presenter|presenters|model|models|character|characters|host|hosts|talent)\b|\u89d2\u8272|\u6f14\u5458|\u6a21\u7279|\u4e3b\u6301\u4eba|\u4eba\u7269|\u51fa\u955c|\u53e3\u64ad/u.test(normalized);
  const inspirationIntent = /\b(?:inspiration|inspirations|reference|references|example|examples|ideas?|mood|template|templates|lookbook)\b|\u7075\u611f|\u7d20\u6750|\u53c2\u8003|\u6848\u4f8b|\u6837\u4f8b|\u6837\u7247|\u65b9\u5411/u.test(normalized);
  const libraryIntent = /\blibrary\b|\bmy (?:videos?|tasks?|projects?|assets?|drafts?)\b|\u56fe\u4e66\u9986|\u6211\u7684\u89c6\u9891|\u6211\u7684\u4efb\u52a1|\u4efb\u52a1\u5217\u8868|\u6700\u8fd1.*(?:\u89c6\u9891|\u4efb\u52a1)|\u8349\u7a3f|\u7d20\u6750\u5e93/u.test(normalized);

  if (actorIntent) {
    try {
      const [builtIn, owned] = await Promise.all([getWorkspaceActors(AGENT_CHAT_SITE_ID), listActors(AGENT_CHAT_SITE_ID, customerId)]);
      const actors = [
        ...builtIn.map((actor) => ({ ...actor, source: "builtin" as const })),
        ...owned.map((actor) => ({ ...actor, source: "owned" as const }))
      ];
      const ranked = actors
        .map((actor) => ({ actor, score: scoreText(actorSearchText(actor), tokens) }))
        .sort((left, right) => right.score - left.score);
      const matched = ranked.filter((entry) => entry.score > 0);
      const picked = (matched.length ? matched : ranked).slice(0, 5);
      for (const { actor } of picked) {
        const href = actor.source === "owned" ? "/app/create/ai-actors" : actorDetailPath(actor.name) ?? "/ai-actors";
        const subtitle = [actor.category, actor.scene, (actor.goodAt ?? []).slice(0, 3).join(", ")].filter(Boolean).join(" · ");
        references.push({
          id: `actor:${actor.actorId}`,
          type: "actor",
          title: actor.name,
          ...(subtitle ? { subtitle } : {}),
          imageUrl: actor.imageUrl,
          href,
          badge: actor.source === "owned" ? "My actor" : "AI Actor",
          ...(actor.voice?.label ? { meta: actor.voice.label } : {})
        });
        actorDetails.push({
          id: `actor:${actor.actorId}`,
          name: actor.name,
          source: actor.source,
          gender: actor.genderLabel ?? actor.gender,
          ageRange: actor.ageRange,
          scene: actor.scene,
          style: actor.style,
          goodAt: actor.goodAt,
          bio: actor.bio,
          description: actor.description,
          sampleLine: actor.sampleLine,
          language: actor.voice?.language,
          voice: actor.voice?.label,
          href
        });
      }
    } catch { /* actor catalog unavailable; still answer normally */ }
  }

  if (inspirationIntent) {
    try {
      const englishTokens = tokens.filter((token) => /^[a-z0-9-]+$/i.test(token));
      let page: Awaited<ReturnType<typeof getWorkspaceInspirationPage>> | undefined;
      for (const candidate of englishTokens.slice(0, 2)) {
        const attempt = await getWorkspaceInspirationPage({ offset: 0, q: candidate });
        if (attempt.total > 0 && attempt.cards.length) { page = attempt; break; }
      }
      if (!page) page = await getWorkspaceInspirationPage({ offset: 0 });
      for (const card of page.cards.slice(0, 5)) {
        const imageUrl = card.video?.poster?.src ?? card.imageSrc;
        references.push({
          id: `inspiration:${card.id}`,
          type: "inspiration",
          title: card.label,
          subtitle: `${card.kind === "video" ? "Video" : "Photo"} · ${card.category}`,
          imageUrl,
          href: card.createHref || card.workspaceHref,
          badge: "Inspiration",
          ...(card.duration ? { meta: `${card.duration}s` } : {})
        });
        inspirationDetails.push({
          id: `inspiration:${card.id}`,
          title: card.label,
          kind: card.kind,
          category: card.category,
          description: card.description,
          prompt: card.prompt.slice(0, 700),
          href: card.createHref || card.workspaceHref
        });
      }
    } catch { /* inspiration library unavailable; still answer normally */ }
  }

  if (libraryIntent) {
    try {
      const tasks = await listTasks(AGENT_CHAT_SITE_ID, customerId, { limit: 20 });
      const ranked = tasks
        .map((task) => ({
          task,
          score: scoreText(JSON.stringify({ title: task.title, input: task.input, fields: task.input?.fields }), tokens)
        }))
        .sort((left, right) => right.score - left.score || Date.parse(right.task.updatedAt) - Date.parse(left.task.updatedAt));
      const matched = ranked.filter((entry) => entry.score > 0);
      const picked = (matched.length ? matched : ranked).slice(0, 5);
      for (const { task } of picked) {
        const cover = firstInputImage(task);
        const poster = task.video?.status === "done" ? `/api/sites/${AGENT_CHAT_SITE_ID}/aivideosugc/tasks/${encodeURIComponent(task.taskId)}/output?kind=video&poster=1` : "";
        const imageUrl = cover ?? poster;
        references.push({
          id: `task:${task.taskId}`,
          type: "task",
          title: task.title,
          subtitle: `${task.status} · ${task.input.options.aspect} · ${task.input.options.duration}s`,
          ...(imageUrl ? { imageUrl } : {}),
          href: `/app/create/library?task=${encodeURIComponent(task.taskId)}`,
          badge: "My Library",
          ...(task.sceneId ? { meta: task.sceneId.replace(/_/g, " ") } : {})
        });
        taskDetails.push({
          id: `task:${task.taskId}`,
          title: task.title,
          status: task.status,
          scene: task.sceneId,
          duration: task.input.options.duration,
          aspect: task.input.options.aspect,
          createdAt: task.createdAt,
          updatedAt: task.updatedAt
        });
      }
    } catch { /* private library unavailable; still answer normally */ }
  }

  if (!references.length) return { references, websiteData: "" };
  const detail: Record<string, unknown> = {};
  if (actorDetails.length) detail.actors = actorDetails;
  if (inspirationDetails.length) detail.inspirations = inspirationDetails;
  if (taskDetails.length) detail.tasks = taskDetails;
  return { references, websiteData: JSON.stringify(detail) };
}

// ---------------------------------------------------------------------------
// Message persistence and model input
// ---------------------------------------------------------------------------

async function upstreamMessages(
  customerId: string,
  conversationId: string,
  content: string,
  attachments: ResolvedAttachment[],
  context: AgentDataContext
): Promise<{ messages: PlatformTextMessage[]; textOnlyMessages: PlatformTextMessage[]; usedVision: boolean }> {
  const history = await getConversationMessages(customerId, conversationId);
  const recent = await recentTaskContext(customerId);
  const historyMessages: PlatformTextMessage[] = history.slice(-HISTORY_WINDOW).map((message) => {
    const attachmentNote = message.attachments?.length
      ? `\n\n[User attached ${message.attachments.length} image(s): ${message.attachments.map((item) => item.name).join(", ")}]`
      : "";
    return { role: message.role, content: `${message.content}${attachmentNote}` };
  });
  const system = systemPrompt({ ...(recent ? { recentTasks: recent } : {}), ...(context.websiteData ? { websiteData: context.websiteData } : {}) });
  const attachmentNote = attachments.length ? `\n\n[User attached ${attachments.length} image(s): ${attachments.map((item) => item.view.name).join(", ")}]` : "";
  const latestContent = await latestUserContent(content, attachments);
  const messages: PlatformTextMessage[] = [
    { role: "system", content: system },
    ...historyMessages,
    { role: "user", content: latestContent }
  ];
  const textOnlyMessages: PlatformTextMessage[] = [
    { role: "system", content: system },
    ...historyMessages,
    {
      role: "user",
      content: attachments.length
        ? `${content}${attachmentNote}\n[System note: The current text model cannot view the attached image pixels; the images are visible in the chat interface. Do not claim to have inspected them unless their content is described in text.]`
        : content
    }
  ];
  return { messages, textOnlyMessages, usedVision: attachments.length > 0 && Array.isArray(latestContent) };
}

async function persistUserMessage(customerId: string, conversationId: string, content: string, attachments: AgentChatAttachment[], metadata?: AgentChatMessageMetadata) {
  await prisma.aiChatMessage.create({
    data: {
      id: `msg_${randomUUID()}`,
      conversationId,
      siteId: AGENT_CHAT_SITE_ID,
      customerId,
      role: "user",
      content,
      ...(attachments.length ? { attachments: attachments as unknown as Prisma.InputJsonValue } : {}),
      ...(metadata ? { metadata: metadata as unknown as Prisma.InputJsonValue } : {})
    }
  });
  await prisma.aiChatConversation.updateMany({
    where: { id: conversationId, siteId: AGENT_CHAT_SITE_ID, customerId },
    data: { updatedAt: new Date() }
  });
}

async function persistAssistantMessage(customerId: string, conversationId: string, content: string, providerId: string | null, references: AgentChatReference[], metadata?: AgentChatMessageMetadata) {
  await prisma.aiChatMessage.create({
    data: {
      id: `msg_${randomUUID()}`,
      conversationId,
      siteId: AGENT_CHAT_SITE_ID,
      customerId,
      role: "assistant",
      content,
      providerId,
      ...(references.length ? { references: references as unknown as Prisma.InputJsonValue } : {}),
      ...(metadata ? { metadata: metadata as unknown as Prisma.InputJsonValue } : {})
    }
  });
  await prisma.aiChatConversation.updateMany({
    where: { id: conversationId, siteId: AGENT_CHAT_SITE_ID, customerId },
    data: { updatedAt: new Date() }
  });
}

async function firstConversationTitle(customerId: string, conversationId: string, content: string) {
  const count = await prisma.aiChatMessage.count({ where: { conversationId, siteId: AGENT_CHAT_SITE_ID, customerId } });
  if (count > 0) return;
  await prisma.aiChatConversation.updateMany({
    where: { id: conversationId, siteId: AGENT_CHAT_SITE_ID, customerId },
    data: { title: content.replace(/\s+/g, " ").trim().slice(0, 60) || "New conversation" }
  });
}

/**
 * Streams one assistant reply for the message the user just sent. Persists the
 * user message and the aggregated assistant reply (also on abort/finish).
 * Returns a byte stream of SSE events for the route handler to relay.
 */
export async function sendMessageStream(args: {
  customerId: string;
  conversationId: string;
  content: string;
  attachmentIds?: unknown;
  skillSlug?: unknown;
  previousPrompt?: unknown;
  feedback?: unknown;
  signal: AbortSignal;
}): Promise<ReadableStream<Uint8Array>> {
  await requireConversation(args.customerId, args.conversationId);
  const attachments = await resolveChatAttachments(args.customerId, args.attachmentIds);
  const content = args.content.trim() || (attachments.length ? "Please look at the attached image." : "");
  if (!content) throw new WorkspaceError("agent_chat_empty_message", 400);
  if (content.length > MAX_MESSAGE_LENGTH) throw new WorkspaceError("agent_chat_message_too_long", 413);
  const requestedSkillSlug = stringValue(args.skillSlug).slice(0, 100);
  const previousPrompt = stringValue(args.previousPrompt);
  if (previousPrompt.length > WAN30_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH) throw new WorkspaceError("agent_chat_message_too_long", 413);
  const feedback = stringValue(args.feedback);
  if (feedback.length > 1500) throw new WorkspaceError("agent_chat_feedback_too_long", 400);
  const wantsSkill = Boolean(requestedSkillSlug || (previousPrompt && feedback));
  const skillPlan = wantsSkill ? await resolveChatSkillPlan(AGENT_CHAT_SITE_ID, requestedSkillSlug) : undefined;
  const skillSourcePrompt = previousPrompt || content;
  if (skillPlan && skillSourcePrompt.length > WAN30_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH) throw new WorkspaceError("agent_chat_message_too_long", 413);
  checkRateLimit(args.customerId);

  const useMock = process.env.SMOKE_PROVIDER_MOCK === "1" || process.env.AI_TEXT_PROVIDER_MOCK === "1";
  let provider: PlatformAiProvider | null = null;
  let upstream: Awaited<ReturnType<typeof upstreamMessages>> | null = null;
  const context: AgentDataContext = skillPlan
    ? { references: [], websiteData: "" }
    : await retrieveAgentContext(args.customerId, content);
  if (!skillPlan) {
    provider = useMock
      ? ({ id: "mock-text-provider", label: "Mock text provider" } as unknown as PlatformAiProvider)
      : await requireTextProvider();
    upstream = await upstreamMessages(args.customerId, args.conversationId, content, attachments, context);
  }
  await firstConversationTitle(args.customerId, args.conversationId, content);
  await persistUserMessage(
    args.customerId,
    args.conversationId,
    content,
    attachments.map((item) => item.view),
    skillPlan ? { skillSlug: skillPlan.selected.slug, skillTitle: skillPlan.selected.title } : undefined
  );

  const encoder = new TextEncoder();
  let aggregated = "";
  const conversationId = args.conversationId;
  const customerId = args.customerId;
  let clientGone = false;
  let pingTimer: ReturnType<typeof setInterval> | null = null;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      // Keep intermediaries from idling out a quiet stream and notice a
      // departed customer early: a failed ping marks the client as gone so
      // continuations stop while the reply is still aggregated and saved.
      pingTimer = setInterval(() => {
        if (clientGone) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          clientGone = true;
          if (pingTimer) clearInterval(pingTimer);
        }
      }, 15_000);
      const send = (payload: unknown) => {
        if (clientGone) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // The customer closed the tab or the connection dropped; keep
          // aggregating so the reply is still saved to the conversation.
          clientGone = true;
        }
      };
      send({ type: "start" });
      let assistantMetadata: AgentChatMessageMetadata | undefined;
      let assistantProviderId: string | null = null;

      try {
        if (skillPlan) {
          try {
            const loadedReferences = (await Promise.all(attachments.map(async (attachment) => {
              const data = await attachmentImageDataUrl(attachment);
              return data ? { id: attachment.view.id, data } : null;
            }))).filter((item): item is { id: string; data: string } => Boolean(item));
            const result = await optimizeWan30VideoPrompt({
              sourcePrompt: skillSourcePrompt,
              videoTypeId: "general_product",
              durationSeconds: 15,
              aspectRatio: "9:16",
              resolution: "720p",
              referenceImages: loadedReferences.map((item) => item.data),
              ...(loadedReferences.length ? { referenceRoles: loadedReferences.map(() => "product" as const) } : {}),
              skill: skillPlan.baseSkill,
              ...(skillPlan.operationSkill ? { operationSkill: skillPlan.operationSkill } : {}),
              ...(previousPrompt ? { previousPrompt } : {}),
              ...(previousPrompt && feedback ? { feedback } : {})
            }, {
              onPhase: (phase) => { send({ type: "phase", phase }); }
            });
            aggregated = result.optimizedPrompt;
            const promptResult: AgentChatPromptResult = {
              prompt: result.optimizedPrompt,
              skillSlug: skillPlan.selected.slug,
              skillTitle: skillPlan.selected.title,
              ...(result.suggestions?.length
                ? { suggestions: result.suggestions.map((item) => ({ label: item.label, feedback: item.feedback })) }
                : {}),
              ...(loadedReferences.length ? { attachmentIds: loadedReferences.map((item) => item.id) } : {})
            };
            assistantMetadata = {
              skillSlug: skillPlan.selected.slug,
              skillTitle: skillPlan.selected.title,
              promptResult,
              replyKind: "prompt"
            };
            send({ type: "delta", text: aggregated });
          } catch (skillError) {
            if (args.signal.aborted) throw skillError;
            const failure = new Error("agent_chat_skill_failed") as Error & { code?: string };
            failure.code = skillErrorCode(skillError);
            throw failure;
          }
        } else if (useMock) {
          const mockReply = "This is a mock assistant reply used by automated checks.";
          aggregated = mockReply;
          assistantMetadata = buildAssistantReplyMetadata({ content: aggregated, userContent: content });
          send({ type: "delta", text: mockReply });
        } else {
          const activeProvider = provider!;
          const activeUpstream = upstream!;
          let text: string;
          const tryVision = activeUpstream.usedVision && providerSupportsVision(activeProvider);
          try {
            text = await callPlatformTextProvider({
              provider: activeProvider,
              messages: tryVision ? activeUpstream.messages : activeUpstream.textOnlyMessages,
              temperature: 0.7,
              idempotencyKey: `agent-chat:${customerId}:${conversationId}:${Date.now()}`,
              timeoutMs: 120_000,
              signal: args.signal
            });
          } catch (visionError) {
            if (!tryVision || args.signal.aborted) throw visionError;
            text = await callPlatformTextProvider({
              provider: activeProvider,
              messages: activeUpstream.textOnlyMessages,
              temperature: 0.7,
              idempotencyKey: `agent-chat-fallback:${customerId}:${conversationId}:${Date.now()}`,
              timeoutMs: 120_000,
              signal: args.signal
            });
          }
          const parsed = extractFollowUpSuggestions(text);
          const visible = parsed.content.trim();
          if (!visible) throw new Error("text_provider_empty_response");
          aggregated = visible;
          assistantProviderId = activeProvider.id;
          assistantMetadata = buildAssistantReplyMetadata({
            content: visible,
            userContent: content,
            followUps: parsed.suggestions
          });
          send({ type: "delta", text: visible });
        }
        if (!aggregated.trim()) throw new Error("text_provider_empty_response");
      } catch (error) {
        const aborted = args.signal.aborted || (error as Error)?.name === "AbortError";
        if (!aborted && !aggregated.trim()) {
          const code = (error as Error & { code?: string })?.code
            || ((error as Error)?.message === "text_provider_empty_response" ? "agent_chat_provider_unavailable" : "agent_chat_provider_failed");
          send({ type: "error", code });
        }
      }
      try {
        if (aggregated.trim()) {
          if (!assistantMetadata) assistantMetadata = buildAssistantReplyMetadata({ content: aggregated, userContent: content });
          await persistAssistantMessage(customerId, conversationId, aggregated, assistantProviderId, context.references, assistantMetadata);
          send({
            type: "done",
            saved: true,
            references: context.references,
            ...(assistantMetadata ? { metadata: assistantMetadata } : {})
          });
        }
      } catch (error) {
        console.error("[agent-chat] persist failed", error);
        send({ type: "error", code: "agent_chat_save_failed" });
      }
      if (pingTimer) clearInterval(pingTimer);
      controller.close();
    },
    cancel() {
      clientGone = true;
      if (pingTimer) clearInterval(pingTimer);
    }
  });
}

/** Non-streaming fallback (used by smoke checks and as a degraded mode). */
export async function sendMessageOnce(args: { customerId: string; conversationId: string; content: string; attachmentIds?: unknown }): Promise<{ content: string; providerLabel: string }> {
  await requireConversation(args.customerId, args.conversationId);
  const attachments = await resolveChatAttachments(args.customerId, args.attachmentIds);
  const trimmed = args.content.trim() || (attachments.length ? "Please look at the attached image." : "");
  if (!trimmed) throw new WorkspaceError("agent_chat_empty_message", 400);
  if (trimmed.length > MAX_MESSAGE_LENGTH) throw new WorkspaceError("agent_chat_message_too_long", 413);
  checkRateLimit(args.customerId);
  const context = await retrieveAgentContext(args.customerId, trimmed);
  const upstream = await upstreamMessages(args.customerId, args.conversationId, trimmed, attachments, context);
  await firstConversationTitle(args.customerId, args.conversationId, trimmed);
  await persistUserMessage(args.customerId, args.conversationId, trimmed, attachments.map((item) => item.view));
  const call = (messages: PlatformTextMessage[], suffix: string) => generatePlatformText({
    messages,
    temperature: 0.7,
    idempotencyKey: `agent-chat:${args.conversationId}:${Date.now()}${suffix}`,
    mockText: "This is a mock assistant reply used by automated checks."
  });
  let result: Awaited<ReturnType<typeof call>>;
  try {
    result = await call(upstream.messages, "");
  } catch (error) {
    if (!upstream.usedVision) throw error;
    result = await call(upstream.textOnlyMessages, ":fallback");
  }
  const parsed = extractFollowUpSuggestions(result.text);
  const visible = parsed.content.trim();
  if (!visible) throw new Error("text_provider_empty_response");
  const metadata = buildAssistantReplyMetadata({
    content: visible,
    userContent: trimmed,
    followUps: parsed.suggestions
  });
  await persistAssistantMessage(args.customerId, args.conversationId, visible, result.providerId, context.references, metadata);
  return { content: visible, providerLabel: result.providerLabel };
}
