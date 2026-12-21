"use client";

import { useEffect, useMemo, useState } from "react";
import type { V2Image } from "./types";

export type PublicActorScene = {
  id: string;
  name: string;
  gender: string;
  age: string;
  style: string;
  use: string;
  detailHref: string;
  createHref: string;
  scenes: Array<{ id: string; label: string; scene: string; image: V2Image }>;
};

function sceneHref(base: string, actorId: string, scene?: { id: string; isDefault?: boolean }) {
  try {
    const url = new URL(base || "/app/create", "https://www.aivideosugc.com");
    url.searchParams.set("actor", actorId);
    if (scene?.id) url.searchParams.set("actorLook", scene.id);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return base || "/app/create";
  }
}

/**
 * Public AI Actors multi-scene dialog. All actor and scene media is rendered
 * into the RSC payload by the server page; this component only opens/closes
 * the dialog and switches between already-rendered scenes. No network fetch.
 */
export function PublicActorSceneModal({ actors }: { actors: PublicActorScene[] }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeScene, setActiveScene] = useState(0);
  const actor = useMemo(() => actors.find((item) => item.id === activeId), [activeId, actors]);

  useEffect(() => {
    const onDocumentClick = (event: Event) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-actor-scene-open]");
      if (!target) return;
      const id = target.dataset.actorSceneOpen;
      if (!id) return;
      event.preventDefault();
      setActiveScene(0);
      setActiveId(id);
    };
    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, []);

  useEffect(() => {
    if (!actor) return;
    const scenes = actor.scenes ?? [];
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setActiveId(null); return; }
      if (!scenes.length) return;
      if (event.key === "ArrowLeft") { event.preventDefault(); setActiveScene((value) => (value - 1 + scenes.length) % scenes.length); }
      if (event.key === "ArrowRight") { event.preventDefault(); setActiveScene((value) => (value + 1) % scenes.length); }
    };
    window.addEventListener("keydown", onKey);
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = previous;
    };
  }, [actor]);

  if (!actor) return null;
  const scenes = actor.scenes ?? [];
  const scene = scenes[Math.min(activeScene, Math.max(0, scenes.length - 1))];
  if (!scene) return null;
  const createHref = sceneHref(actor.createHref, actor.id, { id: scene.id, isDefault: activeScene === 0 });

  return (
    <div className="v-actor-modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setActiveId(null); }}>
      <section aria-labelledby="v-actor-modal-title" aria-modal="true" className="v-actor-modal" role="dialog">
        <header className="v-actor-modal-head">
          <div>
            <div className="v-actor-modal-eyebrow">AI ACTOR · MULTI-SCENE PREVIEW</div>
            <h2 id="v-actor-modal-title">{actor.name}</h2>
          </div>
          <button aria-label="Close actor preview" className="v-actor-modal-close" onClick={() => setActiveId(null)} type="button">×</button>
        </header>
        <div className="v-actor-modal-body">
          <div className="v-actor-modal-stage">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={scene.image.alt || `${actor.name} — ${scene.label}`} decoding="async" src={scene.image.src} />
            <div className="v-actor-modal-stage-top">
              <span className="v-actor-modal-pill">{scene.scene || scene.label}</span>
              <span className="v-actor-modal-pill is-live">{scenes.length > 1 ? `${scenes.length} live scenes` : "Live scene"}</span>
            </div>
            {scenes.length > 1 ? (
              <>
                <button aria-label="Previous scene" className="v-actor-modal-arrow is-left" onClick={() => setActiveScene((value) => (value - 1 + scenes.length) % scenes.length)} type="button">‹</button>
                <button aria-label="Next scene" className="v-actor-modal-arrow is-right" onClick={() => setActiveScene((value) => (value + 1) % scenes.length)} type="button">›</button>
              </>
            ) : null}
            <div className="v-actor-modal-caption">{scene.label || scene.scene} · {activeScene + 1} / {scenes.length}</div>
          </div>
          <div className="v-actor-modal-info">
            <p className="v-actor-modal-meta">{actor.gender} · {actor.age} · {actor.style}</p>
            <p className="v-actor-modal-use"><strong>Best for:</strong> {actor.use}</p>
            <div className="v-actor-modal-scenes" role="group" aria-label={`Scenes for ${actor.name}`}>
              {scenes.map((item, index) => (
                <button aria-pressed={index === activeScene} className={`v-actor-modal-scene${index === activeScene ? " is-selected" : ""}`} key={`${item.id}-${index}`} onClick={() => setActiveScene(index)} type="button">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt="" decoding="async" loading="lazy" src={item.image.src} />
                  <span>{item.label || item.scene}</span>
                </button>
              ))}
            </div>
            <div className="v-actor-modal-foot">
              <a className="btn btn-grad" href={createHref}>Use this scene to create →</a>
              <a className="btn btn-ghost" href={actor.detailHref}>Meet {actor.name} →</a>
            </div>
            <p className="v-actor-modal-note">Only verified live scenes are shown. Built-in actor library: 53 actors.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
