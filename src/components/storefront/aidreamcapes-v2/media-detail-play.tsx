"use client";

// Detail-page media figure for video examples.
//
// The server-rendered markup carries only the poster. The player mounts only
// after the visitor presses the poster; Googlebot executes JavaScript but does
// not click, so it never sees a <video> on this non-watch page. The dedicated
// /watch/<slug> page owns the auto-playing player and the VideoObject.
// The poster and player keep the media's own aspect ratio so nothing jumps.

import { useState } from "react";

export function MediaDetailPlay({
  posterSrc,
  posterAlt,
  videoSrc,
  width,
  height,
  label,
  watchHref
}: {
  posterSrc: string;
  posterAlt: string;
  videoSrc: string;
  width?: number;
  height?: number;
  label: string;
  watchHref?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const ratio = width && height ? `${width} / ${height}` : undefined;
  const mediaStyle = {
    display: "block",
    width: "100%",
    height: "auto",
    ...(ratio ? { aspectRatio: ratio } : {})
  };

  return (
    <div className="v-detail-play notranslate" translate="no">
      {/* The poster button stays mounted and is only hidden: mobile browsers
          with built-in translation rewrite the DOM, and removing a rewritten
          node makes React throw NotFoundError from removeChild. */}
      <button
        aria-hidden={mounted}
        aria-label={`Play ${label}`}
        className="v-detail-play-poster"
        onClick={() => setMounted(true)}
        style={mounted ? { display: "none" } : undefined}
        type="button"
      >
        <img
          alt={posterAlt}
          decoding="async"
          height={height}
          loading="eager"
          src={posterSrc}
          style={mediaStyle}
          width={width}
        />
        <span className="v-detail-play-cta">▶ Play video</span>
      </button>
      {mounted ? (
        <video
          aria-label={label}
          autoPlay
          controls
          height={height}
          loop
          muted
          playsInline
          poster={posterSrc || undefined}
          preload="metadata"
          src={videoSrc}
          style={mediaStyle}
          width={width}
        />
      ) : null}
      {watchHref ? <a className="v-detail-play-link" href={watchHref}>Open the standalone watch page →</a> : null}
    </div>
  );
}
