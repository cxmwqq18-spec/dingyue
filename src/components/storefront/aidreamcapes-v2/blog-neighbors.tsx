import type { V2Resolvers } from "./types";

/**
 * Previous/next links shared by the blog article templates (document,
 * tutorial, press landing and engineering). The blog chain is stored on each
 * page as `prev`/`next` so the article order stays a content decision.
 */
export type BlogNeighborLink = { title: string; href: string };

export function BlogNeighbors({
  prev,
  next,
  r,
  className
}: {
  prev?: BlogNeighborLink;
  next?: BlogNeighborLink;
  r: V2Resolvers;
  className?: string;
}) {
  if (!prev && !next) return null;
  return (
    <nav aria-label="More articles" className={`bnav${className ? ` ${className}` : ""}`}>
      <style dangerouslySetInnerHTML={{ __html: BNAV_CSS }} />
      {prev ? (
        <a className="bnav-item" href={r.href(prev.href)}>
          <span>Previous article</span>
          <strong>{prev.title}</strong>
        </a>
      ) : <span aria-hidden="true" />}
      {next ? (
        <a className="bnav-item bnav-next" href={r.href(next.href)}>
          <span>Next article</span>
          <strong>{next.title}</strong>
        </a>
      ) : <span aria-hidden="true" />}
    </nav>
  );
}

const BNAV_CSS = `
.bnav{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:44px 0 10px}
.bnav-item{display:flex;flex-direction:column;gap:6px;padding:16px 18px;border:1px solid rgba(255,255,255,.14);border-radius:16px;background:rgba(255,255,255,.04);text-decoration:none;color:#f5f2ec;transition:border-color .2s ease,transform .2s ease}
.bnav-item:hover{border-color:rgba(167,139,250,.55);transform:translateY(-2px)}
.bnav-item span{font-size:9.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.55)}
.bnav-item strong{font-size:14px;line-height:1.4;color:#f5f2ec;font-weight:700}
.bnav-next{text-align:right}
@media (max-width:640px){.bnav{grid-template-columns:1fr}.bnav-next{text-align:left}}
@media print{.bnav{display:none}}
`;
