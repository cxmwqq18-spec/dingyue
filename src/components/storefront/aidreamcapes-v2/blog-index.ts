import aidreamcapesRedirects from "@/lib/aidreamcapes-site-v2-redirects.json";
import type { V2Image } from "./types";

/**
 * Blog index projection for www.aivideosugc.com (site_aidreamcapes).
 *
 * The `/blog` hub used to carry a hand-maintained `data.articles` array. Every
 * new article needed a script that appended a card, and the array order was
 * insertion order rather than publication order. This module derives the list
 * from the article LivePage rows themselves at render time, so:
 *
 * - membership and ordering always match the current relational pages;
 * - the hub can cap the list ("latest 50") without orphaning older articles,
 *   because author archives list every article;
 * - stored cards are still used as display overrides (curated title, summary,
 *   cover and reading time) when their href matches a live article.
 *
 * Nothing here invents copy: titles, summaries, images, authors and dates all
 * come from LivePage.contentJson. Only navigation/labels are computed.
 */

const REDIRECT_SOURCES = new Set((aidreamcapesRedirects as [string, string][]).map(([source]) => source));

export const BLOG_HUB_LATEST_LIMIT = 50;
export const BLOG_AUTHOR_ROOT = "/blog/author";
export const BLOG_BRAND_AUTHOR = "AIVideosUGC";

const ARTICLE_LAYOUTS = new Set(["article", "blog-document", "blog-engineering", "blog-landing"]);

type UnknownRecord = Record<string, unknown>;

export type BlogLivePageLike = {
  pageType?: string;
  slug: string;
  title: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
  liveContentJson?: unknown;
  publishedJson?: unknown;
};

export type BlogAuthorProfile = {
  slug: string;
  name: string;
  role: string;
  bio: string;
  photo: string;
  photoAlt: string;
  width?: number;
  height?: number;
  profileHref?: string;
  aliases: string[];
};

export type BlogAuthorCard = BlogAuthorProfile & { count: number; href: string };

export type BlogIndexPost = {
  href: string;
  title: string;
  summary: string;
  minutes: number;
  image?: V2Image;
  kind?: string;
  tags: string[];
  authorName: string;
  authorSlug: string;
  authorRole: string;
  authorPhoto?: string;
  publishedAt?: string;
  publishedLabel?: string;
  sortTime: number;
};

export type BlogHubArticleCard = {
  href: string;
  title: string;
  summary: string;
  minutes: number;
  image?: V2Image;
  kind?: string;
  authorName?: string;
  authorHref?: string;
  publishedAt?: string;
  publishedLabel?: string;
};

export type BlogIndex = {
  posts: BlogIndexPost[];
  authors: BlogAuthorCard[];
  profileBySlug: Map<string, BlogAuthorProfile>;
  profileByAlias: Map<string, string>;
};

function record(value: unknown): UnknownRecord | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : undefined;
}

function string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function numberValue(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function plainText(value: unknown): string {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncateBlogSummary(value: string, limit = 180): string {
  if (value.length <= limit) return value;
  const cut = value.slice(0, limit);
  const boundary = cut.lastIndexOf(" ");
  return `${(boundary > 80 ? cut.slice(0, boundary) : cut).replace(/[,.;:\s]+$/, "")}…`;
}

/** Lowercase, punctuation-free key used to match stored display names to one author. */
export function authorAliasKey(value: string): string {
  return plainText(value).toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function blogAuthorSlug(value: string): string {
  const key = plainText(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return key || "editorial";
}

export function blogAuthorHref(slug: string): string {
  return `${BLOG_AUTHOR_ROOT}/${slug}`;
}

const PUBLISHED_FORMAT = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC"
});

/** Formats a stored publish date; returns undefined for values we cannot read. */
export function blogPublishedLabel(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return PUBLISHED_FORMAT.format(parsed);
}

function timestamp(value: Date | string | undefined): number {
  if (value instanceof Date) return value.getTime();
  const parsed = Date.parse(value ?? "");
  return Number.isFinite(parsed) ? parsed : 0;
}

function pageJson(page: BlogLivePageLike): UnknownRecord | undefined {
  return record(page.liveContentJson) ?? record(page.publishedJson);
}

type V2SectionEntry = { layout: string; data: UnknownRecord };

function v2Section(page: BlogLivePageLike): V2SectionEntry | undefined {
  const json = pageJson(page);
  const sections = record(json?.sections);
  if (!sections) return undefined;
  const order = Array.isArray(json?.sectionsOrder)
    ? json.sectionsOrder.filter((value): value is string => typeof value === "string")
    : Object.keys(sections);
  for (const sectionId of order) {
    const section = record(sections[sectionId]);
    if (section?.type !== "aidreamcapes_v2_page") continue;
    const settings = record(section.settings);
    const layout = string(settings?.layout);
    const data = record(settings?.data);
    if (!layout || !data) continue;
    return { layout, data };
  }
  return undefined;
}

function canonicalBlogPath(page: BlogLivePageLike): string {
  const json = pageJson(page);
  const seo = record(json?.seo);
  const canonicalPath = string(seo?.canonicalPath);
  if (canonicalPath?.startsWith("/blog/")) return canonicalPath.replace(/\/+$/, "");
  const canonical = string(seo?.canonical);
  if (canonical) {
    try {
      const pathname = new URL(canonical).pathname.replace(/\/+$/, "");
      if (pathname.startsWith("/blog/")) return pathname;
    } catch {
      // A malformed canonical is ignored; the page slug stays authoritative.
    }
  }
  return page.slug.replace(/\/+$/, "");
}

function imageFrom(value: unknown): V2Image | undefined {
  const image = record(value);
  const src = string(image?.src);
  if (!src) return undefined;
  return {
    src,
    alt: string(image?.alt) ?? "",
    ...(numberValue(image?.width) ? { width: numberValue(image?.width) } : {}),
    ...(numberValue(image?.height) ? { height: numberValue(image?.height) } : {}),
    ...(string(image?.srcSet) ? { srcSet: string(image?.srcSet) } : {}),
    ...(string(image?.sizes) ? { sizes: string(image?.sizes) } : {})
  };
}

function articleImage(data: UnknownRecord, layout: string): V2Image | undefined {
  const direct = imageFrom(data.cover) ?? imageFrom(data.image);
  if (direct) return direct;
  const hero = record(data.heroMedia);
  if (hero?.kind === "image") return imageFrom(hero.image);
  if (hero?.kind === "pair") return imageFrom(hero.before) ?? imageFrom(hero.after);
  if (layout === "blog-engineering") return imageFrom(data.cover) ?? imageFrom(record(data.byline)?.photo);
  return undefined;
}

type AuthorFields = {
  name: string;
  role?: string;
  bio?: string;
  photo?: string;
  photoAlt?: string;
  width?: number;
  height?: number;
  profileHref?: string;
};

function authorFromArticle(data: UnknownRecord): AuthorFields {
  const explicit = record(data.author);
  const explicitName = string(explicit?.name);
  if (explicitName) {
    return {
      name: explicitName,
      role: string(explicit?.role),
      bio: string(explicit?.bio),
      photo: string(explicit?.photo),
      photoAlt: string(explicit?.photoAlt),
      width: numberValue(explicit?.width),
      height: numberValue(explicit?.height),
      profileHref: string(explicit?.profileHref)
    };
  }

  const byline = data.byline;
  const bylineRecord = record(byline);
  if (bylineRecord) {
    const name = string(bylineRecord.name);
    if (name) {
      return {
        name,
        role: string(bylineRecord.role),
        bio: string(bylineRecord.bio),
        photo: string(bylineRecord.photo),
        photoAlt: string(bylineRecord.photoAlt),
        width: numberValue(bylineRecord.width),
        height: numberValue(bylineRecord.height),
        profileHref: string(bylineRecord.profileHref)
      };
    }
  }
  const bylineText = string(byline);
  if (bylineText) {
    const name = bylineText.split(/\s*(?:·|\||—)\s*/)[0]?.trim();
    if (name) return { name };
  }

  const founder = record(data.founder);
  const founderName = string(founder?.name);
  if (founderName) {
    return { name: founderName, role: string(founder?.role) };
  }

  // The tutorial layout prints the site brand as its byline.
  return { name: BLOG_BRAND_AUTHOR };
}

function profileFromAuthorPage(page: BlogLivePageLike): BlogAuthorProfile | undefined {
  const section = v2Section(page);
  if (!section || section.layout !== "index") return undefined;
  const data = section.data;
  const profileSlug = string(data.authorSlug);
  if (!profileSlug && data.id !== "blog-author") return undefined;
  const name = string(data.authorName) ?? string(data.h1)?.replace(/^Articles by\s+/i, "").trim();
  if (!name) return undefined;
  const aliases = Array.isArray(data.authorAliases)
    ? data.authorAliases.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : [];
  return {
    slug: blogAuthorSlug(profileSlug ?? name),
    name,
    role: string(data.authorRole) ?? "",
    bio: plainText(data.authorBio),
    photo: string(data.authorPhoto) ?? "",
    photoAlt: string(data.authorPhotoAlt) ?? name,
    width: numberValue(data.authorPhotoWidth),
    height: numberValue(data.authorPhotoHeight),
    profileHref: string(data.authorProfileHref),
    aliases: [...new Set([name, ...aliases])]
  };
}

export function isBlogAuthorPath(slug: string): boolean {
  return slug === BLOG_AUTHOR_ROOT || slug.startsWith(`${BLOG_AUTHOR_ROOT}/`);
}

export function blogAuthorSlugFromPath(path: string): string | undefined {
  if (!path.startsWith(`${BLOG_AUTHOR_ROOT}/`)) return undefined;
  const slug = path.slice(BLOG_AUTHOR_ROOT.length + 1).split("/")[0]?.trim();
  return slug ? blogAuthorSlug(slug) : undefined;
}

/**
 * Project every published article and author profile for one site.
 * Redirect sources and author pages are excluded from the article set.
 */
export function buildBlogIndex(pages: readonly BlogLivePageLike[]): BlogIndex {
  const profileBySlug = new Map<string, BlogAuthorProfile>();
  const aliasToSlug = new Map<string, string>();

  for (const page of pages) {
    const profile = profileFromAuthorPage(page);
    if (!profile) continue;
    profileBySlug.set(profile.slug, profile);
    for (const alias of profile.aliases) {
      const key = authorAliasKey(alias);
      if (key && !aliasToSlug.has(key)) aliasToSlug.set(key, profile.slug);
    }
  }

  const seen = new Set<string>();
  const posts: BlogIndexPost[] = [];
  for (const page of pages) {
    if (!page.slug.startsWith("/blog/") || isBlogAuthorPath(page.slug)) continue;
    if (REDIRECT_SOURCES.has(page.slug)) continue;
    const section = v2Section(page);
    if (!section || !ARTICLE_LAYOUTS.has(section.layout)) continue;

    const href = canonicalBlogPath(page);
    if (href === "/blog" || isBlogAuthorPath(href) || seen.has(href)) continue;
    const data = section.data;
    const title = plainText(string(data.h1) ?? string(data.label) ?? page.title);
    if (!title) continue;
    seen.add(href);

    const author = authorFromArticle(data);
    const matchedSlug = aliasToSlug.get(authorAliasKey(author.name));
    const authorSlug = matchedSlug ?? blogAuthorSlug(author.name);
    const profile = profileBySlug.get(authorSlug);
    const publishedAt = string(data.publishedAt) ?? string(data.published);
    const summary = truncateBlogSummary(
      plainText(string(data.lead) ?? string(data.summary) ?? string(data.keyTakeaway) ?? "")
    );
    const tags = Array.isArray(data.tags)
      ? data.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0).slice(0, 4)
      : [];

    posts.push({
      href,
      title,
      summary,
      minutes: numberValue(data.minutes) ?? 5,
      image: articleImage(data, section.layout),
      kind: section.layout === "article" ? "tutorial" : undefined,
      tags,
      authorName: profile?.name ?? author.name,
      authorSlug,
      authorRole: profile?.role ?? author.role ?? "",
      authorPhoto: profile?.photo ?? author.photo,
      publishedAt,
      publishedLabel: blogPublishedLabel(publishedAt),
      // Publication date first; for pages without one, the row creation time is
      // the closest available publication signal. Last-edit time is only a
      // fallback, because a later edit must not outrank a newer published post.
      sortTime: timestamp(publishedAt) || timestamp(page.createdAt) || timestamp(page.updatedAt)
    });
  }

  posts.sort((left, right) => right.sortTime - left.sortTime || left.href.localeCompare(right.href));

  const counts = new Map<string, number>();
  for (const post of posts) {
    if (!profileBySlug.has(post.authorSlug)) continue;
    counts.set(post.authorSlug, (counts.get(post.authorSlug) ?? 0) + 1);
  }
  const authors: BlogAuthorCard[] = [...profileBySlug.values()]
    .map((profile) => ({ ...profile, count: counts.get(profile.slug) ?? 0, href: blogAuthorHref(profile.slug) }))
    .filter((author) => author.count > 0)
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name));

  return { posts, authors, profileBySlug, profileByAlias: aliasToSlug };
}

function storedCards(data: UnknownRecord): UnknownRecord[] {
  return Array.isArray(data.articles) ? data.articles.map(record).filter((card): card is UnknownRecord => Boolean(card)) : [];
}

function storedCardByHref(data: UnknownRecord): Map<string, UnknownRecord> {
  const map = new Map<string, UnknownRecord>();
  for (const card of storedCards(data)) {
    const href = string(card.href);
    if (href) map.set(href, card);
  }
  return map;
}

function toHubCard(post: BlogIndexPost, override: UnknownRecord | undefined, index: BlogIndex): BlogHubArticleCard {
  const profile = index.profileBySlug.get(post.authorSlug);
  return {
    href: post.href,
    title: string(override?.title) ?? post.title,
    summary: string(override?.summary) ?? post.summary,
    minutes: numberValue(override?.minutes) ?? post.minutes,
    image: imageFrom(override?.image) ?? post.image,
    kind: string(override?.kind) ?? post.kind,
    authorName: profile?.name ?? post.authorName,
    ...(profile ? { authorHref: blogAuthorHref(profile.slug) } : {}),
    ...(post.publishedAt ? { publishedAt: post.publishedAt } : {}),
    ...(post.publishedLabel ? { publishedLabel: post.publishedLabel } : {})
  };
}

function articleLimit(data: UnknownRecord): number {
  const configured = numberValue(data.articlesLimit);
  const limit = Math.trunc(configured ?? BLOG_HUB_LATEST_LIMIT);
  return Math.min(Math.max(limit, 1), 200);
}

/**
 * Hub data for `/blog`: latest N articles (default 50) plus every author
 * archive that currently holds at least one article.
 */
export function buildBlogHubData(data: UnknownRecord, pages: readonly BlogLivePageLike[]): UnknownRecord {
  const index = buildBlogIndex(pages);
  const overrides = storedCardByHref(data);
  const articles = index.posts
    .slice(0, articleLimit(data))
    .map((post) => toHubCard(post, overrides.get(post.href), index));
  return {
    ...data,
    articles,
    authors: index.authors.map((author) => ({
      name: author.name,
      slug: author.slug,
      href: author.href,
      role: author.role,
      bio: author.bio,
      photo: author.photo,
      photoAlt: author.photoAlt,
      ...(author.width ? { width: author.width } : {}),
      ...(author.height ? { height: author.height } : {}),
      count: author.count
    }))
  };
}

/**
 * Author archive data for `/blog/author/<slug>`: the full article list for
 * that author (no hub cap) plus the other author entries for cross-linking.
 */
export function buildBlogAuthorData(
  data: UnknownRecord,
  pages: readonly BlogLivePageLike[],
  slug: string
): UnknownRecord | undefined {
  const index = buildBlogIndex(pages);
  const profile = index.profileBySlug.get(blogAuthorSlug(slug));
  if (!profile) return undefined;
  const overrides = storedCardByHref(findHubData(pages));
  const articles = index.posts
    .filter((post) => post.authorSlug === profile.slug)
    .map((post) => toHubCard(post, overrides.get(post.href), index));
  return {
    ...data,
    articles,
    authors: index.authors
      .filter((author) => author.slug !== profile.slug)
      .map((author) => ({
        name: author.name,
        slug: author.slug,
        href: author.href,
        role: author.role,
        bio: author.bio,
        photo: author.photo,
        photoAlt: author.photoAlt,
        count: author.count
      })),
    authorProfile: {
      name: profile.name,
      slug: profile.slug,
      role: profile.role,
      bio: profile.bio,
      photo: profile.photo,
      photoAlt: profile.photoAlt,
      ...(profile.width ? { width: profile.width } : {}),
      ...(profile.height ? { height: profile.height } : {}),
      ...(profile.profileHref ? { profileHref: profile.profileHref } : {}),
      count: articles.length
    }
  };
}

function findHubData(pages: readonly BlogLivePageLike[]): UnknownRecord {
  const hub = pages.find((page) => page.slug === "/blog");
  if (!hub) return {};
  const section = v2Section(hub);
  return section && section.layout === "index" ? section.data : {};
}

/**
 * For an article page, point the stored author link at the author archive when
 * one exists. Returns the same object when nothing changes so callers can skip
 * cloning.
 */
export function withBlogAuthorProfileHref(
  layout: string,
  data: UnknownRecord,
  pages: readonly BlogLivePageLike[]
): UnknownRecord {
  if (layout !== "blog-document") return data;
  const author = record(data.author);
  const name = string(author?.name);
  if (!author || !name) return data;
  const index = buildBlogIndex(pages);
  const slug = index.profileByAlias.get(authorAliasKey(name));
  const profile = slug ? index.profileBySlug.get(slug) : undefined;
  if (!profile) return data;
  const nextHref = blogAuthorHref(profile.slug);
  if (string(author.profileHref) === nextHref) return data;
  return { ...data, author: { ...author, profileHref: nextHref } };
}
