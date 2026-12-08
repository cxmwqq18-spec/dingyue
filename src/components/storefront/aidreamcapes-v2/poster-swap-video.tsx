"use client";

import { useEffect, useRef, useState } from "react";
import { isHomepagePath } from "./autoplay-home";

/**
 * Poster-first media slot for indexable landing sections.
 *
 * Google executes JavaScript and reports a post-hydration <video> on a page
 * that is not the clip's watch page as "video not on a watch page". The slot
 * keeps the poster in the SSR document on non-home pages and mounts the player
 * only after the visitor clicks. The homepage keeps its original autoplay
 * behavior. The dedicated /watch/<slug> page remains the only page with
 * VideoObject.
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
  const imageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    // Homepage keeps autoplay. Every other page waits for an explicit click.
    if (!isHomepagePath()) return;
    const element = imageRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setActive(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setActive(true);
        observer.disconnect();
      }
    }, { rootMargin: "240px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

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
        ref={imageRef}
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
