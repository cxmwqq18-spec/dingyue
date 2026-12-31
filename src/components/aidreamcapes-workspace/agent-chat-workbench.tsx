"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, MessageSquare, Plus, Send, Sparkles, Square, Trash2, X } from "lucide-react";
import { customerJsonHeaders, customerFetch } from "@/lib/client-csrf";
import type { AgentChatAttachment, AgentChatReference } from "@/lib/aidreamcapes-workspace/agent-chat-types";
import styles from "./agent-chat-workbench.module.css";

type ConversationView = { id: string; title: string; createdAt: string; updatedAt: string };
type MessageView = { id: string; role: "user" | "assistant"; content: string; createdAt: string; pending?: boolean; attachments?: AgentChatAttachment[]; references?: AgentChatReference[] };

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
  if (code === "agent_chat_empty_message") return "Type a message before sending.";
  if (code === "agent_chat_attachment_type_unsupported") return "Only PNG, JPG or WebP images can be attached.";
  if (code === "agent_chat_attachment_too_large") return "That image is too large. Please use an image under 8MB.";
  if (code === "agent_chat_attachment_not_found") return "That image is no longer available. Please attach it again.";
  if (code === "agent_chat_attachments_invalid") return "You can attach up to 4 images to one message.";
  if (code === "agent_chat_attachment_required" || code === "agent_chat_attachment_invalid") return "That image could not be uploaded. Please try another file.";
  return "This request couldn't be completed. Please try again.";
}

export function AgentChatWorkbench({ siteId, csrfToken }: { siteId: string; csrfToken?: string }) {
  const requestRoot = `/api/sites/${encodeURIComponent(siteId)}/aivideosugc/chat`;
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
  const liveTargetRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const streamScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const headers = useCallback(() => ({ ...customerJsonHeaders(siteId), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) }), [siteId, csrfToken]);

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
    setError(""); setMessages([]); setInput("");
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
      setActiveId(conversation.id); setMessages([]); setInput("");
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

  async function send(text: string) {
    const pendingAttachments = attachments;
    const content = text.trim() || (pendingAttachments.length ? "Please look at the attached image." : "");
    if (!content || streaming || uploading) return;
    setError(""); setInput(""); setAttachments([]);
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
          if (paired && last.content.length > reply.length) {
            reply = last.content;
            liveTargetRef.current = reply.length;
            setMessages((current) => current.map((item) => item.id === replyId ? { ...item, content: reply, pending: false } : item));
            return reply;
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
      setMessages((current) => [...current, { id: placeholderId, role: "user", content, createdAt: new Date().toISOString(), ...(pendingAttachments.length ? { attachments: pendingAttachments } : {}) }, { id: replyId, role: "assistant", content: "", createdAt: new Date().toISOString(), pending: true }]);
      liveTargetRef.current = 0;
      setLiveChars(0);
      setLiveMessageId(replyId);
      setStreaming(true);
      const controller = new AbortController();
      abortRef.current = controller;
      watchdog = window.setInterval(() => {
        if (Date.now() - lastActivity.current > 20_000) { stalled = true; controller.abort(); }
      }, 5_000);      const response = await customerFetch(siteId, `${requestRoot}/conversations/${encodeURIComponent(conversationId)}/messages`, {
        method: "POST", credentials: "same-origin", headers: headers(),
        body: JSON.stringify({ content, ...(pendingAttachments.length ? { attachmentIds: pendingAttachments.map((item) => item.id) } : {}) }),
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
            const event = JSON.parse(line.slice(5).trim()) as { type: string; text?: string; code?: string; references?: AgentChatReference[] };
            if (event.type === "delta" && event.text) {
              reply += event.text;
              liveTargetRef.current = reply.length;
              setMessages((current) => current.map((item) => item.id === replyId ? { ...item, content: reply, pending: false } : item));
            } else if (event.type === "done" && Array.isArray(event.references) && event.references.length) {
              setMessages((current) => current.map((item) => item.id === replyId ? { ...item, references: event.references } : item));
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
    <div className={styles.root}>
      <aside className={styles.sidebar} aria-label="Conversations">
        <button type="button" className={styles.newButton} onClick={() => void newConversation()} disabled={busy || streaming}><Plus size={15} /><span>New chat</span></button>
        <div className={styles.list}>
          {conversations.map((item) => <div key={item.id} className={`${styles.listItem} ${item.id === activeId ? styles.listItemActive : ""}`}>
            <button type="button" className={styles.listButton} onClick={() => void openConversation(item.id)} title={item.title}><MessageSquare size={14} /><span>{item.title}</span></button>
            <button type="button" className={styles.removeButton} aria-label={`Delete ${item.title}`} onClick={() => void removeConversation(item.id)}><Trash2 size={13} /></button>
          </div>)}
          {!conversations.length && !loading && <p className={styles.empty}>Your conversations will appear here.</p>}
        </div>
      </aside>
      <section className={styles.pane}>
        <div className={styles.stream} ref={streamScrollRef}>
          {!messages.length && !loading && <div className={styles.welcome}>
            <h2>AI Assistant</h2>
            <p>Ask for video ideas, scripts, shot plans, or product marketing advice.</p>
            <div className={styles.suggestions}>{SUGGESTIONS.map((item) => <button key={item} type="button" className={styles.suggestion} onClick={() => void send(item)}>{item}</button>)}</div>
          </div>}
          {messages.map((message) => {
            const isLive = message.id === liveMessageId;
            const revealedText = isLive && liveChars < message.content.length ? message.content.slice(0, liveChars) : message.content;
            const showTyping = (message.pending && !message.content) || (isLive && message.content.length > 0 && liveChars === 0);
            return (
              <div key={message.id} className={`${styles.row} ${message.role === "user" ? styles.rowUser : ""}`}>
                <div className={`${styles.messageColumn} ${message.role === "user" ? styles.messageColumnUser : ""}`}>
                  {/* translate="no": browser page-translation rewrites these nodes
                      mid-typewriter, so the reveal freezes after its first frame
                      (a bubble stuck at two characters) until a full reload. */}
                  <div translate="no" className={`notranslate ${styles.bubble} ${message.role === "user" ? styles.bubbleUser : styles.bubbleAssistant}`}>
                    {message.attachments?.length ? (
                      <div className={styles.messageImages}>
                        {message.attachments.map((attachment) => (
                          <img key={attachment.id} src={attachment.url} alt={attachment.name} loading="lazy" />
                        ))}
                      </div>
                    ) : null}
                    {showTyping
                      ? <span className={styles.typingRow}><span className={styles.miniAvatar} aria-hidden="true"><Sparkles size={11} /></span><span className={styles.dots} aria-hidden="true"><i /><i /><i /></span></span>
                      : <span className={styles.text}>{revealedText}{isLive && liveChars < message.content.length ? <span className={styles.caret} aria-hidden="true" /> : null}</span>}
                  </div>
                  {message.role === "assistant" && message.references?.length ? (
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
                  ) : null}
                </div>
              </div>
            );
          })}
          {streaming && <div translate="no" className={`notranslate ${styles.streamHint}`} role="status">
            <span className={styles.hintAvatar} aria-hidden="true"><Sparkles size={13} /></span>
            <span key={phraseIndex} className={styles.hintPhrase}>{TYPING_PHRASES[phraseIndex]}</span>
            <span className={styles.dots} aria-hidden="true"><i /><i /><i /></span>
          </div>}
        </div>
        {error && <div className={styles.error} role="alert"><span>{error}</span><button type="button" className={styles.errorClose} onClick={() => setError("")} aria-label="Dismiss message">×</button></div>}
        <div className={styles.composerArea}
          onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
          onDrop={(event) => { if (event.dataTransfer.files?.length) { event.preventDefault(); void uploadFiles(event.dataTransfer.files); } }}>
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
          <div className={styles.composer}>
            <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(event) => void uploadFiles(event.target.files)} />
            <button type="button" className={styles.attachButton} onClick={() => fileInputRef.current?.click()} disabled={streaming || uploading} aria-label="Attach image" title="Attach image"><ImagePlus size={17} /></button>
            <textarea
              className={styles.input} aria-label="Message the AI assistant" rows={2}
              placeholder="Ask for ideas, scripts, or attach an image…"
              maxLength={8000} value={input} disabled={streaming}
              onChange={(event) => setInput(event.target.value)}
              onPaste={handlePaste}
              onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(input); } }}
            />
            {streaming
              ? <button type="button" className={styles.stop} onClick={stop}><Square size={14} /><span>Stop</span></button>
              : <button type="button" className={styles.send} onClick={() => void send(input)} disabled={(!input.trim() && !attachments.length) || busy || uploading}><Send size={15} /><span>Send</span></button>}
          </div>
          <p className={styles.help}>Enter to send · Shift+Enter for a new line · Paste or upload images</p>
        </div>
      </section>
    </div>
  );
}
