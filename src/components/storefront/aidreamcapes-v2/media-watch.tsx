import type { AidreamcapesV2Navigation } from "@/lib/types";
import { StorefrontJsonLd } from "@/components/storefront/storefront-json-ld";
import { WorkspaceEntryLink } from "@/components/aidreamcapes-workspace/entry-link";
import { WorkspaceEntryBehavior } from "@/components/aidreamcapes-workspace/entry-behavior";
import type { MediaDetail } from "@/lib/aidreamcapes-workspace/media-detail.server";
import type { WatchPageContent } from "@/lib/aidreamcapes-workspace/watch-chapters";
import { aidreamcapesVideoPilotDetailHref } from "@/lib/aidreamcapes-video-pilot";
import {
  MEDIA_DETAIL_PUBLIC_ORIGIN,
  mediaDetailDescription,
  mediaWatchPath
} from "@/lib/aidreamcapes-workspace/media-detail";
import type { V2Resolvers } from "./types";
import type { V2Company } from "./company";
import type { AidreamcapesFooterArticle } from "./latest-articles";
import { AidreamcapesV2Shell, type AidreamcapesHeaderCustomer } from "./shell";

// Public watch page for a single AIVideosUGC video.
//
// Google only indexes a video when the page is a watch page: the video is the
// main content, the page exists for that one video, and VideoObject.url points
// at it. The template detail page keeps the prompt, reference assets and
// related cards, so it stays an entry page and links here instead.

function watchUrlFor(detail: MediaDetail): string {
  return `${MEDIA_DETAIL_PUBLIC_ORIGIN}${mediaWatchPath("video", detail.slug)}`;
}

function absoluteAsset(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value, MEDIA_DETAIL_PUBLIC_ORIGIN).href;
  } catch {
    return undefined;
  }
}

function isoDuration(seconds: number | undefined): string | undefined {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  return `PT${Math.round(seconds)}S`;
}

function RelatedVideos({ detail, r }: { detail: MediaDetail; r: V2Resolvers }) {
  const items = detail.related.filter((item) => item.kind === "video").slice(0, 4);
  if (!items.length) return null;
  return (
    <section className="v-watch-related" aria-labelledby="v-watch-related-title">
      <div className="v-watch-related-head">
        <p className="v-watch-related-eyebrow">More examples</p>
        <h2 id="v-watch-related-title">More videos like this</h2>
      </div>
      <div className="v-watch-related-grid">
        {items.map((item) => {
          const watchHref = mediaWatchPath("video", item.slug);
          return (
            <article className="v-watch-related-card" key={item.href}>
              <a className="v-watch-related-media" href={r.href(watchHref ?? item.href)}>
                <img alt={item.image.alt || item.label} decoding="async" loading="lazy" src={r.asset(item.image.src)} />
              </a>
              <div className="v-watch-related-copy">
                <h3><a href={r.href(watchHref ?? item.href)}>{item.label}</a></h3>
                <a className="v-watch-related-detail" href={r.href(item.href)}>Open template</a>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function AidreamcapesMediaWatchPage({
  detail,
  watchContent,
  navigation,
  r,
  company,
  articles,
  articlesTitle,
  headerAccount,
  headerCustomer,
  siteId
}: {
  detail: MediaDetail;
  watchContent?: WatchPageContent;
  navigation: AidreamcapesV2Navigation;
  r: V2Resolvers;
  company?: V2Company;
  articles?: AidreamcapesFooterArticle[];
  articlesTitle?: string;
  headerAccount?: { href: string; label: string };
  headerCustomer?: AidreamcapesHeaderCustomer;
  siteId?: string;
}) {
  const { card } = detail;
  if (!card.video?.src) return null;
  const watchUrl = watchUrlFor(detail);
  const detailHref = r.href(aidreamcapesVideoPilotDetailHref("video", detail.slug) ?? detail.path);
  const contentUrl = absoluteAsset(card.video.src) ?? card.video.src;
  const thumbnailUrl = absoluteAsset(card.video.poster?.src ?? card.image.src);
  const duration = isoDuration(Number(card.duration) || undefined);
  const published = detail.publishedAt ?? detail.ownerUpdatedAt;
  const description = mediaDetailDescription(card, detail.kind, "watch");
  const chapters = watchContent?.chapters ?? [];
  const transcript = watchContent?.transcript ?? [];
  const transcriptText = transcript.length ? transcript.map((item) => `${item.time} ${item.line}`).join("\n") : undefined;
  const crumbs = [
    { label: "Home", href: r.href("/") },
    { label: "AI Video Generation", href: r.href("/ai-video-generation") },
    { label: card.label, href: "" }
  ];
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.label,
          item: crumb.href ? new URL(crumb.href, MEDIA_DETAIL_PUBLIC_ORIGIN).href : watchUrl
        }))
      },
      {
        "@type": "VideoObject",
        "@id": `${watchUrl}#video`,
        name: card.label,
        description,
        thumbnailUrl: thumbnailUrl ? [thumbnailUrl] : undefined,
        uploadDate: published,
        ...(duration ? { duration } : {}),
        ...(detail.canonicalMode === "watch-only" ? {} : { contentUrl }),
        embedUrl: watchUrl,
        url: watchUrl,
        mainEntityOfPage: { "@type": "WebPage", "@id": watchUrl },
        isPartOf: { "@type": "WebSite", "@id": `${MEDIA_DETAIL_PUBLIC_ORIGIN}/#website` },
        publisher: {
          "@type": "Organization",
          "@id": `${MEDIA_DETAIL_PUBLIC_ORIGIN}/#organization`,
          name: "AIVideosUGC",
          url: `${MEDIA_DETAIL_PUBLIC_ORIGIN}/`
        },
        potentialAction: { "@type": "WatchAction", target: watchUrl },
        ...(transcriptText ? { transcript: transcriptText } : {}),
        isFamilyFriendly: true,
        inLanguage: "en",
        encodingFormat: "video/mp4"
      }
    ]
  };

  return (
    <AidreamcapesV2Shell
      articles={articles}
      articlesTitle={articlesTitle}
      company={company}
      headerAccount={headerAccount}
      headerCustomer={headerCustomer}
      mainId="media-watch"
      navigation={navigation}
      r={r}
      siteId={siteId}
    >
      <WorkspaceEntryBehavior />
      <StorefrontJsonLd nodes={[graph]} preserveBodyMarker />
      <style dangerouslySetInnerHTML={{ __html: `
#media-watch .v-watch{max-width:1080px;margin:0 auto;padding:28px 20px 8px}
#media-watch .v-watch-crumbs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 18px;padding:0;list-style:none;font-size:13px;opacity:.65}
#media-watch .v-watch-crumbs li{display:inline-flex;gap:6px;align-items:center}
#media-watch .v-watch-crumbs a{color:inherit;text-decoration:none}
#media-watch .v-watch-crumbs a:hover{text-decoration:underline}
#media-watch .v-watch h1{font-size:clamp(1.7rem,3.2vw,2.6rem);line-height:1.15;margin:0 0 12px}
#media-watch .v-watch-lead{max-width:760px;margin:0 0 22px;font-size:1.03rem;line-height:1.65;opacity:.85}
#media-watch .v-watch-player{margin:0 0 22px;border-radius:18px;overflow:hidden;background:#0d1220;box-shadow:0 18px 60px rgba(10,16,32,.18)}
#media-watch .v-watch-player video{display:block;width:100%;height:auto;max-height:82vh;background:#000;object-fit:contain}
#media-watch .v-watch-meta{display:flex;flex-wrap:wrap;gap:10px 30px;margin:0 0 26px;padding:0;list-style:none}
#media-watch .v-watch-meta dt{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;opacity:.6}
#media-watch .v-watch-meta dd{margin:2px 0 0;font-weight:600}
#media-watch .v-watch-actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
#media-watch .v-watch-deep{margin:20px 0 0;padding:18px 20px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
#media-watch .v-watch-deep h2{font-size:1.05rem;margin:0 0 8px}
#media-watch .v-watch-deep p{margin:0 0 10px;font-size:.96rem;line-height:1.65;color:var(--ink-2)}
#media-watch .v-watch-deep ul,#media-watch .v-watch-deep ol{margin:0 0 10px;padding-left:20px;color:var(--ink-2);font-size:.94rem;line-height:1.65}
#media-watch .v-watch-deep h3{font-size:.9rem;margin:14px 0 6px}
#media-watch .v-watch-deep dl{margin:0;display:grid;gap:12px}
#media-watch .v-watch-deep dt{font-weight:700;font-size:.95rem}
#media-watch .v-watch-deep dd{margin:3px 0 0;color:var(--ink-2);font-size:.93rem;line-height:1.6}
#media-watch .v-watch-prompt{margin:18px 0 0;border:1px solid var(--line);border-radius:14px;background:var(--card);padding:0 16px}
#media-watch .v-watch-prompt summary{cursor:pointer;padding:13px 0;font-weight:700;font-size:.92rem}
#media-watch .v-watch-prompt pre{margin:0 0 16px;white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.65 ui-monospace,Menlo,monospace;color:var(--ink-2)}
#media-watch .v-watch-note{margin:14px 0 0;font-size:.86rem;opacity:.65}
#media-watch .v-watch-related{max-width:1080px;margin:30px auto 0;padding:22px 20px 30px;border-top:1px solid var(--line)}
#media-watch .v-watch-related-head{margin:0 0 16px}
#media-watch .v-watch-related-eyebrow{margin:0 0 4px;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--purple)}
#media-watch .v-watch-related-head h2{margin:0;font-size:clamp(1.25rem,2.2vw,1.7rem)}
#media-watch .v-watch-related-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
#media-watch .v-watch-related-card{min-width:0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card)}
#media-watch .v-watch-related-media{display:block;aspect-ratio:9/16;overflow:hidden;background:#0d1220}
#media-watch .v-watch-related-media img{display:block;width:100%;height:100%;object-fit:cover}
#media-watch .v-watch-related-copy{padding:10px 11px 12px}
#media-watch .v-watch-related-copy h3{margin:0;font-size:13px;line-height:1.35}
#media-watch .v-watch-related-copy h3 a{color:var(--ink)}
#media-watch .v-watch-related-detail{display:inline-block;margin-top:5px;font-size:11px;font-weight:700;color:var(--purple)}
@media (max-width:760px){#media-watch .v-watch-related-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){#media-watch .v-watch{padding:18px 16px 4px}#media-watch .v-watch-related{padding:18px 16px 26px}}
` }} />
      <article className="v-watch">
        <nav aria-label="Breadcrumb">
          <ol className="v-watch-crumbs">
            {crumbs.map((crumb, index) => (
              <li key={`${crumb.label}-${index}`}>
                {crumb.href ? <a href={crumb.href}>{crumb.label}</a> : <span aria-current="page">{crumb.label}</span>}
                {index < crumbs.length - 1 ? <span aria-hidden="true">›</span> : null}
              </li>
            ))}
          </ol>
        </nav>
        <h1>Watch: {card.label}</h1>
        <p className="v-watch-lead">{description}</p>
        <figure className="v-watch-player">
          <video
            aria-label={card.label}
            controls
            height={card.video.height}
            loop
            playsInline
            poster={card.video.poster ? r.asset(card.video.poster.src) : undefined}
            preload="metadata"
            src={r.asset(card.video.src)}
            width={card.video.width}
          />
        </figure>
        {detail.watchContent?.summary || detail.watchContent?.bestFor?.length || detail.watchContent?.whatToNotice?.length || detail.watchContent?.steps?.length ? (
          <section className="v-watch-deep">
            <h2>What this example shows</h2>
            {detail.watchContent?.summary ? <p>{detail.watchContent.summary}</p> : null}
            {detail.watchContent?.bestFor?.length ? <><h3>Best for</h3><ul>{detail.watchContent.bestFor.map((item) => <li key={item}>{item}</li>)}</ul></> : null}
            {detail.watchContent?.whatToNotice?.length ? <><h3>What to notice</h3><ul>{detail.watchContent.whatToNotice.map((item) => <li key={item}>{item}</li>)}</ul></> : null}
            {detail.watchContent?.steps?.length ? <><h3>How to recreate it</h3><ol>{detail.watchContent.steps.map((item) => <li key={item}>{item}</li>)}</ol></> : null}
          </section>
        ) : null}
        {detail.watchContent?.faq?.length ? (
          <section className="v-watch-deep">
            <h2>Questions</h2>
            <dl>
              {detail.watchContent.faq.map((item) => (
                <div key={item.question}>
                  <dt>{item.question}</dt>
                  <dd>{item.answer}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
        {chapters.length ? (
          <section className="v-watch-deep">
            <h2>Chapters</h2>
            <ol>
              {chapters.map((item) => (
                <li key={`${item.time}-${item.title}`}><strong>{item.time}</strong> {item.title}</li>
              ))}
            </ol>
          </section>
        ) : null}
        {transcript.length ? (
          <section className="v-watch-deep">
            <h2>Transcript</h2>
            <ol>
              {transcript.map((item) => (
                <li key={`${item.time}-${item.line}`}><strong>{item.time}</strong> {item.line}</li>
              ))}
            </ol>
          </section>
        ) : null}
        {!watchContent && card.prompt ? (
          <details className="v-watch-prompt">
            <summary>Prompt behind this example</summary>
            <pre>{card.prompt}</pre>
          </details>
        ) : null}
        <dl className="v-watch-meta">
          {card.duration ? (
            <div>
              <dt>Length</dt>
              <dd>{`${card.duration}s`}</dd>
            </div>
          ) : null}
          {card.aspect ? (
            <div>
              <dt>Format</dt>
              <dd>{card.aspect}</dd>
            </div>
          ) : null}
          <div>
            <dt>Published</dt>
            <dd>{new Date(published).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}</dd>
          </div>
        </dl>
        <div className="v-watch-actions">
          <WorkspaceEntryLink className="btn btn-grad" entry={detail.cta.entry} href={r.href(detail.cta.href)}>
            Make a video like this →
          </WorkspaceEntryLink>
          <a className="btn" href={detailHref}>View the template page</a>
        </div>
        {watchContent ? (
          <p className="v-watch-note">
            Full prompt and reference assets are on the <a href={detailHref}>template page</a>.
          </p>
        ) : null}
        <p className="v-watch-note">The workspace opens with this template already selected. You can change the product, format and length.</p>
      </article>
      <RelatedVideos detail={detail} r={r} />
    </AidreamcapesV2Shell>
  );
}
