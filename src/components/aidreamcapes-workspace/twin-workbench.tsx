"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Download, ImagePlus, Loader2, RefreshCw, Upload, X } from "lucide-react";
import { csrfHeader } from "@/lib/client-csrf";
import { activeTwinConsent, compressTwinImage, ownedTwinAssets, preferredTwinPortraits, twinError, twinImageBody, twinImageError, twinImageStatus, type TwinActor, type TwinAsset, type TwinConsent, type TwinImageAsset, type TwinImageJob, type TwinImageQuote, type TwinImageResult } from "./twin-client";
import { WorkspaceSelect } from "./workspace-select";
import styles from "./twin-workbench.module.css";

export type TwinWorkbenchProps = { siteId: string; customerId?: string; csrfToken?: string; loginHref: string; onUseActor?: (actorId: string) => void };

export function TwinWorkbench(props: TwinWorkbenchProps) {
  return <TwinWorkspace key={`${props.siteId}:${props.customerId ?? "guest"}`} {...props} />;
}

type TwinDraft = { name?: string; portrait?: string; scene?: string; audio?: string; gender?: string; ageRange?: string };
type TwinBootstrap = { actors: TwinActor[]; assets: TwinAsset[]; consents: TwinConsent[]; image: TwinImageResult };
function twinDraftStorageKey(siteId: string, customerId?: string): string {
  return `aivideosugc:twin-draft:${siteId}:${customerId ?? "guest"}`;
}
function readTwinDraft(key: string): TwinDraft {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(key) || "null");
    return parsed && typeof parsed === "object" ? parsed as TwinDraft : {};
  } catch { return {}; }
}

function TwinWorkspace({ siteId, customerId, csrfToken, loginHref, onUseActor }: TwinWorkbenchProps) {
  const [actors, setActors] = useState<TwinActor[]>([]);
  const [assets, setAssets] = useState<TwinAsset[]>([]);
  const [consents, setConsents] = useState<TwinConsent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  // Restore staged choices after a browser-translate forced refresh or a manual
  // reload so the customer does not have to re-upload the portrait / scene.
  const draftKey = twinDraftStorageKey(siteId, customerId);
  const [initialDraft] = useState<TwinDraft>(() => readTwinDraft(draftKey));
  const [name, setName] = useState(() => typeof initialDraft.name === "string" ? initialDraft.name : "");
  const [portrait, setPortrait] = useState(() => typeof initialDraft.portrait === "string" ? initialDraft.portrait : "");
  const [scene, setScene] = useState(() => typeof initialDraft.scene === "string" ? initialDraft.scene : "");
  const [audio, setAudio] = useState(() => typeof initialDraft.audio === "string" ? initialDraft.audio : "");
  const [uploadingPortrait, setUploadingPortrait] = useState<string | null>(null);
  const [uploadingScene, setUploadingScene] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [gender, setGender] = useState(() => typeof initialDraft.gender === "string" ? initialDraft.gender : "female");
  const [ageRange, setAgeRange] = useState(() => typeof initialDraft.ageRange === "string" ? initialDraft.ageRange : "25-34");
  const [brokenPortraits, setBrokenPortraits] = useState<ReadonlySet<string>>(new Set());
  const [imageQuote, setImageQuote] = useState<TwinImageQuote | null>(null);
  const [imageQuoteError, setImageQuoteError] = useState("");
  const [imageJob, setImageJob] = useState<TwinImageJob | null>(null);
  const [imageAsset, setImageAsset] = useState<TwinImageAsset | null>(null);
  const [imageMessage, setImageMessage] = useState("");
  const [registeredActorId, setRegisteredActorId] = useState("");
  const lock = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(true);
  const registered = useRef("");
  const restoredResult = useRef(false);
  const base = `/api/sites/${encodeURIComponent(siteId)}/aivideosugc`;
  const assetPath = `/api/sites/${encodeURIComponent(siteId)}/customers/${encodeURIComponent(customerId ?? "")}/assets`;
  const allowed = siteId === "site_aidreamcapes" && Boolean(customerId);

  const request = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const mutation = Boolean(init.method && init.method !== "GET");
    if (!allowed) throw new Error("Log in to manage your personal profiles.");
    const headers = new Headers(init.headers);
    if (mutation) {
      const token = csrfToken || csrfHeader(`customer_csrf_${siteId}`)["x-csrf-token"];
      if (!token) throw new Error(twinError("csrf_missing"));
      headers.set("x-csrf-token", token);
      if (!(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
    }
    const response = await fetch(path, { ...init, headers, credentials: "same-origin", cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(twinError(String(result.error ?? "request_failed"), response.status));
    return result as T;
  }, [allowed, csrfToken, siteId]);

  const refresh = useCallback(async (silent = false) => {
    if (!allowed) return;
    const current = ++generation.current;
    if (!silent) { setLoading(true); setMessage(""); }
    try {
      const data = await request<TwinBootstrap>(`${base}/twin/bootstrap`);
      if (!mounted.current || current !== generation.current) return;
      setActors(data.actors.filter(actor => actor.actorId.startsWith("custom-")));
      // Keep any upload that finished while this bootstrap request was in flight.
      setAssets(previous => {
        const incoming = new Set(data.assets.map(asset => asset.id));
        return [...previous.filter(asset => !incoming.has(asset.id)), ...data.assets];
      });
      setBrokenPortraits(new Set());
      setConsents(data.consents.filter(consent => consent.workflow === "voice_twin"));
      if (!restoredResult.current) {
        restoredResult.current = true;
        const latest = data.image.jobs[0];
        if (latest) {
          setImageJob(latest);
          setImageAsset(data.image.assets.find(asset => asset.jobId === latest.id) ?? null);
        }
        setHistoryLoaded(true);
      }
      setLoaded(true);
    } catch (error) {
      if (mounted.current && current === generation.current) {
        setMessage((error as Error).message);
        setLoaded(false);
        setHistoryLoaded(true);
      }
    } finally { if (mounted.current && current === generation.current) setLoading(false); }
  }, [allowed, base, request]);

  useEffect(() => { const epochs = generation; mounted.current = true; void refresh(); return () => { mounted.current = false; epochs.current++; }; }, [refresh]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(draftKey, JSON.stringify({ name, portrait, scene, audio, gender, ageRange } satisfies TwinDraft));
    } catch { /* storage blocked */ }
  }, [ageRange, audio, draftKey, gender, name, portrait, scene]);

  async function mutate(action: () => Promise<void>) {
    if (lock.current || !allowed) return;
    lock.current = true; generation.current++; setBusy(true); setLoading(false); setMessage(""); setNotice("");
    try { await action(); }
    catch (error) { if (mounted.current) setMessage((error as Error).message); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  }

  async function uploadPortrait(file?: File) {
    if (!file || !allowed || uploadingPortrait) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 32 * 1024 * 1024) {
      setMessage("Choose a JPG, PNG or WebP portrait under 32 MB.");
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setMessage(""); setNotice("");
    setUploadingPortrait(previewUrl);
    try {
      const upload = await compressTwinImage(file);
      const body = new FormData(); body.append("file", upload); body.append("label", file.name.replace(/\.[^.]+$/, "")); body.append("role", "input"); body.append("subjectRole", "twin_portrait");
      const { asset } = await request<{ asset: TwinAsset }>(assetPath, { method: "POST", body });
      if (!mounted.current) return;
      setAssets(previous => [asset, ...previous.filter(item => item.id !== asset.id)]); setPortrait(asset.id);
    } catch (error) {
      if (mounted.current) setMessage((error as Error).message);
    } finally {
      URL.revokeObjectURL(previewUrl);
      if (mounted.current) setUploadingPortrait(null);
    }
  }

  async function uploadScene(file?: File) {
    if (!file || !allowed || uploadingScene) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 32 * 1024 * 1024) {
      setMessage("Choose a JPG, PNG or WebP scene photo under 32 MB.");
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setMessage(""); setNotice("");
    setUploadingScene(previewUrl);
    try {
      const upload = await compressTwinImage(file);
      const body = new FormData(); body.append("file", upload); body.append("label", file.name.replace(/\.[^.]+$/, "")); body.append("role", "input"); body.append("subjectRole", "twin_scene");
      const { asset } = await request<{ asset: TwinAsset }>(assetPath, { method: "POST", body });
      if (!mounted.current) return;
      setAssets(previous => [asset, ...previous.filter(item => item.id !== asset.id)]); setScene(asset.id);
    } catch (error) {
      if (mounted.current) setMessage((error as Error).message);
    } finally {
      URL.revokeObjectURL(previewUrl);
      if (mounted.current) setUploadingScene(null);
    }
  }

  async function uploadAudio(file?: File) {
    if (!file || !allowed || uploadingAudio) return;
    if (!file.type.startsWith("audio/") || file.size > 20 * 1024 * 1024) {
      setMessage("Choose an audio recording under 20 MB and 5 minutes.");
      return;
    }
    setMessage(""); setNotice("");
    setUploadingAudio(true);
    try {
      const body = new FormData(); body.append("file", file); body.append("workflow", "voice_twin");
      const { asset } = await request<{ asset: TwinAsset }>(`${base}/clones/assets`, { method: "POST", body });
      if (!mounted.current) return;
      setAssets(previous => [asset, ...previous.filter(item => item.id !== asset.id)]); setAudio(asset.id);
    } catch (error) {
      if (mounted.current) setMessage((error as Error).message);
    } finally {
      if (mounted.current) setUploadingAudio(false);
    }
  }

  async function deletePresenter(actor: TwinActor) {
    if (!window.confirm(`Delete “${actor.name}” and revoke its active voice permissions? Original uploads and request audit history will be kept.`)) return;
    await mutate(async () => {
      for (const consent of consents.filter(item => item.actorId === actor.actorId && activeTwinConsent(item))) {
        const { consent: next } = await request<{ consent: TwinConsent }>(`${base}/clones/consents/${encodeURIComponent(consent.id)}`, { method: "PATCH", headers: { "If-Match": String(consent.revision) }, body: JSON.stringify({ action: "revoke" }) });
        setConsents(previous => previous.map(item => item.id === next.id ? next : item));
      }
      await request(`${base}/actors/${encodeURIComponent(actor.actorId)}`, { method: "DELETE" });
      setActors(previous => previous.filter(item => item.actorId !== actor.actorId));
      if (registeredActorId === actor.actorId) setRegisteredActorId("");
      setNotice("Personal presenter deleted and active voice permissions revoked. Your original uploads and request history are kept.");
    });
  }

  const portraits = preferredTwinPortraits(assets).filter(asset => !brokenPortraits.has(asset.id));
  const recordings = ownedTwinAssets(assets, "audio");
  const selectedAudio = recordings.find(asset => asset.id === audio)?.previewUrl;

  // ------------------------------------------------- presenter portrait generation ---
  // Runs on the shared AI Image pipeline (quote -> job -> settle/refund) but is
  // priced by the twin_generator app at 1 credit.
  const selectedPortrait = portraits.find(asset => asset.id === portrait);
  const portraitUrl = selectedPortrait?.previewUrl ?? "";
  const sceneAsset = assets.find(asset => asset.id === scene && asset.subjectRole === "twin_scene");
  const sceneUrl = sceneAsset?.previewUrl ?? "";
  const imagePending = Boolean(imageJob && ["queued", "pending", "running", "processing"].includes(imageJob.status));
  const imageWaiting = Boolean(imageJob && (imagePending || (imageJob.status === "succeeded" && !imageAsset)));
  const imageCredits = imageQuote?.available && imageQuote.credits != null ? `${imageQuote.credits} credit${imageQuote.credits === 1 ? "" : "s"}` : "";
  const imageFailed = Boolean(imageJob && ["failed", "cancelled", "refunded"].includes(imageJob.status));
  const uploading = Boolean(uploadingPortrait || uploadingScene || uploadingAudio);
  const canGenerate = Boolean(loaded && !busy && !uploading && !imagePending && selectedPortrait && imageQuote?.available);
  const generatingPreview = portraitUrl || sceneUrl;
  const generateReason = imagePending ? "" : !loaded ? "Loading your workspace…" : !selectedPortrait ? "Upload a portrait photo to enable generation." : !imageQuote && !imageQuoteError ? "Checking the current price…" : "";

  useEffect(() => {
    if (!allowed || !loaded || !portraitUrl) { setImageQuote(null); setImageQuoteError(""); return; }
    let cancelled = false;
    setImageQuote(null); setImageQuoteError("");
    const timer = window.setTimeout(() => {
      void request<{ quote: TwinImageQuote }>(`${base}/images/quote`, { method: "POST", body: JSON.stringify(twinImageBody(portraitUrl, sceneUrl || undefined)) })
        .then(result => { if (cancelled || !mounted.current) return; setImageQuote(result.quote); setImageQuoteError(result.quote.available ? "" : twinImageError(result.quote.reason)); })
        .catch(error => { if (cancelled || !mounted.current) return; setImageQuote(null); setImageQuoteError((error as Error).message); });
    }, 500);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [allowed, base, loaded, portraitUrl, sceneUrl, request]);

  // This customer's latest twin result is included in the bootstrap payload,
  // so the result panel renders in the same round trip as the editable form.
  async function registerPortrait(jobId: string): Promise<string | null> {
    if (registered.current === jobId) return registeredActorId || null;
    registered.current = jobId;
    try {
      const { actor } = await request<{ actor: TwinActor }>(`${base}/twin/register`, { method: "POST", body: JSON.stringify({
        jobId,
        name: name.trim() || "My presenter",
        gender,
        ageRange,
        language: "en"
      }) });
      if (!mounted.current) return null;
      setRegisteredActorId(actor.actorId);
      setActors(previous => previous.some(item => item.actorId === actor.actorId) ? previous : [...previous, actor]);
      return actor.actorId;
    } catch (error) {
      registered.current = "";
      if (mounted.current) setImageMessage((error as Error).message);
      return null;
    }
  }

  async function generatePortrait() {
    const url = selectedPortrait?.previewUrl;
    await mutate(async () => {
      if (!url) throw new Error("Upload a portrait photo first.");
      setImageJob(null); setImageAsset(null); setImageMessage(""); setRegisteredActorId(""); registered.current = "";
      const body = twinImageBody(url, sceneUrl || undefined);
      const quoted = await request<{ quote: TwinImageQuote }>(`${base}/images/quote`, { method: "POST", body: JSON.stringify(body) });
      setImageQuote(quoted.quote); setImageQuoteError(quoted.quote.available ? "" : twinImageError(quoted.quote.reason));
      if (!quoted.quote.available || !quoted.quote.quoteToken) throw new Error(twinImageError(quoted.quote.reason));
      const started = await request<{ job: TwinImageJob }>(`${base}/images`, { method: "POST", headers: { "Idempotency-Key": `twin-portrait:${crypto.randomUUID()}` }, body: JSON.stringify({ ...body, quoteToken: quoted.quote.quoteToken }) });
      setImageJob(started.job);
      const credits = quoted.quote.credits ?? 1;
      setNotice(`Generating your actor portrait. ${credits} credit${credits === 1 ? "" : "s"} reserved now and refunded automatically if generation fails.`);
    });
  }

  async function applyPresenter() {
    if (registeredActorId) { onUseActor?.(registeredActorId); return; }
    const jobId = imageJob?.id;
    if (!jobId || lock.current) return;
    lock.current = true; generation.current++; setBusy(true); setMessage(""); setNotice("");
    try {
      const actorId = await registerPortrait(jobId);
      if (actorId && mounted.current) onUseActor?.(actorId);
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  }

  async function pollTwinResult() {
    const jobId = imageJob?.id;
    if (!allowed || !jobId || lock.current) return;
    try {
      const result = await request<TwinImageResult>(`${base}/images?app=twin_generator`);
      const job = result.jobs.find(item => item.id === jobId);
      if (!job || !mounted.current) return;
      setImageJob(job);
      const asset = result.assets.find(item => item.jobId === jobId) ?? null;
      if (asset) setImageAsset(asset);
      if (["failed", "cancelled", "refunded"].includes(job.status)) { setImageMessage(twinImageError("twin_generation_failed")); setNotice(""); }
      if (job.status === "succeeded" && asset) { setImageMessage(""); setNotice("Presenter portrait ready. Use it in a video or download the file."); void registerPortrait(job.id); }
    } catch { /* transient polling errors keep the reserved-credit status visible */ }
  }

  const pollTwin = useRef(pollTwinResult);
  useEffect(() => { pollTwin.current = pollTwinResult; });

  useEffect(() => {
    if (!imageWaiting) return;
    const timer = window.setInterval(() => { if (!lock.current && document.visibilityState === "visible") void pollTwin.current(); }, 4000);
    return () => window.clearInterval(timer);
  }, [imageWaiting, imageJob?.id]);

  // A restored or freshly finished result is registered once as a presenter.
  useEffect(() => {
    if (!loaded || !imageJob || imageJob.status !== "succeeded" || !imageAsset) return;
    void registerPortrait(imageJob.id);
    // registerPortrait is guarded by its own per-job ref; re-running it on every
    // render would be a no-op, so only the result identity is tracked here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, imageJob?.id, imageJob?.status, imageAsset?.id]);

  const generateLabel = imagePending ? "Generating…" : imageCredits ? `Generate actor portrait · ${imageCredits}` : "Generate actor portrait";

  return <section className={styles.workbench} aria-label="AI Twin workbench">
    <header className={styles.heading}><div><span className={styles.eyebrow}>YOUR PRIVATE STUDIO</span><h1><span>AI Twin</span></h1><p><span>Keep your portrait and voice reference together in a personal actor profile.</span></p></div><div className={styles.headingActions}><button type="button" className={styles.button} disabled={busy || loading} onClick={() => void refresh()}><RefreshCw size={14} aria-hidden="true" /><span>{loading ? "Refreshing…" : "Refresh"}</span></button><span className={styles.badge}>Private profiles</span></div></header>
    <div className={styles.explanation}><span className={styles.mark} aria-hidden="true">◎</span><div><h2><span>Your likeness. Your permission.</span></h2><p><span>A portrait profile is not a trained digital twin. Voice training and talking-video capabilities must be available before a cloned voice can be used.</span></p></div></div>
    {!allowed ? <div className={styles.guest}><h2><span>Build your personal actor</span></h2><p><span>Choose your own portrait and recording to create a personal actor. Your uploads and actors require an account.</span></p><a className={styles.primary} href={loginHref}><span>Log in to continue</span></a></div> : <>
      {message ? <div role="alert" className={styles.error}><span>{message}</span><a href={loginHref}><span>Log in again</span></a></div> : null}
      {notice ? <p role="status" className={styles.notice}><span>{notice}</span></p> : null}
      {loading && !loaded ? <p role="status" className={styles.help}><Loader2 className={styles.spinner} size={14} aria-hidden="true" style={{ display: "inline", verticalAlign: "middle", marginRight: 6 }} /><span>Loading your saved media… You can start typing now.</span></p> : null}
      <div className={styles.columns}>
        <form className={styles.panel} onSubmit={event => event.preventDefault()}><div className={styles.sectionTitle}><span className={styles.step}>01</span><h2><span>Create a request</span></h2></div>
          <fieldset disabled={busy}>
            <label className={styles.field}><span>Actor name</span><input value={name} maxLength={80} required onChange={event => setName(event.target.value)} placeholder="Your actor name" /></label>
            <div className={styles.mediaField}>
              <div className={styles.mediaHeading}><span>Portrait photo</span><span>{selectedPortrait ? "1 photo" : "0 uploaded"}</span></div>
              <div className={styles.mediaGrid} role="group" aria-label="Choose a portrait from your uploads">
                <label className={styles.mediaUpload} data-disabled={uploadingPortrait ? "true" : undefined}>
                  <input className={styles.mediaInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label={selectedPortrait ? "Replace portrait photo" : "Upload a portrait photo"} disabled={Boolean(uploadingPortrait)} onChange={event => { void uploadPortrait(event.target.files?.[0]); event.target.value = ""; }} />
                  <span className={styles.mediaUploadIcon}><ImagePlus size={20} /></span><strong>{selectedPortrait ? "Replace portrait" : "Upload portrait"}</strong><small>JPG, PNG or WebP</small>
                </label>
                {uploadingPortrait ? <div className={`${styles.mediaAsset} ${styles.mediaAssetSelected} ${styles.sceneAsset} ${styles.uploadingAsset}`} role="status" aria-live="polite">
                  {/* Local object URL preview shown while the portrait uploads. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className={styles.uploadingThumb}><img src={uploadingPortrait} alt="" /><span className={styles.uploadingScrim}><Loader2 className={styles.spinner} size={18} aria-hidden="true" /></span></div>
                  <span>Uploading…</span>
                </div> : selectedPortrait ? <div className={`${styles.mediaAsset} ${styles.mediaAssetSelected} ${styles.sceneAsset}`}>
                  {/* Private, authenticated customer assets cannot use the public image optimizer. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={selectedPortrait.previewUrl} alt="" loading="lazy" onError={() => setBrokenPortraits(previous => new Set(previous).add(selectedPortrait.id))} />
                  <span>{selectedPortrait.label || "Portrait"}</span>
                  <button type="button" className={styles.sceneRemove} aria-label="Remove portrait photo" onClick={() => setPortrait("")}><X size={13} aria-hidden="true" /><span>Remove</span></button>
                </div> : null}
              </div>
            </div>
            <div className={styles.mediaField}>
              <div className={styles.mediaHeading}><span>Scene photo (optional)</span><span>1 photo</span></div>
              <p className={styles.sceneHint}><span>Background or scene for the actor · JPG, PNG or WebP · 1 photo</span></p>
              <div className={styles.mediaGrid} role="group" aria-label="Choose a scene photo">
                <label className={styles.mediaUpload} data-disabled={uploadingScene ? "true" : undefined}>
                  <input className={styles.mediaInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label={sceneAsset ? "Replace scene photo" : "Upload a scene photo"} disabled={Boolean(uploadingScene)} onChange={event => { void uploadScene(event.target.files?.[0]); event.target.value = ""; }} />
                  <span className={styles.mediaUploadIcon}><ImagePlus size={20} /></span><strong>{sceneAsset ? "Replace scene" : "Upload scene"}</strong><small>JPG, PNG or WebP</small>
                </label>
                {uploadingScene ? <div className={`${styles.mediaAsset} ${styles.mediaAssetSelected} ${styles.sceneAsset} ${styles.uploadingAsset}`} role="status" aria-live="polite">
                  {/* Local object URL preview shown while the scene photo uploads. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className={styles.uploadingThumb}><img src={uploadingScene} alt="" /><span className={styles.uploadingScrim}><Loader2 className={styles.spinner} size={18} aria-hidden="true" /></span></div>
                  <span>Uploading…</span>
                </div> : sceneAsset ? <div className={`${styles.mediaAsset} ${styles.mediaAssetSelected} ${styles.sceneAsset}`}>
                  {/* Private, authenticated customer assets cannot use the public image optimizer. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sceneAsset.previewUrl} alt="" loading="lazy" />
                  <span>{sceneAsset.label || "Scene"}</span>
                  <button type="button" className={styles.sceneRemove} aria-label="Remove scene photo" onClick={() => setScene("")}><X size={13} aria-hidden="true" /><span>Remove</span></button>
                </div> : null}
              </div>
            </div>
            <div className={styles.mediaField}>
              <div className={styles.mediaHeading}><span>Voice recording</span><span>{recordings.length} uploaded</span></div>
              <div className={styles.audioGrid} role="group" aria-label="Choose a voice recording from your uploads">
                {recordings.map(asset => <button key={asset.id} type="button" className={`${styles.audioAsset} ${audio === asset.id ? styles.mediaAssetSelected : ""}`} aria-pressed={audio === asset.id} onClick={() => setAudio(asset.id)}>
                  <AudioLines size={20} aria-hidden="true" /><span>{asset.label || "Voice recording"}</span><small>{asset.mimeType.replace(/^audio\//, "").toUpperCase()}</small>
                </button>)}
                {uploadingAudio ? <div className={`${styles.audioAsset} ${styles.mediaAssetSelected} ${styles.uploadingAsset}`} role="status" aria-live="polite">
                  <Loader2 className={styles.spinner} size={20} aria-hidden="true" /><span>Uploading…</span>
                </div> : null}
                <label className={styles.mediaUpload} data-disabled={uploadingAudio ? "true" : undefined}>
                  <input className={styles.mediaInput} type="file" accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/ogg,audio/webm,audio/aac,audio/flac" aria-label="Upload a voice recording" disabled={uploadingAudio} onChange={event => { void uploadAudio(event.target.files?.[0]); event.target.value = ""; }} />
                  <span className={styles.mediaUploadIcon}><Upload size={20} /></span><strong>Upload recording</strong><small>MP3, WAV, M4A or similar</small>
                </label>
              </div>
              <p className={styles.help}><span>Use a clear recording of your own voice, up to 20 MB and 5 minutes. Files are checked on upload. Simulations do not read or train on the audio.</span></p>
            </div>
            <div className={styles.metadata}><label className={styles.field}><span>Voice profile</span><WorkspaceSelect ariaLabel="Voice profile" className={styles.selectControl} value={gender} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} onChange={value => setGender(value)} /></label><label className={styles.field}><span>Adult age range</span><WorkspaceSelect ariaLabel="Adult age range" className={styles.selectControl} value={ageRange} options={["18-24", "25-34", "35-44", "45-54", "55-64", "65-74", "75-90"].map(value => ({ value, label: value }))} onChange={value => setAgeRange(value)} /></label></div>
            {selectedAudio ? <audio controls preload="none" src={selectedAudio} aria-label="Your voice reference" /> : null}
            <div className={styles.generator}>
              <div className={styles.generatorHead}><h3><span>Generate an actor portrait</span></h3>{imageCredits ? <span className={styles.price}>{imageCredits}</span> : null}</div>
              <p className={styles.help}><span>Create a portrait from your selected photo{sceneAsset ? " and scene" : ""} and use it as an AI actor.</span></p>
              <button type="button" className={styles.primary} disabled={!canGenerate} onClick={() => void generatePortrait()}><span>{generateLabel}</span></button>
              <p className={styles.consentNote}><span>By generating you confirm you have permission to use this portrait.</span></p>
              {generateReason ? <p className={styles.help}><span>{generateReason}</span></p> : null}
              {imageQuoteError ? <p role="alert" className={styles.help}><span>{imageQuoteError}</span></p> : null}
            </div>
          </fieldset>
        </form>
        <div className={styles.library}>
          <div className={styles.sectionTitle}><span className={styles.step}>02</span><h2><span>Your result</span></h2>{imageJob ? <span className={styles.count}>{twinImageStatus(imageJob)}</span> : null}</div>
          <div className={styles.result}>
            {!historyLoaded && !imageJob ? <div className={styles.empty} role="status"><Loader2 className={styles.spinner} size={24} aria-hidden="true" /><p><span>Checking your saved portraits…</span></p></div>
              : !imageJob ? <div className={styles.empty}><span className={styles.emptyMark} aria-hidden="true">◎</span><h3><span>No portrait yet</span></h3><p><span>Generate an actor portrait and it will appear here with download and actor options.</span></p></div>
              : imagePending ? <div className={styles.generating} role="status" aria-live="polite">
                {generatingPreview ? <div className={styles.generatingPreview}>
                  {/* Private, authenticated customer assets cannot use the public image optimizer. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={generatingPreview} alt="" aria-hidden="true" />
                  <span className={styles.generatingScrim} aria-hidden="true" />
                  <Loader2 className={styles.spinner} size={30} aria-hidden="true" />
                </div> : <div className={styles.generatingSpinnerOnly}><Loader2 className={styles.spinner} size={30} aria-hidden="true" /></div>}
                <div className={styles.generatingText}>
                  <h3><span>Generating your actor portrait…</span></h3>
                  <p><span>Usually takes 20–60 seconds. You can keep this page open.</span></p>
                  {imageJob?.status === "queued" ? <p className={styles.generatingQueued}><span>Queued. Your credit is reserved.</span></p> : null}
                </div>
              </div>
              : imageAsset ? <>
                {/* Private, authenticated customer assets cannot use the public image optimizer. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={styles.resultImage} src={imageAsset.previewUrl} alt="Your generated presenter portrait" />
                <p className={styles.status}><span>Ready. Saved to your assets.</span></p>
                {imageMessage ? <p role="alert" className={styles.error}><span>{imageMessage}</span></p> : null}
                <div className={styles.actions}>
                  <a className={styles.button} href={imageAsset.downloadUrl || imageAsset.previewUrl} download><Download size={15} aria-hidden="true" /><span>Download</span></a>
                  {imageJob?.status === "succeeded" ? <button type="button" className={styles.primary} disabled={busy || !loaded} onClick={() => void applyPresenter()}><span>Use as actor</span></button> : null}
                </div>
              </> : <>
                {imageJob?.status === "succeeded" ? <p className={styles.status}><span>Finishing your portrait…</span></p> : null}
                {imageFailed ? <p className={styles.status}><span>{twinImageStatus(imageJob)}</span></p> : null}
                {imageMessage ? <p role="alert" className={styles.error}><span>{imageMessage}</span></p> : null}
                {imageFailed ? <div className={styles.actions}><button type="button" className={styles.button} disabled={!canGenerate} onClick={() => void generatePortrait()}><span>Retry</span></button></div> : null}
              </>}
          </div>
          {actors.length ? <section className={styles.profiles} aria-label="My actors"><h2><span>My actors</span><span className={styles.count}>{actors.length}</span></h2><p className={styles.help}><span>Portrait profiles with attached references. These profiles do not confirm identity or a trained voice.</span></p><div className={styles.profileList}>{actors.map(actor => <div key={actor.actorId} className={styles.profileRow}><span>{actor.name}</span><button type="button" className={styles.danger} disabled={busy || !loaded} aria-label={`Delete actor ${actor.name}`} onClick={() => void deletePresenter(actor)}><span>Delete actor</span></button></div>)}</div></section> : null}
        </div>
      </div>
    </>}
  </section>;
}
