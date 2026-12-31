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
