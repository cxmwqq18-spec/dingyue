"use client";

// Poster-first card preview for listing and article pages.
//
// Google executes JavaScript and will report a post-hydration <video> on any
// page that is not the clip's dedicated watch page as "video not on a watch
// page". The poster ships in the SSR document and the player mounts only after
// the visitor presses the play control. The homepage keeps its original
// autoplay behavior.

import { useEffect, useRef, useState } from "react";
import { isHomepagePath } from "./autoplay-home";

export type Adc2VideoPreviewMedia = {
  src: string;
  /** 10s low-bitrate clip; when present it replaces src for playback. */
  previewSrc?: string;
  poster: string;
  width?: number;
  height?: number;
  duration?: number;
  name?: string;
};

export function Adc2VideoPreview({ media, ariaLabel, showDuration = false, posterEager = true, posterEagerMobile, forceAspectRatio }: { media: Adc2VideoPreviewMedia; ariaLabel?: string; showDuration?: boolean; posterEager?: boolean; /** Mobile-only eager override; desktop keeps posterEager. */ posterEagerMobile?: boolean; forceAspectRatio?: string }) {
  const [mounted, setMounted] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // The homepage keeps its original autoplay behavior. Every other page
    // mounts the player only from the explicit play control.
    if (!isHomepagePath()) return;
    const element = boxRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setMounted(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMounted(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const label = ariaLabel ?? media.name;
  const ratio = forceAspectRatio ?? (media.width && media.height ? `${media.width} / ${media.height}` : undefined);
  const mediaStyle = {
    display: "block",
    width: "100%",
    height: "auto",
    objectFit: "cover" as const,
    ...(ratio ? { aspectRatio: ratio } : {})
  };

  return (
    <div className="v-preview-box notranslate" ref={boxRef} style={{ position: "relative" }} translate="no">
      {/* The poster stays mounted for the life of the card: mobile browsers
          with built-in translation rewrite the DOM, and removing a rewritten
          node makes React throw NotFoundError from removeChild. */}
      {media.poster ? (
        <img
          alt={label ?? ""}
          decoding="async"
          height={media.height}
          loading={posterEager ? "eager" : "lazy"}
          src={media.poster}
          style={{ ...mediaStyle, display: mounted ? "none" : "block" }}
          width={media.width}
        />
      ) : !mounted ? (
        <span aria-hidden="true" style={{ display: "block", width: "100%", aspectRatio: ratio ?? "16 / 9", background: "#111" }} />
      ) : null}
      {!mounted ? (
        <span
          aria-label={`Play ${label ?? "example video"}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setMounted(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              event.stopPropagation();
              setMounted(true);
            }
          }}
          role="button"
          style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", cursor: "pointer", pointerEvents: "auto", background: "rgba(0,0,0,.08)" }}
          tabIndex={0}
        >
          <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 54, height: 54, borderRadius: "50%", background: "rgba(8,12,24,.82)", color: "#fff", fontSize: 20, paddingLeft: 4 }}>▶</span>
        </span>
      ) : (
        <video
          aria-label={label}
          autoPlay
          data-adc2-preview=""
          height={media.height}
          loop
          muted
          playsInline
          poster={media.poster || undefined}
          preload="metadata"
          src={media.previewSrc ?? media.src}
          style={mediaStyle}
          width={media.width}
        />
      )}
      {showDuration && media.duration ? <div className="v-preview-dur">{formatPreviewDuration(media.duration)}</div> : null}
    </div>
  );
}

function formatPreviewDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
