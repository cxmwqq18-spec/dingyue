"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Trash2, UserRound, Video } from "lucide-react";
import type { ActorAsset } from "@/lib/aidreamcapes-workspace/types";
import styles from "./presenters-library.module.css";

/**
 * Actor library: the built-in cast on the left, the customer's own actors on
 * the right. Assets only lists the customer's own uploads, so this page is the
 * single home for every actor.
 */
export function PresentersLibrary({ actors = [], customerId, busy = false, onDelete, onLogin, onUse, onCreate }: {
  actors?: ActorAsset[];
  customerId?: string;
  busy?: boolean;
  onDelete: (actor: ActorAsset) => void;
  onLogin?: () => void;
  onUse?: (actor: ActorAsset) => void;
  onCreate?: () => void;
}) {
  const [query, setQuery] = useState("");
  // Tabs instead of a side-by-side layout: the owner asked for one list at a
  // time so the built-in cast keeps the full width.
  const [tab, setTab] = useState<"builtin" | "owned">("builtin");
  const builtin = useMemo(() => actors.filter((actor) => actor.source !== "owned"), [actors]);
  const owned = useMemo(() => actors.filter((actor) => actor.source === "owned"), [actors]);
  const filter = (list: ActorAsset[]) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((actor) => [actor.name, actor.genderLabel, actor.ageRange, actor.scene, actor.style, actor.description]
      .filter(Boolean).join(" ").toLowerCase().includes(needle));
  };

  const card = (actor: ActorAsset, deletable: boolean) => (
    <li key={actor.actorId} className={styles.card}>
      <span className={styles.portrait}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={actor.portraitFallbackUrl ?? actor.imageUrl} alt={actor.name} width={96} height={120} loading="lazy" decoding="async" />
      </span>
      <span className={styles.body}>
        <strong className={styles.name}>{actor.name}</strong>
        <span className={styles.meta}>{[actor.genderLabel ?? (actor.gender === "female" ? "Women" : "Men"), actor.ageRange, actor.scene].filter(Boolean).join(" · ")}</span>
        <span className={styles.meta}>{actor.voice?.label || "Voice profile"}</span>
      </span>
      {deletable && (
        <button type="button" className={styles.delete} disabled={busy} onClick={() => onDelete(actor)} aria-label={`Delete ${actor.name}`}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className={styles.use}
        disabled={busy}
        onClick={() => onUse?.(actor)}
        aria-label={`Use ${actor.name} in a video`}
      >
        <Video size={14} aria-hidden="true" />
        <span>Use</span>
      </button>
    </li>
  );

  const activeList = filter(tab === "builtin" ? builtin : owned);
  const activeEmpty = tab === "builtin" ? "No built-in actor matches this search." : "You haven't created an actor yet.";
  const tabs = [
    { id: "builtin" as const, label: "Built-in actors", count: builtin.length },
    { id: "owned" as const, label: "My actors", count: owned.length }
  ];

  if (!customerId) {
    return <section className={styles.panel}>
      <header className={styles.head}>
        <div>
          <p className={styles.eyebrow}>AI Actors</p>
          <h1>AI Actors</h1>
          <p className={styles.intro}>Browse the built-in actors. Log in to keep your own actors here.</p>
        </div>
      </header>
      <a className={styles.login} href="#" onClick={(event) => { event.preventDefault(); onLogin?.(); }}>Log in to continue</a>
    </section>;
  }

  return <section className={styles.panel}>
    <header className={styles.head}>
      <div>
        <p className={styles.eyebrow}>AI Actors</p>
        <h1>AI Actors</h1>
        <p className={styles.intro}>Built-in actors are ready to use. Your own actors stay private to your account.</p>
      </div>
      <label className={styles.search}>
        <Search size={16} aria-hidden="true" />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search actors" aria-label="Search actors" />
      </label>
    </header>
    <div className={styles.tabs} role="tablist" aria-label="Actor source">
      {tabs.map((entry) => <button
        aria-controls="presenter-grid"
        aria-selected={tab === entry.id}
        className={`${styles.tab} ${tab === entry.id ? styles.tabActive : ""}`}
        id={`presenter-tab-${entry.id}`}
        key={entry.id}
        onClick={() => setTab(entry.id)}
        role="tab"
        type="button"
      >
        {entry.label}
        <span className={styles.count}>{entry.count}</span>
      </button>)}
    </div>
    <section aria-labelledby={`presenter-tab-${tab}`} className={styles.column} id="presenter-grid" role="tabpanel">
      {tab === "owned" && (
        <div className={styles.ownedBar}>
          <p>{owned.length ? "Your actors are private to your account." : "Create an actor from a clear portrait to use in your videos."}</p>
          <button type="button" className={styles.create} disabled={busy} onClick={onCreate}>
            <Plus size={15} aria-hidden="true" />
            <span>Create actor</span>
          </button>
        </div>
      )}
      {activeList.length
        ? <ul className={styles.grid}>{activeList.map((actor) => card(actor, tab === "owned"))}</ul>
        : <p className={styles.empty}>{activeEmpty}</p>}
    </section>
  </section>;
}

/** Small summary used by the All Tools cards. */
export function PresentersLibraryIcon() {
  return <UserRound size={18} aria-hidden="true" />;
}
