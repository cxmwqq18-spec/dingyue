import { WORKSPACE_PROMPT_MAX_LENGTH } from "./types";

/**
 * Browser-only handoff from the AI assistant to the video composer.
 * The prompt can be far longer than a safe URL, so it travels in sessionStorage
 * for the same tab and is consumed once by the workspace home view.
 */
export type AgentChatImportPayload = {
  version: 1;
  createdAt: number;
  prompt: string;
  attachmentIds?: string[];
  /** Customer-owned assets copied from assistant reference cards. */
  referenceAssetIds?: string[];
  skillSlug?: string;
};

const IMPORT_MAX_AGE_MS = 30 * 60 * 1000;

export function agentChatImportKey(siteId: string): string {
  return `aidreamcapes:agent-chat-import:${siteId}`;
}

export function writeAgentChatImport(siteId: string, payload: { prompt: string; attachmentIds?: string[]; referenceAssetIds?: string[]; skillSlug?: string }): boolean {
  const prompt = payload.prompt.trim();
  if (!prompt || prompt.length > WORKSPACE_PROMPT_MAX_LENGTH) return false;
  const value: AgentChatImportPayload = {
    version: 1,
    createdAt: Date.now(),
    prompt,
    ...(payload.attachmentIds?.length ? { attachmentIds: payload.attachmentIds.filter((id) => typeof id === "string" && id.length <= 180).slice(0, 12) } : {}),
    ...(payload.referenceAssetIds?.length ? { referenceAssetIds: payload.referenceAssetIds.filter((id) => typeof id === "string" && id.length <= 180).slice(0, 12) } : {}),
    ...(payload.skillSlug ? { skillSlug: payload.skillSlug.slice(0, 100) } : {})
  };
  try {
    window.sessionStorage.setItem(agentChatImportKey(siteId), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readAgentChatImport(siteId: string): AgentChatImportPayload | null {
  try {
    const raw = window.sessionStorage.getItem(agentChatImportKey(siteId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AgentChatImportPayload>;
    const age = Date.now() - Number(parsed.createdAt);
    if (parsed.version !== 1 || !Number.isFinite(age) || age < 0 || age > IMPORT_MAX_AGE_MS) return null;
    if (typeof parsed.prompt !== "string" || !parsed.prompt.trim()) return null;
    return {
      version: 1,
      createdAt: Number(parsed.createdAt),
      prompt: parsed.prompt.trim().slice(0, WORKSPACE_PROMPT_MAX_LENGTH),
      ...(Array.isArray(parsed.attachmentIds) && parsed.attachmentIds.length
        ? { attachmentIds: parsed.attachmentIds.filter((id): id is string => typeof id === "string" && id.length <= 180).slice(0, 12) }
        : {}),
      ...(Array.isArray(parsed.referenceAssetIds) && parsed.referenceAssetIds.length
        ? { referenceAssetIds: parsed.referenceAssetIds.filter((id): id is string => typeof id === "string" && id.length <= 180).slice(0, 12) }
        : {}),
      ...(typeof parsed.skillSlug === "string" && parsed.skillSlug ? { skillSlug: parsed.skillSlug.slice(0, 100) } : {})
    };
  } catch {
    return null;
  }
}

export function clearAgentChatImport(siteId: string): void {
  try {
    window.sessionStorage.removeItem(agentChatImportKey(siteId));
  } catch { /* storage unavailable */ }
}
