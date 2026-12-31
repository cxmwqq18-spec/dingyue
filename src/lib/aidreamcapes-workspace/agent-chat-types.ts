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

export type AgentChatReplyKind = "prompt" | "guide" | "chat";

export type AgentChatFollowUp = {
  /** Button label shown under a guide/chat reply. */
  label: string;
  /** Message placed into the composer for the user to edit and send. */
  message: string;
};

export type AgentChatMessageMetadata = {
  skillSlug?: string;
  skillTitle?: string;
  promptResult?: AgentChatPromptResult;
  /** How the assistant reply should be presented: prompt actions vs guided chat. */
  replyKind?: AgentChatReplyKind;
  /** Agent-generated or fallback follow-up chips for guide/chat replies. */
  suggestedReplies?: AgentChatFollowUp[];
};
