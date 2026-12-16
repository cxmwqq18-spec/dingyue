"use client";

import { useState } from "react";
import { ArrowRight, Check, Download, Trash2 } from "lucide-react";
import styles from "./library.module.css";
import { MediaFallback } from "./media-fallback";

export type LibraryImageAsset = {
  id: string;
  label?: string;
  previewUrl: string;
  downloadUrl?: string;
  createdAt?: string;
  previewStatus?: string;
};

function imageTitle(asset: LibraryImageAsset): string {
  const label = (asset.label || "").trim();
  return label || "Generated image";
}

function imageCreatedLabel(createdAt?: string): string {
  if (!createdAt) return "";
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
}

/**
 * Library card for a generated image — same frame as LibraryTaskCard (dark
 * media stage, status pill, title, meta rows, Download / View details / Delete)
 * so the Images and Videos tabs of the library read as one module.
 */
export function LibraryImageCard({
  asset,
  selectable,
  selected,
  disabled,
  onToggleSelect,
  onOpen,
  onDelete
}: {
  asset: LibraryImageAsset;
  selectable?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onToggleSelect?: () => void;
  onOpen?: () => void;
  onDelete?: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const title = imageTitle(asset);
  const created = imageCreatedLabel(asset.createdAt);

  return (
    <article className={`${styles.taskCard} ${selected ? styles.taskCardSelected : ""}`} aria-label={title}>
      <div className={styles.stage}>
        {selectable && (
          <label className={`${styles.selectToggle} ${selected ? styles.selectToggleOn : ""}`}>
            <input
              type="checkbox"
              checked={Boolean(selected)}
              disabled={disabled}
              onChange={() => onToggleSelect?.()}
              aria-label={`Select ${title}`}
            />
            <span className={styles.selectToggleBox} aria-hidden="true">{selected && <Check size={13} />}</span>
          </label>
        )}
        <div className={styles.layers}>
          <div className={`${styles.layer} ${styles.layerActive}`}>
            {broken
              ? <MediaFallback kind="image" fill />
              // Private, authenticated customer assets cannot use the public image optimizer.
              // eslint-disable-next-line @next/next/no-img-element
              : <img loading="lazy" decoding="async" src={asset.previewUrl} alt={title} onError={() => setBroken(true)} />}
          </div>
        </div>
        <div className={`${styles.stageChips} ${selectable ? styles.stageChipsShifted : ""}`}>
          <span className={styles.stageChip}>Image</span>
        </div>
      </div>
      <div className={styles.body}>
        <div className={styles.statusRow}>
          <span className={`${styles.pill} ${styles.pillDone}`}>Ready</span>
          <span className={styles.metaLine}>Generated image</span>
        </div>
        <div className={styles.titleRow}>
          <h3 className={styles.title}>{title}</h3>
        </div>
        <dl className={styles.meta}>
          {created && <><dt>Created</dt><dd suppressHydrationWarning>{created}</dd></>}
        </dl>
        <div className={styles.actions}>
          <div className={styles.actionLinks}>
            {asset.downloadUrl && <a className={styles.open} href={asset.downloadUrl} download><Download size={15} /><span>Download</span></a>}
            {onOpen && <button type="button" className={styles.open} disabled={disabled} onClick={onOpen}><span>View details</span><ArrowRight size={15} /></button>}
          </div>
          {onDelete && (
            <button type="button" className={styles.delete} disabled={disabled} onClick={onDelete} aria-label={`Delete ${title}`} title={`Delete ${title}`}>
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
