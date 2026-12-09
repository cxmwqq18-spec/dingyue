"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Film, ImageIcon, Loader2, Music, Upload, X } from "lucide-react";
import type { ThemeRuntimeAsset } from "@/lib/types";
import { loadCustomerAssetPage } from "@/components/app/customer-assets-client-cache";
import { isSystemOrUnreadableAsset, presenterPortraitNames } from "./asset-filters";
import styles from "./media-picker.module.css";

type PickerTab = "library" | "video" | "audio" | "upload";

const PAGE_SIZE = 40;

const tabsFor = (mode: "video" | "image"): { id: PickerTab; label: string; icon: typeof Upload }[] => mode === "video"
  ? [
    { id: "library", label: "My library", icon: ImageIcon },
    { id: "video", label: "Videos", icon: Film },
    { id: "audio", label: "Audio", icon: Music },
    { id: "upload", label: "Upload", icon: Upload }
  ]
  : [
    { id: "library", label: "My library", icon: ImageIcon },
    { id: "upload", label: "Upload", icon: Upload }
  ];

/**
 * One entry point for every reference source in the composer: the customer's
 * own uploads, local photos, and — in AI Video mode — reference videos and
 * audio. Presenters and product-URL import are first-class entries on Home,
 * so they are not tabs here.
 *
 * The library is queried page by page (40 per page) with server-side search
 * and tag filtering, so a large upload history never blocks the dialog.
 */
export function MediaPicker({ open, mode, remaining, siteId, customerId, csrfToken, loginHref, onClose, onUploadFiles, onPickUrls, onPickLabels, videoUrls = [], audioUrls = [], videoMax = 0, audioMax = 0, onVideoUpload, onAudioUpload, onVideoRemove, onAudioRemove, busy = false }: {
  open: boolean;
  mode: "video" | "image";
  remaining: number;
  siteId?: string;
  customerId?: string;
  csrfToken?: string;
  loginHref?: string;
  onClose: () => void;
  onUploadFiles: (files: File[]) => void;
  /** Adds the selected library assets in one step, then closes. */
  onPickUrls: (urls: string[]) => void;
  /** Asset labels keyed by preview URL, so the composer can show real names. */
  onPickLabels?: (labels: Record<string, string>) => void;
  /** Reference videos/audio already attached to the draft (AI Video only). */
  videoUrls?: string[];
  audioUrls?: string[];
  videoMax?: number;
  audioMax?: number;
  onVideoUpload?: (file: File) => void;
  onAudioUpload?: (file: File) => void;
  onVideoRemove?: (index: number) => void;
  onAudioRemove?: (index: number) => void;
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
  const [activeTag, setActiveTag] = useState("");
  const [search, setSearch] = useState("");
  // Render a small first batch so the dialog paints immediately, then grow.
  const [visibleCount, setVisibleCount] = useState(12);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [notice, setNotice] = useState("");
  const dialogRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const requestSerial = useRef(0);

  const canAdd = remaining > 0 && !busy;
  const portraitNames = useMemo(() => presenterPortraitNames([]), []);
  const visibleAssets = useMemo(() => assets.filter((asset) => !isSystemOrUnreadableAsset(asset, portraitNames)), [assets, portraitNames]);

  // Reset the dialog each time it opens.
  useEffect(() => {
    if (!open) return;
    setSelected([]); setNotice("");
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
    if (onPickLabels) {
      const picked = new Map(assets.map((asset) => [asset.previewUrl, asset.label]));
      onPickLabels(Object.fromEntries(selected.flatMap((url) => {
        const label = picked.get(url);
        return label ? [[url, label] as const] : [];
      })));
    }
    onPickUrls(selected);
    setSelected([]);
    onClose();
  }, [assets, onClose, onPickLabels, onPickUrls, selected]);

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
        {tabsFor(mode).map(({ id, label, icon: Icon }) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`${styles.tab} ${tab === id ? styles.tabActive : ""}`} onClick={() => setTab(id)}>
          <Icon size={15} aria-hidden="true" /><span>{label}</span>
        </button>)}
      </div>

      {tab === "library" && <label className={styles.search}><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your uploads or tags" aria-label="Search your uploads or tags" /></label>}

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

        {tab === "video" && <>
          <p className={styles.note}>Add up to {videoMax || 0} reference video{videoMax === 1 ? "" : "s"} (MP4, MOV or WebM). They guide motion, not the final cut.</p>
          <div className={styles.dropZone} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
            event.preventDefault();
            const file = Array.from(event.dataTransfer.files).find((item) => item.type.startsWith("video/"));
            if (file) onVideoUpload?.(file);
          }}>
            <Film size={26} strokeWidth={1.6} aria-hidden="true" />
            <span>{videoUrls.length >= (videoMax || 0) ? "Remove a reference video before adding more" : "Drop a video here"}</span>
            <button type="button" className={styles.browse} disabled={videoUrls.length >= (videoMax || 0)} onClick={() => videoInputRef.current?.click()}>Choose video</button>
            <input ref={videoInputRef} className={styles.hiddenInput} type="file" accept="video/mp4,video/quicktime,video/webm" aria-label="Upload a reference video" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onVideoUpload?.(file);
            }} />
          </div>
          {videoUrls.length > 0 && <ul className={styles.fileList}>
            {videoUrls.map((url, index) => <li key={`${url}-${index}`}>
              <span>Video {index + 1}</span>
              <button type="button" onClick={() => onVideoRemove?.(index)} aria-label={`Remove video ${index + 1}`}><X size={14} /></button>
            </li>)}
          </ul>}
        </>}

        {tab === "audio" && <>
          <p className={styles.note}>Add up to {audioMax || 0} reference audio file{audioMax === 1 ? "" : "s"} for the soundtrack or a voice reference.</p>
          <div className={styles.dropZone} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
            event.preventDefault();
            const file = Array.from(event.dataTransfer.files).find((item) => item.type.startsWith("audio/"));
            if (file) onAudioUpload?.(file);
          }}>
            <Music size={26} strokeWidth={1.6} aria-hidden="true" />
            <span>{audioUrls.length >= (audioMax || 0) ? "Remove an audio file before adding more" : "Drop an audio file here"}</span>
            <button type="button" className={styles.browse} disabled={audioUrls.length >= (audioMax || 0)} onClick={() => audioInputRef.current?.click()}>Choose audio</button>
            <input ref={audioInputRef} className={styles.hiddenInput} type="file" accept="audio/*" aria-label="Upload an audio reference" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onAudioUpload?.(file);
            }} />
          </div>
          {audioUrls.length > 0 && <ul className={styles.fileList}>
            {audioUrls.map((url, index) => <li key={`${url}-${index}`}>
              <span>Audio {index + 1}</span>
              <button type="button" onClick={() => onAudioRemove?.(index)} aria-label={`Remove audio ${index + 1}`}><X size={14} /></button>
            </li>)}
          </ul>}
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
          : tab === "video"
            ? `${videoUrls.length} / ${videoMax || 0} reference videos`
            : tab === "audio"
              ? `${audioUrls.length} / ${audioMax || 0} audio files`
              : `${remaining} remaining`}</span>
        <div className={styles.footActions}>
          <button type="button" className={styles.done} onClick={onClose}>{tab === "library" && selected.length ? "Cancel" : "Done"}</button>
          {tab === "library" && <button type="button" className={`${styles.done} ${styles.donePrimary}`} onClick={addSelected} disabled={!selected.length}>
            {selected.length ? `Add ${selected.length}` : "Add"}
          </button>}
        </div>
      </footer>
    </section>
  </div>;
}
