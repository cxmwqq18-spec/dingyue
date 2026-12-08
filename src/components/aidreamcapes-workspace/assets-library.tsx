"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement } from "react";
import { ImageIcon, Loader2, Pencil, Plus, Search, Tag, Trash2, Upload, UserRound, X } from "lucide-react";
import type { ActorAsset } from "@/lib/aidreamcapes-workspace/types";
import type { ThemeRuntimeAsset } from "@/lib/types";
import { invalidateCustomerAssets } from "@/components/app/customer-assets-client-cache";
import { csrfHeader } from "@/lib/client-csrf";
import { customerImageUploadErrorMessage, prepareCustomerImageUploadFile } from "@/lib/client-image-upload";
import { isSystemOrUnreadableAsset, presenterPortraitNames } from "./asset-filters";
import styles from "./assets-library.module.css";

type LibraryTab = "uploads" | "presenters";
type PendingUpload = { id: string; name: string; url: string };
type UploadsPayload = { assets?: ThemeRuntimeAsset[]; nextCursor?: string; tags?: string[]; error?: string };

const PAGE_SIZE = 40;
const MAX_TAGS = 12;
const MAX_TAG_LENGTH = 32;

const tabs: { id: LibraryTab; label: string; icon: typeof ImageIcon }[] = [
  { id: "uploads", label: "My uploads", icon: ImageIcon },
  { id: "presenters", label: "Presenters", icon: UserRound }
];

export type AssetsLibraryProps = {
  siteId: string;
  customerId?: string;
  csrfToken?: string;
  actors?: ActorAsset[];
  busy?: boolean;
  /** Add an existing customer asset URL to the composer, then the parent navigates away. */
  onUseAsset: (input: { url: string; mode: "video" | "image" }) => void;
  /** Add a built-in presenter portrait to the composer (parent downloads + re-uploads it). */
  onUseActor: (actor: ActorAsset) => void;
  onLogin?: () => void;
};

function mutationHeaders(siteId: string, csrfToken?: string): Record<string, string> {
  return { ...csrfHeader(`customer_csrf_${siteId}`), ...(csrfToken ? { "x-csrf-token": csrfToken } : {}) };
}

function actorMeta(actor: ActorAsset): string {
  return [actor.gender === "female" ? "Women" : "Men", actor.ageRange, actor.scene].filter(Boolean).join(" · ");
}

/**
 * Assets is image-only by design: video outputs live in Library, and loading
 * them here made the query slow. Pages are keyset-paginated and tags are
 * customer-managed so a large upload history stays browsable.
 */
export function AssetsLibrary({
  siteId, customerId, csrfToken, actors = [], busy = false, onUseAsset, onUseActor, onLogin
}: AssetsLibraryProps): ReactElement {
  const [tab, setTab] = useState<LibraryTab>("uploads");
  const [assets, setAssets] = useState<ThemeRuntimeAsset[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [activeTag, setActiveTag] = useState("");
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(Boolean(customerId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [uploading, setUploading] = useState(0);
  const [deletingId, setDeletingId] = useState("");
  const [taggingId, setTaggingId] = useState("");
  const [tagDraft, setTagDraft] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [renamingId, setRenamingId] = useState("");
  const [renameDraft, setRenameDraft] = useState("");
  const [savingLabel, setSavingLabel] = useState(false);
  const [savingTags, setSavingTags] = useState(false);
  const [error, setError] = useState("");
  const [portraitFallbacks, setPortraitFallbacks] = useState<Record<string, string>>({});
  const [hiddenCount, setHiddenCount] = useState(0);
  const portraitNames = useMemo(() => presenterPortraitNames(actors), [actors]);
  const objectUrls = useRef<Set<string>>(new Set());
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const requestSerial = useRef(0);

  const loadPage = useCallback(async (cursor: string | undefined, tag: string, searchQuery: string, append: boolean) => {
    if (!customerId) return;
    const serial = ++requestSerial.current;
    append ? setLoadingMore(true) : setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ kind: "image", role: "source-picker", limit: String(PAGE_SIZE) });
      if (cursor) params.set("cursor", cursor);
      if (tag) params.set("tag", tag);
      if (searchQuery) params.set("q", searchQuery);
      if (!append) params.set("tags", "1");
      const response = await fetch(`/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/assets?${params.toString()}`, { credentials: "same-origin" });
      const payload = (await response.json().catch(() => ({}))) as UploadsPayload;
      if (!response.ok || !Array.isArray(payload.assets)) throw new Error(payload.error ?? "asset_list_failed");
      if (serial !== requestSerial.current) return;
      const incoming = payload.assets.filter((asset) => !isSystemOrUnreadableAsset(asset, portraitNames));
      if (!append) setHiddenCount(payload.assets.length - incoming.length);
      setAssets((current) => (append ? [...current, ...incoming] : incoming));
      setNextCursor(payload.nextCursor);
      if (Array.isArray(payload.tags)) setTags(payload.tags);
    } catch {
      if (serial === requestSerial.current) setError("Your uploads could not be loaded. Try again.");
    } finally {
      if (serial === requestSerial.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [customerId, portraitNames, siteId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!customerId) { setAssets([]); setLoading(false); return; }
    void loadPage(undefined, activeTag, debouncedSearch, false);
  }, [customerId, activeTag, debouncedSearch, loadPage]);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  // Keyset pagination: fetch the next page when the sentinel scrolls into view.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || tab !== "uploads" || !nextCursor || loading || loadingMore) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadPage(nextCursor, activeTag, debouncedSearch, true);
    }, { rootMargin: "240px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeTag, debouncedSearch, loadPage, loading, loadingMore, nextCursor, tab]);

  async function uploadFiles(files: File[]) {
    if (!customerId || files.length === 0) return;
    setError("");
    for (const file of files) {
      if (!file.type.toLowerCase().startsWith("image/")) {
        setError(customerImageUploadErrorMessage(file.name, "asset_file_must_be_image"));
        continue;
      }
      const pendingId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const objectUrl = URL.createObjectURL(file);
      objectUrls.current.add(objectUrl);
      setPending((current) => [...current, { id: pendingId, name: file.name, url: objectUrl }]);
      setUploading((count) => count + 1);
      try {
        const prepared = await prepareCustomerImageUploadFile(file);
        const body = new FormData();
        body.append("file", prepared.file);
        body.append("label", file.name.replace(/\.[^.]+$/, "") || "Upload");
        body.append("role", "input");
        const response = await fetch(
          `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId)}/assets`,
          { method: "POST", credentials: "same-origin", headers: mutationHeaders(siteId, csrfToken), body }
        );
        const result = (await response.json().catch(() => ({}))) as { asset?: ThemeRuntimeAsset; error?: string };
        const created = result.asset;
        if (!response.ok || !created) throw new Error(result.error ?? "asset_create_failed");
        setAssets((current) => [created, ...current]);
        invalidateCustomerAssets(siteId, customerId);
        window.dispatchEvent(new Event("customer-assets:updated"));
      } catch (uploadError) {
        setError(customerImageUploadErrorMessage(file.name, uploadError instanceof Error ? uploadError.message : undefined));
      } finally {
        setPending((current) => current.filter((entry) => entry.id !== pendingId));
        URL.revokeObjectURL(objectUrl);
        objectUrls.current.delete(objectUrl);
        setUploading((count) => Math.max(0, count - 1));
      }
    }
  }

  async function deleteAsset(asset: ThemeRuntimeAsset) {
    if (!customerId) return;
    if (!window.confirm(`Delete “${asset.label || "this upload"}”? This cannot be undone.`)) return;
    setError("");
    setDeletingId(asset.id);
    try {
      const response = await fetch(
        `/api/sites/${siteId}/customers/${customerId}/assets/${asset.id}`,
        { method: "DELETE", credentials: "same-origin", headers: mutationHeaders(siteId, csrfToken) }
      );
      if (!response.ok) throw new Error("asset_delete_failed");
      setAssets((current) => current.filter((entry) => entry.id !== asset.id));
      invalidateCustomerAssets(siteId, customerId);
    } catch {
      setError("We could not delete this upload. Please try again.");
    } finally {
      setDeletingId("");
    }
  }

  async function saveTags(asset: ThemeRuntimeAsset, next: string[]) {
    if (!customerId) return;
    const previous = asset.tags ?? [];
    setSavingTags(true);
    setError("");
    setAssets((current) => current.map((entry) => entry.id === asset.id ? { ...entry, tags: next } : entry));
    setTags((current) => {
      const merged = new Set([...current, ...next]);
      for (const removed of previous.filter((tag) => !next.includes(tag))) {
        if (!assets.some((entry) => entry.id !== asset.id && (entry.tags ?? []).includes(removed))) merged.delete(removed);
      }
      return [...merged].sort((a, b) => a.localeCompare(b));
    });
    try {
      const response = await fetch(`/api/sites/${siteId}/customers/${customerId}/assets/${asset.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json", ...mutationHeaders(siteId, csrfToken) },
        body: JSON.stringify({ tags: next })
      });
      if (!response.ok) throw new Error("asset_tags_failed");
      invalidateCustomerAssets(siteId, customerId);
    } catch {
      setAssets((current) => current.map((entry) => entry.id === asset.id ? { ...entry, tags: previous } : entry));
      setError("Tags could not be saved. Please try again.");
    } finally {
      setSavingTags(false);
    }
  }

  async function saveLabel(asset: ThemeRuntimeAsset, raw: string) {
    if (!customerId) return;
    const label = raw.trim().slice(0, 160);
    if (!label || label === asset.label) { setRenamingId(""); return; }
    const previous = asset.label;
    setSavingLabel(true); setError("");
    setAssets((current) => current.map((entry) => entry.id === asset.id ? { ...entry, label } : entry));
    try {
      const response = await fetch(`/api/sites/${siteId}/customers/${customerId}/assets/${asset.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json", ...mutationHeaders(siteId, csrfToken) },
        body: JSON.stringify({ label })
      });
      if (!response.ok) throw new Error("asset_label_failed");
      invalidateCustomerAssets(siteId, customerId);
      window.dispatchEvent(new Event("customer-assets:updated"));
    } catch {
      setAssets((current) => current.map((entry) => entry.id === asset.id ? { ...entry, label: previous } : entry));
      setError("The name could not be saved. Please try again.");
    } finally {
      setSavingLabel(false);
      setRenamingId("");
    }
  }

  function addTag(asset: ThemeRuntimeAsset, raw: string) {
    const tag = raw.trim().replace(/\s+/g, " ");
    if (!tag || tag.length > MAX_TAG_LENGTH) return;
    const current = asset.tags ?? [];
    if (current.length >= MAX_TAGS) { setError(`Up to ${MAX_TAGS} tags per image.`); return; }
    if (current.some((entry) => entry.toLowerCase() === tag.toLowerCase())) { setTagDraft(""); return; }
    setTagDraft("");
    void saveTags(asset, [...current, tag]);
  }

  const controlsDisabled = busy || uploading > 0;
  const showUploadGrid = pending.length > 0 || assets.length > 0;

  return (
    <section className={styles.page} aria-labelledby="assets-library-title" translate="no">
      <header className={styles.head}>
        <h1 id="assets-library-title" className={styles.title}>Assets</h1>
        <p className={styles.subtitle}>Reuse your product photos and presenter portraits in any project.</p>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="Asset source">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`assets-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`assets-panel-${id}`}
            className={`${styles.tab} ${tab === id ? styles.tabActive : ""}`}
            onClick={() => setTab(id)}
          >
            <Icon size={15} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {error && (
        <p className={styles.errorRow} role="alert">
          <span className={styles.errorText}>{error}</span>
          <button type="button" className={styles.errorClose} onClick={() => setError("")} aria-label="Dismiss error">
            <X size={15} aria-hidden="true" />
          </button>
        </p>
      )}

      {tab === "uploads" ? (
        <div className={styles.panel} role="tabpanel" id="assets-panel-uploads" aria-labelledby="assets-tab-uploads">
          {!customerId ? (
            <div className={styles.signIn}>
              <p className={styles.signInText}>Log in to save uploads and reuse them here.</p>
              {onLogin && <button type="button" className={styles.loginButton} onClick={onLogin}>Log in</button>}
            </div>
          ) : (
            <>
              <div className={styles.toolbar}>
                <label className={`${styles.uploadButton} ${controlsDisabled ? styles.uploadButtonDisabled : ""}`}>
                  <Upload size={15} aria-hidden="true" />
                  <span>Upload images</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className={styles.uploadInput}
                    disabled={controlsDisabled}
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      event.target.value = "";
                      void uploadFiles(files);
                    }}
                  />
                </label>
                <span className={styles.hint}>Images only. Uploads stay private to your account.{hiddenCount > 0 ? ` ${hiddenCount} presenter or unreadable image${hiddenCount === 1 ? "" : "s"} hidden.` : ""}</span>
              </div>

              <div className={styles.assetsFilterBar}>
                <div className={styles.filterRow} role="group" aria-label="Filter by tag" translate="no">
                  <Tag size={14} aria-hidden="true" />
                  <button type="button" className={`${styles.filterChip} ${activeTag === "" ? styles.filterChipActive : ""}`} aria-pressed={activeTag === ""} onClick={() => setActiveTag("")}>All</button>
                  {tags.map((tag) => (
                    <button key={tag} type="button" className={`${styles.filterChip} ${activeTag === tag ? styles.filterChipActive : ""}`} aria-pressed={activeTag === tag} onClick={() => setActiveTag(activeTag === tag ? "" : tag)}>{tag}</button>
                  ))}
                </div>
                <div className={styles.filterSearch}>
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter") setDebouncedSearch(search.trim()); }}
                    placeholder="Search uploads by name or tag"
                    aria-label="Search uploads by name or tag"
                  />
                  <button type="button" onClick={() => setDebouncedSearch(search.trim())}>Search</button>
                </div>
              </div>


              {loading && (
                <div className={styles.grid} aria-hidden="true">
                  {Array.from({ length: 8 }).map((_, index) => <span key={index} className={styles.skeleton} />)}
                </div>
              )}

              {!loading && !showUploadGrid && (
                <p className={styles.empty}>{activeTag || debouncedSearch ? `No uploads match “${debouncedSearch || activeTag}”.` : "No uploads yet. Add a product photo to reuse it in any project."}</p>
              )}

              {!loading && showUploadGrid && (
                <div className={styles.grid} translate="no">
                  {pending.map((entry) => (
                    <article key={entry.id} className={`${styles.tile} ${styles.pending}`} translate="no">
                      <div className={styles.media}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={entry.url} alt="" decoding="async" />
                        <span className={styles.pendingOverlay}>
                          <Loader2 size={18} className={styles.spin} aria-hidden="true" />
                          <span>Uploading…</span>
                        </span>
                      </div>
                      <p className={styles.label}>{entry.name.replace(/\.[^.]+$/, "") || "Upload"}</p>
                    </article>
                  ))}
                  {assets.map((asset) => {
                    const assetTags = asset.tags ?? [];
                    const tagging = taggingId === asset.id;
                    return (
                      <article key={asset.id} className={styles.tile} translate="no">
                        <div className={styles.media}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={asset.previewUrl} alt="" loading="lazy" decoding="async" />
                          <button
                            type="button"
                            className={styles.remove}
                            aria-label={`Remove ${asset.label || "upload"}`}
                            disabled={busy || deletingId === asset.id}
                            onClick={() => void deleteAsset(asset)}
                          >
                            {deletingId === asset.id
                              ? <Loader2 size={14} className={styles.spin} aria-hidden="true" />
                              : <Trash2 size={14} aria-hidden="true" />}
                          </button>
                          <div className={styles.actions}>
                            <button
                              type="button"
                              className={styles.action}
                              aria-label={`Use ${asset.label || "upload"} in a video`}
                              disabled={busy}
                              onClick={() => onUseAsset({ url: asset.previewUrl, mode: "video" })}
                            >
                              Use in video
                            </button>
                            <button
                              type="button"
                              className={styles.action}
                              aria-label={`Use ${asset.label || "upload"} in an image`}
                              disabled={busy}
                              onClick={() => onUseAsset({ url: asset.previewUrl, mode: "image" })}
                            >
                              Use in image
                            </button>
                          </div>
                        </div>
                        <div className={styles.labelRow}>
                          <p className={styles.label}>{asset.label || "Upload"}</p>
                          <button type="button" className={styles.renameButton} aria-label={`Rename ${asset.label || "upload"}`} disabled={busy || savingLabel} onClick={() => { setRenamingId(asset.id); setRenameDraft(asset.label || ""); }}>
                            <Pencil size={12} aria-hidden="true" />
                          </button>
                        </div>
                        {renamingId === asset.id && (
                          <form className={styles.tagEditor} onSubmit={(event) => { event.preventDefault(); void saveLabel(asset, renameDraft); }}>
                            <input autoFocus value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} maxLength={160} placeholder="Image name" aria-label={`New name for ${asset.label || "upload"}`} />
                            <button type="submit" disabled={!renameDraft.trim() || savingLabel}>Save</button>
                            <button type="button" onClick={() => setRenamingId("")} aria-label="Cancel rename">Cancel</button>
                          </form>
                        )}
                        <div className={styles.cardTags}>
                          {assetTags.map((tag) => (
                            <span key={tag} className={styles.tagChip}>
                              {tag}
                              <button type="button" className={styles.tagRemove} aria-label={`Remove tag ${tag}`} disabled={savingTags} onClick={() => void saveTags(asset, assetTags.filter((entry) => entry !== tag))}>
                                <X size={10} aria-hidden="true" />
                              </button>
                            </span>
                          ))}
                          <button type="button" className={styles.tagButton} aria-expanded={tagging} aria-label={`Add tags for ${asset.label || "upload"}`} onClick={() => { setTaggingId(tagging ? "" : asset.id); setTagDraft(""); }}>
                            <Plus size={11} aria-hidden="true" /> Tag
                          </button>
                        </div>
                        {tagging && (
                          <form className={styles.tagEditor} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); setTaggingId(""); } }} onSubmit={(event) => { event.preventDefault(); addTag(asset, tagDraft); }}>
                            <input
                              autoFocus
                              value={tagDraft}
                              onChange={(event) => setTagDraft(event.target.value)}
                              maxLength={MAX_TAG_LENGTH}
                              list="asset-tag-suggestions"
                              placeholder="Add a tag, press Enter"
                              aria-label={`New tag for ${asset.label || "upload"}`}
                            />
                            <button type="submit" disabled={!tagDraft.trim() || savingTags}>Add</button>
                            <button type="button" onClick={() => setTaggingId("")} aria-label="Close tag editor">Done</button>
                          </form>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              <datalist id="asset-tag-suggestions" translate="no">
                {tags.map((tag) => <option key={tag} value={tag} />)}
              </datalist>

              {!loading && nextCursor && (
                <div ref={sentinelRef} className={styles.sentinel} aria-live="polite" translate="no">
                  {loadingMore ? <><Loader2 size={15} className={styles.spin} aria-hidden="true" /><span>Loading more…</span></> : <span>Scroll for more</span>}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className={styles.panel} role="tabpanel" id="assets-panel-presenters" aria-labelledby="assets-tab-presenters">
          {actors.length === 0 ? (
            <p className={styles.empty}>No presenters are available right now.</p>
          ) : (
            <div className={styles.grid} translate="no">
              {actors.map((actor) => (
                <article key={actor.actorId} className={styles.actorCard}>
                  <div className={styles.media}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={portraitFallbacks[actor.actorId] ?? actor.portraitFallbackUrl ?? actor.imageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      onError={() => {
                        if (actor.portraitFallbackUrl && (portraitFallbacks[actor.actorId] ?? actor.portraitFallbackUrl) !== actor.portraitFallbackUrl) {
                          setPortraitFallbacks((current) => ({ ...current, [actor.actorId]: actor.portraitFallbackUrl! }));
                        }
                      }}
                    />
                  </div>
                  <div className={styles.actorCopy}>
                    <p className={styles.actorName}>{actor.name}</p>
                    <p className={styles.actorMeta}>{actorMeta(actor)}</p>
                  </div>
                  <button
                    type="button"
                    className={styles.actorUse}
                    disabled={busy || !customerId}
                    aria-label={`Use ${actor.name}'s portrait`}
                    onClick={() => onUseActor(actor)}
                  >
                    Use portrait
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
