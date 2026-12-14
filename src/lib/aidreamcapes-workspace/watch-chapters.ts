import trialSlugs from "./watch-view-trial-slugs.json";

export type PromptChapter = { time: string; title: string; line?: string };

export type WatchChapter = { time: string; title: string };
export type WatchTranscriptLine = { time: string; line: string };

export type WatchPageContent = {
  summary?: string;
  chapters: WatchChapter[];
  transcript: WatchTranscriptLine[];
  source: "stored" | "derived";
};

/**
 * Trial allowlist: every watch page that is not yet indexed at the 2026-12-14
 * baseline. Indexed watch pages are intentionally excluded so their rendered
 * output stays unchanged.
 */
export const WATCH_VIEW_TRIAL_SLUGS: ReadonlySet<string> = new Set(trialSlugs);

/**
 * The video prompt already carries the shot timing and spoken lines. The watch
 * page uses that structure for its chapters and transcript instead of
 * re-publishing the full prompt, which belongs on the detail page.
 */
export function parsePromptChapters(prompt: string | undefined): {
  chapters: PromptChapter[];
  transcript: PromptChapter[];
} {
  if (!prompt) return { chapters: [], transcript: [] };
  const chapters: PromptChapter[] = [];
  const transcript: PromptChapter[] = [];
  const shotRe = /Shot(?:\s+\d+)?\s*\[([^\]]+)\]\s*([\s\S]*?)(?=Shot(?:\s+\d+)?\s*\[|$)/gi;
  let match: RegExpExecArray | null;
  while ((match = shotRe.exec(prompt))) {
    const time = match[1].trim();
    const body = match[2].trim();
    const lineMatch = body.match(/(?:He says|She says|They say|Spoken line|Voiceover|To camera)\s*[:：]?\s*[“"]([^”"]+)[”"]/i)
      ?? body.match(/(?:He says|She says|They say|Spoken line|Voiceover|To camera)\s*[:：]?\s*([^\n]+)/i);
    const line = lineMatch?.[1]?.trim().replace(/\s+/g, " ");
    const description = body.split(/(?:He says|She says|They say|Spoken line|Voiceover|To camera)\s*[:：]/i)[0].trim().replace(/\s+/g, " ");
    const firstSentence = description.split(/(?<=[.!?])\s/)[0] ?? description;
    const title = firstSentence.length > 90 ? `${firstSentence.slice(0, 87).trimEnd()}…` : firstSentence;
    chapters.push({ time, title: title || `Shot ${match[1]}` });
    if (line) transcript.push({ time, title: line });
  }
  return { chapters, transcript };
}

/**
 * Build the watch-page view model. A stored `watch` block wins; otherwise the
 * prompt is parsed at render time. The detail page never receives this object.
 */
export function buildWatchPageContent(card: {
  prompt?: string;
  video?: { watchContent?: { summary?: string; bestFor?: string[]; steps?: string[] } };
  watch?: {
    summary?: string;
    chapters?: { time: string; title: string }[];
    transcript?: { time: string; line: string }[];
  };
}): WatchPageContent {
  if (card.watch) {
    return {
      summary: card.watch.summary ?? card.video?.watchContent?.summary,
      chapters: card.watch.chapters ?? [],
      transcript: card.watch.transcript ?? [],
      source: "stored"
    };
  }
  const parsed = parsePromptChapters(card.prompt);
  return {
    summary: card.video?.watchContent?.summary,
    chapters: parsed.chapters.map(({ time, title }) => ({ time, title })),
    transcript: parsed.transcript
      .filter((item): item is PromptChapter & { title: string } => Boolean(item.title))
      .map(({ time, title }) => ({ time, line: title })),
    source: "derived"
  };
}
