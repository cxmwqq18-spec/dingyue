export type TwinAsset = { id: string; label: string; mimeType: string; role?: string; subjectRole?: string; previewUrl: string; previewStatus?: string };
export type TwinActor = { actorId: string; name: string; imageUrl: string; gender?: string; ageRange?: string; languages?: string[]; voice: { refAudio?: string; voiceId?: string } };
export type TwinConsent = { id: string; workflow: string; actorId: string | null; sourceAssetId: string; revision: number; status: string; expiresAt?: string | null };
export type TwinJob = { id: string; workflow: string; actorId: string | null; consentId: string; consentRevision: number; status: string; revision: number; capabilityState: string; createdAt: string; result?: Record<string, unknown> | null; error?: string };
export type TwinCapabilities = { productionReady?: boolean; mockAvailable?: boolean; voiceTwin?: { state: string; available: boolean; reason?: string }; components?: { database?: { available: boolean; state?: string } }; database?: { available: boolean; state?: string }; [key: string]: unknown };

/** One image job started by the twin portrait generator (priced by twin_generator). */
export type TwinImageJob = { id: string; status: string; creditsReserved: number; createdAt: string; updatedAt: string };
export type TwinImageAsset = { id: string; jobId?: string | null; label?: string; mimeType?: string; previewUrl: string; downloadUrl?: string; previewStatus?: string; subjectRole?: string | null };
export type TwinImageQuote = { available: boolean; credits: number | null; quoteToken?: string; reason?: string; expiresAt?: string; providerId?: string };
export type TwinImageResult = { jobs: TwinImageJob[]; assets: TwinImageAsset[] };

/**
 * Fixed direction for the presenter portrait. The result must look like the
 * built-in system actors: a real, front-facing half-body headshot with a plain
 * background, so the same person can be reused as an AI presenter.
 */
export const TWIN_PORTRAIT_PROMPT = [
  "Turn the uploaded portrait into a presenter reference photo of the same adult person.",
  "Keep this exact face, hairstyle, hair color, skin tone and natural skin texture; do not change the person's age, gender or ethnicity.",
  "Half-body head-and-shoulders framing, facing the camera, looking straight ahead, relaxed neutral expression.",
  "Plain neutral background with soft even studio lighting, no props, no text, no logos, no watermarks.",
  "Photorealistic professional presenter headshot with sharp focus, accurate colors and natural skin detail."
].join(" ");

/**
 * Fixed direction for a presenter portrait placed into an uploaded scene.
 * The first reference image is the person; the second is the background.
 */
export const TWIN_SCENE_PROMPT = [
  "Place the exact adult person from the first image into the scene shown in the second image, as a presenter reference photo.",
  "Preserve the person's exact face, hairstyle, hair colour, skin tone, natural skin texture, age, gender and ethnicity from the first image; do not change or replace their face.",
  "Keep the same clothing and head-and-shoulders presenter framing from the first image, facing the camera, looking straight ahead, relaxed neutral expression.",
  "Use the scene or background from the second image, matching its lighting, depth and perspective so the person looks photographed in that place; keep the scene as the background.",
  "No text, no logos, no watermarks. Photorealistic professional presenter headshot with sharp focus, accurate colors and natural skin detail."
].join(" ");

/**
 * 生成主持人参考照用的生成模型（2026-12-15 owner 选 A）。
 *
 * 之前不传 modelId，走自动选择，结果落到最早建档的 `aliyun-image-superres`
 * （图像超分工具）——只会把上传图原样放大，不会按提示词重新生成单人参考照。
 * 固定为支持参考图编辑的 Gemini 3.1 Flash Image，保证换背景/构图并保留人脸。
 */
export const TWIN_PORTRAIT_MODEL = "gemini-3.1-flash-image";

/**
 * Request body for the shared image pipeline, priced by the twin_generator app.
 * When a scene photo is provided it is sent as the second reference image and
 * the fixed scene prompt is used; otherwise the portrait-only prompt is sent.
 */
export function twinImageBody(portraitUrl: string, sceneUrl?: string) {
  const hasScene = Boolean(sceneUrl);
  return {
    toolId: "custom",
    prompt: hasScene ? TWIN_SCENE_PROMPT : TWIN_PORTRAIT_PROMPT,
    assetUrls: hasScene ? [portraitUrl, sceneUrl as string] : [portraitUrl],
    aspect: "1:1",
    priceApp: "twin_generator",
    modelId: TWIN_PORTRAIT_MODEL
  } as const;
}

export function twinImageError(code?: string | null): string {
  if (!code) return "Portrait generation did not start. Try again in a moment.";
  if (/quote_(required|expired|changed|price_changed)/.test(code)) return "The price changed. Try again to see the current credit cost.";
  if (/insufficient_credits|subscription_required/.test(code)) return "You need 1 credit for this generation. Top up your balance and try again.";
  if (/image_reference_required|invalid_images|asset_not_owned|image_prompt_required/.test(code)) return "The selected portrait could not be used. Refresh and choose it again.";
  if (/twin_job_not_ready/.test(code)) return "This portrait is still being created.";
  if (/twin_output_missing/.test(code)) return "The portrait file is not ready yet. Try again in a moment.";
  if (/provider_unavailable|billing_configuration|composition_provider/.test(code)) return "Portrait generation is temporarily unavailable. Try again later.";
  if (/csrf/.test(code)) return "Your security token has expired. Reload this page before trying again.";
  if (/login|not_authenticated/.test(code)) return "Your session has ended. Log in again to continue.";
  if (/database|schema|storage_unavailable/.test(code)) return "Your portrait could not be saved right now. Try again in a moment.";
  if (/twin_generation_failed|generation_failed|dispatch|worker/.test(code)) return "Generation failed and your credit was refunded. Retry with the same portrait.";
  return "We could not create your portrait. Try again in a moment.";
}

export function twinImageStatus(job: TwinImageJob | null): string {
  if (!job) return "";
  if (["queued", "pending"].includes(job.status)) return "Queued";
  if (["running", "processing"].includes(job.status)) return "Generating";
  if (job.status === "succeeded") return "Ready";
  if (job.status === "failed") return "Failed · credit refunded";
  if (job.status === "cancelled") return "Cancelled · credit refunded";
  return "Status unavailable";
}

export function twinError(code: string, status?: number): string {
  if (/insufficient_credits|workspace_quote|quote_(required|expired|changed|price_changed)|^(image_|invalid_images|invalid_aspect|twin_)/.test(code)) return twinImageError(code);
  if (status === 401 || /login_required|not_authenticated/.test(code)) return "Your session has ended. Log in again to continue.";
  if (status === 409 || /revision_conflict/.test(code)) return "This profile changed in another window. Refresh to see the latest version before trying again.";
  if (/csrf/.test(code)) return "Your security token has expired. Reload this page before trying again.";
  if (/ffprobe|ffmpeg/.test(code)) return "Media checking is temporarily unavailable. Try again later or contact support; your saved profiles are kept.";
  if (/media_size/.test(code)) return "This recording is too large. Choose an audio file up to 20 MB.";
  if (/media_duration/.test(code)) return "Choose a recording longer than zero seconds and no longer than 5 minutes.";
  if (/media_invalid/.test(code)) return "This file could not be decoded. Try a playable WAV, MP3, M4A or FLAC recording.";
  if (/database|schema|storage_unavailable/.test(code)) return "AI Twin storage is not set up or is temporarily unavailable. Please try Refresh later; contact support if this continues.";
  if (status === 429) return "Too many requests. Wait a moment, then try again.";
  if (/consent.*(expired|revoked)/.test(code)) return "This permission is no longer active. Create a new request with your consent to continue.";
  if (/source|asset|audio|portrait/.test(code)) return "The selected media could not be used. Refresh and choose a readable file from your own uploads.";
  return "We could not complete this request. Your saved profiles are kept. Refresh and try again.";
}

export function twinStatus(job: TwinJob): string {
  if (job.status === "mock_complete") return "Simulation complete · no voice trained";
  if (job.status === "queued") return job.capabilityState === "mock_only" ? "Simulation queued" : "Queued";
  if (job.status === "running") return "Processing";
  if (job.status === "succeeded") return job.capabilityState === "mock_only" ? "Simulation complete · no voice trained" : "Processing complete";
  return ({ failed: "Request failed", cancelled: "Cancelled", deleted: "Deleted" } as Record<string, string>)[job.status] ?? "Status unavailable";
}

export function activeTwinConsent(consent: TwinConsent | undefined): boolean {
  return Boolean(consent?.status === "granted" && (!consent.expiresAt || Date.parse(consent.expiresAt) > Date.now()));
}

export function ownedTwinAssets(assets: TwinAsset[], kind: "image" | "audio"): TwinAsset[] {
  return assets.filter(asset => ["input", "training_input"].includes(asset.role ?? "input") && asset.mimeType.startsWith(`${kind}/`) && asset.previewUrl && asset.previewStatus !== "loading");
}

/** Portrait picker source. Assets uploaded through the AI Twin portrait
 * uploader are tagged subjectRole "twin_portrait" and are the real candidates;
 * older accounts that never used the tagged uploader keep seeing their general
 * image uploads so the picker never becomes mysteriously empty. */
export function preferredTwinPortraits(assets: TwinAsset[]): TwinAsset[] {
  // Only portraits uploaded for a twin request belong here. Falling back to the
  // whole asset library filled this grid with unrelated product photos.
  return ownedTwinAssets(assets, "image").filter(asset => asset.subjectRole === "twin_portrait");
}

const TWIN_IMAGE_SKIP_BYTES = 400 * 1024;
const TWIN_IMAGE_MAX_DIMENSION = 1600;
const TWIN_IMAGE_JPEG_QUALITY = 0.85;

type DecodedTwinImage = { width: number; height: number; source: CanvasImageSource; release: () => void };

async function decodeTwinImage(file: File): Promise<DecodedTwinImage | null> {
  if (typeof document === "undefined") return null;
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { width: bitmap.width, height: bitmap.height, source: bitmap, release: () => bitmap.close() };
    } catch {
      // Fall back to an <img> decode below.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("decode_failed"));
      element.src = url;
    });
    return { width: image.naturalWidth, height: image.naturalHeight, source: image, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

/**
 * Downscale large phone photos in the browser before uploading so slow
 * connections do not have to transfer several megabytes. Small files and
 * images the browser cannot decode are uploaded unchanged.
 */
export async function compressTwinImage(file: File): Promise<File> {
  if (file.size <= TWIN_IMAGE_SKIP_BYTES) return file;
  const decoded = await decodeTwinImage(file);
  if (!decoded) return file;
  try {
    if (!decoded.width || !decoded.height) return file;
    if (decoded.width <= TWIN_IMAGE_MAX_DIMENSION && decoded.height <= TWIN_IMAGE_MAX_DIMENSION) return file;
    const scale = Math.min(1, TWIN_IMAGE_MAX_DIMENSION / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(decoded.source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", TWIN_IMAGE_JPEG_QUALITY));
    if (!blob || blob.size >= file.size) return file;
    const name = `${file.name.replace(/\.[^.]+$/, "") || "upload"}.jpg`;
    return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
  } catch {
    return file;
  } finally {
    decoded.release();
  }
}
