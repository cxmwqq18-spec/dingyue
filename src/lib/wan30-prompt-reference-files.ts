import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

const SITE_REFERENCE_MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp"
};

function sharedRoot(): string {
  const configured = process.env.AIDREAMCAPES_SHARED_ROOT?.trim();
  if (configured) return path.resolve(configured);
  // The app runs from /www/wwwroot/aidreamcapes.com/releases/<commit>-seo;
  // nginx serves large public media from the sibling /shared tree.
  return path.resolve(process.cwd(), "..", "..", "shared");
}

function resolveInside(base: string, relative: string): string | undefined {
  if (!relative || relative.includes("\\") || relative.includes("\0")) return undefined;
  if (relative.split("/").some((part) => !part || part === "." || part === "..")) return undefined;
  const root = path.resolve(base);
  const filePath = path.resolve(root, ...relative.split("/"));
  if (filePath !== root && !filePath.startsWith(root + path.sep)) return undefined;
  return filePath;
}

/**
 * Load a site-owned public reference image using the same locations nginx
 * serves it from: the release `public/` tree first, then the shared media
 * aliases for `/ai-image-generation/*`, `/ai-video-generation/*`, and
 * `/assets/sites/<siteId>/public-media/*`.
 */
export async function readSiteReferenceImage(siteId: string, pathname: string): Promise<{ bytes: Buffer; mimeType: string } | undefined> {
  const extension = pathname.slice(pathname.lastIndexOf(".") + 1).toLowerCase();
  const mimeType = SITE_REFERENCE_MIME_BY_EXTENSION[extension];
  if (!mimeType) return undefined;

  const publicRoot = path.resolve(process.cwd(), "public");
  const shared = sharedRoot();
  const publicMediaRoot = path.resolve(shared, "sites", "public-media");
  const sitePublicMediaRoot = path.resolve(shared, "aidreamcapes-public-media");
  const candidates: string[] = [];
  const publicCandidate = resolveInside(publicRoot, pathname.replace(/^\/+/, ""));
  if (publicCandidate) candidates.push(publicCandidate);

  const addShared = (base: string, relative: string) => {
    const candidate = resolveInside(base, relative);
    if (candidate) candidates.push(candidate);
  };
  const actorPrefix = "/ai-image-generation/actors/";
  const imagePrefix = "/ai-image-generation/";
  const videoActorPrefix = "/ai-video-generation/actors/";
  const videoPrefix = "/ai-video-generation/";
  const publicMediaPrefix = `/assets/sites/${siteId}/public-media/`;
  if (pathname.startsWith(actorPrefix)) addShared(path.resolve(publicMediaRoot, "actor"), pathname.slice(actorPrefix.length));
  else if (pathname.startsWith(videoActorPrefix)) addShared(path.resolve(publicMediaRoot, "actor"), pathname.slice(videoActorPrefix.length));
  else if (pathname.startsWith(imagePrefix)) addShared(path.resolve(publicMediaRoot, "image"), pathname.slice(imagePrefix.length));
  else if (pathname.startsWith(videoPrefix)) addShared(path.resolve(publicMediaRoot, "video"), pathname.slice(videoPrefix.length));
  if (siteId === "site_aidreamcapes" && pathname.startsWith(publicMediaPrefix)) {
    addShared(sitePublicMediaRoot, pathname.slice(publicMediaPrefix.length));
  }

  for (const candidate of Array.from(new Set(candidates))) {
    try {
      const fileStat = await fs.stat(candidate);
      if (!fileStat.isFile()) continue;
      return { bytes: await fs.readFile(candidate), mimeType };
    } catch {
      // Try the next storage location.
    }
  }
  return undefined;
}
