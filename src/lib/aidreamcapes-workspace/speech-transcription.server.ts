import "server-only";

import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { workspaceAsrProvider } from "./provider";
import type { WorkspaceTask } from "./types";
import { WorkspaceError, type SubtitleCue } from "./types";

const run = promisify(execFile);
const MAX_CAPTION_CHARS = 60;
const MAX_MERGED_SECONDS = 6.5;

type RawSegment = { start: number; end: number; text: string };

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/gu, " ");
}

function splitLongSegment(segment: RawSegment, duration: number): RawSegment[] {
  const text = normalizeText(segment.text);
  if (!text) return [];
  if ([...text].length <= MAX_CAPTION_CHARS) return [{ ...segment, text }];
  const tokens = /\s/u.test(text) ? text.split(/\s+/u).filter(Boolean) : [...text];
  const chunks: string[] = [];
  let current = "";
  for (const token of tokens) {
    const candidate = current ? (/\s/u.test(text) ? `${current} ${token}` : `${current}${token}`) : token;
    if ([...candidate].length > MAX_CAPTION_CHARS && current) {
      chunks.push(current);
      current = token;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  const totalChars = Math.max(1, chunks.reduce((sum, chunk) => sum + [...chunk].length, 0));
  const start = Math.max(0, Math.min(duration, segment.start));
  const end = Math.max(start, Math.min(duration, segment.end));
  let cursor = start;
  return chunks.map((chunk, index) => {
    const share = ([...chunk].length / totalChars) * (end - start);
    const nextEnd = index === chunks.length - 1 ? end : Math.min(end, cursor + share);
    const item = { start: Math.round(cursor * 1000) / 1000, end: Math.round(Math.max(cursor + 0.05, nextEnd) * 1000) / 1000, text: chunk };
    cursor = item.end;
    return item;
  }).filter((item) => item.end > item.start);
}

export function normalizeTranscriptSegments(raw: RawSegment[], duration: number): SubtitleCue[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const split = raw.flatMap((segment) => {
    if (!Number.isFinite(segment.start) || !Number.isFinite(segment.end)) return [];
    const start = Math.max(0, Math.min(duration, segment.start));
    const end = Math.max(0, Math.min(duration, segment.end));
    if (end - start < 0.05) return [];
    return splitLongSegment({ start, end, text: normalizeText(segment.text) }, duration);
  }).sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: RawSegment[] = [];
  for (const segment of split) {
    const last = merged[merged.length - 1];
    const lastEndsSentence = last ? /[.!?。！？]$/u.test(last.text) : false;
    if (last && !lastEndsSentence && [...last.text].length + 1 + [...segment.text].length <= MAX_CAPTION_CHARS && segment.end - last.start <= MAX_MERGED_SECONDS) {
      last.text = normalizeText(`${last.text} ${segment.text}`);
      last.end = segment.end;
      continue;
    }
    merged.push({ ...segment });
  }
  const cues: SubtitleCue[] = [];
  let previousEnd = 0;
  for (const segment of merged) {
    let start = Math.max(segment.start, previousEnd);
    const end = Math.min(duration, segment.end);
    if (end - start < 0.15) continue;
    if (start > duration) break;
    if (start < previousEnd) start = previousEnd;
    const text = normalizeText(segment.text);
    if (!text) continue;
    cues.push({ start: Math.round(start * 1000) / 1000, end: Math.round(end * 1000) / 1000, text });
    previousEnd = end;
  }
  return cues;
}

async function extractAudioWav(file: string, duration: number, wavPath: string): Promise<void> {
  const bin = process.env.AIVIDEOSUGC_FFMPEG_BIN?.trim() || "ffmpeg";
  try {
    await run(bin, [
      "-hide_banner", "-nostdin", "-y", "-i", file,
      "-t", String(duration), "-vn", "-ac", "1", "-ar", "16000", wavPath
    ], { timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new WorkspaceError("workspace_ffmpeg_unavailable", 503);
    throw new WorkspaceError("workspace_speech_recognition_failed", 502);
  }
}

async function transcribeWithWhisperCli(file: string, language: string, duration: number, bin: string, model: string): Promise<SubtitleCue[]> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "workspace-whisper-"));
  try {
    const wavPath = path.join(tempDir, "audio.wav");
    await extractAudioWav(file, duration, wavPath);
    const binDir = path.dirname(bin);
    const ldLibraryPath = [binDir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
    let stdout = "";
    try {
      const result = await run(bin, [
        model,
        wavPath,
        /^[a-z]{2}$/u.test(language) ? language : "auto",
        "48"
      ], {
        timeout: 180_000,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, ...(ldLibraryPath ? { LD_LIBRARY_PATH: ldLibraryPath } : {}) }
      });
      stdout = result.stdout;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new WorkspaceError("workspace_speech_recognition_unavailable", 503);
      throw new WorkspaceError("workspace_speech_recognition_failed", 502);
    }
    let parsed: { transcription?: Array<{ offsets?: { from?: number; to?: number }; text?: string }> };
    try {
      parsed = JSON.parse(stdout.trim());
    } catch {
      throw new WorkspaceError("workspace_speech_recognition_failed", 502);
    }
    const segments: RawSegment[] = (parsed.transcription ?? []).map((item) => ({
      start: Number(item.offsets?.from ?? NaN) / 1000,
      end: Number(item.offsets?.to ?? NaN) / 1000,
      text: String(item.text ?? "")
    }));
    return normalizeTranscriptSegments(segments, duration);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function transcribeWithProvider(file: string, language: WorkspaceTask["input"]["options"]["language"], duration: number): Promise<SubtitleCue[]> {
  const provider = await workspaceAsrProvider();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "workspace-asr-"));
  try {
    const wavPath = path.join(tempDir, "audio.wav");
    await extractAudioWav(file, duration, wavPath);
    const bytes = await fs.readFile(wavPath);
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(bytes)], { type: "audio/wav" }), "clip.wav");
    form.set("model", process.env.AIVIDEOSUGC_ASR_MODEL?.trim() || "whisper-1");
    form.set("language", language);
    form.set("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "segment");
    const base = provider.aiUrl.replace(/\/+$/u, "").replace(/\/(?:chat\/completions|audio\/transcriptions)$/u, "");
    const response = await fetch(`${base.endsWith("/v1") ? base : `${base}/v1`}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${provider.apiKey}` },
      body: form,
      signal: AbortSignal.timeout(120_000),
      cache: "no-store"
    });
    if (!response.ok) throw new WorkspaceError("workspace_speech_recognition_failed", 502);
    const payload = await response.json() as { segments?: Array<{ start?: number; end?: number; text?: string }> };
    const segments: RawSegment[] = (payload.segments ?? []).map((segment) => ({
      start: Number(segment.start ?? NaN),
      end: Number(segment.end ?? NaN),
      text: String(segment.text ?? "")
    }));
    return normalizeTranscriptSegments(segments, duration);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function transcribeRenderedAudio(file: string, language: WorkspaceTask["input"]["options"]["language"], duration: number): Promise<SubtitleCue[]> {
  const whisperBin = process.env.AIVIDEOSUGC_WHISPER_BIN?.trim();
  const whisperModel = process.env.AIVIDEOSUGC_WHISPER_MODEL?.trim();
  if (whisperBin && whisperModel) {
    return transcribeWithWhisperCli(file, language, duration, whisperBin, whisperModel);
  }
  if (process.env.AIVIDEOSUGC_ASR_PROVIDER_ID?.trim()) {
    return transcribeWithProvider(file, language, duration);
  }
  throw new WorkspaceError("workspace_speech_recognition_unavailable", 503);
}
