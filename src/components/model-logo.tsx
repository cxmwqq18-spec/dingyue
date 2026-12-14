/**
 * Brand marks for model families.
 *
 * Families store a small key (`seedance`, `kling`, …) instead of an image URL,
 * so the workspace never depends on a third-party asset host and a logo cannot
 * 404 after an upload is cleaned. Drawable marks are inline Simple Icons paths
 * (CC0) tinted with `currentColor`; brands whose official mark is a coloured
 * app tile ship as a local file under `public/assets/model-logos/` and are
 * painted as a background image, so the site still serves them itself. A brand
 * without a mark falls back to a monogram tile.
 */
export type ModelLogoKey =
  | "seedance" | "kling" | "openai" | "gemini" | "google" | "wan" | "minimax" | "xai"
  | "vidu" | "pixverse" | "qwen" | "flux" | "magi" | "happyhorse" | "meta" | "midjourney" | "generic";

type BrandMark = {
  label: string;
  title: string;
  /** Inline path, drawn with `currentColor`. */
  path?: string;
  /** Locally served brand asset (SVG/PNG app tile). */
  src?: string;
  monogram?: string;
  color?: string;
};

const BRANDS: Record<string, BrandMark> = {
  openai: {
    label: "OpenAI",
    title: "OpenAI",
    path: "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"
  },
  google: {
    label: "Google",
    title: "Google",
    path: "M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
  },
  gemini: {
    label: "Gemini",
    title: "Google",
    path: "M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"
  },
  // Seedance / 即梦 (ByteDance): the paper-plane spark shown in the official
  // 即梦 AI picker, not the ByteDance corporate mark.
  seedance: {
    label: "Seedance",
    title: "Seedance",
    path: "M2 21 23 12 2 3v6.8L17 12 2 14.2V21Z"
  },
  kling: {
    label: "Kling",
    title: "Kling",
    path: "M12 3a9 9 0 1 0 9 9h-3.4A5.6 5.6 0 1 1 12 6.4V3Z"
  },
  wan: {
    label: "Wan",
    title: "Wan",
    path: "M2.4 14.1c2.9-4.8 5.8 4.8 8.7 0s5.8 4.8 8.7 0v3.3c-2.9 4.8-5.8-4.8-8.7 0s-5.8-4.8-8.7 0v-3.3Z"
  },
  minimax: {
    label: "MiniMax",
    title: "MiniMax",
    path: "M11.43 3.92a.86.86 0 1 0-1.718 0v14.236a1.999 1.999 0 0 1-3.997 0V9.022a.86.86 0 1 0-1.718 0v3.87a1.999 1.999 0 0 1-3.997 0V11.49a.57.57 0 0 1 1.139 0v1.404a.86.86 0 0 0 1.719 0V9.022a1.999 1.999 0 0 1 3.997 0v9.134a.86.86 0 0 0 1.719 0V3.92a1.998 1.998 0 1 1 3.996 0v11.788a.57.57 0 1 1-1.139 0zm10.572 3.105a2 2 0 0 0-1.999 1.997v7.63a.86.86 0 0 1-1.718 0V3.923a1.999 1.999 0 0 0-3.997 0v16.16a.86.86 0 0 1-1.719 0V18.08a.57.57 0 1 0-1.138 0v2a1.998 1.998 0 0 0 3.996 0V3.92a.86.86 0 0 1 1.719 0v12.73a1.999 1.999 0 0 0 3.996 0V9.023a.86.86 0 1 1 1.72 0v6.686a.57.57 0 0 0 1.138 0V9.022a2 2 0 0 0-1.998-1.997"
  },
  // xAI / Grok: the X wordmark glyph shipped by Simple Icons.
  xai: {
    label: "xAI",
    title: "xAI",
    path: "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"
  },
  // Locally served official brand tiles. Each file lives in
  // public/assets/model-logos/ so the workspace never hotlinks a vendor host.
  vidu: { label: "Vidu", title: "Vidu", src: "/assets/model-logos/vidu.svg" },
  pixverse: { label: "PixVerse", title: "PixVerse", src: "/assets/model-logos/pixverse.svg" },
  qwen: { label: "Qwen", title: "Qwen", src: "/assets/model-logos/qwen.svg" },
  flux: { label: "FLUX", title: "FLUX", src: "/assets/model-logos/flux.svg" },
  magi: { label: "MAGI", title: "MAGI", src: "/assets/model-logos/magi.svg" },
  happyhorse: { label: "HappyHorse", title: "HappyHorse", src: "/assets/model-logos/happyhorse.png" },
  generic: { label: "Generic", title: "Model", monogram: "M", color: "#667085" }
};

/**
 * 2026-12-14 owner request: reuse the icon set published by the relay's model
 * square so the picker shows exactly the marks customers see upstream. The
 * files are自托管在 public/assets/model-logos（带宽高、含渐变），不热链第三方。
 */
Object.assign(BRANDS, {
  openai: { label: "OpenAI", title: "OpenAI", src: "/assets/model-logos/openai.svg" },
  gemini: { label: "Gemini", title: "Google", src: "/assets/model-logos/gemini.svg" },
  google: { label: "Google", title: "Google", src: "/assets/model-logos/gemini.svg" },
  seedance: { label: "Seedance", title: "Doubao / Seedance", src: "/assets/model-logos/doubao.svg" },
  kling: { label: "Kling", title: "Kling", src: "/assets/model-logos/kling.svg" },
  minimax: { label: "MiniMax", title: "MiniMax", src: "/assets/model-logos/minimax.svg" },
  xai: { label: "xAI", title: "Grok", src: "/assets/model-logos/grok.svg" },
  happyhorse: { label: "HappyHorse", title: "Hedra", src: "/assets/model-logos/hedra.svg" },
  meta: { label: "Meta", title: "Meta", src: "/assets/model-logos/meta.svg" },
  midjourney: { label: "Midjourney", title: "Midjourney", src: "/assets/model-logos/midjourney.svg" }
} satisfies Record<string, BrandMark>);

/** Select options for the admin group editor. */
export const MODEL_LOGO_OPTIONS: Array<{ value: ModelLogoKey; label: string }> = [
  { value: "seedance", label: "Seedance / ByteDance" },
  { value: "kling", label: "Kling / Kuaishou" },
  { value: "minimax", label: "MiniMax" },
  { value: "openai", label: "OpenAI / GPT Image" },
  { value: "google", label: "Google / Nano Banana" },
  { value: "gemini", label: "Gemini" },
  { value: "wan", label: "Wan / Alibaba" },
  { value: "qwen", label: "Qwen / Alibaba" },
  { value: "xai", label: "xAI / Grok" },
  { value: "vidu", label: "Vidu" },
  { value: "pixverse", label: "PixVerse" },
  { value: "magi", label: "MAGI / Sand AI" },
  { value: "happyhorse", label: "HappyHorse / Alibaba" },
  { value: "flux", label: "FLUX / Black Forest Labs" },
  { value: "meta", label: "Meta / Muse" },
  { value: "midjourney", label: "Midjourney" },
  { value: "generic", label: "通用（字母占位）" }
];

/**
 * Model groups sometimes store an empty or stale logo key while the model
 * name still identifies the brand ("Grok Imagine Video", "Seedance 2.0"). Fall
 * back to a keyword match so a mark is shown instead of a plain monogram.
 */
const NAME_KEYWORDS: Array<[RegExp, string]> = [
  [/seedance|seedream|jimeng|即梦/, "seedance"],
  [/kling|kuaishou|可灵/, "kling"],
  [/veo|gemini|imagen/, "gemini"],
  [/nanobanana|nano ?banana/, "google"],
  [/grok|xai/, "xai"],
  [/wan\b|wanx|通义|阿里/, "wan"],
  [/qwen|千问/, "qwen"],
  [/minimax|hailuo|海螺/, "minimax"],
  [/vidu/, "vidu"],
  [/pixverse/, "pixverse"],
  [/magi/, "magi"],
  [/happy ?horse|快乐马/, "happyhorse"],
  [/flux|black ?forest/, "flux"],
  [/muse/, "meta"],
  [/midjourney|(^|[\s_-])mj([\s_-]|$)/, "midjourney"],
  [/gpt|dall-?e|openai|sora/, "openai"]
];

function resolveBrandKey(name?: string | null): string {
  const raw = (name ?? "").trim().toLowerCase();
  if (raw && BRANDS[raw]) return raw;
  for (const [pattern, key] of NAME_KEYWORDS) if (pattern.test(raw)) return key;
  return "generic";
}

/**
 * True when a real brand mark exists, so a caller can fall back to a generic
 * icon (or nothing) instead of painting a monogram.
 */
export function hasModelMark(name?: string | null): boolean {
  return resolveBrandKey(name) !== "generic";
}

export function ModelLogo({ name, size = 20, className }: { name?: string | null; size?: number; className?: string }) {
  const key = resolveBrandKey(name);
  const brand = BRANDS[key] ?? BRANDS.generic;
  if (brand.src) {
    // A background image keeps the tile sharp at 18–20px without an <img>
    // element, and the artwork (a self-contained app tile) stays legible on
    // both light and dark surfaces.
    return (
      <span
        aria-hidden="true"
        className={className}
        style={{
          backgroundImage: `url(${brand.src})`,
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
          // A white plate keeps single-colour marks (OpenAI, Grok, Midjourney,
          // Hedra, FLUX) readable on the dark workspace theme, the same way the
          // relay model square renders them.
          backgroundColor: "#fff",
          backgroundSize: "78%",
          borderRadius: Math.round(size * 0.24),
          display: "inline-block",
          height: size,
          width: size
        }}
      />
    );
  }
  if (brand.path) {
    return (
      <svg aria-hidden="true" className={className} fill="currentColor" height={size} viewBox="0 0 24 24" width={size}>
        <title>{brand.title}</title>
        <path d={brand.path} />
      </svg>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{
        alignItems: "center", background: brand.color ?? "#667085", borderRadius: Math.max(4, Math.round(size / 4)),
        color: "#fff", display: "inline-flex", fontSize: Math.round(size * 0.55), fontWeight: 700,
        height: size, justifyContent: "center", lineHeight: 1, width: size
      }}
    >{brand.monogram ?? "M"}</span>
  );
}
