// Client-safe shapes shared by the agent-chat API, database snapshots and UI.
export type AgentChatAttachment = {
  id: string;
  kind: "image";
  name: string;
  mimeType: string;
  size?: number;
  url: string;
};

export type AgentChatReferenceType = "actor" | "inspiration" | "task";

export type AgentChatReference = {
  id: string;
  type: AgentChatReferenceType;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  href?: string;
  badge?: string;
  meta?: string;
};

export type AgentChatPromptSuggestion = {
  label: string;
  feedback: string;
};

/** Structured optimizer output stored on an assistant chat message. */
export type AgentChatPromptResult = {
  prompt: string;
  skillSlug: string;
  skillTitle: string;
  suggestions?: AgentChatPromptSuggestion[];
  /** Customer-owned chat images used as optimizer references; imported with the prompt. */
  attachmentIds?: string[];
};

export type AgentChatMessageMetadata = {
  skillSlug?: string;
  skillTitle?: string;
  promptResult?: AgentChatPromptResult;
};
