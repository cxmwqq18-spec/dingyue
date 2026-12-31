"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, Download, FileVideo, Pencil, Play, RefreshCw, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import styles from "./library.module.css";
import { MediaFallback } from "./media-fallback";

export interface LibraryCardMedia {
  kind: "video" | "image";
  url: string;
  label: string;
}

/** Small JPEG poster served by the asset route (ffmpeg frame, disk-cached). */
function videoPosterUrl(src: string): string {
  return `${src}${src.includes("?") ? "&" : "?"}poster=1`;
}

/**
 * 480p card-stage playback copy (`size=preview`); entering fullscreen swaps
 * to the HD copy (`web=1` — the original when small enough, else its 1080p-
 * capped web copy) so "watch big" always means full quality. The detail view
 * and the download link keep their own sources.
 */
function videoWebUrl(src: string): string {
  return `${src}${src.includes("?") ? "&" : "?"}web=1&size=preview`;
}
function videoHdUrl(src: string): string {
  return `${src}${src.includes("?") ? "&" : "?"}web=1`;
}

export interface LibraryTaskCardProps {
  title: string;
  statusLabel: string;
  /** progress | error | done | idle, drives the status pill colour. */
  statusTone: "progress" | "error" | "done" | "idle";
  failureReason?: string;
  description?: string;
  sceneName?: string;
  modelLabel?: string;
  createdAtLabel?: string;
  duration: number | string;
  aspect: string;
  resolution?: string;
  referenceSummary?: string;
  /** Small portraits shown next to the reference row: the host portrait first, then the product photos. */
  referenceThumbs?: { src: string; label: string }[];
  media: LibraryCardMedia[];
  disabled?: boolean;
  /** 查看 详情 按钮独立禁用位：生成中仍允许查看进度，只有全局忙时禁用。 */
  openDisabled?: boolean;
  onOpen: () => void;
  onDelete: () => void;
  /** Finished render; exposed on the card so the file is one click away. */
  downloadUrl?: string;
  /** Library selection mode: renders a labelled checkbox over the stage. */
  selectable?: boolean;
  selected?: boolean;
  selectDisabled?: boolean;
  onToggleSelect?: () => void;
  /** Inline title editing; resolves true when the server saved the new title. */
  onRename?: (title: string) => Promise<boolean>;
  /** Render failures can be retried for free: existing clips are reused. */
  onRetryRender?: () => void;
  retryDisabled?: boolean;
  /** Open the composer with Ad Variations / Different Openings prefilled from this task. */
  onMakeVariations?: () => void;
  onNewOpenings?: () => void;
}

/**
 * One library card: a media stage that carries every reference image of the
 * task, then the status, the title, the description, the metadata and the
 * actions.
 *
 * Switching: the thumbnails under the stage change the active frame with a
 * crossfade, the counter shows the position, and the left/right arrow keys
 * move through the frames while the stage has focus.
 */
export function LibraryTaskCard({
  title,
  statusLabel,
  statusTone,
  failureReason,
  description,
  sceneName,
  modelLabel,
  createdAtLabel,
  duration,
  aspect,
  resolution,
  referenceSummary,
  referenceThumbs,
  media,
  disabled,
  openDisabled,
  onOpen,
  onDelete,
  downloadUrl,
  selectable,
  selected,
  selectDisabled,
  onToggleSelect,
  onRename,
  onRetryRender,
  retryDisabled,
  onMakeVariations,
  onNewOpenings
}: LibraryTaskCardProps) {
  const [active, setActive] = useState(0);
  // The grid shows a light poster until the customer presses play: mounting a
  // <video> for every card made the library fetch metadata from 100MB+ files
  // on first paint.
  const [playing, setPlaying] = useState(false);
  // The first play may transcode the 480p card copy; keep a label on the
  // stage until the browser can actually play it. Completion-time prewarm
  // (AIVIDEOSUGC_PREWARM_MEDIA=1) usually has this ready before first play.
  const [playReady, setPlayReady] = useState(false);
  // Fullscreen means "watch big": swap the card stream to the HD copy for the
  // duration and fall back to the preview copy on exit.
  const [fullHd, setFullHd] = useState(false);
  // A missing poster is a normal state on hosts without local media: show a
  // neutral fallback instead of an animated placeholder that never resolves.
  const [posterError, setPosterError] = useState(false);
  // Broken thumbnails fall back to an icon instead of the browser's broken-image glyph.
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const stageRef = useRef<HTMLDivElement>(null);
  const stageVideoRef = useRef<HTMLVideoElement | null>(null);
  const resumeAtRef = useRef<number | null>(null);
  // Inline rename: the card owns the draft, the workspace owns the PATCH.
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [savingTitle, setSavingTitle] = useState(false);

  function beginRename() {
    setDraftTitle(title);
    setRenaming(true);
  }

  async function saveTitle(event?: FormEvent) {
    event?.preventDefault();
    if (savingTitle) return;
    const next = draftTitle.trim();
    if (!onRename || !next || next === title) { setRenaming(false); return; }
    setSavingTitle(true);
    try {
      // A failed rename shows the workspace message and keeps the old title;
      // leaving edit mode is the visible revert.
      await onRename(next);
    } finally {
      setSavingTitle(false);
      setRenaming(false);
    }
  }

  // Media can arrive later, and the active frame has to stay in range.
  useEffect(() => {
    setActive((current) => (current >= media.length ? 0 : current));
  }, [media.length]);

  // Switching frames or receiving a fresh render returns to the poster.
  useEffect(() => {
    setPlaying(false);
    setPlayReady(false);
    setFullHd(false);
    setPosterError(false);
  }, [active, media.length]);

  useEffect(() => {
    if (!playing) return;
    const onFullscreenChange = () => setFullHd(document.fullscreenElement === stageVideoRef.current);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, [playing]);

  const imageCount = useMemo(() => media.filter((item) => item.kind === "image").length, [media]);
  const activeItem = media[active];
  const outputVideoCount = useMemo(() => media.filter((item) => item.kind === "video" && item.label !== "Reference video").length, [media]);
  const referenceVideoCount = useMemo(() => media.filter((item) => item.kind === "video" && item.label === "Reference video").length, [media]);
  const backdrop = useMemo(() => {
    if (!activeItem) return undefined;
    if (activeItem.kind === "video") return videoPosterUrl(activeItem.url);
    const video = media.find((item) => item.kind === "video");
    return video ? videoPosterUrl(video.url) : activeItem.url;
  }, [activeItem, media]);

  const statusClass = statusTone === "error"
    ? styles.pillError
    : statusTone === "done"
      ? styles.pillDone
      : statusTone === "progress"
        ? styles.pillRun
        : "";
  const countLabel = media.length > 1 ? `${active + 1} / ${media.length}` : "";

  function move(step: number) {
    if (media.length < 2) return;
    setActive((current) => (current + step + media.length) % media.length);
  }

  return (
    <article className={`${styles.taskCard} ${selected ? styles.taskCardSelected : ""}`} aria-label={title}>
      <div
        ref={stageRef}
        className={`${styles.stage} ${media.length ? "" : styles.stageEmpty}`}
        tabIndex={media.length > 1 ? 0 : -1}
        role={media.length > 1 ? "group" : undefined}
        aria-label={media.length > 1 ? `${title}: reference images, ${active + 1} of ${media.length}` : undefined}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") {
            event.preventDefault();
            move(1);
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            move(-1);
          }
        }}
      >
        {media.length === 0 && (
          <div className={styles.stageEmptyInner}>
            <FileVideo size={34} />
            <span>No reference images yet</span>
          </div>
        )}

        {selectable && (
          <label className={`${styles.selectToggle} ${selected ? styles.selectToggleOn : ""}`}>
            <input
              type="checkbox"
              checked={Boolean(selected)}
              disabled={selectDisabled}
              onChange={() => onToggleSelect?.()}
              aria-label={`Select ${title}`}
            />
            <span className={styles.selectToggleBox} aria-hidden="true">{selected && <Check size={13} />}</span>
          </label>
        )}

        {backdrop && !posterError && <img className={styles.stageBackdrop} src={backdrop} alt="" aria-hidden="true" decoding="async" loading="lazy" onError={() => setPosterError(true)} />}

        {media.length > 0 && (
          <div className={styles.layers}>
            {media.map((item, index) => (
              <div key={`${item.kind}:${item.url}`} className={`${styles.layer} ${index === active ? styles.layerActive : ""}`} aria-hidden={index === active ? undefined : true}>
                {item.kind === "video" ? (
                  // The poster is a small cached JPEG (the asset route renders
                  // it with ?poster=1). The real video is only mounted once the
                  // customer asks to play it.
                  index === active
                    ? playing
                      ? <>
                        <video
                          ref={stageVideoRef}
                          className={styles.stageVideo}
                          controls
                          autoPlay
                          playsInline
                          poster={videoPosterUrl(item.url)}
                          src={fullHd ? videoHdUrl(item.url) : videoWebUrl(item.url)}
                          onCanPlay={() => setPlayReady(true)}
                          onPlaying={() => setPlayReady(true)}
                          onWaiting={() => setPlayReady(false)}
                          onTimeUpdate={() => { resumeAtRef.current = stageVideoRef.current?.currentTime ?? resumeAtRef.current; }}
                          onLoadedMetadata={() => {
                            // The quality swap reloads the media; resume at the
                            // last position without losing the playing state.
                            const video = stageVideoRef.current;
                            if (video && resumeAtRef.current != null) {
                              try { video.currentTime = resumeAtRef.current; } catch {}
                              resumeAtRef.current = null;
                              void video.play().catch(() => {});
                            }
                          }}
                        />
                        {!playReady && <span className={styles.stagePreparing} role="status">Preparing preview…</span>}
                      </>
                      : <button type="button" className={styles.stagePoster} onClick={() => setPlaying(true)} aria-label={`Play ${title}`}>
                        {posterError
                          ? <MediaFallback kind="video" fill />
                          : <img loading="lazy" decoding="async" src={videoPosterUrl(item.url)} alt="" onError={() => setPosterError(true)} />}
                        <span className={styles.stagePlay}><span><Play size={22} fill="currentColor" /></span></span>
                      </button>
                    : null
                ) : (
                  posterError
                    ? <MediaFallback kind="image" fill />
                    : <img loading="lazy" decoding="async" src={item.url} alt={item.label ? `${title}: ${item.label}` : title} onError={() => setPosterError(true)} />
                )}
              </div>
            ))}
          </div>
        )}

        {media.length > 0 && (
          <div className={`${styles.stageChips} ${selectable ? styles.stageChipsShifted : ""}`}>
            {imageCount > 0 && <span className={styles.stageChip}>{imageCount === 1 ? "1 photo" : `${imageCount} photos`}</span>}
            {outputVideoCount > 0 && <span className={styles.stageChip}>{outputVideoCount === 1 ? "Video" : `${outputVideoCount} videos`}</span>}
            {referenceVideoCount > 0 && <span className={styles.stageChip}>Reference video</span>}
          </div>
        )}
        {countLabel && <span className={styles.stageCounter}>{countLabel}</span>}

        {media.length > 1 && (
          <div className={styles.rail} role="tablist" aria-label={`${title}: choose a frame`}>
            {media.map((item, index) => (
              <button
                key={`${item.kind}:${item.url}`}
                type="button"
                role="tab"
                aria-selected={index === active}
                aria-label={item.kind === "video" ? (item.label === "Reference video" ? "Reference video" : "Video result") : `${item.label || "Reference"} ${index + 1}`}
                className={`${styles.thumb} ${index === active ? styles.thumbActive : ""}`}
                onClick={() => setActive(index)}
              >
                {item.kind === "video"
                  ? <span className={styles.thumbPlay}><Play size={14} /></span>
                  : brokenThumbs[item.url]
                    ? <MediaFallback kind="image" compact fill />
                    : <img loading="lazy" decoding="async" src={item.url} alt="" onError={() => setBrokenThumbs((current) => ({ ...current, [item.url]: true }))} />}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.statusRow}>
          <span className={`${styles.pill} ${statusClass}`}>{statusLabel}</span>
          <span className={styles.metaLine}>{[`${duration}s`, aspect, resolution].filter(Boolean).join(" · ")}</span>
        </div>
        <div className={styles.titleRow}>
          {renaming ? (
            <form className={styles.renameForm} onSubmit={(event) => void saveTitle(event)}>
              <input
                className={styles.renameInput}
                value={draftTitle}
                maxLength={160}
                autoFocus
                disabled={savingTitle}
                aria-label={`Rename ${title}`}
                onChange={(event) => setDraftTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    // Cancel the rename only; the workspace keeps selection mode.
                    event.preventDefault();
                    event.stopPropagation();
                    setRenaming(false);
                  }
                }}
              />
              <button type="submit" className={styles.renameSave} disabled={savingTitle} aria-label="Save title" title="Save title">
                {savingTitle ? <span className={styles.renameSpinner} aria-hidden="true" /> : <Check size={14} />}
              </button>
              <button type="button" className={styles.renameCancel} disabled={savingTitle} onClick={() => setRenaming(false)} aria-label="Cancel rename" title="Cancel rename">
                <X size={14} />
              </button>
            </form>
          ) : <>
            <h3 className={styles.title}>{title}</h3>
            {onRename && <button type="button" className={styles.renameButton} onClick={beginRename} aria-label={`Rename ${title}`} title="Rename">
              <Pencil size={14} />
            </button>}
          </>}
        </div>
        {failureReason && <p className={styles.fail} role="status">{failureReason}</p>}
        {description && <p className={styles.description}>{description}</p>}
        <dl className={styles.meta}>
          {sceneName && <><dt>Scene</dt><dd>{sceneName}</dd></>}
          {modelLabel && <><dt>Model</dt><dd>{modelLabel}</dd></>}
          {referenceSummary && <><dt>References</dt><dd className={styles.referenceRow}>
            {referenceThumbs?.length ? <span className={styles.referenceThumbs}>
              {referenceThumbs.map((thumb, index) => brokenThumbs[thumb.src]
                ? <span key={`${thumb.src}-${index}`} className={styles.referenceThumbFallback} title={`${thumb.label} unavailable`}><FileVideo size={11} aria-hidden="true" /></span>
                : <img key={`${thumb.src}-${index}`} className={styles.referenceThumb} src={thumb.src} alt={thumb.label} title={thumb.label} loading="lazy" decoding="async" onError={() => setBrokenThumbs((current) => ({ ...current, [thumb.src]: true }))} />)}
            </span> : null}
            {referenceSummary}
          </dd></>}
          {createdAtLabel && <><dt>Created</dt><dd suppressHydrationWarning>{createdAtLabel}</dd></>}
        </dl>
        <div className={styles.actions}>
          <div className={styles.actionLinks}>
            {downloadUrl && <a className={styles.open} href={downloadUrl} download><Download size={15} /><span>Download</span></a>}
            <button type="button" className={styles.open} disabled={openDisabled ?? disabled} onClick={onOpen}>
              <span>View details</span>
              <ArrowRight size={15} />
            </button>
            {onRetryRender && (
              <button type="button" className={styles.open} disabled={retryDisabled} onClick={onRetryRender}>
                <RotateCcw size={15} />
                <span>Retry render</span>
              </button>
            )}
            {onMakeVariations && (
              <button type="button" className={styles.open} disabled={disabled} onClick={onMakeVariations}>
                <Sparkles size={15} />
                <span>Make variations</span>
              </button>
            )}
            {onNewOpenings && (
              <button type="button" className={styles.open} disabled={disabled} onClick={onNewOpenings}>
                <RefreshCw size={15} />
                <span>Try new openings</span>
              </button>
            )}
          </div>
          <button type="button" className={styles.delete} disabled={disabled} onClick={onDelete} aria-label={`Delete ${title}`} title={`Delete ${title}`}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}
