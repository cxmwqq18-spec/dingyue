"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Film, ImagePlus, Loader2, Menu, MessageSquare, PanelLeftClose, PanelLeftOpen, Plus, Send, Sparkles, Square, Trash2, WandSparkles, X } from "lucide-react";
import { customerJsonHeaders, customerFetch } from "@/lib/client-csrf";
import type { AgentChatAttachment, AgentChatMessageMetadata, AgentChatPromptSuggestion, AgentChatReference } from "@/lib/aidreamcapes-workspace/agent-chat-types";
import { writeAgentChatImport } from "@/lib/aidreamcapes-workspace/agent-chat-import";
import { followUpPromptLabel, resolveReplyPresentation } from "@/lib/aidreamcapes-workspace/agent-chat-reply";
import { WORKSPACE_PROMPT_MAX_LENGTH } from "@/lib/aidreamcapes-workspace/types";
import { importablePromptFromContent, RichMessageContent } from "./agent-chat-message-content";
import styles from "./agent-chat-workbench.module.css";

type ConversationView = { id: string; title: string; createdAt: string; updatedAt: string };
type ChatSkill = { slug: string; title: string; summary: string; isDefault?: boolean; kind?: "style" | "operation" };
type MessageView = { id: string; role: "user" | "assistant"; content: string; createdAt: string; pending?: boolean; attachments?: AgentChatAttachment[]; references?: AgentChatReference[]; metadata?: AgentChatMessageMetadata };
type RefineTarget = { messageId: string; prompt: string; skillSlug: string; suggestions: AgentChatPromptSuggestion[] };
type SendOptions = { skillSlug?: string; previousPrompt?: string; feedback?: string };

const DEFAULT_REFINE_SUGGESTIONS: AgentChatPromptSuggestion[] = [
  { label: "Stronger opening hook", feedback: "Make the opening hook stronger and keep the same dialogue." },
  { label: "Tighten pacing", feedback: "Tighten the pacing without changing the product facts." },
  { label: "More natural dialogue", feedback: "Make the dialogue sound more natural and conversational." },
  { label: "Add product close-up", feedback: "Add one clear product close-up while keeping the same flow and duration." }
];

const SUGGESTIONS = [
  "Find actors that fit a skincare UGC video.",
  "Show me inspiration references for a product video.",
  "Help me write a 15-second product video script that ends with a clear call to action.",
  "What should I show in the first 3 seconds to stop people from scrolling?"
];

const TYPING_PHRASES = [
  "Thinking up something great…",
  "Jotting down ideas…",
  "Sprinkling in the magic…",
  "Picking the best words…",
  "Almost there…"
];

function humanError(code: string): string {
  if (code === "agent_chat_rate_limited") return "You're sending messages too quickly. Please wait a moment and try again.";
  if (code === "agent_chat_provider_unavailable") return "The AI assistant isn't available right now. Please try again later.";
  if (code === "agent_chat_provider_failed") return "The assistant couldn't finish this reply. Please try again.";
  if (code === "agent_chat_provider_interrupted") return "The assistant's reply was interrupted before it finished. The partial reply was kept — send your message again to continue.";
  if (code === "agent_chat_save_failed") return "Your message was sent but the reply couldn't be saved. Please try again.";
  if (code === "agent_chat_conversation_not_found") return "This conversation no longer exists.";
  if (code === "agent_chat_message_too_long") return "This message is too long. Please shorten it and try again.";
  if (code === "agent_chat_feedback_too_long") return "That refinement note is too long. Please shorten it and try again.";
  if (code === "agent_chat_empty_message") return "Type a message before sending.";
  if (code === "agent_chat_attachment_type_unsupported") return "Only PNG, JPG or WebP images can be attached.";
  if (code === "agent_chat_attachment_too_large") return "That image is too large. Please use an image under 8MB.";
  if (code === "agent_chat_attachment_not_found") return "That image is no longer available. Please attach it again.";
  if (code === "agent_chat_attachments_invalid") return "You can attach up to 4 images to one message.";
  if (code === "agent_chat_attachment_required" || code === "agent_chat_attachment_invalid") return "That image could not be uploaded. Please try another file.";
  if (code === "agent_chat_skill_unavailable") return "That prompt skill is no longer available. Pick another skill and try again.";
  if (code === "agent_chat_skill_failed") return "The prompt skill couldn't finish this request. Try again or choose another skill.";
  if (code === "agent_chat_message_not_found") return "This message is no longer available. Refresh the conversation and try again.";
  if (code === "agent_chat_import_failed" || code === "agent_chat_import_storage_failed") return "Couldn't move this message to the video composer. Allow browser storage and try again.";
  return "This request couldn't be completed. Please try again.";
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the legacy path */ }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}

function promptTextFor(message: MessageView): string {
  return message.metadata?.promptResult?.prompt?.trim() || importablePromptFromContent(message.content);
}

export function AgentChatWorkbench({ siteId, basePath = "", csrfToken }: { siteId: string; basePath?: string; csrfToken?: string }) {
  const requestRoot = `/api/sites/${encodeURIComponent(siteId)}/aivideosugc/chat`;
  const conversationListId = useId();
  const [conversations, setConversations] = useState<ConversationView[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<AgentChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [liveMessageId, setLiveMessageId] = useState("");
  const [liveChars, setLiveChars] = useState(0);
  const [skills, setSkills] = useState<ChatSkill[]>([]);
  const [selectedSkillSlug, setSelectedSkillSlug] = useState("");
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState("");
  const [importingMessageId, setImportingMessageId] = useState("");
  const [refineTarget, setRefineTarget] = useState<RefineTarget | null>(null);
  const liveTargetRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const streamScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const skillMenuRef = useRef<HTMLDivElement | null>(null);

  const headers = useCallback(() => ({ ...customerJsonHeaders(siteId), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) }), [siteId, csrfToken]);
  const selectedSkill = skills.find((skill) => skill.slug === selectedSkillSlug);
  const refineSkill = selectedSkill ?? skills.find((skill) => skill.slug === refineTarget?.skillSlug);
  const activeConversation = conversations.find((item) => item.id === activeId);

  const loadConversations = useCallback(async () => {
    try {
      const response = await customerFetch(siteId, requestRoot + "/conversations", { credentials: "same-origin", cache: "no-store", headers: headers() });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(payload.error || `http_${response.status}`));
      const list = (payload.conversations ?? []) as ConversationView[];
      setConversations(list);
      return list;
    } catch (caught) {
      setError(humanError((caught as Error).message));
      return [] as ConversationView[];
    }
  }, [requestRoot, headers]);

  const openConversation = useCallback(async (conversationId: string) => {
    setActiveId(conversationId);
    setNavOpen(false);
    setError(""); setMessages([]); setInput(""); setRefineTarget(null);
    try {
      const response = await customerFetch(siteId, `${requestRoot}/conversations/${encodeURIComponent(conversationId)}`, { credentials: "same-origin", cache: "no-store", headers: headers() });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(payload.error || `http_${response.status}`));
      setMessages((payload.messages ?? []) as MessageView[]);
    } catch (caught) {
      setError(humanError((caught as Error).message));
    }
  }, [requestRoot, headers]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list = await loadConversations();
      if (!cancelled && list.length) await openConversation(list[0].id);
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await customerFetch(siteId, `/api/sites/${encodeURIComponent(siteId)}/aivideosugc/prompt-skills`, { credentials: "same-origin", cache: "no-store", headers: headers() });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(payload.skills)) return;
        const list: ChatSkill[] = [];
        for (const item of payload.skills as Array<Record<string, unknown>>) {
          const slug = typeof item.slug === "string" ? item.slug : "";
          const title = typeof item.title === "string" ? item.title : "";
          if (!slug || !title) continue;
          list.push({
            slug,
            title,
            summary: typeof item.summary === "string" ? item.summary : "",
            isDefault: item.isDefault === true,
            ...(item.kind === "style" || item.kind === "operation" ? { kind: item.kind } : {})
          });
        }
        if (!cancelled) setSkills(list);
      } catch { /* skill selection stays optional when the endpoint is unavailable */ }
    })();
    return () => { cancelled = true; };
  }, [siteId, headers]);

  useEffect(() => {
    if (selectedSkillSlug && skills.length && !skills.some((skill) => skill.slug === selectedSkillSlug)) {
      setSelectedSkillSlug("");
    }
  }, [skills, selectedSkillSlug]);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setNavOpen(false); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  // Remember the desktop sidebar collapse choice per site; the mobile drawer
  // is controlled independently and is unaffected by this preference.
  useEffect(() => {
    try {
      if (window.localStorage.getItem(`aidreamcapes:agent-chat-sidebar-collapsed:${siteId}`) === "1") {
        setSidebarCollapsed(true);
      }
    } catch { /* storage unavailable */ }
  }, [siteId]);

  function updateSidebarCollapsed(next: boolean) {
    setSidebarCollapsed(next);
    try {
      window.localStorage.setItem(`aidreamcapes:agent-chat-sidebar-collapsed:${siteId}`, next ? "1" : "0");
    } catch { /* storage unavailable */ }
  }

  useEffect(() => {
    if (!skillMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (skillMenuRef.current && !skillMenuRef.current.contains(event.target as Node)) setSkillMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setSkillMenuOpen(false); };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [skillMenuOpen]);

  // Keep the newest message in view by scrolling the message list itself —
  // never the page: the conversation pane owns its own scroll position.
  useEffect(() => {
    const container = streamScrollRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages, streaming, liveChars]);

  useEffect(() => {
    if (!streaming) { setPhraseIndex(0); return; }
    const timer = window.setInterval(() => setPhraseIndex((current) => (current + 1) % TYPING_PHRASES.length), 2600);
    return () => window.clearInterval(timer);
  }, [streaming]);

  // Typewriter reveal: upstream providers may deliver the reply in bursts, so
  // render received text at a natural typing pace until it is fully shown.
  useEffect(() => {
    if (!liveMessageId) return;
    const timer = window.setInterval(() => {
      setLiveChars((current) => {
        const target = liveTargetRef.current;
        if (current >= target) return current;
        return Math.min(target, current + Math.max(2, Math.ceil((target - current) / 12)));
      });
    }, 40);
    return () => window.clearInterval(timer);
  }, [liveMessageId]);

  async function newConversation() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await customerFetch(siteId, `${requestRoot}/conversations`, { method: "POST", credentials: "same-origin", headers: headers(), body: JSON.stringify({}) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(String(payload.error || `http_${response.status}`));
      const conversation = payload.conversation as ConversationView;
      setConversations((current) => [conversation, ...current]);
      setActiveId(conversation.id); setMessages([]); setInput(""); setRefineTarget(null); setNavOpen(false);
    } catch (caught) { setError(humanError((caught as Error).message)); }
    finally { setBusy(false); }
  }

  async function removeConversation(conversationId: string) {
    if (busy || streaming) return;
    setBusy(true); setError("");
    try {
      const response = await customerFetch(siteId, `${requestRoot}/conversations/${encodeURIComponent(conversationId)}`, { method: "DELETE", credentials: "same-origin", headers: headers() });
      if (!response.ok) throw new Error("agent_chat_delete_failed");
      const remaining = conversations.filter((item) => item.id !== conversationId);
      setConversations(remaining);
      if (activeId === conversationId) {
        setActiveId(""); setMessages([]);
        if (remaining.length) await openConversation(remaining[0].id);
      }
    } catch (caught) { setError(humanError((caught as Error).message)); }
    finally { setBusy(false); }
  }

  async function uploadFiles(files: FileList | File[] | null) {
    if (!files) return;
    const list = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!list.length) {
      setError("Only PNG, JPG or WebP images can be attached.");
      return;
    }
    if (attachments.length + list.length > 4) {
      setError("You can attach up to 4 images to one message.");
      return;
    }
    setUploading(true); setError("");
    try {
      const next = [...attachments];
      for (const file of list) {
        const form = new FormData();
        form.append("file", file);
        const response = await customerFetch(siteId, `${requestRoot}/attachments`, {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: csrfToken ? { "x-csrf-token": csrfToken } : undefined,
          body: form
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(String(payload.error || `http_${response.status}`));
        if (payload.attachment) next.push(payload.attachment as AgentChatAttachment);
      }
      setAttachments(next);
    } catch (caught) {
      setError(humanError(caught instanceof Error ? caught.message : "agent_chat_attachment_invalid"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handlePaste(event: React.ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/"));
    if (!files.length) return;
    event.preventDefault();
    void uploadFiles(files);
  }

  function removeAttachment(id: string) {
    setAttachments((current) => current.filter((item) => item.id !== id));
  }

  async function copyMessage(message: MessageView) {
    const text = promptTextFor(message);
    if (!text) return;
    const copied = await copyText(text);
    if (!copied) {
      setError("Could not copy this prompt. Select the text and copy it manually.");
      return;
    }
    setCopiedMessageId(message.id);
    window.setTimeout(() => setCopiedMessageId((current) => current === message.id ? "" : current), 1800);
  }

  async function importToVideo(message: MessageView, fallbackAttachmentIds?: string[]) {
    if (importingMessageId) return;
    const prompt = promptTextFor(message);
    if (!prompt) return;
    if (prompt.length > WORKSPACE_PROMPT_MAX_LENGTH) {
      setError(`This prompt is ${prompt.length.toLocaleString()} characters, over the video composer limit of ${WORKSPACE_PROMPT_MAX_LENGTH.toLocaleString()}. Shorten it and try again.`);
      return;
    }
    setError("");
    setImportingMessageId(message.id);
    try {
      let referenceAssetIds: string[] = [];
      if (message.references?.some((reference) => Boolean(reference.imageUrl?.trim()))) {
        const response = await customerFetch(siteId, `${requestRoot}/references/import`, {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: headers(),
          body: JSON.stringify({ messageId: message.id })
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(String(payload.error || `http_${response.status}`));
        if (Array.isArray(payload.assetIds)) {
          referenceAssetIds = payload.assetIds.filter((id: unknown): id is string => typeof id === "string");
        }
      }
      const attachmentIds = message.metadata?.promptResult?.attachmentIds
        ?? fallbackAttachmentIds
        ?? message.attachments?.map((attachment) => attachment.id)
        ?? [];
      const imported = writeAgentChatImport(siteId, {
        prompt,
        attachmentIds,
        referenceAssetIds,
        skillSlug: message.metadata?.promptResult?.skillSlug ?? message.metadata?.skillSlug ?? selectedSkillSlug
      });
      if (!imported) throw new Error("agent_chat_import_storage_failed");
      const prefix = basePath.replace(/\/+$/, "");
      window.location.assign(`${prefix}/app/create/home`);
    } catch (caught) {
      setError(humanError(caught instanceof Error ? caught.message : "agent_chat_import_failed"));
      setImportingMessageId("");
    }
  }

  function startRefine(message: MessageView, initialFeedback = "") {
    const prompt = promptTextFor(message);
    if (!prompt) return;
    const messageSkill = message.metadata?.promptResult?.skillSlug ?? message.metadata?.skillSlug ?? "";
    const preferredSkill = messageSkill
      || selectedSkillSlug
      || skills.find((skill) => skill.kind !== "operation" && skill.isDefault)?.slug
      || skills.find((skill) => skill.kind !== "operation")?.slug
      || "";
    if (preferredSkill && skills.some((skill) => skill.slug === preferredSkill)) setSelectedSkillSlug(preferredSkill);
    const suggestions = message.metadata?.promptResult?.suggestions?.length
      ? message.metadata.promptResult.suggestions
      : DEFAULT_REFINE_SUGGESTIONS;
    setRefineTarget({ messageId: message.id, prompt, skillSlug: preferredSkill, suggestions });
    if (initialFeedback) setInput(initialFeedback);
    setError("");
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function applyRefineSuggestion(feedback: string) {
    setInput(feedback);
    window.setTimeout(() => {
      const textarea = inputRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(feedback.length, feedback.length);
    }, 0);
  }

  /** Fill the composer with a guided follow-up so the user can edit it before sending. */
  function applyFollowUp(message: string) {
    if (streaming || uploading) return;
    setInput(message);
    setError("");
    window.setTimeout(() => {
      const textarea = inputRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(message.length, message.length);
    }, 0);
  }

  async function send(text: string, options?: SendOptions) {
    const activeRefine = options?.previousPrompt ? null : refineTarget;
    const refinePrompt = options?.previousPrompt ?? activeRefine?.prompt;
    const isRefine = Boolean(refinePrompt);
    const pendingAttachments = isRefine ? [] : attachments;
    const content = text.trim() || (pendingAttachments.length ? "Please look at the attached image." : "");
    // New-chat/delete requests also set busy; never send while one is in flight
    // or its response can replace the optimistic message that was just added.
    if (!content || streaming || uploading || busy) return;
    if (isRefine && !text.trim()) return;
    const feedback = options?.feedback ?? (activeRefine ? content : undefined);
    const effectiveSkillSlug = options?.skillSlug ?? (selectedSkillSlug || activeRefine?.skillSlug || "");
    const effectiveSkill = skills.find((skill) => skill.slug === effectiveSkillSlug);
    setError("");
    if (!isRefine) { setInput(""); setAttachments([]); }
    else if (activeRefine) { setInput(""); setRefineTarget(null); }
    let conversationId = activeId;
    // A dead connection between the browser and the origin can leave the
    // reader hanging forever without a `done` frame, so a read watchdog
    // aborts the stream and the reconcile below recovers the persisted reply.
    let stalled = false;
    let reply = "";
    let watchedId = "";
    let replyId = "";
    const lastActivity = { current: Date.now() };
    let watchdog: number | undefined;
    const reconcile = async (attempts: number): Promise<string> => {
      for (let attempt = 0; attempt < attempts; attempt++) {
        if (attempt > 0) await new Promise((resolve) => window.setTimeout(resolve, 3000));
        if (!watchedId) break;
        try {
          const verify = await customerFetch(siteId, `${requestRoot}/conversations/${encodeURIComponent(watchedId)}`, { credentials: "same-origin", cache: "no-store", headers: headers() });
          const verified = await verify.json().catch(() => ({}));
          if (!verify.ok) continue;
          const timeline = (verified.messages ?? []) as MessageView[];
          const last = timeline[timeline.length - 1];
          // Only accept the reply that directly follows our own message, so an
          // older, longer reply can never be spliced into the wrong bubble.
          const paired = timeline.length >= 2
            && timeline[timeline.length - 2].role === "user"
            && timeline[timeline.length - 2].content === content
            && last?.role === "assistant";
          if (paired && last.content.length >= reply.length) {
            const hasNewContent = last.content.length > reply.length;
            const hasStructuredData = Boolean(last.metadata || last.references?.length);
            if (hasNewContent || hasStructuredData) {
              reply = last.content.length > reply.length ? last.content : reply;
              liveTargetRef.current = Math.max(liveTargetRef.current, reply.length);
              setMessages((current) => current.map((item) => item.id === replyId
                ? {
                    ...item,
                    content: last.content,
                    pending: false,
                    ...(last.metadata ? { metadata: last.metadata } : {}),
                    ...(last.references?.length ? { references: last.references } : {}),
                    ...(last.attachments?.length ? { attachments: last.attachments } : {})
                  }
                : item));
              if (last.content.trim()) return last.content;
            }
          }
        } catch { /* retry or keep the streamed reply */ }
      }
      return "";
    };
    try {
      if (!conversationId) {
        const response = await customerFetch(siteId, `${requestRoot}/conversations`, { method: "POST", credentials: "same-origin", headers: headers(), body: JSON.stringify({}) });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(String(payload.error || `http_${response.status}`));
        const conversation = payload.conversation as ConversationView;
        setConversations((current) => [conversation, ...current]);
        setActiveId(conversation.id);
        conversationId = conversation.id;
      }
      const placeholderId = `pending-${Date.now()}`;
      replyId = `${placeholderId}-a`;
      watchedId = conversationId;
      const userMetadata: AgentChatMessageMetadata | undefined = effectiveSkillSlug
        ? { skillSlug: effectiveSkillSlug, ...(effectiveSkill ? { skillTitle: effectiveSkill.title } : {}) }
        : undefined;
      setMessages((current) => [
        ...current,
        {
          id: placeholderId,
          role: "user",
          content,
          createdAt: new Date().toISOString(),
          ...(pendingAttachments.length ? { attachments: pendingAttachments } : {}),
          ...(userMetadata ? { metadata: userMetadata } : {})
        },
        { id: replyId, role: "assistant", content: "", createdAt: new Date().toISOString(), pending: true }
      ]);
      liveTargetRef.current = 0;
      setLiveChars(0);
      setLiveMessageId(replyId);
      setStreaming(true);
      const controller = new AbortController();
      abortRef.current = controller;
      watchdog = window.setInterval(() => {
        if (Date.now() - lastActivity.current > 20_000) { stalled = true; controller.abort(); }
      }, 5_000);
      const response = await customerFetch(siteId, `${requestRoot}/conversations/${encodeURIComponent(conversationId)}/messages`, {
        method: "POST", credentials: "same-origin", headers: headers(),
        body: JSON.stringify({
          content,
          ...(pendingAttachments.length ? { attachmentIds: pendingAttachments.map((item) => item.id) } : {}),
          ...(effectiveSkillSlug ? { skillSlug: effectiveSkillSlug } : {}),
          ...(refinePrompt ? { previousPrompt: refinePrompt } : {}),
          ...(feedback ? { feedback } : {})
        }),
        signal: controller.signal
      });
      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(String(payload.error || `http_${response.status}`));
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let failed = "";
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        lastActivity.current = Date.now();
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          try {
            const event = JSON.parse(line.slice(5).trim()) as {
              type: string;
              text?: string;
              code?: string;
              references?: AgentChatReference[];
              metadata?: AgentChatMessageMetadata;
            };
            if (event.type === "delta" && event.text) {
              reply += event.text;
              liveTargetRef.current = reply.length;
              setMessages((current) => current.map((item) => item.id === replyId ? { ...item, content: reply, pending: false } : item));
            } else if (event.type === "done") {
              setMessages((current) => current.map((item) => item.id === replyId
                ? {
                    ...item,
                    pending: false,
                    ...(Array.isArray(event.references) && event.references.length ? { references: event.references } : {}),
                    ...(event.metadata ? { metadata: event.metadata } : {})
                  }
                : item));
            } else if (event.type === "error" && event.code) {
              failed = event.code;
            }
          } catch { /* Ignore malformed fragments. */ }
        }
      }
      window.clearInterval(watchdog);
      // Proxies sometimes terminate a long SSE response early while the
      // server keeps streaming and persists the complete reply, so reconcile
      // against the conversation instead of showing a truncated bubble. A
      // stalled connection gets retries: the server may still be finishing.
      await reconcile(stalled ? 4 : 1);
      if (failed && !reply.trim()) throw new Error(failed);
      if (!reply.trim()) throw new Error("agent_chat_provider_failed");
      // Refresh titles after the first exchange renames the conversation.
      void loadConversations();
    } catch (caught) {
      if (watchdog) window.clearInterval(watchdog);
      const err = caught as Error;
      if (err.name === "AbortError" && stalled) {
        // The watchdog cut a dead connection; the server keeps writing the
        // reply, so give the persisted version a chance to land.
        await reconcile(4);
        setError("");
      } else if (err.name !== "AbortError") setError(humanError(err.message));
      else setError("");
      setMessages((current) => current.filter((item) => !(item.pending && item.role === "assistant" && !item.content)));
      void loadConversations();
    } finally {
      setStreaming(false);
      abortRef.current = null;
      setMessages((current) => current.map((item) => ({ ...item, pending: false })));
      // Let the typewriter reveal finish catching up before dropping live mode.
      window.setTimeout(() => { setLiveMessageId(""); setLiveChars(0); }, 500);
    }
  }

  function stop() { abortRef.current?.abort(); }

  return (
    <div className={`${styles.root} ${sidebarCollapsed ? styles.rootSidebarCollapsed : ""}`}>
      {navOpen ? <button type="button" className={styles.drawerBackdrop} aria-label="Close conversations" onClick={() => setNavOpen(false)} /> : null}
      <aside id={conversationListId} className={`${styles.sidebar} ${navOpen ? styles.sidebarOpen : ""}`} aria-label="Conversations">
        <div className={styles.sidebarHead}>
          <div className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true"><Sparkles size={14} /></span>
            <span className={styles.brandName}>AI Assistant</span>
          </div>
          <div className={styles.sidebarHeadActions}>
            <button
              type="button"
              className={styles.collapseButton}
              onClick={() => updateSidebarCollapsed(true)}
              aria-label="Collapse conversations"
              title="Collapse conversations"
              aria-controls={conversationListId}
              aria-expanded={!sidebarCollapsed}
            >
              <PanelLeftClose size={17} />
            </button>
            <button type="button" className={styles.drawerClose} onClick={() => setNavOpen(false)} aria-label="Close conversations"><X size={17} /></button>
          </div>
        </div>
        <button type="button" className={styles.newButton} onClick={() => void newConversation()} disabled={busy || streaming}><Plus size={15} /><span>New chat</span></button>
        <span className={styles.listLabel}>Recent chats</span>
        <div className={styles.list}>
            {conversations.map((item) => <div key={item.id} className={`${styles.listItem} ${item.id === activeId ? styles.listItemActive : ""}`}>
              <button type="button" className={styles.listButton} onClick={() => void openConversation(item.id)} title={item.title}><MessageSquare size={14} /><span>{item.title}</span></button>
              <button type="button" className={styles.removeButton} aria-label={`Delete ${item.title}`} onClick={() => void removeConversation(item.id)}><Trash2 size={13} /></button>
            </div>)}
            {!conversations.length && !loading && <p className={styles.empty}>Your conversations will appear here.</p>}
          </div>
      </aside>
      <section className={styles.pane}>
        <header className={styles.paneHeader}>
          <button type="button" className={styles.mobileMenuButton} onClick={() => setNavOpen(true)} aria-label="Open conversations" aria-controls={conversationListId} aria-expanded={navOpen}><Menu size={18} /></button>
          <button
            type="button"
            className={styles.paneHeaderExpandButton}
            onClick={() => updateSidebarCollapsed(false)}
            aria-label="Expand conversations"
            title="Expand conversations"
            aria-controls={conversationListId}
            aria-expanded={!sidebarCollapsed}
          >
            <PanelLeftOpen size={18} />
          </button>
          <h2 className={styles.paneHeaderTitle}>{activeConversation?.title || "AI Assistant"}</h2>
          <span className={styles.paneStatus}><span className={styles.statusDot} aria-hidden="true" /><span>AI Assistant</span></span>
        </header>
        <div className={styles.stream} ref={streamScrollRef}>
            {!messages.length && !loading && <div className={styles.welcome}>
              <div className={styles.welcomeMark} aria-hidden="true"><Sparkles size={22} /></div>
              <h2>AI Assistant</h2>
              <p>Ask for video ideas, scripts, shot plans, or use a prompt skill to turn your copy into a ready-to-use video prompt.</p>
              <div className={styles.suggestions}>{SUGGESTIONS.map((item) => <button key={item} type="button" className={styles.suggestion} onClick={() => void send(item)}>{item}</button>)}</div>
            </div>}
            {messages.map((message, messageIndex) => {
              const isLive = message.id === liveMessageId;
              const revealedText = isLive && liveChars < message.content.length ? message.content.slice(0, liveChars) : message.content;
              const showTyping = (message.pending && !message.content) || (isLive && message.content.length > 0 && liveChars === 0);
              const promptResult = message.metadata?.promptResult;
              const hasPromptResult = Boolean(promptResult?.prompt);
              const revealComplete = !isLive || liveChars >= message.content.length;
              const previousUser = (() => {
                if (message.role !== "assistant") return undefined;
                for (let index = messageIndex - 1; index >= 0; index -= 1) {
                  const candidate = messages[index];
                  if (candidate.role === "user") return {
                    attachments: candidate.attachments?.map((attachment) => attachment.id) ?? [],
                    content: candidate.content
                  };
                }
                return undefined;
              })();
              const previousUserAttachments = previousUser?.attachments;
              const replyPresentation = message.role === "assistant" && !message.pending && Boolean(message.content.trim())
                ? resolveReplyPresentation(message.content, message.metadata, previousUser?.content)
                : null;
              const isPromptReply = replyPresentation?.kind === "prompt";
              // Prompt-related replies keep the import/refine bar. Guide and chat
              // replies instead get editable follow-up chips that teach the next
              // question; the raw "Copy / Import / Refine" buttons are hidden.
              const showActions = message.role === "assistant" && !message.pending && Boolean(message.content.trim()) && (hasPromptResult || revealComplete) && isPromptReply;
              const followUps = message.role === "assistant" && !message.pending && revealComplete && replyPresentation && !isPromptReply
                ? replyPresentation.followUps
                : [];
              return (
                <div key={message.id} className={`${styles.row} ${message.role === "user" ? styles.rowUser : styles.rowAssistant}`}>
                  {message.role === "assistant" ? <div className={styles.messageAvatar} aria-hidden="true"><Sparkles size={14} /></div> : null}
                  <div className={`${styles.messageColumn} ${message.role === "user" ? styles.messageColumnUser : styles.messageColumnAssistant}`}>
                    {message.role === "assistant" ? <span className={styles.assistantLabel}>AI Assistant</span> : null}
                    {/* translate="no": browser page-translation rewrites these nodes
                        mid-typewriter, so the reveal freezes after its first frame
                        (a bubble stuck at two characters) until a full reload. */}
                    <div translate="no" className={`notranslate ${styles.bubble} ${message.role === "user" ? styles.bubbleUser : styles.bubbleAssistant} ${hasPromptResult ? styles.bubblePrompt : ""}`}>
                      {message.role === "user" && message.metadata?.skillTitle ? (
                        <span className={styles.userSkillTag}><WandSparkles size={11} /><span>{message.metadata.skillTitle}</span></span>
                      ) : null}
                      {message.attachments?.length ? (
                        <div className={styles.messageImages}>
                          {message.attachments.map((attachment) => (
                            <img key={attachment.id} src={attachment.url} alt={attachment.name} loading="lazy" />
                          ))}
                        </div>
                      ) : null}
                      {hasPromptResult && promptResult ? (
                        <div className={styles.promptCard}>
                          <div className={styles.promptCardHead}>
                            <span className={styles.promptSkillBadge}><WandSparkles size={12} /><span>{promptResult.skillTitle}</span></span>
                            <span className={styles.promptCardLabel}>Optimized prompt</span>
                          </div>
                          <div className={styles.promptText}>{promptResult.prompt}</div>
                          {promptResult.suggestions?.length && refineTarget?.messageId !== message.id ? (
                            <div className={styles.suggestionRow}>
                              <span className={styles.suggestionLabel}>Next steps</span>
                              {promptResult.suggestions.map((suggestion, suggestionIndex) => (
                                <button
                                  key={`${suggestion.label}-${suggestionIndex}`}
                                  type="button"
                                  className={styles.suggestionChip}
                                  disabled={streaming}
                                  onClick={() => startRefine(message, suggestion.feedback)}
                                >
                                  {suggestion.label}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : showTyping ? (
                        <span className={styles.typingRow}>
                          <span className={styles.dots} aria-hidden="true"><i /><i /><i /></span>
                          <span key={phraseIndex} className={styles.typingPhrase}>{TYPING_PHRASES[phraseIndex]}</span>
                        </span>
                      ) : message.role === "assistant" ? (
                        <RichMessageContent text={revealedText} />
                      ) : (
                        <span className={styles.text}>{revealedText}</span>
                      )}
                    </div>
                    {message.role === "assistant" && message.references?.length ? (
                      <div className={styles.referenceSection}>
                        <div className={styles.referenceHeading}>
                          <span>References</span>
                          <span className={styles.referenceCount}>{message.references.length}</span>
                        </div>
                        <div className={styles.referenceGrid} aria-label="Website references">
                          {message.references.map((reference) => {
                            const body = (
                              <>
                                <div className={styles.referenceMedia}>
                                  {reference.imageUrl ? <img src={reference.imageUrl} alt={reference.title} loading="lazy" /> : <span className={styles.referenceFallback}>{reference.badge?.slice(0, 1) || "AI"}</span>}
                                  <span className={styles.referenceBadge}>{reference.badge || reference.type}</span>
                                </div>
                                <div className={styles.referenceBody}>
                                  <strong>{reference.title}</strong>
                                  {reference.subtitle ? <span>{reference.subtitle}</span> : null}
                                  {reference.meta ? <small>{reference.meta}</small> : null}
                                </div>
                              </>
                            );
                            return reference.href
                              ? <a key={reference.id} className={styles.referenceCard} href={reference.href} target="_blank" rel="noreferrer">{body}</a>
                              : <div key={reference.id} className={styles.referenceCard}>{body}</div>;
                          })}
                        </div>
                      </div>
                    ) : null}
                    {showActions ? (
                      <div className={styles.messageActions}>
                        <button type="button" className={styles.actionButton} onClick={() => void copyMessage(message)}>
                          {copiedMessageId === message.id ? <Check size={13} /> : <Copy size={13} />}
                          <span>{copiedMessageId === message.id ? "Copied" : "Copy"}</span>
                        </button>
                        <button
                          type="button"
                          className={`${styles.actionButton} ${styles.actionPrimary}`}
                          onClick={() => void importToVideo(message, previousUserAttachments)}
                          disabled={streaming || Boolean(importingMessageId)}
                        >
                          {importingMessageId === message.id ? <Loader2 size={13} className={styles.spin} /> : <Film size={13} />}
                          <span>{importingMessageId === message.id ? "Importing…" : "Import to video"}</span>
                        </button>
                        <button
                          type="button"
                          className={`${styles.actionButton} ${refineTarget?.messageId === message.id ? styles.actionActive : ""}`}
                          onClick={() => startRefine(message)}
                          disabled={streaming}
                          aria-pressed={refineTarget?.messageId === message.id}
                        >
                          <WandSparkles size={13} />
                          <span>Refine prompt</span>
                        </button>
                      </div>
                    ) : null}
                    {followUps.length ? (
                      <div className={styles.followUpSection}>
                        <span className={styles.followUpLabel}>
                          {followUpPromptLabel(`${message.content} ${previousUser?.content ?? ""} ${followUps.map((item) => item.label).join(" ")}`)}
                        </span>
                        <div className={styles.followUpRow}>
                          {followUps.map((followUp, followUpIndex) => (
                            <button
                              key={`${followUp.label}-${followUpIndex}`}
                              type="button"
                              className={styles.followUpChip}
                              disabled={streaming || uploading}
                              onClick={() => applyFollowUp(followUp.message)}
                              title={followUp.message}
                            >
                              <Sparkles size={12} aria-hidden="true" />
                              <span>{followUp.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          {error && <div className={styles.error} role="alert"><span>{error}</span><button type="button" className={styles.errorClose} onClick={() => setError("")} aria-label="Dismiss message">×</button></div>}
          <div className={styles.composerArea}
            onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
            onDrop={(event) => { if (event.dataTransfer.files?.length) { event.preventDefault(); void uploadFiles(event.dataTransfer.files); } }}>
            <div className={styles.composerDock}>
            {attachments.length > 0 || uploading ? (
              <div className={styles.attachmentTray} aria-label="Attached images">
                {attachments.map((attachment) => (
                  <div key={attachment.id} className={styles.attachmentChip}>
                    <img src={attachment.url} alt={attachment.name} />
                    <span title={attachment.name}>{attachment.name}</span>
                    <button type="button" onClick={() => removeAttachment(attachment.id)} aria-label={`Remove ${attachment.name}`} disabled={streaming}><X size={12} /></button>
                  </div>
                ))}
                {uploading ? <span className={styles.uploading}>Uploading image…</span> : null}
              </div>
            ) : null}
            <div className={styles.skillBar}>
              <div className={styles.skillMenuWrap} ref={skillMenuRef}>
                <button
                  type="button"
                  className={`${styles.skillTrigger} ${selectedSkill ? styles.skillTriggerActive : ""}`}
                  onClick={() => setSkillMenuOpen((open) => !open)}
                  disabled={streaming}
                  aria-expanded={skillMenuOpen}
                  aria-haspopup="listbox"
                >
                  <WandSparkles size={14} />
                  <span>{selectedSkill ? selectedSkill.title : "Select skill"}</span>
                  <ChevronDown size={14} />
                </button>
                {skillMenuOpen ? (
                  <div className={styles.skillMenuPanel} role="listbox" aria-label="Prompt skills">
                    <button
                      type="button"
                      role="option"
                      aria-selected={!selectedSkill}
                      className={`${styles.skillOption} ${!selectedSkill ? styles.skillOptionActive : ""}`}
                      onClick={() => { setSelectedSkillSlug(""); setRefineTarget((current) => current ? { ...current, skillSlug: "" } : current); setSkillMenuOpen(false); }}
                    >
                      <span className={styles.skillOptionTitle}>No skill</span>
                      <small>General assistant chat</small>
                    </button>
                    {skills.map((skill) => (
                      <button
                        key={skill.slug}
                        type="button"
                        role="option"
                        aria-selected={selectedSkill?.slug === skill.slug}
                        className={`${styles.skillOption} ${selectedSkill?.slug === skill.slug ? styles.skillOptionActive : ""}`}
                        onClick={() => { setSelectedSkillSlug(skill.slug); setRefineTarget((current) => current ? { ...current, skillSlug: skill.slug } : current); setSkillMenuOpen(false); }}
                      >
                        <span className={styles.skillOptionTitle}>
                          <span>{skill.title}</span>
                          {skill.isDefault ? <em>Default</em> : null}
                          {skill.kind === "operation" ? <em>Enhance</em> : null}
                        </span>
                        <small>{skill.summary}</small>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {selectedSkill ? (
                <button type="button" className={styles.skillClear} onClick={() => { setSelectedSkillSlug(""); setRefineTarget((current) => current ? { ...current, skillSlug: "" } : current); }} disabled={streaming} aria-label={`Clear ${selectedSkill.title}`}><X size={12} /></button>
              ) : null}
              {refineTarget ? null : <span className={styles.skillHint}>{selectedSkill ? "The next message will be optimized with this skill." : "Optional: choose a prompt optimization skill."}</span>}
            </div>
            {refineTarget ? (
              <div className={styles.refinePanel}>
                <div className={styles.refineBanner}>
                  <span className={styles.refineBannerLabel}>
                    <WandSparkles size={13} />
                    <span>Refining prompt{refineSkill ? ` · ${refineSkill.title}` : ""}</span>
                  </span>
                  <span className={styles.refinePreview} title={refineTarget.prompt}>{refineTarget.prompt}</span>
                  <button type="button" className={styles.refineCancelButton} onClick={() => setRefineTarget(null)} aria-label="Cancel refining prompt"><X size={13} /></button>
                </div>
                <div className={styles.refineSuggestionBar} aria-label="Optimization suggestions">
                  <span className={styles.refineSuggestionLabel}>Suggestions</span>
                  {refineTarget.suggestions.map((suggestion, suggestionIndex) => (
                    <button
                      key={`${suggestion.label}-${suggestionIndex}`}
                      type="button"
                      className={styles.suggestionChip}
                      disabled={streaming}
                      title={suggestion.feedback}
                      onClick={() => applyRefineSuggestion(suggestion.feedback)}
                    >
                      {suggestion.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
              <div className={styles.composer}>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(event) => void uploadFiles(event.target.files)} />
                <textarea
                  ref={inputRef}
                  className={styles.input} aria-label="Message the AI assistant" rows={2}
                  placeholder={refineTarget
                    ? "Pick a suggestion above or describe how to improve this prompt…"
                    : selectedSkill ? `Describe what you want to create with ${selectedSkill.title}…` : "Ask for ideas, scripts, or attach an image…"}
                  maxLength={8000} value={input} disabled={streaming}
                  onChange={(event) => setInput(event.target.value)}
                  onPaste={handlePaste}
                  onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(input); } }}
                />
                <div className={styles.composerBar}>
                  <button type="button" className={styles.attachButton} onClick={() => fileInputRef.current?.click()} disabled={streaming || uploading} aria-label="Attach image" title="Attach image"><ImagePlus size={17} /></button>
                  <span className={styles.composerShortcut}>Enter to send · Shift+Enter for a new line · Paste or upload images</span>
                  <div className={styles.composerSubmit}>
                    {streaming
                      ? <button type="button" className={styles.stop} onClick={stop}><Square size={14} /><span>Stop</span></button>
                      : <button type="button" className={styles.send} onClick={() => void send(input)} disabled={(!input.trim() && (Boolean(refineTarget) || !attachments.length)) || busy || uploading}><Send size={15} /><span>Send</span></button>}
                  </div>
                </div>
              </div>
            </div>
          </div>
      </section>
    </div>
  );
}
