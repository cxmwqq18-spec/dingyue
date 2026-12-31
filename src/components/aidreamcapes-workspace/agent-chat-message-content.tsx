"use client";

import { Fragment, type ReactNode } from "react";
import styles from "./agent-chat-workbench.module.css";

type MessageBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "heading"; level: number; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "code"; text: string }
  | { kind: "rule" };

const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.+)$/;
const QUOTE_RE = /^\s{0,3}>\s?/;
const UNORDERED_RE = /^\s{0,3}[-*+]\s+(.+)$/;
const ORDERED_RE = /^\s{0,3}\d+[.)]\s+(.+)$/;
const RULE_RE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const FENCE_RE = /^\s{0,3}```/;
const INLINE_RE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\n]+\*|\[[^\]\n]+\]\((?:https?:\/\/|\/)[^)\s]+\))/g;
const INLINE_PATTERN_SOURCE = INLINE_RE.source;

function parseBlocks(text: string): MessageBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: MessageBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) { index += 1; continue; }
    if (FENCE_RE.test(line)) {
      index += 1;
      const code: string[] = [];
      while (index < lines.length && !FENCE_RE.test(lines[index] ?? "")) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ kind: "code", text: code.join("\n").replace(/\s+$/, "") });
      continue;
    }
    const heading = HEADING_RE.exec(line);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2].trim() });
      index += 1;
      continue;
    }
    if (RULE_RE.test(line)) {
      blocks.push({ kind: "rule" });
      index += 1;
      continue;
    }
    if (QUOTE_RE.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && QUOTE_RE.test(lines[index] ?? "")) {
        quote.push((lines[index] ?? "").replace(QUOTE_RE, ""));
        index += 1;
      }
      blocks.push({ kind: "quote", text: quote.join("\n").trim() });
      continue;
    }
    if (UNORDERED_RE.test(line) || ORDERED_RE.test(line)) {
      const ordered = ORDERED_RE.test(line);
      const itemRe = ordered ? ORDERED_RE : UNORDERED_RE;
      const items: string[] = [];
      while (index < lines.length) {
        const candidate = lines[index] ?? "";
        const match = itemRe.exec(candidate);
        if (!match) break;
        items.push(match[1].trim());
        index += 1;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length) {
      const candidate = lines[index] ?? "";
      if (!candidate.trim() || FENCE_RE.test(candidate) || HEADING_RE.test(candidate) || RULE_RE.test(candidate) || QUOTE_RE.test(candidate) || UNORDERED_RE.test(candidate) || ORDERED_RE.test(candidate)) break;
      paragraph.push(candidate.trim());
      index += 1;
    }
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
  }
  return blocks;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;
  // Each recursive call owns its own RegExp instance so matching one bold or
  // italic span can never reset the outer scan's lastIndex into a loop.
  const inlineRe = new RegExp(INLINE_PATTERN_SOURCE, "g");
  while ((match = inlineRe.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(<Fragment key={`${keyPrefix}-t${tokenIndex++}`}>{text.slice(lastIndex, match.index)}</Fragment>);
    const token = match[0];
    const key = `${keyPrefix}-i${tokenIndex++}`;
    if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), key)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(<code key={key} className={styles.inlineCode}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("*")) {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>);
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (link) {
        const href = link[2];
        const external = /^https?:\/\//i.test(href);
        nodes.push(<a key={key} href={href} {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})}>{link[1]}</a>);
      } else {
        nodes.push(<Fragment key={key}>{token}</Fragment>);
      }
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(<Fragment key={`${keyPrefix}-end`}>{text.slice(lastIndex)}</Fragment>);
  return nodes;
}

export function RichMessageContent({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className={styles.richText}>
      {blocks.map((block, index) => {
        if (block.kind === "heading") {
          if (block.level <= 2) return <div key={index} className={styles.richHeading}>{renderInline(block.text, `h${index}`)}</div>;
          return <div key={index} className={styles.richSubheading}>{renderInline(block.text, `h${index}`)}</div>;
        }
        if (block.kind === "list") {
          const items = block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item, `li${index}-${itemIndex}`)}</li>);
          return block.ordered
            ? <ol key={index} className={styles.richList}>{items}</ol>
            : <ul key={index} className={styles.richList}>{items}</ul>;
        }
        if (block.kind === "quote") return <blockquote key={index} className={styles.richQuote}>{renderInline(block.text, `q${index}`)}</blockquote>;
        if (block.kind === "code") return <pre key={index} className={styles.richCode}>{block.text}</pre>;
        if (block.kind === "rule") return <div key={index} className={styles.richRule} aria-hidden="true" />;
        return <div key={index} className={styles.richParagraph}>{renderInline(block.text, `p${index}`)}</div>;
      })}
    </div>
  );
}

/**
 * Turn an assistant reply into a clean composer prompt. Structured optimizer
 * results use their prompt verbatim; generic replies strip display Markdown.
 */
export function importablePromptFromContent(content: string): string {
  const fenced = Array.from(content.matchAll(/```[^\n]*\n([\s\S]*?)```/g))
    .map((match) => (match[1] ?? "").trim())
    .filter(Boolean);
  if (fenced.length) return fenced.join("\n\n");
  return content
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s{0,3}[-*+]\s+/gm, "")
    .replace(/^\s{0,3}\d+[.)]\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*_]{3,}\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
