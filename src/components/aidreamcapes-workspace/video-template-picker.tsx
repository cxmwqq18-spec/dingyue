"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import { Check, X } from "lucide-react";
import { legacyWorkspaceVideoTemplateId, WORKSPACE_VIDEO_TEMPLATES, type WorkspaceVideoTemplate } from "@/lib/workspace-video-templates";
import styles from "./video-template-picker.module.css";

export function VideoTemplatePicker({ open, siteId, selectedId, onClose, onSelect }: {
  open: boolean;
  /** When set, published templates are loaded from the site and the bundled
   *  list is only used as a fallback (offline or empty table). */
  siteId?: string;
  selectedId?: string;
  onClose: () => void;
  onSelect: (template: WorkspaceVideoTemplate) => void;
}): ReactElement | null {
  const firstCardRef = useRef<HTMLButtonElement>(null);
  // Start empty so the bundled list never flashes before the site's published
  // rows arrive; the bundled list is only a network-failure fallback.
  const [templates, setTemplates] = useState<WorkspaceVideoTemplate[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !siteId) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/sites/${encodeURIComponent(siteId)}/aivideosugc/video-templates`, { credentials: "same-origin", cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((payload: { templates?: unknown } | null) => {
        if (cancelled) return;
        // 站点还没发布模板（表为空）时回退到内置模板库：否则弹框只有标题，
        // 客户点进来是一片空白。
        if (!Array.isArray(payload?.templates) || payload.templates.length === 0) { setTemplates(WORKSPACE_VIDEO_TEMPLATES); return; }
        setTemplates((payload.templates as WorkspaceVideoTemplate[]).filter((row) => row && typeof row.id === "string" && typeof row.prompt === "string" && typeof row.cover === "string"));
      })
      .catch(() => { if (!cancelled) setTemplates(WORKSPACE_VIDEO_TEMPLATES); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, siteId]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  useEffect(() => {
    if (!open || loading || !templates.length) return;
    const frame = requestAnimationFrame(() => firstCardRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [loading, open, templates.length]);

  if (!open) return null;

  return (
    <div
      className={styles.overlay}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-label="Choose a video template">
        <div className={styles.head}>
          <div>
            <h2>Choose a video template</h2>
            <p>Start from a ready prompt — picking one also sets the matching Prompt style.</p>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {loading && templates.length === 0 ? <p className={styles.headingNote}>Loading templates…</p> : null}
        {!loading && templates.length === 0 ? <p className={styles.empty}>No templates are available right now.</p> : null}
        <div className={styles.grid}>
          {templates.map((template, index) => {
            const selected = legacyWorkspaceVideoTemplateId(selectedId) === template.id;
            return (
              <button
                key={template.id}
                ref={index === 0 ? firstCardRef : undefined}
                type="button"
                className={`${styles.card} ${selected ? styles.selected : ""}`}
                aria-pressed={selected}
                onClick={() => onSelect(template)}
              >
                <span className={styles.coverWrap}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={styles.cover} src={template.cover} alt="" loading="lazy" decoding="async" />
                  <span className={styles.previewBadge} aria-hidden="true">▶ Preview</span>
                  <span className={styles.metaBadge}>{[template.aspect, template.duration ? `${template.duration}s` : ""].filter(Boolean).join(" · ")}</span>
                </span>
                <span className={styles.copy}>
                  <span className={styles.titleRow}>
                    <span className={styles.title}>{template.title}</span>
                    {template.tags[0] ? <span className={styles.tag}>{template.tags[0]}</span> : null}
                  </span>
                  <span className={styles.promptPreview}>{template.prompt}</span>
                  <span className={styles.action}>
                    {selected ? (
                      <>
                        <Check size={14} aria-hidden="true" />
                        Selected
                      </>
                    ) : (
                      "Use this template"
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className={styles.syncNote}>Choosing a template also sets <b>Prompt style</b> to the matching style, so <b>Optimize prompt</b> rewrites your video in that format.</p>
      </div>
    </div>
  );
}
