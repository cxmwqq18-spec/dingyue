"use client";

import { useState } from "react";

type BlogVideoFacadeProps = {
  src: string;
  poster: string;
  alt: string;
  width?: number;
  height?: number;
  label: string;
};

/**
 * A blog article is not a watch page. Keep the initial HTML video-free so
 * Google does not treat the embedded clip as a video on a non-watch page;
 * mount the real player only after the reader asks for it.
 */
export function BlogVideoFacade({ src, poster, alt, width, height, label }: BlogVideoFacadeProps) {
  const [playing, setPlaying] = useState(false);

  if (!playing) {
    return (
      <button
        aria-label={`Play ${label}`}
        className="bdoc-video-facade"
        onClick={() => setPlaying(true)}
        type="button"
      >
        <img alt={alt} decoding="async" height={height} loading="lazy" src={poster} width={width} />
        <span className="bdoc-video-facade-play" aria-hidden="true" />
        <span className="bdoc-video-facade-label">Play example</span>
      </button>
    );
  }

  return (
    <video
      aria-label={label}
      autoPlay
      controls
      height={height}
      playsInline
      poster={poster}
      preload="none"
      src={src}
      width={width}
    />
  );
}
