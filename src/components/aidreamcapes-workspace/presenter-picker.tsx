"use client";

import { useMemo, useState } from "react";
import { Search, UserRound, X } from "lucide-react";
import type { ActorAsset } from "@/lib/aidreamcapes-workspace/types";
import styles from "./presenter-picker.module.css";

/**
 * Single-select presenter dialog used by the Home composer. Built-in and owned
 * presenters stay in separate groups so a customer always knows which cast is
 * shared and which rows are their own.
 */
export function PresenterPicker({ open, actors = [], selectedId, onClose, onSelect }: {
  open: boolean;
  actors?: ActorAsset[];
  selectedId?: string;
  onClose: () => void;
  onSelect: (actor: ActorAsset) => void;
}) {
  const [query, setQuery] = useState("");
  // Tabs keep the built-in cast and the customer's own presenters apart.
  const [tab, setTab] = useState<"builtin" | "owned">("builtin");
  const builtin = useMemo(() => actors.filter((actor) => actor.source !== "owned"), [actors]);
  const owned = useMemo(() => actors.filter((actor) => actor.source === "owned"), [actors]);
  const filter = (list: ActorAsset[]) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((actor) => [actor.name, actor.genderLabel, actor.ageRange, actor.scene, actor.style]
      .filter(Boolean).join(" ").toLowerCase().includes(needle));
  };
  if (!open) return null;

  const group = (title: string, list: ActorAsset[], empty: string) => (
    <section className={styles.group} aria-label={title}>
      <header className={styles.groupHead}><h3>{title}</h3><span>{list.length}</span></header>
      {list.length ? <ul className={styles.grid}>{list.map((actor) => (
        <li key={actor.actorId}>
          <button
            type="button"
            className={`${styles.card} ${actor.actorId === selectedId ? styles.cardSelected : ""}`}
            aria-pressed={actor.actorId === selectedId}
            onClick={() => onSelect(actor)}
          >
            <span className={styles.portrait}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={actor.imageUrl} alt="" loading="lazy" decoding="async" />
            </span>
            <span className={styles.name}>{actor.name}</span>
            <span className={styles.meta}>{[actor.genderLabel ?? (actor.gender === "female" ? "Women" : "Men"), actor.ageRange].filter(Boolean).join(" · ")}</span>
          </button>
        </li>
      ))}</ul> : <p className={styles.empty}>{empty}</p>}
    </section>
  );

  return <div className={styles.overlay} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={styles.dialog} role="dialog" aria-modal="true" aria-label="Choose AI presenter">
      <header className={styles.head}>
        <div>
          <h2>Choose AI presenter</h2>
          <p>The presenter appears on camera and speaks your script.</p>
        </div>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close dialog"><X size={20} /></button>
      </header>
      <label className={styles.search}>
        <Search size={16} aria-hidden="true" />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search presenters" aria-label="Search presenters" />
      </label>
      <div className={styles.tabs} role="tablist" aria-label="Presenter source">
        {([["builtin", "Built-in presenters", builtin.length], ["owned", "My presenters", owned.length]] as const).map(([value, label, count]) => (
          <button aria-selected={tab === value} className={`${styles.tab} ${tab === value ? styles.tabActive : ""}`} key={value} onClick={() => setTab(value)} role="tab" type="button">{label}<span className={styles.count}>{count}</span></button>
        ))}
      </div>
      <div className={styles.body}>
        {tab === "builtin"
          ? group("Built-in presenters", filter(builtin), "No built-in presenter matches this search.")
          : group("My presenters", filter(owned), "You haven't created a presenter yet.")}
      </div>
      <footer className={styles.foot}>
        <span className={styles.hint}><UserRound size={14} aria-hidden="true" /> Previews are voice references; nothing is trained.</span>
        <button type="button" className={styles.done} onClick={onClose}>Done</button>
      </footer>
    </section>
  </div>;
}
