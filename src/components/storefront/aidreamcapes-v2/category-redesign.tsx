import { WorkspaceEntryLink } from "@/components/aidreamcapes-workspace/entry-link";
import type { ReactNode } from "react";
import { Crumbs, Faq, Img, RichText, Section } from "./parts";
import type { V2Crumb, V2Faq, V2Image, V2Resolvers } from "./types";
import { Adc2VideoPreview } from "./video-preview-card";
import { PromptBoxSync } from "./prompt-box-sync";

export type V2CategoryVideo = {
  src: string;
  previewSrc?: string;
  poster?: string;
  width?: number;
  height?: number;
  duration?: number;
  name?: string;
};

export type V2CategoryCard = {
  title: string;
  body: string;
  tag?: string;
  badge?: string;
  image?: V2Image;
  video?: V2CategoryVideo;
  href?: string;
  label?: string;
  ratio?: string;
};

export type V2CategoryCardsBlock = {
  eyebrow?: string;
  title: string;
  lead?: string;
  id?: string;
  columns?: 3 | 4;
  variant?: "why" | "where";
  items: V2CategoryCard[];
};

export type V2HeroMode = {
  id: string;
  label: string;
  image: V2Image;
  badge?: string;
  playHref?: string;
  ratio?: "9:16" | "1:1" | "16:9";
  objectPosition?: string;
};

export type V2PromptStyle = { id: string; label: string; prompt: string };

export type V2DirectoryRedesignSection =
  | ({ kind: "cards" | "steps"; id: string } & Omit<V2CategoryCardsBlock, "id">)
  | { kind: "comparison"; id: string; eyebrow?: string; title: string; lead?: string; columns: string[]; rows: string[][] }
  | { kind: "faq"; id: string; eyebrow?: string; title: string; lead?: string; items: V2Faq[] };

export type V2DirectoryRedesignData = {
  eyebrow: string;
  h1: string;
  lead: string;
  notice?: string;
  breadcrumbs?: V2Crumb[];
  primaryCta?: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  chips?: string[];
  heroImages?: { main?: V2Image; inset?: V2Image; badge?: string; caption?: string };
  promptBox?: {
    label: string;
    placeholder: string;
    styles: V2PromptStyle[];
    submitLabel: string;
    href: string;
    note?: string;
  };
  sections: V2DirectoryRedesignSection[];
  cta?: { title: string; lead: string; href: string; label?: string; note?: string };
  related?: { eyebrow?: string; title: string; lead?: string; links: { label: string; href: string; description?: string }[] };
};

function CardGrid({ block, r, steps = false, id }: { block: Omit<V2CategoryCardsBlock, "id">; r: V2Resolvers; steps?: boolean; id?: string }) {
  return (
    <Section eyebrow={block.eyebrow ?? (steps ? "How it works" : "Examples")} id={id} lead={block.lead} title={block.title}>
      <div className={`v-cat-cards${steps ? " v-cat-steps" : ""} v-cat-cols-${block.columns ?? 4}${block.variant ? ` v-cat-${block.variant}` : ""}`}>
        {block.items.map((item, index) => (
          <article className="v-cat-card" key={`${item.title}-${index}`}>
            {item.image ? (
              <figure className={`v-cat-media${item.video?.src ? " v-cat-media-video" : ""}${item.ratio ? ` v-cat-ratio-${item.ratio}` : ""}`}>
                {item.video?.src ? (
                  <Adc2VideoPreview
                    ariaLabel={item.title}
                    forceAspectRatio="9 / 16"
                    media={{
                      src: r.asset(item.video.src),
                      previewSrc: item.video.previewSrc ? r.asset(item.video.previewSrc) : undefined,
                      poster: r.asset(item.video.poster || item.image.src),
                      width: item.video.width,
                      height: item.video.height,
                      duration: item.video.duration,
                      name: item.video.name || item.title
                    }}
                    posterEager={false}
                  />
                ) : (
                  <Img fallbackAlt={item.title} image={item.image} r={r} />
                )}
                {item.tag || item.badge ? <span className="v-cat-badge">{item.badge || item.tag}</span> : null}
                {item.href && !item.video?.src ? <WorkspaceEntryLink aria-label={`Open ${item.title}`} className="v-cat-play" href={item.href}>▶</WorkspaceEntryLink> : null}
              </figure>
            ) : null}
            <div className="v-cat-copy">
              {steps ? <span className="v-cat-step">{String(index + 1).padStart(2, "0")}</span> : null}
              {!item.image && (item.tag || item.badge) ? <span className="v-cat-kicker">{item.badge || item.tag}</span> : null}
              <h3>{item.title}</h3>
              <p><RichText r={r} text={item.body} /></p>
              {item.href ? <WorkspaceEntryLink className="v-cat-link" href={item.href}>{item.label || `Explore ${item.title}`} →</WorkspaceEntryLink> : null}
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}

/** Generic optional 4-card grid used by tool pages (ad formats, demo galleries). */
export function CatalogCardsSection({ block, r, id }: { block?: V2CategoryCardsBlock; r: V2Resolvers; id?: string }) {
  if (!block?.items?.length) return null;
  return <div id={id}><CardGrid block={block} id={id} r={r} /></div>;
}

/** Server-rendered radio tabs for a hero media switcher. No client fetch or JS needed. */
export function HeroModes({ modes, r }: { modes?: V2HeroMode[]; r: V2Resolvers }) {
  const list = (modes ?? []).filter((mode) => mode?.image?.src);
  if (!list.length) return null;
  const group = list.map((mode) => mode.id).join("-").replace(/[^a-zA-Z0-9_-]/g, "");
  if (list.length === 1) {
    const mode = list[0];
    return <div className="v-hero-media-wrap"><figure className="v-hero-mode-single"><Img fallbackAlt={mode.image.alt} image={mode.image} r={r} />{mode.badge ? <span className="v-hero-media-badge">{mode.badge}</span> : null}{mode.playHref ? <WorkspaceEntryLink aria-label={`See examples for ${mode.label}`} className="v-hero-media-play" href={mode.playHref}>▶</WorkspaceEntryLink> : null}</figure></div>;
  }
  return (
    <div className="v-hero-modes">
      <div aria-label="Preview modes" className="v-hero-mode-tabs">
        {list.map((mode, index) => (
          <label className="v-hero-mode-tab" htmlFor={`hero-mode-${group}-${index}`} key={`tab-${mode.id}`}><span>{mode.label}</span></label>
        ))}
      </div>
      {list.map((mode, index) => (
        <input className="v-hero-mode-input" defaultChecked={index === 0} id={`hero-mode-${group}-${index}`} key={`input-${mode.id}`} name={`hero-mode-${group}`} type="radio" />
      ))}
      <div className="v-hero-mode-figures">
        {list.map((mode) => (
          <figure className={mode.ratio ? `v-hero-mode-ratio-${mode.ratio.replace(":", "-")}` : undefined} key={mode.id}>
            <Img fallbackAlt={mode.image.alt} image={mode.image} r={r} style={mode.objectPosition ? { objectPosition: mode.objectPosition } : undefined} />
            {mode.badge ? <span className="v-hero-media-badge">{mode.badge}</span> : null}
            {mode.playHref ? <WorkspaceEntryLink aria-label={`See examples for ${mode.label}`} className="v-hero-media-play" href={mode.playHref}>▶</WorkspaceEntryLink> : null}
          </figure>
        ))}
      </div>
    </div>
  );
}

function DirectoryHeroMedia({ data, r }: { data: V2DirectoryRedesignData; r: V2Resolvers }) {
  const hero = data.heroImages;
  if (!hero?.main?.src) return null;
  return (
    <div className="v-dir-hero-art">
      <figure className="v-dir-hero-main">
        <Img eager fallbackAlt={hero.main.alt || data.h1} image={hero.main} r={r} />
        {hero.badge ? <span className="v-hero-media-badge">{hero.badge}</span> : null}
      </figure>
      {hero.inset?.src ? <figure className="v-dir-hero-inset"><Img fallbackAlt={hero.inset.alt || data.h1} image={hero.inset} r={r} /></figure> : null}
      {hero.caption ? <div className="v-dir-hero-caption">{hero.caption}</div> : null}
    </div>
  );
}

function PromptBox({ box, r }: { box: NonNullable<V2DirectoryRedesignData["promptBox"]>; r: V2Resolvers }) {
  return (
    <form action={r.href(box.href)} className="v-prompt-box" method="get">
      <label className="v-prompt-label" htmlFor="v-landing-prompt">{box.label}</label>
      <textarea defaultValue={box.styles[0]?.prompt ?? ""} id="v-landing-prompt" maxLength={2000} name="prompt" placeholder={box.placeholder} rows={4} />
      <fieldset className="v-prompt-styles">
        <legend>Video style</legend>
        {box.styles.map((style, index) => (
          <label className="v-prompt-style" key={style.id}>
            <input data-prompt={style.prompt} defaultChecked={index === 0} name="style" type="radio" value={style.id} />
            <span>{style.label}</span>
          </label>
        ))}
      </fieldset>
      <div className="v-prompt-foot">
        <button className="btn btn-grad" type="submit">{box.submitLabel} →</button>
        {box.note ? <small>{box.note}</small> : null}
      </div>
      <PromptBoxSync />
    </form>
  );
}

function ComparisonTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  if (!columns.length || !rows.length) return null;
  return (
    <div className="cmp-wrap">
      <table className="cmp">
        <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={`${row[0]}-${index}`}>{row.map((cell, cellIndex) => <td key={`${cell}-${cellIndex}`}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function DirectoryRelated({ related, r }: { related: NonNullable<V2DirectoryRedesignData["related"]>; r: V2Resolvers }) {
  if (!related.links?.length) return null;
  return (
    <Section eyebrow={related.eyebrow ?? "Explore more"} lead={related.lead} title={related.title}>
      <div className="adc-thematic-links">
        {related.links.map((link, index) => (
          <WorkspaceEntryLink className={`adc-thematic-link adc-topic-${index % 4}`} href={r.href(link.href)} key={link.href}>
            <span aria-hidden="true" className="adc-thematic-icon">↗</span>
            <span><b className="adc-thematic-title">{link.label}</b>{link.description ? <small className="adc-thematic-desc">{link.description}</small> : null}</span>
            <span aria-hidden="true" className="adc-thematic-arrow">↗</span>
          </WorkspaceEntryLink>
        ))}
      </div>
    </Section>
  );
}

/** Dark v2 renderer for the text-to-video and AI Twin landing pages. All copy,
 * FAQ items and media are passed by the SSR page payload; interactions only
 * use native radios/details and GET forms. */
export function DirectoryLandingV2({ data, r, children }: { data: V2DirectoryRedesignData; r: V2Resolvers; children?: ReactNode }) {
  if (!data?.h1) return null;
  const sections = Array.isArray(data.sections) ? data.sections : [];
  return (
    <div className="v-dir-landing">
      {data.breadcrumbs?.length ? <Crumbs items={data.breadcrumbs} r={r} /> : null}
      <section className="phero v-dir-hero">
        <div className="wrap phero-grid">
          <div>
            <div className="eyebrow">{data.eyebrow}</div>
            <h1>{data.h1}</h1>
            <p className="lead">{data.lead}</p>
            {data.notice ? <p className="v-dir-notice">{data.notice}</p> : null}
            <div className="v-dir-actions">
              {data.primaryCta?.href ? <WorkspaceEntryLink className="btn btn-grad" href={data.primaryCta.href}>{data.primaryCta.label} →</WorkspaceEntryLink> : null}
              {data.secondaryCta?.href ? <WorkspaceEntryLink className="btn btn-ghost" href={data.secondaryCta.href}>{data.secondaryCta.label}</WorkspaceEntryLink> : null}
            </div>
            {data.chips?.length ? <div className="v-dir-chips">{data.chips.map((chip) => <span key={chip}>{chip}</span>)}</div> : null}
            {data.promptBox ? <PromptBox box={data.promptBox} r={r} /> : null}
          </div>
          <DirectoryHeroMedia data={data} r={r} />
        </div>
      </section>
      {sections.map((section) => {
        if (section.kind === "cards" || section.kind === "steps") {
          return <CardGrid block={section} id={section.id} key={section.id} r={r} steps={section.kind === "steps"} />;
        }
        if (section.kind === "comparison") {
          return <Section eyebrow={section.eyebrow ?? "Compare"} id={section.id} key={section.id} lead={section.lead} title={section.title}><ComparisonTable columns={section.columns} rows={section.rows} /></Section>;
        }
        if (section.kind === "faq") {
          return <Faq items={section.items} key={section.id} lead={section.lead} r={r} title={section.title} />;
        }
        return null;
      })}
      {children}
      {data.cta?.href ? (
        <div className="wrap">
          <section className="cta">
            <h2>{data.cta.title}</h2>
            <p>{data.cta.lead}</p>
            <div className="row">
              <WorkspaceEntryLink className="btn btn-primary" href={data.cta.href}>{data.cta.label || "Get started"} →</WorkspaceEntryLink>
            </div>
            {data.cta.note ? <p className="start-note">{data.cta.note}</p> : null}
          </section>
        </div>
      ) : null}
      {data.related ? <DirectoryRelated related={data.related} r={r} /> : null}
    </div>
  );
}
