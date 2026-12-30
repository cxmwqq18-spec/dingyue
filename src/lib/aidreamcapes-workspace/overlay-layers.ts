export type OverlayLayerKind = "brand" | "cta" | "logo";

export type OverlayLayerStyle = "plain" | "box" | "solid" | "outline";

export interface OverlayLayer {
  id: string;
  kind: OverlayLayerKind;
  text: string;
  subtext: string;
  assetId: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  color: string;
  backgroundColor: string;
  backgroundOpacity: number;
  borderColor: string;
  borderWidth: number;
  padding: number;
  opacity: number;
  style: OverlayLayerStyle;
  start?: number;
  end?: number;
}

export const MAX_OVERLAY_LAYERS = 3;
export const OVERLAY_LAYER_KINDS: OverlayLayerKind[] = ["brand", "cta", "logo"];
export const OVERLAY_TEXT_LIMITS = { brand: 120, brandSubtext: 100, cta: 60 } as const;

export function defaultOverlayLayer(kind: OverlayLayerKind, id = `layer-${kind}`): OverlayLayer {
  if (kind === "logo") {
    return {
      id,
      kind,
      text: "",
      subtext: "",
      assetId: "",
      x: 0.84,
      y: 0.16,
      width: 0.2,
      fontSize: 0.05,
      color: "#ffffff",
      backgroundColor: "#000000",
      backgroundOpacity: 0,
      borderColor: "#000000",
      borderWidth: 0,
      padding: 0,
      opacity: 1,
      style: "plain"
    };
  }
  if (kind === "cta") {
    return {
      id,
      kind,
      text: "Shop now",
      subtext: "",
      assetId: "",
      x: 0.5,
      y: 0.86,
      width: 0.2,
      fontSize: 0.045,
      color: "#ffffff",
      backgroundColor: "#6035ff",
      backgroundOpacity: 0.95,
      borderColor: "#ffffff",
      borderWidth: 0,
      padding: 18,
      opacity: 1,
      style: "solid"
    };
  }
  return {
    id,
    kind,
    text: "Your brand",
    subtext: "",
    assetId: "",
    x: 0.5,
    y: 0.14,
    width: 0.2,
    fontSize: 0.055,
    color: "#ffffff",
    backgroundColor: "#000000",
    backgroundOpacity: 0.55,
    borderColor: "#000000",
    borderWidth: 2,
    padding: 10,
    opacity: 1,
    style: "plain"
  };
}

export function overlayKindLabel(kind: OverlayLayerKind): string {
  return kind === "brand" ? "品牌文案" : kind === "cta" ? "CTA 按钮" : "Logo / 图标";
}

export function hexWithOpacity(color: string, opacity: number): string {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(color) ? color.slice(1) : "000000";
  const alpha = Number.isFinite(opacity) ? Math.max(0, Math.min(1, opacity)) : 1;
  return `rgba(${parseInt(normalized.slice(0, 2), 16)}, ${parseInt(normalized.slice(2, 4), 16)}, ${parseInt(normalized.slice(4, 6), 16)}, ${alpha.toFixed(2)})`;
}

export function isOverlayLayerActive(layer: OverlayLayer, time: number, duration: number): boolean {
  const start = layer.start ?? 0;
  const end = layer.end ?? duration;
  return time >= start - 0.01 && time <= end + 0.01;
}
