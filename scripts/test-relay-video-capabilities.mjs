#!/usr/bin/env node
// Unit-level assertions for the upstream `video_settings` → channel capability mapping.
// Runs the pure module directly (Node type stripping), no database involved.
import {
  parseRelayVideoSettings,
  planRelayVideoCapabilityUpdate,
  isDenseDurationList,
  RELAY_SELLABLE_RESOLUTIONS
} from "../src/lib/relay-video-capabilities.ts";

let failures = 0;
const check = (name, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  const ok = a === e;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : `\n     expected ${e}\n     actual   ${a}`}`);
};

// ---------------------------------------------------------------------------
// Upstream rows (shapes published by /api/pricing `video_settings`).
// ---------------------------------------------------------------------------
const ROWS = [
  {
    id: "viduq4",
    billingMode: "per_second",
    settings: {
      duration_options: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
      resolution_options: ["540p", "720p", "1080p", "2k", "4k"],
      aspect_ratio_options: ["16:9", "9:16", "1:1"],
      max_image_refs: 15,
      max_video_refs: 0,
      max_audio_refs: 3
    },
    expected: { durations: [3, 5, 6, 8, 10, 15, 16], min: 3, max: 16, mode: "range", resolutions: ["540p", "720p", "1080p"], images: 15, videos: 0, audios: 3 },
    filtered: ["2k", "4k"]
  },
  {
    id: "minimax-hailuo-2-3",
    billingMode: "per_second",
    settings: {
      duration_options: [6, 10],
      resolution_options: ["768p"],
      aspect_ratio_options: ["16:9", "9:16"],
      max_image_refs: 2,
      max_video_refs: 0,
      max_audio_refs: 0
    },
    expected: { durations: [6, 10], min: null, max: null, mode: "tiers", resolutions: ["768p"], images: 2, videos: 0, audios: 0 },
    filtered: []
  },
  {
    id: "veo-3.1",
    billingMode: "per_request",
    settings: {
      duration_options: [8],
      resolution_options: ["720p", "1080p"],
      aspect_ratio_options: ["16:9", "9:16"],
      max_image_refs: 3,
      max_video_refs: 0,
      max_audio_refs: 0
    },
    expected: { durations: [8], min: null, max: null, mode: "tiers", resolutions: ["720p", "1080p"], images: 3, videos: 0, audios: 0 },
    filtered: []
  },
  {
    id: "kling-v3",
    billingMode: "per_request",
    settings: {
      duration_options: [5, 10, 15],
      resolution_options: ["720p", "1080p"],
      aspect_ratio_options: ["16:9", "9:16", "1:1"],
      max_image_refs: 4,
      max_video_refs: 1,
      max_audio_refs: 0
    },
    expected: { durations: [5, 10, 15], min: null, max: null, mode: "tiers", resolutions: ["720p", "1080p"], images: 4, videos: 1, audios: 0 },
    filtered: []
  },
  {
    id: "seedance-2.5",
    billingMode: "per_second",
    settings: {
      duration_options: Array.from({ length: 27 }, (_, index) => index + 4),
      resolution_options: ["480p", "720p", "1080p", "4k"],
      aspect_ratio_options: ["16:9", "9:16", "1:1", "21:9", "adaptive"],
      max_image_refs: 9,
      max_video_refs: 3,
      max_audio_refs: 3
    },
    expected: { durations: [4, 5, 6, 8, 10, 15, 30], min: 4, max: 30, mode: "range", resolutions: ["480p", "720p", "1080p"], images: 9, videos: 3, audios: 3 },
    filtered: ["4k"],
    droppedAspects: ["21:9", "adaptive"]
  },
  {
    id: "wan-3.0",
    billingMode: "per_second",
    settings: {
      duration_options: Array.from({ length: 29 }, (_, index) => index + 2),
      resolution_options: ["1080p"],
      aspect_ratio_options: ["16:9", "9:16", "1:1"],
      max_image_refs: 10,
      max_video_refs: 3,
      max_audio_refs: 3
    },
    // 上游 2–30，工作台从 3 秒起卖，因此窗口夹紧到 3–30。
    expected: { durations: [3, 5, 6, 8, 10, 15, 30], min: 3, max: 30, mode: "range", resolutions: ["1080p"], images: 10, videos: 3, audios: 3 },
    filtered: []
  }
];

for (const row of ROWS) {
  const parsed = parseRelayVideoSettings({ videoSettings: row.settings, billingMode: row.billingMode });
  if (!parsed) {
    check(`${row.id}: parses`, false, true);
    continue;
  }
  const c = parsed.capabilities;
  check(`${row.id}: durations/min/max/mode`, [c.durations, c.minDuration, c.maxDuration, c.durationMode],
    [row.expected.durations, row.expected.min, row.expected.max, row.expected.mode]);
  check(`${row.id}: resolutions`, c.resolutions, row.expected.resolutions);
  check(`${row.id}: filtered resolutions`, parsed.filteredResolutions, row.filtered);
  check(`${row.id}: refs`, [c.maxImagesPerRequest, c.maxVideoInputs, c.maxAudioInputs],
    [row.expected.images, row.expected.videos, row.expected.audios]);
  if (row.droppedAspects) check(`${row.id}: dropped aspects`, parsed.droppedAspects, row.droppedAspects);
}

// ---------------------------------------------------------------------------
// Hard rules
// ---------------------------------------------------------------------------
check("missing video_settings → null (keep current capabilities)",
  parseRelayVideoSettings({ videoSettings: undefined, billingMode: "per_second" }), null);
check("empty video_settings object → null",
  parseRelayVideoSettings({ videoSettings: {}, billingMode: "per_second" }), null);
check("dense detection: 3..16", isDenseDurationList([3, 4, 5, 6, 7, 8]), true);
check("dense detection: 5/10/15", isDenseDurationList([5, 10, 15]), false);
// 稀疏列表（哪怕值很多）不是“任意秒”，否则 muse 的 1..10+20..60 会变成 1-60 窗口。
check("dense detection: sparse values are not a window", isDenseDurationList([4, 6, 8, 10, 12, 14, 16, 18]), false);

// A per-request channel never gets a free duration window, even with a dense list.
const perRequestDense = parseRelayVideoSettings({
  videoSettings: { duration_options: [4, 5, 6, 7, 8, 9, 10], max_image_refs: 1 },
  billingMode: "per_request"
});
check("per-request + dense list → tiers, no window",
  [perRequestDense.capabilities.minDuration, perRequestDense.capabilities.maxDuration, perRequestDense.capabilities.durationMode],
  [null, null, "tiers"]);

// Discrete lists stay discrete; out-of-window values are clamped to 3..30.
const clamped = parseRelayVideoSettings({
  videoSettings: { duration_options: [1, 15, 45, 15] },
  billingMode: "per_second"
});
check("discrete list clamped to 3..30 and deduped", clamped.capabilities.durations, [3, 15, 30]);
check("clamped values reported", clamped.clampedDurations, [1, 45]);

// Strings / camelCase are tolerated the same way.
const loose = parseRelayVideoSettings({
  videoSettings: {
    durationOptions: ["6", "10"],
    resolutionOptions: ["720P", "2K"],
    aspectRatioOptions: ["16x9", "1:1"],
    maxImageRefs: "4",
    maxAudioRefs: "2"
  },
  billingMode: "per_request"
});
check("camelCase + string values", [loose.capabilities.durations, loose.capabilities.resolutions, loose.capabilities.aspectRatios,
  loose.capabilities.maxImagesPerRequest, loose.capabilities.maxVideoInputs, loose.capabilities.maxAudioInputs],
[([6, 10]), ["720p"], ["16:9", "1:1"], 4, null, 2]); // 未发布的参考上限为 null（同步保留现有值）

// ---------------------------------------------------------------------------
// Merge with the existing row: only published dimensions move; refs default to 0.
// ---------------------------------------------------------------------------
const current = {
  videoDurations: [6, 10, 15],
  minDuration: 4,
  maxDuration: 15,
  videoAspectRatios: ["9:16", "1:1", "16:9"],
  videoResolutions: ["480p", "720p", "1080p"],
  maxImagesPerRequest: 9,
  maxVideoInputs: 3,
  maxAudioInputs: 3
};

const viduq4Merge = planRelayVideoCapabilityUpdate({
  parse: parseRelayVideoSettings({ videoSettings: ROWS[0].settings, billingMode: "per_second" }),
  current
});
check("merge: viduq4 changed fields", viduq4Merge.changed, ["durations", "resolutions", "maxImagesPerRequest", "maxVideoInputs"]);
check("merge: viduq4 target", [viduq4Merge.videoDurations, viduq4Merge.minDuration, viduq4Merge.maxDuration, viduq4Merge.videoResolutions],
  [[3, 5, 6, 8, 10, 15, 16], 3, 16, ["540p", "720p", "1080p"]]);

// Only reference limits published: durations/aspects/resolutions must survive.
const refsOnly = planRelayVideoCapabilityUpdate({
  parse: parseRelayVideoSettings({ videoSettings: { max_image_refs: 2, max_video_refs: 0, max_audio_refs: 0 }, billingMode: "per_request" }),
  current
});
check("merge: refs-only keeps existing durations/aspects/resolutions",
  [refsOnly.videoDurations, refsOnly.minDuration, refsOnly.maxDuration, refsOnly.videoAspectRatios, refsOnly.videoResolutions],
  [[6, 10, 15], 4, 15, ["9:16", "1:1", "16:9"], ["480p", "720p", "1080p"]]);
check("merge: refs-only changes only the three limits",
  refsOnly.changed, ["maxImagesPerRequest", "maxVideoInputs", "maxAudioInputs"]);

// Unsellable-only resolution list must not wipe the sellable ones.
const unsellable = planRelayVideoCapabilityUpdate({
  parse: parseRelayVideoSettings({
    videoSettings: { duration_options: [5], resolution_options: ["2k", "4k"], aspect_ratio_options: ["16:9"] },
    billingMode: "per_request"
  }),
  current
});
check("merge: 2k/4k only keeps existing resolutions and reports them",
  [unsellable.videoResolutions, unsellable.filteredResolutions], [["480p", "720p", "1080p"], ["2k", "4k"]]);
check("merge: sellable allowlist constant", RELAY_SELLABLE_RESOLUTIONS, ["360p", "480p", "540p", "720p", "768p", "1080p"]);

// Idempotency: merging the same parse twice yields no further changes.
const again = planRelayVideoCapabilityUpdate({
  parse: parseRelayVideoSettings({ videoSettings: ROWS[0].settings, billingMode: "per_second" }),
  current: {
    videoDurations: viduq4Merge.videoDurations,
    minDuration: viduq4Merge.minDuration,
    maxDuration: viduq4Merge.maxDuration,
    videoAspectRatios: viduq4Merge.videoAspectRatios,
    videoResolutions: viduq4Merge.videoResolutions,
    maxImagesPerRequest: viduq4Merge.maxImagesPerRequest,
    maxVideoInputs: viduq4Merge.maxVideoInputs,
    maxAudioInputs: viduq4Merge.maxAudioInputs
  }
});
check("merge is idempotent", again.changed, []);

console.log(failures ? `\n${failures} FAILED` : "\nall capability mapping assertions passed");
process.exit(failures ? 1 : 0);
