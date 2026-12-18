"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Headphones, Video, X } from "lucide-react";
import type { ActorAsset, ActorLook } from "@/lib/aidreamcapes-workspace/types";
import { actorDefaultLook, actorLooks, resolveActorLook } from "@/lib/aidreamcapes-workspace/actor-looks";
import styles from "./actor-scene-dialog.module.css";

/**
 * Actor detail dialog shared by the AI Actors library and presenter pickers.
 * All scene looks (including the legacy single-scene default) render as local
 * thumbnails; selecting a look only changes local presentation state.
 */
export function ActorSceneDialog({ actor, initialLookId, open = true, busy = false, actionLabel = "Use this actor", onClose, onUse }: {
  actor: ActorAsset | null | undefined;
  initialLookId?: string;
  open?: boolean;
  busy?: boolean;
  actionLabel?: string;
  onClose: () => void;
  onUse?: (actor: ActorAsset, look: ActorLook) => void;
}) {
  const looks = useMemo(() => actorLooks(actor), [actor]);
  const [activeLookId, setActiveLookId] = useState(() => resolveActorLook(actor, initialLookId)?.lookId ?? actorDefaultLook(actor)?.lookId ?? "");

  useEffect(() => {
    setActiveLookId(resolveActorLook(actor, initialLookId)?.lookId ?? actorDefaultLook(actor)?.lookId ?? "");
  }, [actor, initialLookId]);

  useEffect(() => {
    if (!open || !actor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { onClose(); return; }
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const list = actorLooks(actor);
      if (list.length < 2) return;
      event.preventDefault();
      setActiveLookId((current) => {
        const index = Math.max(0, list.findIndex((look) => look.lookId === current));
        const direction = event.key === "ArrowRight" ? 1 : -1;
        return list[(index + direction + list.length) % list.length].lookId;
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [actor, open, onClose]);

  if (!open || !actor) return null;
  const activeLook = resolveActorLook(actor, activeLookId) ?? looks[0] ?? actorDefaultLook(actor);
  if (!activeLook) return null;
  const activeIndex = Math.max(0, looks.findIndex((look) => look.lookId === activeLook.lookId));
  const activeImage = activeLook.portraitFallbackUrl ?? activeLook.imageUrl;
  const activeDescription = activeLook.description || actor.description || activeLook.style || actor.style || "";
  const goodAt = Array.isArray(actor.goodAt) ? actor.goodAt.filter((item): item is string => typeof item === "string" && Boolean(item.trim())) : [];
  // Actor-level identity tags only. Scene information belongs to the scene
  // selector section because one actor can own multiple scene looks.
  const tags = [
    actor.category,
    actor.genderLabel ?? (actor.gender === "female" ? "Women" : "Men"),
    actor.ageRange
  ].filter((value, index, list): value is string => Boolean(value) && list.indexOf(value) === index);
  const move = (delta: number) => {
    if (looks.length < 2) return;
    setActiveLookId(looks[(activeIndex + delta + looks.length) % looks.length].lookId);
  };

  return <div className={styles.overlay} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={`actor-scene-dialog-title-${actor.actorId}`}>
      <header className={styles.head}>
        <div>
          <h2 id={`actor-scene-dialog-title-${actor.actorId}`}>{actor.name}</h2>
          <div className={styles.tags}>{tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
        </div>
        <button type="button" className={styles.close} onClick={onClose} autoFocus aria-label={`Close ${actor.name} details`}><X size={20} aria-hidden="true" /></button>
      </header>
      <div className={styles.body}>
        <div className={styles.mediaPanel}>
          <div className={styles.stage}>
            {activeLook.isDefault && <span className={styles.defaultBadge}>Default</span>}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.stageImage} src={activeImage} alt={`${actor.name} — ${activeLook.label}`} decoding="async" />
            {looks.length > 1 && <button type="button" className={`${styles.arrow} ${styles.arrowLeft}`} onClick={() => move(-1)} aria-label="Previous scene"><ChevronLeft size={22} aria-hidden="true" /></button>}
            {looks.length > 1 && <button type="button" className={`${styles.arrow} ${styles.arrowRight}`} onClick={() => move(1)} aria-label="Next scene"><ChevronRight size={22} aria-hidden="true" /></button>}
            <span className={styles.sceneCounter}>{activeLook.label} · {activeIndex + 1} / {looks.length}</span>
          </div>
        </div>
        <div className={styles.infoPanel}>
          <div className={styles.infoScroll}>
            {actor.bio ? <p className={styles.bio}>{actor.bio}</p> : null}
            {goodAt.length ? <div className={styles.goodAt}>
              <strong>Good at explaining</strong>
              <div className={styles.goodAtChips}>{goodAt.map((item) => <span key={item}>{item}</span>)}</div>
            </div> : null}
            <div className={styles.scenesHead}>
              <strong>Scenes · {looks.length}</strong>
              <span>Choose a scene for this actor</span>
            </div>
            <div className={styles.sceneGrid} role="group" aria-label={`Choose a scene for ${actor.name}`}>
              {looks.map((look) => {
                const selected = look.lookId === activeLook.lookId;
                return <button
                  type="button"
                  key={look.lookId}
                  className={`${styles.sceneCard} ${selected ? styles.sceneCardSelected : ""}`}
                  aria-pressed={selected}
                  onClick={() => setActiveLookId(look.lookId)}
                >
                  <span className={styles.sceneThumb}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={look.portraitFallbackUrl ?? look.imageUrl} alt="" loading="lazy" decoding="async" />
                  </span>
                  <span className={styles.sceneLabel}>{look.label}</span>
                  {look.scene && look.scene !== look.label ? <span className={styles.sceneTaxonomy}>{look.scene}</span> : null}
                </button>;
              })}
            </div>
            {activeDescription ? <p className={styles.description}>{activeDescription}</p> : null}
          </div>
          <div className={styles.footer}>
            <div className={styles.voiceRow}>
              <Headphones size={15} aria-hidden="true" />
              <span>{actor.voice?.label || "Voice profile"}</span>
              {actor.voice?.refAudio ? <audio controls preload="none" src={actor.voice.refAudio} aria-label={`${actor.name} voice sample`} /> : null}
            </div>
            <p>{activeLook.isDefault ? "Default scene" : `Selected scene: ${activeLook.label}`}</p>
            {onUse ? <button type="button" className={styles.use} disabled={busy} onClick={() => onUse(actor, activeLook)}>
              <Video size={16} aria-hidden="true" />
              <span>{actionLabel}</span>
            </button> : null}
          </div>
        </div>
      </div>
    </section>
  </div>;
}
