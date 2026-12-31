/**
 * Guard provider downloads before they become customer video assets.
 * A relay can answer a content request with HTTP 200 HTML (dashboard/spa) or
 * a JSON error; those bytes must never be stored and billed as an MP4.
 */
export function isLikelyVideoBytes(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 4) return false;
  const ascii = (start: number, length: number) => {
    if (bytes.length < start + length) return "";
    let out = "";
    for (let index = 0; index < length; index += 1) out += String.fromCharCode(bytes[start + index] ?? 0);
    return out;
  };
  // MP4 / MOV / M4V: ....ftyp
  if (bytes.length >= 12 && ascii(4, 4) === "ftyp") return true;
  // WebM / Matroska: EBML header
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return true;
  // FLV
  if (ascii(0, 3) === "FLV") return true;
  // AVI: RIFF....AVI
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "AVI ") return true;
  // MPEG program stream
  if (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && (bytes[3] === 0xba || bytes[3] === 0xb3)) return true;
  // MPEG-TS packets
  if (bytes.length >= 189 && bytes[0] === 0x47 && bytes[188] === 0x47) return true;
  return false;
}

function videoExtensionFromUrl(url: string | undefined): string {
  if (!url) return "";
  const pathname = (() => {
    try {
      return new URL(url).pathname.toLowerCase();
    } catch {
      return url.split("?")[0]?.toLowerCase() ?? "";
    }
  })();
  if (pathname.endsWith(".webm")) return "video/webm";
  if (pathname.endsWith(".mov")) return "video/quicktime";
  if (pathname.endsWith(".flv")) return "video/x-flv";
  if (pathname.endsWith(".ts")) return "video/mp2t";
  if (pathname.endsWith(".mp4") || pathname.endsWith(".m4v")) return "video/mp4";
  return "";
}

export function validateVideoProviderDownload(params: {
  bytes: Uint8Array;
  contentType?: string | null;
  url?: string;
}): string {
  const declared = (params.contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (declared && !declared.startsWith("video/") && declared !== "application/octet-stream" && declared !== "binary/octet-stream") {
    throw new Error(`ai_provider_video_download_invalid_content_type_${declared.replace(/[^a-z0-9.+-]/g, "_").slice(0, 60)}`);
  }
  if (!isLikelyVideoBytes(params.bytes)) throw new Error("ai_provider_video_download_invalid_media");
  if (declared.startsWith("video/")) return declared;
  return videoExtensionFromUrl(params.url) || "video/mp4";
}
