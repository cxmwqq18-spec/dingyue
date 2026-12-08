"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ImageIcon, Link2, Loader2, Upload, UserRound, X } from "lucide-react";
import type { ActorAsset } from "@/lib/aidreamcapes-workspace/types";
import type { ThemeRuntimeAsset } from "@/lib/types";
import { loadCustomerAssetPage } from "@/components/app/customer-assets-client-cache";
import { isSystemOrUnreadableAsset, presenterPortraitNames } from "./asset-filters";
import { ProductUrlImport, type ConfirmedProductBrief, type ImportedProductAsset } from "./product-url-import";
import styles from "./media-picker.module.css";

type PickerTab = "library" | "presenters" | "upload" | "url";

const PAGE_SIZE = 40;

const tabs: { id: PickerTab; label: string; icon: typeof Upload }[] = [
  { id: "library", label: "My library", icon: ImageIcon },
  { id: "presenters", label: "Presenters", icon: UserRound },
  { id: "upload", label: "Upload", icon: Upload },
  { id: "url", label: "From URL", icon: Link2 }
];

/**
 * One entry point for every image reference source: the customer's own
 * uploads, the built-in presenter portraits, or a local file.
 *
 * The library is queried page by page (40 per page) with server-side search
 * and tag filtering, so a large upload history never blocks the dialog.
 * Presenters are single-select: the portrait is only added after "Use
 * presenter", so a mis-click does not consume the reference slot.
 */
export function MediaPicker({ open, mode, remaining, siteId, customerId, csrfToken, loginHref, actors = [], onClose, onUploadFiles, onPickUrls, onPickActor, onProductImported, busy = false }: {
  open: boolean;
  mode: "video" | "image";
  remaining: number;
  siteId?: string;
  customerId?: string;
  csrfToken?: string;
  loginHref?: string;
  actors?: ActorAsset[];
  onClose: () => void;
  onUploadFiles: (files: File[]) => void;
  /** Adds the selected library assets in one step, then closes. */
  onPickUrls: (urls: string[]) => void;
  onPickActor: (actor: ActorAsset, resolvedSrc?: string) => Promise<void> | void;
  /** Product-page import: the parent adds the photo and fills the prompt. */
  onProductImported: (asset: ImportedProductAsset, title?: string, brief?: ConfirmedProductBrief) => void;
  busy?: boolean;
}) {
  const [tab, setTab] = useState<PickerTab>("library");
  const [assets, setAssets] = useState<ThemeRuntimeAsset[]>([]);
  const [libraryTags, setLibraryTags] = useState<string[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [selectedActorId, setSelectedActorId] = useState("");
  const [selectedActorSrc, setSelectedActorSrc] = useState("");
  const [activeTag, setActiveTag] = useState("");
  const [search, setSearch] = useState("");
  // Render a small first batch so the dialog paints immediately, then grow.
  const [visibleCount, setVisibleCount] = useState(12);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [actorBusy, setActorBusy] = useState(false);
  const [actorError, setActorError] = useState("");
  const [portraitFallbacks, setPortraitFallbacks] = useState<Record<string, string>>({});
  const dialogRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestSerial = useRef(0);

  const canAdd = remaining > 0 && !busy;
  const selectedActor = actors.find((actor) => actor.actorId === selectedActorId);
  const portraitNames = useMemo(() => presenterPortraitNames(actors), [actors]);
  const visibleAssets = useMemo(() => assets.filter((asset) => !isSystemOrUnreadableAsset(asset, portraitNames)), [assets, portraitNames]);

  // Reset the dialog each time it opens.
  useEffect(() => {
    if (!open) return;
    setSelected([]); setSelectedActorId(""); setSelectedActorSrc(""); setNotice(""); setActorError(""); setActorBusy(false);
    setSearch(""); setDebouncedSearch(""); setActiveTag(""); setTab("library"); setVisibleCount(12);
  }, [open]);

  // Debounce the search so typing does not fire a request per keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  // First page: re-runs when the tag or the debounced search changes.
  useEffect(() => {
    if (!open || !siteId || !customerId) { setAssets([]); setLoading(false); return; }
    const serial = ++requestSerial.current;
    let cancelled = false;
    setLoading(true); setLoadError(""); setNextCursor(undefined);
    loadCustomerAssetPage(siteId, customerId, {
      kind: "image",
      limit: PAGE_SIZE,
      withTags: true,
      ...(activeTag ? { tag: activeTag } : {}),
      ...(debouncedSearch ? { q: debouncedSearch } : {})
    })
      .then((page) => {
        if (cancelled || serial !== requestSerial.current) return;
        setAssets(page.assets);
        setNextCursor(page.nextCursor);
        if (page.tags) setLibraryTags(page.tags);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled || serial !== requestSerial.current) return;
        setLoadError("Your library could not be loaded. Try again.");
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [open, siteId, customerId, activeTag, debouncedSearch]);

  const loadMore = useCallback(async () => {
    if (!siteId || !customerId || !nextCursor || loadingMore) return;
    const serial = requestSerial.current;
    setLoadingMore(true);
    try {
      const page = await loadCustomerAssetPage(siteId, customerId, {
        kind: "image",
        limit: PAGE_SIZE,
        cursor: nextCursor,
        ...(activeTag ? { tag: activeTag } : {}),
        ...(debouncedSearch ? { q: debouncedSearch } : {})
      });
      if (serial !== requestSerial.current) return;
      setAssets((current) => [...current, ...page.assets]);
      setNextCursor(page.nextCursor);
    } catch {
      setLoadError("More uploads could not be loaded. Try again.");
    } finally {
      if (serial === requestSerial.current) setLoadingMore(false);
    }
  }, [activeTag, customerId, debouncedSearch, loadingMore, nextCursor, siteId]);

  // Page in more rows when the grid sentinel scrolls into view.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || tab !== "library" || !nextCursor || loading || loadingMore) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadMore();
    }, { root: bodyRef.current, rootMargin: "160px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, loading, loadingMore, nextCursor, tab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    const focusTimer = window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>("button, input, [tabindex]")?.focus();
    }, 30);
    return () => { window.removeEventListener("keydown", onKeyDown); window.clearTimeout(focusTimer); };
  }, [open, onClose]);

  useEffect(() => { setVisibleCount(12); }, [activeTag, debouncedSearch]);
  useEffect(() => {
    if (visibleCount >= visibleAssets.length) return;
    const timer = window.setTimeout(() => setVisibleCount((count) => count + 24), 120);
    return () => window.clearTimeout(timer);
  }, [visibleCount, visibleAssets.length]);

  const toggleUrl = useCallback((url: string) => {
    if (!canAdd) return;
    setNotice("");
    setSelected((current) => {
      if (current.includes(url)) return current.filter((entry) => entry !== url);
      if (current.length >= remaining) { setNotice(`You can add ${remaining} more ${remaining === 1 ? "photo" : "photos"} to this ${mode === "video" ? "video" : "image"}.`); return current; }
      return [...current, url];
    });
  }, [canAdd, mode, remaining]);

  const addSelected = useCallback(() => {
    if (!selected.length) return;
    onPickUrls(selected);
    setSelected([]);
    onClose();
  }, [onClose, onPickUrls, selected]);

  const addSelectedActor = useCallback(async () => {
    if (!selectedActor || actorBusy) return;
    if (!canAdd) { setNotice("Remove a reference photo before adding another."); return; }
    setActorError(""); setActorBusy(true);
    try {
      await onPickActor(selectedActor, selectedActorSrc || undefined);
      onClose();
    } catch (error) {
      setActorError((error as Error).message || "Could not add this presenter");
    } finally {
      setActorBusy(false);
    }
  }, [actorBusy, canAdd, onClose, onPickActor, selectedActor, selectedActorSrc]);

  const visibleActors = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return actors;
    return actors.filter((actor) => `${actor.name} ${actor.scene ?? ""} ${actor.ageRange}`.toLowerCase().includes(query));
  }, [actors, search]);

  if (!open) return null;

  return <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className={styles.dialog} role="dialog" aria-modal="true" aria-label="Add reference media">
      <header className={styles.head}>
        <div>
          <h2>Add media</h2>
          <p>{remaining > 0
            ? `${remaining} more ${remaining === 1 ? "reference photo" : "reference photos"} can be added to this ${mode === "video" ? "video" : "image"}.`
            : "The reference limit is reached. Remove a photo to add another."}</p>
        </div>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close media picker"><X size={20} /></button>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="Media source">
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`${styles.tab} ${tab === id ? styles.tabActive : ""}`} onClick={() => setTab(id)}>
          <Icon size={15} aria-hidden="true" /><span>{label}</span>
        </button>)}
      </div>

      {(tab === "library" || tab === "presenters") && <label className={styles.search}><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tab === "library" ? "Search your uploads or tags" : "Search presenters"} aria-label={tab === "library" ? "Search your uploads or tags" : "Search presenters"} /></label>}

      {tab === "library" && libraryTags.length > 0 && (
        <div className={styles.tagFilters} role="group" aria-label="Filter uploads by tag" translate="no">
          <button type="button" className={`${styles.tagFilter} ${activeTag === "" ? styles.tagFilterActive : ""}`} aria-pressed={activeTag === ""} onClick={() => setActiveTag("")}>All</button>
          {libraryTags.map((tag) => (
            <button key={tag} type="button" className={`${styles.tagFilter} ${activeTag === tag ? styles.tagFilterActive : ""}`} aria-pressed={activeTag === tag} onClick={() => setActiveTag(activeTag === tag ? "" : tag)}>{tag}</button>
          ))}
        </div>
      )}

      <div className={styles.body} ref={bodyRef}>
        {notice && <p className={styles.note} role="status">{notice}</p>}

        {tab === "library" && <>
          {!customerId && <p className={styles.note}>Log in to save uploads and reuse them here.</p>}
          {loadError && <p className={styles.error} role="alert">{loadError}</p>}
          {loading && <div className={styles.grid} aria-hidden="true">{Array.from({ length: 8 }).map((_, index) => <span key={index} className={styles.skeleton} />)}</div>}
          {!loading && customerId && visibleAssets.length === 0 && <p className={styles.note}>{activeTag || debouncedSearch ? "No uploads match this filter." : "No uploads yet. Switch to Upload to add a photo."}</p>}
          {!loading && visibleAssets.length > 0 && <div className={styles.grid} translate="no">
            {visibleAssets.slice(0, visibleCount).map((asset) => {
              const selectedNow = selected.includes(asset.previewUrl);
              return <button key={asset.id} type="button" className={`${styles.tile} ${selectedNow ? styles.tileSelected : ""}`} translate="no" disabled={!canAdd && !selectedNow} onClick={() => toggleUrl(asset.previewUrl)} aria-label={`${selectedNow ? "Remove" : "Select"} ${asset.label || "upload"}`} aria-pressed={selectedNow} title={(asset.tags ?? []).length ? (asset.tags ?? []).join(" · ") : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset.previewUrl} alt="" loading="lazy" decoding="async" />
                <span className={styles.tileLabel}>{asset.label || "Upload"}</span>
                {(asset.tags ?? []).length > 0 && <span className={styles.tileTags}>{(asset.tags ?? []).slice(0, 2).map((tag) => `#${tag}`).join(" ")}</span>}
                {selectedNow && <span className={styles.tileCheck}><Check size={13} /></span>}
              </button>;
            })}
          </div>}
          {!loading && visibleCount < visibleAssets.length && <button type="button" className={styles.sentinel} onClick={() => setVisibleCount((count) => count + 24)}>Show more ({visibleAssets.length - visibleCount})</button>}
          {!loading && assets.length > visibleAssets.length && <p className={styles.note}>{assets.length - visibleAssets.length} presenter or unreadable image{assets.length - visibleAssets.length === 1 ? "" : "s"} hidden.</p>}
          {!loading && nextCursor && <div ref={sentinelRef} className={styles.sentinel} aria-live="polite">
            {loadingMore ? <><Loader2 size={14} className={styles.spin} aria-hidden="true" /><span>Loading more…</span></> : <span>Scroll for more</span>}
          </div>}
        </>}

        {tab === "presenters" && <>
          {actorError && <p className={styles.error} role="alert">{actorError}</p>}
          <p className={styles.note}>Pick one presenter, then use it as a reference photo. You can change the selection before adding.</p>
          {visibleActors.length === 0 && <p className={styles.note}>No presenters match this search.</p>}
          <div className={styles.grid} translate="no">
            {visibleActors.map((actor) => {
              const selectedNow = selectedActorId === actor.actorId;
              return <button key={actor.actorId} type="button" className={`${styles.tile} ${selectedNow ? styles.tileSelected : ""}`} translate="no" disabled={busy} aria-pressed={selectedNow} aria-label={`${selectedNow ? "Selected" : "Select"} ${actor.name}`} onClick={() => setSelectedActorId(selectedNow ? "" : actor.actorId)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={portraitFallbacks[actor.actorId] ?? actor.portraitFallbackUrl ?? actor.imageUrl} alt="" loading="lazy" decoding="async" onError={() => {
                  if (actor.portraitFallbackUrl && (portraitFallbacks[actor.actorId] ?? actor.portraitFallbackUrl) !== actor.portraitFallbackUrl) {
                    setPortraitFallbacks((current) => ({ ...current, [actor.actorId]: actor.portraitFallbackUrl! }));
                  }
                }} />
                <span className={styles.tileLabel}>{actor.name}</span>
                <span className={styles.tileTags}>{[actor.gender === "female" ? "Women" : "Men", actor.ageRange].filter(Boolean).join(" · ")}</span>
                {selectedNow && <span className={styles.tileCheck}><Check size={13} /></span>}
              </button>;
            })}
          </div>
        </>}

        {tab === "url" && <>
          <p className={styles.note}>Paste a product page link. We read the page, keep the product photo, and draft the product details into your prompt.</p>
          {siteId && <ProductUrlImport
            siteId={siteId}
            customerId={customerId}
            csrfToken={csrfToken}
            loginHref={loginHref ?? "/login"}
            onImported={(asset, title, brief) => { onProductImported(asset, title, brief); onClose(); }}
          />}
        </>}

        {tab === "upload" && <>
          <p className={styles.note}>Choose a photo from this device, or drop it here. JPG, PNG or WebP up to 32 MB.</p>
          <div className={styles.dropZone} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
            event.preventDefault();
            if (!canAdd) return;
            const files = Array.from(event.dataTransfer.files).filter((file) => file.type.startsWith("image/")).slice(0, remaining);
            if (files.length) { onUploadFiles(files); onClose(); }
          }}>
            <Upload size={26} strokeWidth={1.6} aria-hidden="true" />
            <span>{remaining > 0 ? `Drop up to ${remaining} ${remaining === 1 ? "photo" : "photos"} here` : "Remove a reference photo before adding more"}</span>
            <button type="button" className={styles.browse} disabled={!canAdd} onClick={() => fileInputRef.current?.click()}>Choose files</button>
            <input ref={fileInputRef} className={styles.hiddenInput} type="file" accept="image/*" multiple aria-label="Upload reference photos" disabled={!canAdd} onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (!files.length || !canAdd) return;
              onUploadFiles(files.slice(0, remaining));
              onClose();
            }} />
          </div>
        </>}
      </div>

      <footer className={styles.foot}>
        <span className={styles.count}>{tab === "library" && selected.length
          ? `${selected.length} selected · ${Math.max(0, remaining - selected.length)} more can be added`
          : tab === "presenters" && selectedActor
            ? `Selected: ${selectedActor.name}`
            : `${remaining} remaining`}</span>
        <div className={styles.footActions}>
          <button type="button" className={styles.done} onClick={onClose}>{tab === "library" && selected.length ? "Cancel" : "Done"}</button>
          {tab === "library" && <button type="button" className={`${styles.done} ${styles.donePrimary}`} onClick={addSelected} disabled={!selected.length}>
            {selected.length ? `Add ${selected.length}` : "Add"}
          </button>}
          {tab === "presenters" && <button type="button" className={`${styles.done} ${styles.donePrimary}`} onClick={() => void addSelectedActor()} disabled={!selectedActor || !canAdd || actorBusy}>
            {actorBusy ? "Adding…" : "Use presenter"}
          </button>}
        </div>
      </footer>
    </section>
  </div>;
}
