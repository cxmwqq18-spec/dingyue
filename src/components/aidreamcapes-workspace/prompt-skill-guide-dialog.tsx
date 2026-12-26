"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { PROMPT_SKILL_GUIDES } from "@/lib/prompt-skill-guides";
import { normalizePromptStyleSlug, promptPeopleLabel } from "@/lib/prompt-style-aliases";
import styles from "./prompt-skill-guide-dialog.module.css";

export type PromptSkillGuideDialogSkill = {
  slug: string;
  title: string;
  summary?: string;
  kind?: "style" | "operation";
  peopleHint?: string;
};

type PromptSkillGuideDialogProps = {
  skills: PromptSkillGuideDialogSkill[];
  initialSlug?: string;
  onClose: () => void;
};

/**
 * Customer-facing guide for the 7 base video styles and 3 enhancement
 * operations. The composer menus keep one-line summaries; full descriptions,
 * camera rules and examples live behind "Details" in this dialog.
 */
export function PromptSkillGuideDialog({ skills, initialSlug, onClose }: PromptSkillGuideDialogProps) {
  const baseStyles = skills.filter((skill) => skill.kind !== "operation");
  const enhancements = skills.filter((skill) => skill.kind === "operation");
  const allSkills = [...baseStyles, ...enhancements];
  const [selectedSlug, setSelectedSlug] = useState(() => {
    const wanted = normalizePromptStyleSlug(initialSlug ?? "");
    return allSkills.find((skill) => skill.slug === wanted)?.slug ?? baseStyles[0]?.slug ?? allSkills[0]?.slug ?? "";
  });
  const selected = allSkills.find((skill) => skill.slug === selectedSlug) ?? allSkills[0];
  const guide = selected ? PROMPT_SKILL_GUIDES[selected.slug] : undefined;
  const titleId = useId();
  const dialogRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    dialog?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((node) => node.offsetParent !== null);
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, []);

  if (!selected) return null;

  const isEnhancement = selected.kind === "operation";
  const hasEnhancements = enhancements.length > 0;
  const description = guide?.description ?? selected.summary ?? "";
  const peopleRule = selected.peopleHint
    || (isEnhancement ? "Works on top of your selected video style (same on-camera rule)." : promptPeopleLabel(selected.slug).replace(/^On camera:\s*/, ""));
  const example = guide?.examples?.[0];

  const navGroup = (label: string, items: PromptSkillGuideDialogSkill[]) => items.length > 0 ? (
    <div className={styles.group}>
      <p className={styles.groupTitle}>{label} ({items.length})</p>
      <div className={styles.groupList}>
        {items.map((skill) => {
          const active = skill.slug === selected.slug;
          return (
            <button
              key={skill.slug}
              type="button"
              className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
              aria-current={active ? "true" : undefined}
              onClick={() => setSelectedSlug(skill.slug)}
            >
              {skill.title}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return createPortal(
    <div className={styles.overlay} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className={styles.header}>
          <div>
            <h2 id={titleId} className={styles.title}>{hasEnhancements ? "Styles & enhancements" : "Video styles"}</h2>
            <p className={styles.subtitle}>{hasEnhancements ? "See what each option does, who appears on camera, and a sample prompt." : "See what each video style does, who appears on camera, and a sample prompt."}</p>
          </div>
          <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Close style guide">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.body}>
          <nav className={styles.nav} aria-label={hasEnhancements ? "Video styles and enhancements" : "Video styles"}>
            {navGroup("Video styles", baseStyles)}
            {navGroup("Enhancements", enhancements)}
          </nav>
          <article className={styles.detail} aria-live="polite">
            <span className={styles.kind}>{isEnhancement ? "Enhancement" : "Video style"}</span>
            <h3 className={styles.detailTitle}>{selected.title}</h3>
            {description && <p className={styles.description}>{description}</p>}
            {guide?.bestFor?.length ? (
              <section className={styles.section}>
                <h4>Best for</h4>
                <ul className={styles.bullets}>
                  {guide.bestFor.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </section>
            ) : null}
            {peopleRule && (
              <section className={styles.section}>
                <h4>{isEnhancement ? "How it works" : "On camera"}</h4>
                <p className={styles.rule}>{peopleRule}</p>
              </section>
            )}
            {example && (
              <section className={styles.section}>
                <h4>Example request</h4>
                <p className={styles.exampleInput}>{example.input}</p>
                <h4>Example prompt preview</h4>
                <pre className={styles.exampleOutput}>{example.output}</pre>
              </section>
            )}
          </article>
        </div>
      </section>
    </div>,
    document.body
  );
}
