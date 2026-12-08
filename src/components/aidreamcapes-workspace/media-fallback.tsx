"use client";

import { FileVideo, ImageOff, Music } from "lucide-react";
import styles from "./media-fallback.module.css";

/** One neutral placeholder for every unreadable image / video / audio tile. */
export function MediaFallback({ kind, label = "Preview unavailable", compact = false, fill = false, className }: {
  kind: "image" | "video" | "audio";
  label?: string;
  compact?: boolean;
  fill?: boolean;
  className?: string;
}) {
  const Icon = kind === "audio" ? Music : kind === "image" ? ImageOff : FileVideo;
  const size = compact ? 14 : 24;
  return <span className={`${styles.root} ${fill ? styles.fill : ""} ${compact ? styles.compact : ""} ${className ?? ""}`} role="img" aria-label={label} title={label}>
    <Icon size={size} aria-hidden="true" />
    {compact ? null : <span>{label}</span>}
  </span>;
}
