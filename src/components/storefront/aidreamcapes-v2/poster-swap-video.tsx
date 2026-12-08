"use client";

import { useState } from "react";

/**
 * Poster-first media slot for indexable landing sections.
 *
 * Google executes JavaScript and reports a post-hydration <video> on a page
 * that is not the clip's watch page as "video not on a watch page". The slot
 * keeps the poster in the SSR document and mounts the player only after the
 * visitor clicks the poster. The dedicated /watch/<slug> page remains the only
 * auto-playing page and the only page with VideoObject.
 *
 * The poster <img> is never removed. Mobile browsers with built-in
 * translation (UC Browser, Quark, and translated Safari pages) rewrite the
 * DOM and can move a React-managed node under a wrapper element; React then
 * throws `NotFoundError` from removeChild and the app error page replaces the
 * document. Keeping both nodes mounted and toggling `display` means React only
 * updates attributes and appends the player, operations that survive a
 * rewritten tree. The wrapper is display:contents so the slot keeps the exact
 * layout contract of the element it replaces.
 */
export function PosterSwapVideo({
  alt,
  className,
  controls = false,
  eager = false,
  height,
  poster,
  src,
  width
}: {
  alt: string;
  className?: string;
  /** Keep the native control bar on the mounted player (seek / mute). */
  controls?: boolean;
  eager?: boolean;
  height?: number;
  poster: string;
  src: string;
  width?: number;
}) {
  const [active, setActive] = useState(false);

  return (
    <span className="notranslate" style={{ display: "contents" }} translate="no">
      <img
        alt={alt}
        aria-label={`Play ${alt}`}
        className={className}
        decoding="async"
        height={height}
        loading={eager ? "eager" : "lazy"}
        onClick={() => setActive(true)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setActive(true);
          }
        }}
        role="button"
        src={poster}
        style={{ cursor: "pointer", ...(active ? { display: "none" } : {}) }}
        tabIndex={0}
        width={width}
      />
      {active ? (
        <video
          aria-label={alt}
          autoPlay
          className={className}
          controls={controls || undefined}
          height={height}
          loop
          muted
          playsInline
          poster={poster}
          preload="metadata"
          src={src}
          width={width}
        />
      ) : null}
    </span>
  );
}
