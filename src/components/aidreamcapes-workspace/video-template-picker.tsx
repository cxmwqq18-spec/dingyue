"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import { ArrowLeft, Check, Eye, X } from "lucide-react";
import { WORKSPACE_VIDEO_TEMPLATES, type WorkspaceVideoTemplate } from "@/lib/workspace-video-templates";
import styles from "./video-template-picker.module.css";

function templateMeta(template: WorkspaceVideoTemplate): string {
  return [template.aspect, template.duration ? `${template.duration}s` : ""].filter(Boolean).join(" · ");
}

export function VideoTemplatePicker({ open, siteId, currentPrompt, onClose, onSelect }: {
  open: boolean;
  /** When set, published templates are loaded from the site and the bundled
   *  list is only used as a fallback (offline or empty table). */
  siteId?: string;
  /** The live composer prompt: only an exact template prompt counts as applied. */
  currentPrompt: string;
  onClose: () => void;
  onSelect: (template: WorkspaceVideoTemplate) => void;
}): ReactElement | null {
  const firstCardRef = useRef<HTMLButtonElement>(null);
  const detailFirstActionRef = useRef<HTMLButtonElement>(null);
  const detailReturnFocusRef = useRef<HTMLElement | null>(null);
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  // Start empty so the bundled list never flashes before the site's published
  // rows arrive; the bundled list is only a network-failure fallback.
  const [templates, setTemplates] = useState<WorkspaceVideoTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [detailTemplate, setDetailTemplate] = useState<WorkspaceVideoTemplate | null>(null);
  const [confirmTemplate, setConfirmTemplate] = useState<WorkspaceVideoTemplate | null>(null);

  const promptMatchesTemplate = (template: WorkspaceVideoTemplate) => currentPrompt.trim() === template.prompt.trim();
  const chooseTemplate = (template: WorkspaceVideoTemplate) => {
    if (currentPrompt.trim() && !promptMatchesTemplate(template)) {
      setConfirmTemplate(template);
      return;
    }
    onSelect(template);
  };

  useEffect(() => {
    if (!open) {
      setDetailTemplate(null);
      setConfirmTemplate(null);
      return;
    }
    if (!siteId) { setTemplates(WORKSPACE_VIDEO_TEMPLATES); setLoading(false); return; }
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
      if (confirmTemplate) {
        setConfirmTemplate(null);
        return;
      }
      if (detailTemplate) {
        setDetailTemplate(null);
        requestAnimationFrame(() => detailReturnFocusRef.current?.focus());
        return;
      }
      onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [confirmTemplate, detailTemplate, onClose, open]);

  useEffect(() => {
    if (!open || loading || !templates.length) return;
    const frame = requestAnimationFrame(() => firstCardRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [loading, open, templates.length]);

  useEffect(() => {
    if (!detailTemplate) return;
    const frame = requestAnimationFrame(() => detailFirstActionRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [detailTemplate]);

  useEffect(() => {
    if (!confirmTemplate) return;
    const frame = requestAnimationFrame(() => confirmCancelRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [confirmTemplate]);

  if (!open) return null;

  const openDetails = (template: WorkspaceVideoTemplate) => {
    detailReturnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDetailTemplate(template);
  };
  const closeDetails = () => {
    setDetailTemplate(null);
    requestAnimationFrame(() => detailReturnFocusRef.current?.focus());
  };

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

        <div className={styles.body}>
          {loading && templates.length === 0 ? <p className={styles.headingNote}>Loading templates…</p> : null}
          {!loading && templates.length === 0 ? <p className={styles.empty}>No templates are available right now.</p> : null}
          <div className={styles.grid}>
            {templates.map((template, index) => {
              const selected = promptMatchesTemplate(template);
              const meta = templateMeta(template);
              return (
                <article
                  key={template.id}
                  className={`${styles.card} ${selected ? styles.selected : ""}`}
                  onClick={(event) => {
                    if (!(event.target instanceof Element) || event.target.closest("button")) return;
                    openDetails(template);
                  }}
                >
                  <button
                    ref={index === 0 ? firstCardRef : undefined}
                    type="button"
                    className={styles.coverButton}
                    onClick={() => openDetails(template)}
                    aria-label={`View details for ${template.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className={styles.cover} src={template.cover} alt="" loading="lazy" decoding="async" />
                    <span className={styles.previewBadge} aria-hidden="true">▶ Preview</span>
                    {meta ? <span className={styles.metaBadge}>{meta}</span> : null}
                  </button>
                  <div className={styles.copy}>
                    <div className={styles.titleRow}>
                      <button type="button" className={styles.titleButton} onClick={() => openDetails(template)}>
                        {template.title}
                      </button>
                      {template.tags?.[0] ? <span className={styles.tag}>{template.tags[0]}</span> : null}
                    </div>
                    {template.summary ? <p className={styles.summary}>{template.summary}</p> : null}
                    <div className={styles.promptBox}>
                      <span className={styles.promptLabel}>Ready prompt</span>
                      <span className={styles.promptPreview}>{template.prompt}</span>
                    </div>
                    <div className={styles.cardFoot}>
                      <button type="button" className={styles.detailButton} onClick={() => openDetails(template)}>
                        <Eye size={14} aria-hidden="true" />
                        <span>View details</span>
                      </button>
                      <button
                        type="button"
                        className={styles.useButton}
                        aria-pressed={selected}
                        onClick={(event) => {
                          event.stopPropagation();
                          chooseTemplate(template);
                        }}
                      >
                        {selected ? <><Check size={14} aria-hidden="true" />Selected</> : "Use this template"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <p className={styles.syncNote}>Choosing a template also sets <b>Prompt style</b> to the matching style, so <b>Prompt optimization</b> rewrites your video in that format.</p>
      </div>

      {detailTemplate ? (
        <div
          className={styles.detailOverlay}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetails();
          }}
        >
          <div className={styles.detailDialog} role="dialog" aria-modal="true" aria-label={`${detailTemplate.title} template details`}>
            <div className={styles.detailHead}>
              <button ref={detailFirstActionRef} type="button" className={styles.detailBack} onClick={closeDetails}>
                <ArrowLeft size={16} aria-hidden="true" />
                <span>All templates</span>
              </button>
              <button type="button" className={styles.close} onClick={closeDetails} aria-label="Close template details">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.detailScroll}>
              <div className={styles.detailGrid}>
                <div className={styles.detailCover}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={detailTemplate.cover} alt={`${detailTemplate.title} preview`} decoding="async" />
                  <span className={styles.previewBadge} aria-hidden="true">▶ Preview</span>
                </div>
                <div className={styles.detailCopy}>
                  <span className={styles.detailEyebrow}>Video template</span>
                  <h3>{detailTemplate.title}</h3>
                  {detailTemplate.summary ? <p className={styles.detailSummary}>{detailTemplate.summary}</p> : null}
                  <div className={styles.detailMeta}>
                    {detailTemplate.tags?.map((tag) => <span className={styles.tag} key={tag}>{tag}</span>)}
                    {templateMeta(detailTemplate) ? <span className={styles.metaPill}>{templateMeta(detailTemplate)}</span> : null}
                  </div>
                  <div className={styles.promptBoxDetail}>
                    <span>Ready prompt</span>
                    <p>{detailTemplate.prompt}</p>
                  </div>
                  <p className={styles.detailNote}>Choosing this template also sets <b>Prompt style</b> to the matching style, so <b>Prompt optimization</b> rewrites your video in that format.</p>
                </div>
              </div>
            </div>
            <div className={styles.detailFoot}>
              <button type="button" className={styles.detailGhost} onClick={closeDetails}>Back</button>
              <button type="button" className={styles.usePrimary} onClick={() => chooseTemplate(detailTemplate)}>
                {promptMatchesTemplate(detailTemplate) ? <Check size={15} aria-hidden="true" /> : null}
                Use this template
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmTemplate ? (
        <div
          className={styles.confirmOverlay}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmTemplate(null);
          }}
        >
          <div className={styles.confirmDialog} role="alertdialog" aria-modal="true" aria-labelledby="template-replace-title">
            <h3 id="template-replace-title">Replace your current prompt?</h3>
            <p>Your current prompt will be replaced with the {confirmTemplate.title} template prompt.</p>
            <div className={styles.confirmActions}>
              <button ref={confirmCancelRef} type="button" className={styles.detailGhost} onClick={() => setConfirmTemplate(null)}>Keep current prompt</button>
              <button
                type="button"
                className={styles.usePrimary}
                onClick={() => {
                  const template = confirmTemplate;
                  setConfirmTemplate(null);
                  onSelect(template);
                }}
              >Replace prompt</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
