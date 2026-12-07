import type { V2Resolvers } from "./types";
import { Img } from "./parts";

/**
 * Server-rendered author surfaces for the AIVideosUGC blog. The directory is a
 * plain set of links; the archive hero is the page's only h1. No client state.
 */

export type BlogAuthorCardView = {
  name: string;
  slug: string;
  href: string;
  role?: string;
  bio?: string;
  photo?: string;
  photoAlt?: string;
  width?: number;
  height?: number;
  count: number;
};

export type BlogAuthorHeroView = {
  name: string;
  slug: string;
  role?: string;
  bio?: string;
  photo?: string;
  photoAlt?: string;
  width?: number;
  height?: number;
  profileHref?: string;
  count: number;
};

const BLOG_INDEX_CSS = `
.adc2 .authors{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:14px}
.adc2 .author-card{display:flex;gap:14px;align-items:center;border:1px solid var(--line);border-radius:16px;padding:14px;background:var(--card);transition:border-color .18s ease,transform .18s ease}
.adc2 .author-card:hover{border-color:var(--line-2);transform:translateY(-1px)}
.adc2 .author-avatar{width:52px;height:52px;border-radius:50%;object-fit:cover;flex:none;border:1px solid var(--line-2);background:#141418}
.adc2 .author-initials{width:52px;height:52px;border-radius:50%;flex:none;display:grid;place-items:center;border:1px solid var(--line-2);background:linear-gradient(135deg,rgba(139,92,246,.28),rgba(236,72,153,.18));font-size:16px;font-weight:700;letter-spacing:.02em;color:var(--ink)}
.adc2 .author-card-body{min-width:0;display:flex;flex-direction:column;gap:2px}
.adc2 .author-card-body b{font-size:16px;line-height:1.3;font-weight:600}
.adc2 .author-card-role{color:var(--ink-3);font-size:13px;line-height:1.4}
.adc2 .author-card-count{color:var(--purple);font-size:12.5px;font-weight:600;margin-top:2px}
.adc2 .author-hero{padding-block:10px 44px}
.adc2 .author-hero-inner{display:flex;gap:26px;align-items:flex-start}
.adc2 .author-hero .author-avatar,.adc2 .author-hero .author-initials{width:96px;height:96px;font-size:30px}
.adc2 .author-hero-body{min-width:0;max-width:820px}
.adc2 .author-hero h1{font-size:clamp(30px,4.4vw,50px);line-height:1.06;font-weight:700;letter-spacing:-.02em;margin:8px 0 12px}
.adc2 .author-hero-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;color:var(--ink-3);font-size:14px}
.adc2 .author-hero-meta a{color:var(--ink);text-decoration:underline;text-decoration-color:rgba(255,255,255,.35);text-underline-offset:3px}
.adc2 .author-hero-meta a:hover{text-decoration-color:currentColor}
.adc2 .author-bio{margin-top:14px;color:var(--ink-2);font-size:16.5px;line-height:1.72}
.adc2 .art .art-meta{display:flex;flex-wrap:wrap;align-items:center;gap:5px;color:var(--ink-3);font-size:12.5px}
.adc2 .art .art-author{color:var(--ink-2);font-size:13.5px;font-weight:600;margin-top:2px}
.adc2 .art .art-noimg{aspect-ratio:3/1;background:linear-gradient(135deg,rgba(139,92,246,.22),rgba(236,72,153,.12));border-bottom:1px solid var(--line)}
@media (max-width:640px){.adc2 .author-hero-inner{flex-direction:column;gap:16px}.adc2 .author-hero .author-avatar,.adc2 .author-hero .author-initials{width:72px;height:72px;font-size:24px}}
`;

export function BlogIndexStyles() {
  return <style dangerouslySetInnerHTML={{ __html: BLOG_INDEX_CSS }} />;
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function Avatar({ author, r, className }: { author: { name: string; photo?: string; photoAlt?: string; width?: number; height?: number }; r: V2Resolvers; className?: string }) {
  if (!author.photo) {
    return <span aria-hidden="true" className={className ?? "author-initials"}>{initials(author.name)}</span>;
  }
  return (
    <Img
      className={className ?? "author-avatar"}
      image={{
        src: author.photo,
        alt: author.photoAlt || author.name,
        ...(author.width ? { width: author.width } : {}),
        ...(author.height ? { height: author.height } : {})
      }}
      r={r}
    />
  );
}

export function BlogAuthorDirectory({
  authors,
  title,
  lead,
  r,
  excludeSlug
}: {
  authors: BlogAuthorCardView[];
  title?: string;
  lead?: string;
  r: V2Resolvers;
  excludeSlug?: string;
}) {
  const visible = authors.filter((author) => author.slug !== excludeSlug);
  if (!visible.length) return null;
  return (
    <section style={{ paddingBottom: 48 }} data-blog-author-directory="true">
      <div className="wrap">
        {title ? <h2>{title}</h2> : null}
        {lead ? <p style={{ marginTop: 10, maxWidth: 760, color: "var(--ink-2)", fontSize: 16.5, lineHeight: 1.65 }}>{lead}</p> : null}
        <div className="authors" style={{ marginTop: title || lead ? 22 : 0 }}>
          {visible.map((author) => (
            <a className="author-card" href={r.href(author.href)} key={author.slug}>
              <Avatar author={author} r={r} />
              <span className="author-card-body">
                <b>{author.name}</b>
                {author.role ? <span className="author-card-role">{author.role}</span> : null}
                <span className="author-card-count">{author.count} {author.count === 1 ? "article" : "articles"}</span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export function BlogAuthorHero({
  profile,
  title,
  r
}: {
  profile: BlogAuthorHeroView;
  title: string;
  r: V2Resolvers;
}) {
  return (
    <section className="author-hero" data-blog-author-hero="true">
      <div className="wrap author-hero-inner">
        <Avatar author={profile} r={r} />
        <div className="author-hero-body">
          <h1>{title}</h1>
          <div className="author-hero-meta">
            {profile.role ? <span>{profile.role}</span> : null}
            <span>/ {profile.count} {profile.count === 1 ? "article" : "articles"}</span>
            {profile.profileHref ? <a href={r.href(profile.profileHref)}>About the team</a> : null}
          </div>
          {profile.bio ? <p className="author-bio">{profile.bio}</p> : null}
        </div>
      </div>
    </section>
  );
}
