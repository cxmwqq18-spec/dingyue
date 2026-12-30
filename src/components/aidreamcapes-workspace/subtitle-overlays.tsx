"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { defaultOverlayLayer, hexWithOpacity, isOverlayLayerActive, overlayKindLabel, type OverlayLayer, type OverlayLayerKind } from "@/lib/aidreamcapes-workspace/overlay-layers";
import styles from "./subtitle-overlays.module.css";

type Preset = { label: string; x: number; y: number };

const PRESETS: Record<OverlayLayerKind, Preset[]> = {
  brand: [
    { label: "顶部居中", x: 0.5, y: 0.14 },
    { label: "左上", x: 0.22, y: 0.14 },
    { label: "右上", x: 0.78, y: 0.14 },
    { label: "画面中间", x: 0.5, y: 0.5 },
    { label: "底部居中", x: 0.5, y: 0.86 }
  ],
  cta: [
    { label: "底部居中", x: 0.5, y: 0.86 },
    { label: "左下", x: 0.24, y: 0.86 },
    { label: "右下", x: 0.76, y: 0.86 },
    { label: "右上", x: 0.78, y: 0.16 }
  ],
  logo: [
    { label: "左上", x: 0.14, y: 0.12 },
    { label: "右上", x: 0.86, y: 0.12 },
    { label: "左下", x: 0.14, y: 0.88 },
    { label: "右下", x: 0.86, y: 0.88 }
  ]
};

function timingMode(layer: OverlayLayer, duration: number): "full" | "first3" | "last3" | "custom" {
  if (layer.start === undefined && layer.end === undefined) return "full";
  if (layer.start === 0 && layer.end !== undefined && Math.abs(layer.end - Math.min(3, duration)) < 0.05) return "first3";
  if (layer.start !== undefined && Math.abs(layer.start - Math.max(0, duration - 3)) < 0.05 && layer.end === undefined) return "last3";
  return "custom";
}

function applyTiming(layer: OverlayLayer, mode: "full" | "first3" | "last3" | "custom", duration: number): OverlayLayer {
  if (mode === "full") return { ...layer, start: undefined, end: undefined };
  if (mode === "first3") return { ...layer, start: 0, end: Math.min(3, duration) };
  if (mode === "last3") return { ...layer, start: Math.max(0, duration - 3), end: undefined };
  return {
    ...layer,
    start: layer.start ?? 0,
    end: layer.end ?? Math.min(duration, Math.max(0.5, (layer.start ?? 0) + Math.min(3, duration)))
  };
}

export function OverlayEditorPanel({
  siteId,
  kind,
  layer,
  duration,
  disabled = false,
  onChange,
  onAdd,
  onRemove,
  onUploadLogo
}: {
  siteId: string;
  kind: OverlayLayerKind;
  layer: OverlayLayer | null;
  duration: number;
  disabled?: boolean;
  onChange: (layer: OverlayLayer) => void;
  onAdd: () => void;
  onRemove: () => void;
  onUploadLogo: (file: File) => Promise<string>;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  async function handleLogoFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const assetId = await onUploadLogo(file);
      if (layer) {
        onChange({ ...layer, assetId });
      } else {
        // Let the parent create the default logo layer with the uploaded asset id.
        onChange({ ...defaultOverlayLayer("logo"), assetId });
      }
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Logo 上传失败");
    } finally {
      setUploading(false);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
    }
  }

  if (!layer) {
    return (
      <div className={`${styles.panel} ${styles[`accent_${kind}`]}`}>
        <div className={styles.intro}>
          <strong>{overlayKindLabel(kind)}</strong>
          <span>
            {kind === "brand" && "添加品牌名、标题或宣传语，作为独立文字图层叠加在视频上。"}
            {kind === "cta" && "添加画面按钮和行动文案，例如 Shop Now、Learn More。"}
            {kind === "logo" && "上传品牌 Logo 或图标，叠放在视频画面任意位置。"}
          </span>
        </div>
        {kind === "logo" ? (
          <label className={styles.uploadBox}>
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={disabled || uploading}
              onChange={(event) => void handleLogoFile(event.target.files?.[0])}
            />
            <span className={styles.uploadTitle}>{uploading ? "正在上传 Logo…" : "上传 Logo / 图标"}</span>
            <span className={styles.uploadHint}>支持 PNG / JPG / WebP，推荐透明底 PNG，最大 8MB</span>
          </label>
        ) : (
          <button type="button" className={styles.addBtn} disabled={disabled} onClick={onAdd}>
            + 添加{overlayKindLabel(kind)}
          </button>
        )}
        {uploadError && <p className={styles.error} role="alert">{uploadError}</p>}
      </div>
    );
  }

  const mode = timingMode(layer, duration);
  const paddingPx = Math.max(0, Math.round(layer.padding));
  const update = (patch: Partial<OverlayLayer>) => onChange({ ...layer, ...patch });

  return (
    <div className={`${styles.panel} ${styles[`accent_${kind}`]}`}>
      <div className={styles.panelTop}>
        <div className={styles.intro}>
          <strong>{overlayKindLabel(kind)}</strong>
          <span>{kind === "brand" ? "独立品牌/标题图层，不会改动字幕内容和字幕样式。" : kind === "cta" ? "视觉行动按钮，可单独设置颜色、位置和出现时间。" : "Logo / 图标图层，可在右侧预览直接拖动。"}</span>
        </div>
        <button type="button" className={styles.removeBtn} disabled={disabled} onClick={onRemove}>移除图层</button>
      </div>

      {kind === "logo" ? (
        <div className={styles.logoBox}>
          <div className={styles.logoThumb}>
            {layer.assetId ? <img src={`/api/sites/${encodeURIComponent(siteId)}/aivideosugc/overlay-assets/${layer.assetId}`} alt="Logo 预览" /> : null}
          </div>
          <div className={styles.logoFields}>
            <label className={styles.uploadMini}>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={disabled || uploading}
                onChange={(event) => void handleLogoFile(event.target.files?.[0])}
              />
              {uploading ? "正在上传…" : layer.assetId ? "替换 Logo 图片" : "上传 Logo 图片"}
            </label>
            <span className={styles.hint}>PNG / JPG / WebP，推荐透明底 PNG</span>
            {uploadError && <p className={styles.error} role="alert">{uploadError}</p>}
          </div>
        </div>
      ) : kind === "brand" ? (
        <div className={styles.fieldStack}>
          <label className={styles.field}>
            <span>品牌名 / 主标题</span>
            <input value={layer.text} maxLength={120} disabled={disabled} placeholder="例如：Your Brand" onChange={(event) => update({ text: event.target.value })} />
          </label>
          <label className={styles.field}>
            <span>副标题 / 补充说明（可选）</span>
            <input value={layer.subtext} maxLength={100} disabled={disabled} placeholder="例如：Clean care for everyday" onChange={(event) => update({ subtext: event.target.value })} />
          </label>
        </div>
      ) : (
        <label className={styles.field}>
          <span>按钮文字</span>
          <input value={layer.text} maxLength={60} disabled={disabled} placeholder="例如：Shop now" onChange={(event) => update({ text: event.target.value })} />
        </label>
      )}

      {kind !== "logo" && (
        <div className={styles.gridTwo}>
          <label className={styles.rangeField}>
            <span>字号 <b>{Math.round(layer.fontSize * 1000) / 10}%</b></span>
            <input type="range" min={kind === "brand" ? 0.025 : 0.025} max={0.12} step={0.0025} value={layer.fontSize} disabled={disabled} onChange={(event) => update({ fontSize: Number(event.target.value) })} />
          </label>
          <label className={styles.rangeField}>
            <span>透明度 <b>{Math.round(layer.opacity * 100)}%</b></span>
            <input type="range" min={0.1} max={1} step={0.05} value={layer.opacity} disabled={disabled} onChange={(event) => update({ opacity: Number(event.target.value) })} />
          </label>
        </div>
      )}

      {kind === "logo" && (
        <div className={styles.gridTwo}>
          <label className={styles.rangeField}>
            <span>尺寸 <b>{Math.round(layer.width * 100)}%</b></span>
            <input type="range" min={0.05} max={0.6} step={0.01} value={layer.width} disabled={disabled} onChange={(event) => update({ width: Number(event.target.value) })} />
          </label>
          <label className={styles.rangeField}>
            <span>透明度 <b>{Math.round(layer.opacity * 100)}%</b></span>
            <input type="range" min={0.1} max={1} step={0.05} value={layer.opacity} disabled={disabled} onChange={(event) => update({ opacity: Number(event.target.value) })} />
          </label>
        </div>
      )}

      {kind !== "logo" && (
        <div className={styles.styleBox}>
          <div className={styles.styleHead}>{kind === "brand" ? "文字与背景样式" : "按钮样式"}</div>
          {kind === "brand" ? (
            <label className={styles.field}>
              <span>样式</span>
              <select value={layer.style} disabled={disabled} onChange={(event) => update({ style: event.target.value as OverlayLayer["style"] })}>
                <option value="plain">纯文字</option>
                <option value="box">文字底框</option>
              </select>
            </label>
          ) : (
            <label className={styles.field}>
              <span>按钮样式</span>
              <select value={layer.style} disabled={disabled} onChange={(event) => update({ style: event.target.value as OverlayLayer["style"] })}>
                <option value="solid">实心按钮</option>
                <option value="outline">描边文字</option>
              </select>
            </label>
          )}
          <div className={styles.colorGrid}>
            <label className={styles.colorField}><span>文字颜色</span><input type="color" value={layer.color} disabled={disabled} onChange={(event) => update({ color: event.target.value })} /><code>{layer.color}</code></label>
            <label className={styles.colorField}><span>背景颜色</span><input type="color" value={layer.backgroundColor} disabled={disabled} onChange={(event) => update({ backgroundColor: event.target.value })} /><code>{layer.backgroundColor}</code></label>
            <label className={styles.colorField}><span>描边颜色</span><input type="color" value={layer.borderColor} disabled={disabled} onChange={(event) => update({ borderColor: event.target.value })} /><code>{layer.borderColor}</code></label>
          </div>
          <div className={styles.gridTwo}>
            <label className={styles.rangeField}>
              <span>背景不透明度 <b>{Math.round(layer.backgroundOpacity * 100)}%</b></span>
              <input type="range" min={0} max={1} step={0.05} value={layer.backgroundOpacity} disabled={disabled} onChange={(event) => update({ backgroundOpacity: Number(event.target.value) })} />
            </label>
            <label className={styles.rangeField}>
              <span>{kind === "cta" ? "按钮内边距" : "底框内边距"} <b>{paddingPx}px</b></span>
              <input type="range" min={0} max={40} step={1} value={layer.padding} disabled={disabled} onChange={(event) => update({ padding: Number(event.target.value) })} />
            </label>
            <label className={styles.rangeField}>
              <span>文字描边 <b>{layer.borderWidth}px</b></span>
              <input type="range" min={0} max={8} step={1} value={layer.borderWidth} disabled={disabled} onChange={(event) => update({ borderWidth: Number(event.target.value) })} />
            </label>
          </div>
        </div>
      )}

      <div className={styles.section}>
        <div className={styles.styleHead}>位置</div>
        <div className={styles.presetGrid}>
          {PRESETS[kind].map((preset) => (
            <button key={preset.label} type="button" className={`${styles.presetBtn} ${Math.abs(layer.x - preset.x) < 0.03 && Math.abs(layer.y - preset.y) < 0.03 ? styles.presetActive : ""}`} disabled={disabled} onClick={() => update({ x: preset.x, y: preset.y })}>
              {preset.label}
            </button>
          ))}
        </div>
        <p className={styles.hint}>也可以直接在右侧视频预览中拖动{overlayKindLabel(kind)}调整位置。</p>
      </div>

      <div className={styles.section}>
        <div className={styles.styleHead}>显示时间</div>
        <div className={styles.segmentRow}>
          {([["full", "全程"], ["first3", "开头 3 秒"], ["last3", "结尾 3 秒"], ["custom", "自定义"]] as const).map(([value, label]) => (
            <button key={value} type="button" className={`${styles.segment} ${mode === value ? styles.segmentActive : ""}`} disabled={disabled} onClick={() => onChange(applyTiming(layer, value, duration))}>{label}</button>
          ))}
        </div>
        {mode === "custom" && (
          <div className={styles.timeGrid}>
            <label className={styles.field}><span>开始（秒）</span><input type="number" min={0} max={duration} step={0.1} value={layer.start ?? 0} disabled={disabled} onChange={(event) => update({ start: Math.max(0, Math.min(duration, Number(event.target.value))) })} /></label>
            <label className={styles.field}><span>结束（秒）</span><input type="number" min={0} max={duration} step={0.1} value={layer.end ?? duration} disabled={disabled} onChange={(event) => update({ end: Math.max(0, Math.min(duration, Number(event.target.value))) })} /></label>
          </div>
        )}
        <p className={styles.hint}>当前视频时长 {duration.toFixed(1)} 秒；时间范围只控制这个图层，不影响字幕。</p>
      </div>
    </div>
  );
}

export function OverlayPreview({
  siteId,
  layers,
  selectedKind,
  width,
  height,
  currentTime,
  duration,
  onMove
}: {
  siteId: string;
  layers: OverlayLayer[];
  selectedKind: OverlayLayerKind | null;
  width: number;
  height: number;
  currentTime: number;
  duration: number;
  onMove: (kind: OverlayLayerKind, x: number, y: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ kind: OverlayLayerKind; pointerId: number } | null>(null);
  if (width <= 0 || height <= 0) return null;

  const activeLayers = layers.filter((layer) => isOverlayLayerActive(layer, currentTime, duration) || selectedKind === layer.kind);
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>, layer: OverlayLayer) => {
    if (selectedKind !== layer.kind) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { kind: layer.kind, pointerId: event.pointerId };
  };
  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    onMove(dragRef.current.kind, Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000);
  };
  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* already released */ }
    }
  };

  return (
    <div ref={containerRef} className={styles.previewLayers} aria-hidden>
      {activeLayers.map((layer) => {
        const selected = selectedKind === layer.kind;
        const commonProps = {
          className: `${styles.previewLayer} ${selected ? styles.previewLayerSelected : ""}`,
          style: { left: `${layer.x * 100}%`, top: `${layer.y * 100}%`, opacity: layer.opacity },
          onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => handlePointerDown(event, layer),
          onPointerMove: handlePointerMove,
          onPointerUp: handlePointerUp,
          onPointerCancel: handlePointerUp
        };
        if (layer.kind === "logo") {
          return (
            <div key={layer.id} {...commonProps}>
              {layer.assetId ? <img className={styles.previewLogo} src={`/api/sites/${encodeURIComponent(siteId)}/aivideosugc/overlay-assets/${layer.assetId}`} alt="" style={{ width: Math.round(layer.width * width) }} draggable={false} /> : <span className={styles.previewMissing}>Logo</span>}
            </div>
          );
        }
        if (layer.kind === "cta") {
          const fontSize = Math.max(11, layer.fontSize * height);
          const padPx = Math.max(2, layer.padding * (width / 720));
          const solid = layer.style === "solid";
          return (
            <div key={layer.id} {...commonProps}>
              <span
                className={styles.previewCta}
                style={{
                  fontSize,
                  color: layer.color,
                  background: solid ? hexWithOpacity(layer.backgroundColor, layer.backgroundOpacity * layer.opacity) : "transparent",
                  border: solid ? "none" : `2px solid ${hexWithOpacity(layer.color, layer.opacity)}`,
                  padding: `${padPx}px ${padPx * 1.6}px`,
                  textShadow: solid ? "none" : `0 0 ${Math.max(1, fontSize * 0.08)}px ${hexWithOpacity(layer.borderColor, layer.opacity)}`
                }}
              >
                {layer.text || "CTA"}
              </span>
            </div>
          );
        }
        const fontSize = Math.max(11, layer.fontSize * height);
        const padPx = Math.max(0, layer.padding * (width / 720));
        const box = layer.style === "box" && layer.backgroundOpacity > 0;
        return (
          <div key={layer.id} {...commonProps}>
            <span
              className={styles.previewBrand}
              style={{
                fontSize,
                color: layer.color,
                background: box ? hexWithOpacity(layer.backgroundColor, layer.backgroundOpacity * layer.opacity) : "transparent",
                padding: box ? `${padPx * 0.6}px ${padPx}px` : 0,
                borderRadius: box ? Math.max(3, padPx * 0.4) : 0,
                textShadow: layer.borderWidth > 0 ? `0 0 ${Math.max(1, layer.borderWidth * 0.5)}px ${hexWithOpacity(layer.borderColor, 0.9)}` : "none"
              }}
            >
              <span>{layer.text || "品牌文案"}</span>
              {layer.subtext ? <span className={styles.previewBrandSub}>{layer.subtext}</span> : null}
            </span>
          </div>
        );
      })}
    </div>
  );
}
