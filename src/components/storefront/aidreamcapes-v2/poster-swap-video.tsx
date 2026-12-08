"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Poster-first media slot for indexable landing sections.
 *
 * Google executes JavaScript and reports a post-hydration <video> on a page
 * that is not the clip's watch page as "video not on a watch page". On
 * non-home pages the slot keeps the poster in the SSR document and mounts the
 * player only after the visitor clicks. The homepage autoplays on view: there
 * the poster is not a control, so nothing interactive is nested inside the
 * surrounding link or button. A visitor who asked for reduced motion gets a
 * paused player with its own controls instead of the automatic loop.
 * The dedicated /watch/<slug> page remains the only page with VideoObject.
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
  width,
  autoplayOnView = false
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
  /** Homepage slots autoplay on view and never render a play control. */
  autoplayOnView?: boolean;
}) {
  const [active, setActive] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    // Non-home pages mount the player only from the explicit play control.
    if (!autoplayOnView) return;
    const cleanup: Array<() => void> = [];
    const query = typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    if (query) {
      const applyPreference = () => setReducedMotion(query.matches);
      applyPreference();
      query.addEventListener("change", applyPreference);
      cleanup.push(() => query.removeEventListener("change", applyPreference));
    }
    const element = imageRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setActive(true);
      return () => cleanup.forEach((fn) => fn());
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setActive(true);
        observer.disconnect();
      }
    }, { rootMargin: "240px 0px" });
    observer.observe(element);
    cleanup.push(() => observer.disconnect());
    return () => cleanup.forEach((fn) => fn());
  }, [autoplayOnView]);

  // A visitor who switches to reduced motion after the clip mounted keeps the
  // player, but paused with its own controls.
  useEffect(() => {
    if (!reducedMotion) return;
    const video = videoRef.current;
    if (!video) return;
    video.controls = true;
    video.pause();
  }, [reducedMotion, active]);

  const interactive = !autoplayOnView;

  return (
    <span className="notranslate" style={{ display: "contents" }} translate="no">
      <img
        alt={alt}
        aria-label={interactive ? `Play ${alt}` : undefined}
        className={className}
        decoding="async"
        height={height}
        loading={eager ? "eager" : "lazy"}
        onClick={interactive ? () => setActive(true) : undefined}
        ref={imageRef}
        onKeyDown={interactive ? (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setActive(true);
          }
        } : undefined}
        role={interactive ? "button" : undefined}
        src={poster}
        style={interactive ? { cursor: "pointer", ...(active ? { display: "none" } : {}) } : (active ? { display: "none" } : undefined)}
        tabIndex={interactive ? 0 : undefined}
        width={width}
      />
      {active ? (
        <video
          aria-label={alt}
          autoPlay={!reducedMotion}
          className={className}
          controls={controls || reducedMotion || undefined}
          height={height}
          loop
          muted
          playsInline
          poster={poster}
          preload="metadata"
          ref={videoRef}
          src={src}
          width={width}
        />
      ) : null}
    </span>
  );
}
