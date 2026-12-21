"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Trash2, UserRound, Video } from "lucide-react";
import type { ActorAsset, ActorLook } from "@/lib/aidreamcapes-workspace/types";
import { actorDefaultLook, actorLooks, actorSearchText, resolveActorLook } from "@/lib/aidreamcapes-workspace/actor-looks";
import { ActorSceneDialog } from "./actor-scene-dialog";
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
  onUse?: (actor: ActorAsset, look?: ActorLook) => void;
  onCreate?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [previewActorId, setPreviewActorId] = useState<string | null>(null);
  const [previewLookId, setPreviewLookId] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<"builtin" | "owned">("builtin");
  const [sceneHub, setSceneHub] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [ageFilter, setAgeFilter] = useState("all");
  const [multiOnly, setMultiOnly] = useState(false);
  const builtin = useMemo(() => actors.filter((actor) => actor.source !== "owned" && !actor.actorId.startsWith("custom-")), [actors]);
  const owned = useMemo(() => actors.filter((actor) => actor.source === "owned" || actor.actorId.startsWith("custom-")), [actors]);
  const sceneHubs = [
    ["all", "All Scenes"],
    ["living", "Living Room"],
    ["kitchen", "Kitchen"],
    ["office", "Office & Podcast"],
    ["cafe", "Cafe"],
    ["outdoor", "Outdoor & Park"],
    ["gym", "Gym & Fitness"],
    ["car", "Car & Travel"]
  ];
  const hubForLook = (look: ActorLook) => {
    const value = `${look.label} ${look.scene ?? ""}`.toLowerCase();
    if (/kitchen/.test(value)) return "kitchen";
    if (/office|podcast|interview|reporting|classroom|studio/.test(value)) return "office";
    if (/cafe/.test(value)) return "cafe";
    if (/gym|fitness|exercise|yoga/.test(value)) return "gym";
    if (/car/.test(value)) return "car";
    if (/outdoor|garden|beach|pool|shopping|sports|travel/.test(value)) return "outdoor";
    return "living";
  };
  const filter = (list: ActorAsset[]) => {
    const needle = query.trim().toLowerCase();
    return list.filter((actor) => {
      const looks = actorLooks(actor);
      if (multiOnly && looks.length < 2) return false;
      if (sceneHub !== "all" && !looks.some((look) => hubForLook(look) === sceneHub)) return false;
      const gender = actor.genderLabel ?? (actor.gender === "female" ? "Women" : "Men");
      if (genderFilter !== "all" && gender !== genderFilter) return false;
      if (ageFilter !== "all" && actor.ageRange !== ageFilter) return false;
      return !needle || actorSearchText(actor).includes(needle);
    });
  };
  const genderOptions = Array.from(new Set(builtin.map((actor) => actor.genderLabel ?? (actor.gender === "female" ? "Women" : "Men")).filter(Boolean))).sort();
  const ageOptions = Array.from(new Set(builtin.map((actor) => actor.ageRange).filter(Boolean))).sort();
  const previewActor = previewActorId ? actors.find((actor) => actor.actorId === previewActorId) : undefined;
  const openActor = (actor: ActorAsset, lookId?: string) => {
    setPreviewActorId(actor.actorId);
    setPreviewLookId(lookId);
  };
  const applyActor = (actor: ActorAsset, look?: ActorLook) => {
    if (!customerId) { onLogin?.(); return; }
    const looks = actorLooks(actor);
    if (look || looks.length <= 1) {
      onUse?.(actor, look ?? actorDefaultLook(actor));
      return;
    }
    openActor(actor);
  };

  const card = (actor: ActorAsset, deletable: boolean) => {
    const looks = actorLooks(actor);
    const defaultLook = resolveActorLook(actor) ?? actorDefaultLook(actor);
    const image = defaultLook?.portraitFallbackUrl ?? defaultLook?.imageUrl ?? actor.portraitFallbackUrl ?? actor.imageUrl;
    return <li key={actor.actorId} className={styles.card}>
      <button type="button" className={styles.portrait} onClick={() => openActor(actor)} aria-label={`View ${actor.name} scenes`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt={`${actor.name}${defaultLook ? ` — ${defaultLook.label}` : ""}`} width={96} height={128} loading="lazy" decoding="async" />
        <span className={styles.sceneCount}>{looks.length} {looks.length === 1 ? "scene" : "scenes"}</span>
      </button>
      <span className={styles.body}>
        <button type="button" className={styles.name} onClick={() => openActor(actor)}>{actor.name}</button>
        <span className={styles.meta}>{[actor.genderLabel ?? (actor.gender === "female" ? "Women" : "Men"), actor.ageRange].filter(Boolean).join(" · ")}</span>
        <span className={styles.meta}>{actor.style || actor.bio || actor.voice?.label || "Voice profile"}</span>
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
        onClick={() => applyActor(actor)}
        aria-label={looks.length > 1 ? `Choose a scene for ${actor.name}` : `Use ${actor.name} in a video`}
      >
        <Video size={14} aria-hidden="true" />
        <span>{customerId ? "Use" : "Log in to use"}</span>
      </button>
    </li>;
  };

  const activeSource = tab === "owned" && customerId ? owned : builtin;
  const activeList = filter(activeSource);
  const activeEmpty = tab === "builtin" ? "No built-in actor matches these filters." : "You haven't created an actor yet.";
  const tabs = [
    { id: "builtin" as const, label: "Built-in actors", count: builtin.length },
    { id: "owned" as const, label: "My actors", count: owned.length }
  ];

  return <section className={styles.panel}>
    <header className={styles.head}>
      <div>
        <p className={styles.eyebrow}>AI Actors</p>
        <h1>AI Actors</h1>
        <p className={styles.intro}>{customerId ? "Built-in actors are ready to use. Your own actors stay private to your account." : "Browse the built-in actors and preview real scenes. Log in when you are ready to create a video."}</p>
      </div>
      <div className={styles.headActions}>
        <label className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search actors" aria-label="Search actors" />
        </label>
        {!customerId && onLogin ? <button type="button" className={styles.login} onClick={onLogin}>Log in to create</button> : null}
      </div>
    </header>
    <div className={styles.sceneHubs} role="group" aria-label="Filter actors by scene">
      {sceneHubs.map(([id, label]) => <button type="button" key={id} aria-pressed={sceneHub === id} className={`${styles.sceneHub} ${sceneHub === id ? styles.sceneHubActive : ""}`} onClick={() => setSceneHub(id)}>{label}</button>)}
    </div>
    <div className={styles.filters}>
      <label className={styles.filterField}>Gender<select value={genderFilter} onChange={(event) => setGenderFilter(event.target.value)}>{["all", ...genderOptions].map((value) => <option key={value} value={value}>{value === "all" ? "All genders" : value}</option>)}</select></label>
      <label className={styles.filterField}>Age<select value={ageFilter} onChange={(event) => setAgeFilter(event.target.value)}>{["all", ...ageOptions].map((value) => <option key={value} value={value}>{value === "all" ? "All ages" : value}</option>)}</select></label>
      <label className={styles.filterCheck}><input type="checkbox" checked={multiOnly} onChange={(event) => setMultiOnly(event.target.checked)} /><span>Only multi-scene ({builtin.filter((actor) => actorLooks(actor).length > 1).length})</span></label>
      <span className={styles.count}>{activeList.length} shown</span>
    </div>
    {customerId ? <div className={styles.tabs} role="tablist" aria-label="Actor source">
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
    </div> : null}
    <section aria-labelledby={customerId ? `presenter-tab-${tab}` : "ai-actors-builtin"} className={styles.column} id="presenter-grid" role={customerId ? "tabpanel" : undefined}>
      {tab === "owned" && customerId && (
        <div className={styles.ownedBar}>
          <p>{owned.length ? "Your actors are private to your account." : "Create an actor from a clear portrait to use in your videos."}</p>
          <button type="button" className={styles.create} disabled={busy} onClick={onCreate}>
            <Plus size={15} aria-hidden="true" />
            <span>Create actor</span>
          </button>
        </div>
      )}
      {activeList.length
        ? <ul className={styles.grid}>{activeList.map((actor) => card(actor, Boolean(customerId) && tab === "owned"))}</ul>
        : <p className={styles.empty}>{activeEmpty}</p>}
    </section>
    <ActorSceneDialog
      actor={previewActor}
      initialLookId={previewLookId}
      open={Boolean(previewActor)}
      busy={busy}
      actionLabel={customerId ? "Use this actor" : "Log in to use"}
      onClose={() => { setPreviewActorId(null); setPreviewLookId(undefined); }}
      onUse={(actor, look) => {
        setPreviewActorId(null);
        setPreviewLookId(undefined);
        if (!customerId) { onLogin?.(); return; }
        onUse?.(actor, look);
      }}
    />
  </section>;
}

/** Small summary used by the All Tools cards. */
export function PresentersLibraryIcon() {
  return <UserRound size={18} aria-hidden="true" />;
}
