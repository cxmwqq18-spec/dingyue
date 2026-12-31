"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { ImageIcon, Music, UserRound, Video } from "lucide-react";
import { mentionDisplayLabel } from "@/lib/mention-label";
import styles from "./mention-prompt.module.css";

export type MentionKind = "image" | "video" | "audio" | "actor";
export type MentionReference = {
  index: number;
  label: string;
  url: string;
  fallbackUrl?: string;
  kind?: MentionKind;
  status?: "uploading";
  /** 1-based position in the unified @img sequence shared by actor portraits and uploaded images. */
  tokenIndex?: number;
  /** Stable identity used to remap prompt tokens when references are added, removed or reordered. */
  key?: string;
};

type MentionPromptProps = {
  /** Serialized prompt. Chips round-trip as `@img1`, `@img2`, … so drafts and the API keep a plain string. */
  value: string;
  onChange: (next: string) => void;
  /** Images that can be referenced. Only references already attached to this draft are listed. */
  references: MentionReference[];
  placeholder: string;
  ariaLabel: string;
  maxLength: number;
  disabled?: boolean;
  tall?: boolean;
  onPasteFiles?: (event: ClipboardEvent<HTMLDivElement>) => void;
  onRequestUpload?: () => void;
  /** Text-to-Video has no reference slot, so the @ menu must stay closed. */
  mentionEnabled?: boolean;
  /** Identifies which saved draft/tab this editor is showing. Changing scope
   * swaps to another draft's prompt, so its tokens must not be reconciled
   * against the previous draft's reference list. */
  scopeKey?: string;
};

const TOKEN_PATTERN = /@(img|vid|aud|act)(\d{1,3})/g;
const LEGACY_ACTOR_PATTERN = /@act\d{1,3}\b/;

type MentionToken = "img" | "vid" | "aud";
type ChipMeta = { token: MentionToken; index: number; kind: MentionKind };

function tokenFromKind(kind: MentionKind | undefined): MentionToken {
  return kind === "video" ? "vid" : kind === "audio" ? "aud" : "img";
}

function referenceTokenIndex(reference: MentionReference): number {
  const kind = reference.kind ?? "image";
  return kind === "video" || kind === "audio" ? reference.index : (reference.tokenIndex ?? reference.index);
}

function referenceToken(reference: MentionReference): string {
  return `@${tokenFromKind(reference.kind)}${referenceTokenIndex(reference)}`;
}

function referenceTokenKey(reference: MentionReference): string {
  return `${tokenFromKind(reference.kind)}:${referenceTokenIndex(reference)}`;
}

function referenceIdentity(reference: MentionReference): string {
  return `${reference.kind ?? "image"}:${reference.key ?? reference.url ?? reference.label}`;
}

function chipMeta(node: Node): ChipMeta | null {
  if (!(node instanceof HTMLElement)) return null;
  const raw = node.dataset.mentionIndex;
  if (!raw) return null;
  const index = Number(raw);
  if (!Number.isFinite(index) || index <= 0) return null;
  const kind = (node.dataset.mentionKind as MentionKind) || "image";
  const rawToken = node.dataset.mentionToken;
  const token: MentionToken = rawToken === "vid" || rawToken === "aud" || rawToken === "img" ? rawToken : tokenFromKind(kind);
  return { token, index, kind };
}

function cleanupMentionWhitespace(value: string): string {
  return value.replace(/ {2,}/g, " ").replace(/(^|\n) +/g, "$1").replace(/[ \t]+$/g, "");
}

const IMPORTED_IMAGE_REF_PATTERN = /(@?)(?:\b(?:reference\s+image|image|photo|picture)\s*#?\s*|(?:参考图|图片|图)\s*)(\d{1,2})(?!\d)/gi;

/** Public detail/template prompts describe references as "Image 1" / "参考图1".
 * When such a prompt is pasted or loaded into the composer, bind those phrases
 * to the unified global @imgN sequence using the current draft's references. */
export function normalizeImportedImageReferences(value: string, references: MentionReference[]): string {
  if (!value) return value;
  const validImageTokens = new Set<number>();
  for (const reference of references) {
    const kind = reference.kind ?? "image";
    if (kind === "image" || kind === "actor") validImageTokens.add(referenceTokenIndex(reference));
  }
  if (!validImageTokens.size) return value;
  let changed = false;
  const replaced = value.replace(IMPORTED_IMAGE_REF_PATTERN, (match, _at: string, rawIndex: string) => {
    const index = Number(rawIndex);
    if (!validImageTokens.has(index)) return match;
    changed = true;
    return `@img${index}`;
  });
  return changed ? replaced : value;
}

/** Read the editor back as plain text: all image-like chips become global `@imgN` tokens. */
export function serializeMentionPrompt(root: HTMLElement): string {
  let out = "";
  root.childNodes.forEach((node) => {
    const meta = chipMeta(node);
    if (meta) { out += `@${meta.token}${meta.index}`; return; }
    if (node.nodeName === "BR") { out += "\n"; return; }
    out += node.textContent ?? "";
  });
  return out;
}

/** Clipboard text for a selected part of the editor: chips serialize as the
 * canonical `@imgN` tokens used by drafts, the API and the upstream prompt, not
 * their human-readable display labels. Labels remain accepted when pasting so
 * older copied prompts still map back to tokens. */
export function serializeMentionFragment(root: Node): string {
  let out = "";
  root.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) { out += node.textContent ?? ""; return; }
    if (node.nodeName === "BR") { out += "\n"; return; }
    if (node instanceof HTMLElement) {
      const meta = chipMeta(node);
      if (meta) { out += `@${meta.token}${meta.index}`; return; }
      if (node.dataset.mentionIndex) { out += node.textContent ?? ""; return; }
      if (node.nodeName === "DIV" || node.nodeName === "P") {
        if (out && !out.endsWith("\n")) out += "\n";
        out += serializeMentionFragment(node);
        return;
      }
    }
    out += serializeMentionFragment(node);
  });
  return out;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Pasted text may come from our own copy handler as `@Entry 54 ref v2-0`;
 * map known visible labels back to canonical tokens so paste restores chips. */
function normalizePastedMentions(text: string, references: MentionReference[]): string {
  let out = text;
  const sorted = references
    .filter((reference) => Boolean(reference.label))
    .slice()
    .sort((left, right) => right.label.length - left.label.length);
  for (const reference of sorted) {
    const alias = `@${reference.label}`;
    if (!out.includes(alias)) continue;
    const token = referenceToken(reference);
    out = out.replace(new RegExp(`${escapeRegExp(alias)}(?![\\w-])`, "g"), token);
  }
  return out;
}

function createPersonFallbackIcon(className: string): HTMLElement {
  const wrapper = document.createElement("span");
  wrapper.className = className;
  wrapper.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "13");
  svg.setAttribute("height", "13");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const head = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  head.setAttribute("cx", "12");
  head.setAttribute("cy", "7");
  head.setAttribute("r", "4");
  const body = document.createElementNS("http://www.w3.org/2000/svg", "path");
  body.setAttribute("d", "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2");
  svg.append(head, body);
  wrapper.append(svg);
  return wrapper;
}

function createChip(reference: MentionReference): HTMLElement {
  const chip = document.createElement("span");
  chip.className = styles.chip;
  chip.contentEditable = "false";
  chip.dataset.mentionToken = tokenFromKind(reference.kind);
  chip.dataset.mentionIndex = String(referenceTokenIndex(reference));
  chip.dataset.mentionKind = reference.kind ?? "image";
  chip.setAttribute("translate", "no");
  const sources = [reference.url, reference.fallbackUrl].filter((url): url is string => Boolean(url));
  if (sources.length) {
    const image = document.createElement("img");
    image.alt = "";
    let attempt = 0;
    image.src = sources[0];
    image.addEventListener("error", () => {
      attempt += 1;
      if (attempt < sources.length) {
        image.src = sources[attempt];
      } else if (reference.kind === "actor") {
        image.replaceWith(createPersonFallbackIcon(styles.chipFallbackIcon));
      } else {
        image.remove();
      }
    });
    chip.append(image);
  } else if (reference.kind === "actor") {
    chip.append(createPersonFallbackIcon(styles.chipFallbackIcon));
  }
  const label = document.createElement("span");
  const fallbackLabel = `${tokenFromKind(reference.kind)}${referenceTokenIndex(reference)}`;
  const display = mentionDisplayLabel(referenceToken(reference), reference.label, fallbackLabel);
  chip.title = display.title;
  label.textContent = display.text;
  chip.append(label);
  return chip;
}

function ReferenceOptionThumb({ reference }: { reference: MentionReference }) {
  const [attempt, setAttempt] = useState(0);
  const sources = [reference.url, reference.fallbackUrl].filter((url): url is string => Boolean(url));
  if (reference.kind === "audio") {
    return <span className={styles.optionIcon}><Music size={14} aria-hidden="true" /></span>;
  }
  if (reference.kind === "video") {
    return <span className={styles.optionIcon}><Video size={14} aria-hidden="true" /></span>;
  }
  if (reference.kind === "actor" && attempt >= sources.length) {
    return <span className={styles.optionIcon}><UserRound size={14} aria-hidden="true" /></span>;
  }
  if (!sources.length) {
    return <span className={styles.optionIcon}><ImageIcon size={14} aria-hidden="true" /></span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={sources[Math.min(attempt, sources.length - 1)]}
      alt=""
      width={24}
      height={24}
      onError={() => setAttempt((value) => value + 1)}
    />
  );
}

/**
 * Remove mention tokens that point at a detached reference and normalize legacy
 * `@actN` tokens to the unified `@imgN` sequence. Image-like references
 * (actor portraits and uploaded photos) share one global token index.
 */
export function pruneMissingMentions(value: string, references: MentionReference[]): string {
  const imageIndexes = new Set<number>();
  const videoIndexes = new Set<number>();
  const audioIndexes = new Set<number>();
  const actorByKindIndex = new Map<number, MentionReference>();
  const imageByKindIndex = new Map<number, MentionReference>();
  for (const reference of references) {
    const kind = reference.kind ?? "image";
    if (kind === "video") videoIndexes.add(reference.index);
    else if (kind === "audio") audioIndexes.add(reference.index);
    else {
      imageIndexes.add(referenceTokenIndex(reference));
      if (kind === "actor") actorByKindIndex.set(reference.index, reference);
      else imageByKindIndex.set(reference.index, reference);
    }
  }
  const legacyActorTokens = LEGACY_ACTOR_PATTERN.test(value);
  const pruned = value.replace(TOKEN_PATTERN, (match, token: string, rawIndex: string) => {
    const index = Number(rawIndex);
    if (token === "act") {
      const actor = actorByKindIndex.get(index);
      return actor ? `@img${referenceTokenIndex(actor)}` : "";
    }
    if (token === "img") {
      if (legacyActorTokens) {
        const image = imageByKindIndex.get(index);
        return image ? `@img${referenceTokenIndex(image)}` : "";
      }
      return imageIndexes.has(index) ? match : "";
    }
    if (token === "vid") return videoIndexes.has(index) ? match : "";
    if (token === "aud") return audioIndexes.has(index) ? match : "";
    return match;
  });
  if (pruned === value) return value;
  return cleanupMentionWhitespace(pruned);
}

/**
 * Convert legacy `@actN` / `@imgN` tokens to the unified order, but keep
 * unmatched tokens as plain text instead of deleting them. Used for pasted or
 * externally loaded prompts that may arrive before their references are attached.
 */
export function normalizeLegacyMentionTokens(value: string, references: MentionReference[]): string {
  if (!LEGACY_ACTOR_PATTERN.test(value)) return value;
  const actorByKindIndex = new Map<number, MentionReference>();
  const imageByKindIndex = new Map<number, MentionReference>();
  for (const reference of references) {
    const kind = reference.kind ?? "image";
    if (kind === "actor") actorByKindIndex.set(reference.index, reference);
    else if (kind === "image") imageByKindIndex.set(reference.index, reference);
  }
  return value.replace(TOKEN_PATTERN, (match, token: string, rawIndex: string) => {
    const index = Number(rawIndex);
    if (token === "act") {
      const actor = actorByKindIndex.get(index);
      return actor ? `@img${referenceTokenIndex(actor)}` : match;
    }
    if (token === "img") {
      const image = imageByKindIndex.get(index);
      return image ? `@img${referenceTokenIndex(image)}` : match;
    }
    return match;
  });
}

/**
 * Keep prompt tokens bound to the same reference when the reference list
 * changes (actor added/removed, photo removed/reordered). Tokens for removed
 * references are dropped; surviving references get their new global index.
 */
export function reconcileMentionReferences(value: string, previousReferences: MentionReference[], nextReferences: MentionReference[]): string {
  if (!value || previousReferences === nextReferences) return value;
  const oldByToken = new Map<string, string>();
  const oldActorByIndex = new Map<number, string>();
  const oldImageByIndex = new Map<number, string>();
  for (const reference of previousReferences) {
    const identity = referenceIdentity(reference);
    oldByToken.set(referenceTokenKey(reference), identity);
    const kind = reference.kind ?? "image";
    if (kind === "actor") oldActorByIndex.set(reference.index, identity);
    else if (kind === "image") oldImageByIndex.set(reference.index, identity);
  }
  const nextKeyByIdentity = new Map<string, string>();
  for (const reference of nextReferences) nextKeyByIdentity.set(referenceIdentity(reference), referenceTokenKey(reference));
  // A single presenter can be replaced directly without clearing the slot first:
  // keep the actor chip bound to the new actor when the actor count is unchanged.
  const oldActors = previousReferences.filter((reference) => (reference.kind ?? "image") === "actor").sort((left, right) => left.index - right.index);
  const nextActors = nextReferences.filter((reference) => (reference.kind ?? "image") === "actor").sort((left, right) => left.index - right.index);
  if (oldActors.length > 0 && oldActors.length === nextActors.length) {
    oldActors.forEach((oldActor, position) => {
      const identity = referenceIdentity(oldActor);
      if (!nextKeyByIdentity.has(identity)) nextKeyByIdentity.set(identity, referenceTokenKey(nextActors[position]));
    });
  }
  // A reference mentioned while its upload was still in flight keeps its slot
  // when the upload completes and its temporary localUrl is replaced.
  for (const oldReference of previousReferences) {
    if (oldReference.status !== "uploading") continue;
    const identity = referenceIdentity(oldReference);
    if (nextKeyByIdentity.has(identity)) continue;
    const oldKind = oldReference.kind ?? "image";
    const oldToken = tokenFromKind(oldKind);
    const nextSameSlot = nextReferences.find((candidate) => (candidate.kind ?? "image") === oldKind
      && tokenFromKind(candidate.kind) === oldToken
      && referenceTokenIndex(candidate) === referenceTokenIndex(oldReference));
    if (nextSameSlot) nextKeyByIdentity.set(identity, referenceTokenKey(nextSameSlot));
  }
  const legacyActorTokens = LEGACY_ACTOR_PATTERN.test(value);
  let changed = false;
  const replaced = value.replace(TOKEN_PATTERN, (match, token: string, rawIndex: string) => {
    const index = Number(rawIndex);
    let identity: string | undefined;
    if (token === "act") identity = oldActorByIndex.get(index);
    else if (token === "img") identity = legacyActorTokens ? oldImageByIndex.get(index) : oldByToken.get(`img:${index}`);
    else identity = oldByToken.get(`${token}:${index}`);
    if (!identity) return match;
    const nextKey = nextKeyByIdentity.get(identity);
    if (!nextKey) { changed = true; return ""; }
    const [nextToken, nextIndex] = nextKey.split(":");
    const nextMatch = `@${nextToken}${nextIndex}`;
    if (nextMatch !== match) changed = true;
    return nextMatch;
  });
  return changed ? cleanupMentionWhitespace(replaced) : value;
}

/**
 * Rebuild the editor DOM from a serialized value: `@imgN` becomes a chip when
 * that reference is still attached, and stays plain text when it is not.
 */
function buildNodes(value: string, references: MentionReference[]): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const byTokenKey = new Map(references.map((reference) => [referenceTokenKey(reference), reference]));
  const actorByKindIndex = new Map<number, MentionReference>();
  const imageByKindIndex = new Map<number, MentionReference>();
  for (const reference of references) {
    const kind = reference.kind ?? "image";
    if (kind === "actor") actorByKindIndex.set(reference.index, reference);
    else if (kind === "image") imageByKindIndex.set(reference.index, reference);
  }
  const legacyActorTokens = LEGACY_ACTOR_PATTERN.test(value);
  let cursor = 0;
  value.replace(TOKEN_PATTERN, (match, token: string, rawIndex: string, offset: number) => {
    if (offset > cursor) fragment.append(document.createTextNode(value.slice(cursor, offset)));
    const index = Number(rawIndex);
    let reference: MentionReference | undefined;
    if (token === "act") reference = actorByKindIndex.get(index);
    else if (token === "img") reference = legacyActorTokens ? imageByKindIndex.get(index) : byTokenKey.get(`img:${index}`);
    else reference = byTokenKey.get(`${token}:${index}`);
    fragment.append(reference ? createChip(reference) : document.createTextNode(match));
    cursor = offset + match.length;
    return match;
  });
  if (cursor < value.length) fragment.append(document.createTextNode(value.slice(cursor)));
  return fragment;
}

function caretRect(): DOMRect | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0).cloneRange();
  range.collapse(true);
  return range.getClientRects()[0] ?? null;
}

function placeCaretAtEnd(root: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Text from the start of the editor up to the current caret, across nodes/chips. */
function textBeforeCaret(root: HTMLElement): string | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(root);
  try {
    before.setEnd(range.startContainer, range.startOffset);
  } catch {
    return null;
  }
  return before.toString();
}

/** Text between the last `@` and the caret, if any. */
function mentionQueryAtCaret(root: HTMLElement): string | null {
  const before = textBeforeCaret(root);
  if (before === null) return null;
  const match = before.match(/@([^\s@]{0,24})$/);
  return match ? match[1] : null;
}

function mentionMenuAnchor(rect: Pick<DOMRect, "left" | "bottom">): { left: number; top: number } {
  const width = Math.min(window.innerWidth <= 760 ? 320 : 288, window.innerWidth - 16);
  return {
    left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
    top: Math.min(rect.bottom + 8, window.innerHeight - 72)
  };
}

export function MentionPrompt({ value, onChange, references, placeholder, ariaLabel, maxLength, disabled = false, tall = false, onPasteFiles, onRequestUpload, mentionEnabled = true, scopeKey }: MentionPromptProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const composingRef = useRef(false);
  const [query, setQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [anchor, setAnchor] = useState<{ left: number; top: number } | null>(null);
  const previousReferencesRef = useRef<MentionReference[] | null>(null);
  const previousScopeRef = useRef<string | undefined>(scopeKey);
  const referenceKey = useMemo(() => references.map((reference) => `${referenceTokenKey(reference)}:${reference.key ?? reference.url}`).join("|"), [references]);

  const filtered = useMemo(() => {
    if (query === null) return [];
    const needle = query.toLowerCase();
    return references.filter((reference) => !needle || reference.label.toLowerCase().includes(needle) || `${tokenFromKind(reference.kind)}${referenceTokenIndex(reference)}`.includes(needle));
  }, [query, references]);

  const emit = useCallback((next: string) => {
    const clipped = next.slice(0, maxLength);
    onChange(clipped);
    return clipped;
  }, [maxLength, onChange]);

  const syncFromDom = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    emit(serializeMentionPrompt(editor));
  }, [emit]);

  const closeMenu = useCallback(() => { setQuery(null); setAnchor(null); }, []);

  const openMenuForCaret = useCallback(() => {
    if (!mentionEnabled) return;
    const editor = editorRef.current;
    if (!editor) return;
    const nextQuery = mentionQueryAtCaret(editor);
    if (nextQuery === null) { closeMenu(); return; }
    // With no references we still show the menu once, so the empty state can
    // explain that photos have to be added before they can be referenced.
    // Keep the panel inside the viewport and inside the composer: clamping
    // prevents the panel from being pushed off-screen on narrow layouts.
    setQuery(nextQuery);
    setActiveIndex(0);
    const rect = caretRect() ?? editor.getBoundingClientRect();
    setAnchor(mentionMenuAnchor(rect));
    // Chrome can report the previous line box for a click below the last line
    // (the caret is re-seated by the input); re-measure once it has settled.
    window.requestAnimationFrame(() => {
      if (!editorRef.current) return;
      const settled = caretRect() ?? editor.getBoundingClientRect();
      setAnchor(mentionMenuAnchor(settled));
    });
  }, [closeMenu, mentionEnabled]);

  const repositionMenu = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const rect = caretRect() ?? editor.getBoundingClientRect();
    setAnchor(mentionMenuAnchor(rect));
  }, []);

  /** Insert a chip for `reference`, replacing the `@query` text that triggered the menu. */
  const insertReference = useCallback((reference: MentionReference) => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      const at = text.lastIndexOf("@", range.startOffset - 1);
      if (at >= 0) {
        const removal = document.createRange();
        removal.setStart(node, at);
        removal.setEnd(node, range.startOffset);
        removal.deleteContents();
        selection.removeAllRanges();
        selection.addRange(removal);
      }
    }
    const chip = createChip(reference);
    const space = document.createTextNode(" ");
    const target = selection.getRangeAt(0);
    target.deleteContents();
    target.insertNode(space);
    target.insertNode(chip);
    // Put the caret inside the trailing space text node: an element-boundary
    // caret makes the next keystroke jump lines and leaves the chip selected.
    const after = document.createRange();
    after.setStart(space, 1);
    after.collapse(true);
    selection.removeAllRanges();
    selection.addRange(after);
    editor.focus();
    closeMenu();
    syncFromDom();
  }, [closeMenu, syncFromDom]);

  // Keep the DOM and token indexes in sync with reference changes, legacy @actN
  // prompts and externally changed values (draft restore, optimize, login handoff).
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const previousReferences = previousReferencesRef.current;
    previousReferencesRef.current = references;
    const previousScope = previousScopeRef.current;
    previousScopeRef.current = scopeKey;
    const scopeChanged = previousScope !== scopeKey;
    const referencesChanged = previousReferences === null || previousReferences !== references;
    let nextValue = value;
    if (previousReferences && previousReferences !== references && !scopeChanged) {
      nextValue = reconcileMentionReferences(nextValue, previousReferences, references);
    }
    nextValue = normalizeLegacyMentionTokens(nextValue, references);
    if (referencesChanged) {
      nextValue = normalizeImportedImageReferences(nextValue, references);
    }
    if (nextValue !== value) { emit(nextValue); return; }
    const domValue = serializeMentionPrompt(editor);
    const dangling = [...editor.querySelectorAll<HTMLElement>(`.${styles.chip}`)]
      .some((chip) => {
        const meta = chipMeta(chip);
        return !meta || !references.some((reference) => referenceTokenKey(reference) === `${meta.token}:${meta.index}`);
      });
    if (domValue === nextValue && !dangling && !referencesChanged) return;
    const active = document.activeElement === editor;
    editor.replaceChildren(buildNodes(nextValue, references));
    if (active) placeCaretAtEnd(editor);
  }, [value, references, referenceKey, emit, scopeKey]);

  useEffect(() => {
    if (!anchor) return;
    const onResize = () => closeMenu();
    const onScroll = () => {
      const editor = editorRef.current;
      // Keep the menu attached to the caret when the page or editor scrolls
      // (including the browser scrolling a just-typed caret into view) instead
      // of dismissing it while the user is still typing.
      window.requestAnimationFrame(() => {
        if (editorRef.current && document.activeElement === editorRef.current) repositionMenu();
      });
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", onResize); };
  }, [anchor, closeMenu, repositionMenu]);

  const handleInput = useCallback(() => {
    if (composingRef.current) return;
    const editor = editorRef.current;
    if (!editor) return;
    syncFromDom();
    openMenuForCaret();
    // Some input paths (IME / insertText / fast typing) move the selection
    // just after dispatching `input`; re-check once the caret has settled so
    // typing "@" reliably opens the reference menu.
    window.requestAnimationFrame(() => {
      if (editorRef.current === editor && document.activeElement === editor) openMenuForCaret();
    });
  }, [openMenuForCaret, syncFromDom]);

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (query !== null && filtered.length) {
      if (event.key === "ArrowDown") { event.preventDefault(); setActiveIndex((index) => (index + 1) % filtered.length); return; }
      if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((index) => (index - 1 + filtered.length) % filtered.length); return; }
      if (event.key === "Enter") { event.preventDefault(); insertReference(filtered[Math.min(activeIndex, filtered.length - 1)]); return; }
      if (event.key === "Escape") { event.preventDefault(); closeMenu(); return; }
    }
    if (event.key === "Escape" && query !== null) { closeMenu(); return; }
    if (event.key === "Enter") {
      // Keep line breaks as plain text (<br> or \n both serialize to "\n").
      event.preventDefault();
      const inserted = document.execCommand("insertLineBreak");
      if (!inserted) document.execCommand("insertText", false, "\n");
      syncFromDom();
    }
  }, [activeIndex, closeMenu, filtered, insertReference, query, syncFromDom]);

  const selectedMentionText = useCallback((): string | null => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection?.rangeCount || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    const common = range.commonAncestorContainer;
    if (common !== editor && !editor.contains(common)) return null;
    return serializeMentionFragment(range.cloneContents());
  }, []);

  const handleCopy = useCallback((event: ClipboardEvent<HTMLDivElement>) => {
    const text = selectedMentionText();
    if (text === null) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", text);
  }, [selectedMentionText]);

  const handleCut = useCallback((event: ClipboardEvent<HTMLDivElement>) => {
    const text = selectedMentionText();
    if (text === null) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", text);
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    syncFromDom();
  }, [selectedMentionText, syncFromDom]);

  const handlePaste = useCallback((event: ClipboardEvent<HTMLDivElement>) => {
    onPasteFiles?.(event);
    if (event.defaultPrevented) return;
    event.preventDefault();
    const raw = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    if (!raw) return;
    const text = normalizeImportedImageReferences(normalizeLegacyMentionTokens(normalizePastedMentions(raw, references), references), references);
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const fragment = buildNodes(text, references);
    const last = fragment.lastChild;
    range.insertNode(fragment);
    if (last) {
      const after = document.createRange();
      after.setStartAfter(last);
      after.collapse(true);
      selection.removeAllRanges();
      selection.addRange(after);
    }
    syncFromDom();
    window.requestAnimationFrame(() => {
      if (editorRef.current && document.activeElement === editorRef.current) openMenuForCaret();
    });
  }, [onPasteFiles, openMenuForCaret, references, syncFromDom]);

  const isEmpty = value.length === 0;

  return (
    <div className={styles.wrapper}>
      {/* A real text node (not a CSS ::before) so browser translation can
          translate the hint. It is always mounted and only toggled with a
          class: Google Translate may wrap its text, and unmounting a wrapper
          it owns is what makes React throw removeChild. */}
      <span className={`${styles.placeholder} ${tall ? styles.placeholderTall : ""} ${isEmpty && !disabled ? "" : styles.placeholderHidden}`} aria-hidden="true">{placeholder}</span>
      <div
        ref={editorRef}
        className={`${styles.editor} ${tall ? styles.editorTall : ""} ${disabled ? styles.editorDisabled : ""}`}
        contentEditable={!disabled}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        aria-disabled={disabled}
        data-empty={isEmpty ? "true" : "false"}
        spellCheck
        translate="no"
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onKeyUp={(event) => {
          if (event.key === "Escape") return;
          if (event.key === "@" || event.key === "2" || event.key === "Process") {
            window.requestAnimationFrame(() => {
              if (editorRef.current && document.activeElement === editorRef.current) openMenuForCaret();
            });
          }
        }}
        onCopy={handleCopy}
        onCut={handleCut}
        onPaste={handlePaste}
        onCompositionStart={() => { composingRef.current = true; }}
        onCompositionEnd={() => { composingRef.current = false; handleInput(); }}
        onBlur={() => { closeMenu(); }}
      />
      {query !== null && (
        <div className={styles.menu} style={anchor ? { left: anchor.left, top: anchor.top } : undefined} role="listbox" aria-label="Reference an image">
          {filtered.length ? filtered.map((reference, index) => {
            const used = value.split(referenceToken(reference)).length - 1;
            const fallbackToken = `${tokenFromKind(reference.kind)}${referenceTokenIndex(reference)}`;
            const display = mentionDisplayLabel(referenceToken(reference), reference.label, fallbackToken);
            return (
              <button key={`${reference.kind ?? "image"}:${reference.index}:${referenceTokenIndex(reference)}`} type="button" role="option" aria-selected={index === activeIndex} className={`${styles.option} ${index === activeIndex ? styles.optionActive : ""}`} onMouseDown={(event) => { event.preventDefault(); insertReference(reference); }} title={display.title}>
                <ReferenceOptionThumb reference={reference} />
                <span className={styles.optionCopy}><span>{display.text}</span><small>{reference.status === "uploading" ? "Uploading…" : reference.kind === "video" ? "Video reference" : reference.kind === "audio" ? "Audio reference" : reference.kind === "actor" ? "Actor on camera" : `Referenced ${used} ${used === 1 ? "time" : "times"}`}</small></span>
              </button>
            );
          }) : <div className={styles.menuEmpty}>
            <span>No media to reference yet. Video and audio appear after their upload finishes.</span>
            {onRequestUpload && <button type="button" onMouseDown={(event) => { event.preventDefault(); closeMenu(); onRequestUpload(); }}>Add media</button>}
          </div>}
        </div>
      )}
    </div>
  );
}
