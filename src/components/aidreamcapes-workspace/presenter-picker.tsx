"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, UserRound, X } from "lucide-react";
import type { ActorAsset, ActorLook } from "@/lib/aidreamcapes-workspace/types";
import { actorDefaultLook, actorLooks, actorSearchText, resolveActorLook } from "@/lib/aidreamcapes-workspace/actor-looks";
import { ActorSceneDialog } from "./actor-scene-dialog";
import styles from "./presenter-picker.module.css";

/**
 * Single-select presenter dialog used by the Home composer. Built-in and owned
 * presenters stay in separate groups so a customer always knows which cast is
 * shared and which rows are their own.
 */
export function PresenterPicker({ open, actors = [], selectedId, selectedLookId, onClose, onSelect }: {
  open: boolean;
  actors?: ActorAsset[];
  selectedId?: string;
  selectedLookId?: string;
  onClose: () => void;
  onSelect: (actor: ActorAsset, look?: ActorLook) => void;
}) {
  const [query, setQuery] = useState("");
  const [previewActorId, setPreviewActorId] = useState<string | null>(null);
  // Tabs keep the built-in cast and the customer's own presenters apart.
  const [tab, setTab] = useState<"builtin" | "owned">("builtin");
  const builtin = useMemo(() => actors.filter((actor) => actor.source !== "owned"), [actors]);
  const owned = useMemo(() => actors.filter((actor) => actor.source === "owned"), [actors]);
  const filter = (list: ActorAsset[]) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((actor) => actorSearchText(actor).includes(needle));
  };
  const previewActor = previewActorId ? actors.find((actor) => actor.actorId === previewActorId) : undefined;
  const chooseActor = (actor: ActorAsset) => {
    if (actorLooks(actor).length > 1) { setPreviewActorId(actor.actorId); return; }
    onSelect(actor, actorDefaultLook(actor));
  };

  // The picker is a fixed overlay inside the composer DOM. Lock the underlying
  // page while it is open so wheel/touch scrolling in the actor grid never
  // scrolls Recent videos or the rest of the workspace behind the dialog.
  useEffect(() => {
    if (!open) return;
    const body = document.body;
    const html = document.documentElement;
    const previousBodyOverflow = body.style.overflow;
    const previousBodyPaddingRight = body.style.paddingRight;
    const previousBodyOverscroll = body.style.overscrollBehavior;
    const previousHtmlOverscroll = html.style.overscrollBehavior;
    const startScrollY = window.scrollY;
    const startScrollX = window.scrollX;
    const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    html.style.overscrollBehavior = "none";
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
    const preventBackgroundScroll = (event: WheelEvent | TouchEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-presenter-scroll]")) return;
      event.preventDefault();
    };
    window.addEventListener("wheel", preventBackgroundScroll, { passive: false });
    window.addEventListener("touchmove", preventBackgroundScroll, { passive: false });
    return () => {
      window.removeEventListener("wheel", preventBackgroundScroll);
      window.removeEventListener("touchmove", preventBackgroundScroll);
      body.style.overflow = previousBodyOverflow;
      body.style.paddingRight = previousBodyPaddingRight;
      body.style.overscrollBehavior = previousBodyOverscroll;
      html.style.overscrollBehavior = previousHtmlOverscroll;
      if (Math.abs(window.scrollY - startScrollY) > 1 || Math.abs(window.scrollX - startScrollX) > 1) {
        window.scrollTo({ top: startScrollY, left: startScrollX, behavior: "auto" });
      }
    };
  }, [open]);

  if (!open) return null;

  const group = (title: string, list: ActorAsset[], empty: string) => (
    <section className={styles.group} aria-label={title}>
      <header className={styles.groupHead}><h3>{title}</h3><span>{list.length}</span></header>
      {list.length ? <ul className={styles.grid}>{list.map((actor) => {
        const looks = actorLooks(actor);
        const defaultLook = resolveActorLook(actor, actor.actorId === selectedId ? selectedLookId : undefined) ?? actorDefaultLook(actor);
        const image = defaultLook?.portraitFallbackUrl ?? defaultLook?.imageUrl ?? actor.portraitFallbackUrl ?? actor.imageUrl;
        return (
          <li key={actor.actorId}>
            <button
              type="button"
              className={`${styles.card} ${actor.actorId === selectedId ? styles.cardSelected : ""}`}
              aria-pressed={actor.actorId === selectedId}
              onClick={() => chooseActor(actor)}
            >
              <span className={styles.portrait}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="" loading="lazy" decoding="async" />
                <span className={styles.sceneCount}>{looks.length} {looks.length === 1 ? "scene" : "scenes"}</span>
              </span>
              <span className={styles.name}>{actor.name}</span>
              <span className={styles.meta}>{[actor.genderLabel ?? (actor.gender === "female" ? "Women" : "Men"), actor.ageRange].filter(Boolean).join(" · ")}</span>
            </button>
          </li>
        );
      })}</ul> : <p className={styles.empty}>{empty}</p>}
    </section>
  );

  return <>
    <div className={styles.overlay} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={styles.dialog} role="dialog" aria-modal="true" aria-label="Choose AI actor">
        <header className={styles.head}>
          <div>
            <h2>Choose AI actor</h2>
            <p>The actor appears on camera and speaks your script.</p>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close dialog"><X size={20} /></button>
        </header>
        <label className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search actors" aria-label="Search actors" />
        </label>
        <div className={styles.tabs} role="tablist" aria-label="Presenter source">
          {([["builtin", "Built-in actors", builtin.length], ["owned", "My actors", owned.length]] as const).map(([value, label, count]) => (
            <button aria-selected={tab === value} className={`${styles.tab} ${tab === value ? styles.tabActive : ""}`} key={value} onClick={() => setTab(value)} role="tab" type="button">{label}<span className={styles.count}>{count}</span></button>
          ))}
        </div>
        <div className={styles.body} data-presenter-scroll>
          {tab === "builtin"
            ? group("Built-in actors", filter(builtin), "No built-in actor matches this search.")
            : group("My actors", filter(owned), "You haven't created an actor yet.")}
        </div>
        <footer className={styles.foot}>
          <span className={styles.hint}><UserRound size={14} aria-hidden="true" /> Previews are voice references; nothing is trained.</span>
          <button type="button" className={styles.done} onClick={onClose}>Done</button>
        </footer>
      </section>
    </div>
    <ActorSceneDialog
      actor={previewActor}
      open={Boolean(previewActor)}
      onClose={() => setPreviewActorId(null)}
      onUse={(actor, look) => { setPreviewActorId(null); onSelect(actor, look); }}
    />
  </>;
}
