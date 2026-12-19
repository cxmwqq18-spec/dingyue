"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { platformJsonHeaders } from "@/lib/client-csrf";
import { PlatformListPager, usePlatformListPagination } from "@/components/platform/platform-list-pagination";

type CuratedRow = {
  id: string;
  slug: string;
  title: string;
  creator: string;
  coverPath: string;
  videoPath: string;
  durationSeconds: number | null;
  aspect: string;
  tags: string[];
  promptTemplate: string;
  referenceFrames: string[];
  status: "draft" | "published";
  sortOrder: number;
};

type FormState = Omit<CuratedRow, "id" | "slug"> & { slug: string };

const EMPTY: FormState = {
  slug: "",
  title: "",
  creator: "",
  coverPath: "/assets/sites/site_aidreamcapes/guides/video-real-ch04.jpg",
  videoPath: "",
  durationSeconds: 15,
  aspect: "9:16",
  tags: [],
  promptTemplate: "",
  referenceFrames: [],
  status: "published",
  sortOrder: 100
};

export function PlatformCuratedVideoPanel() {
  const [videos, setVideos] = useState<CuratedRow[]>([]);
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pager = usePlatformListPagination(videos);

  async function load() {
    try {
      const response = await fetch("/api/platform/curated-videos", { credentials: "same-origin" });
      const payload = (await response.json().catch(() => ({}))) as { videos?: CuratedRow[] };
      if (response.ok && Array.isArray(payload.videos)) setVideos(payload.videos);
    } catch {
      setMessage("无法读取精选案例。");
    }
  }

  useEffect(() => { void load(); }, []);

  async function save() {
    if (!form || busy) return;
    if (!form.title.trim() || !form.promptTemplate.trim() || !form.coverPath.trim()) {
      setMessage("标题、封面路径与提示词模板为必填。");
      return;
    }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/platform/curated-videos", {
        method: "PUT",
        credentials: "same-origin",
        headers: platformJsonHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(form)
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "保存失败");
      setForm(null);
      await load();
      setMessage("已保存。");
    } catch (error) {
      setMessage(`保存失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: CuratedRow) {
    if (!window.confirm(`删除案例「${row.title}」？`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/platform/curated-videos", {
        method: "DELETE",
        credentials: "same-origin",
        headers: platformJsonHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ slug: row.slug })
      });
      if (!response.ok) throw new Error("删除失败");
      await load();
      setMessage("已删除。");
    } catch (error) {
      setMessage(`删除失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(row: CuratedRow) {
    setBusy(true);
    try {
      const response = await fetch("/api/platform/curated-videos", {
        method: "PUT",
        credentials: "same-origin",
        headers: platformJsonHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ...row, status: row.status === "published" ? "draft" : "published" })
      });
      if (response.ok) await load();
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!form) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) setForm(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [form, busy]);

  return (
    <section className="rounded-xl border border-[#e5eaf1] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf1f6] px-4 py-3">
        <div>
          <h3 className="text-[14px] font-semibold text-[#1d2939]">精选案例（Home Featured videos）</h3>
          <p className="mt-0.5 text-[11px] leading-5 text-[#667085]">客户在 Home 看到这些案例，点「Use this video」只会预填提示词与一张参考帧。</p>
        </div>
        <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px]" onClick={() => { setForm({ ...EMPTY }); setMessage(""); }} type="button"><Plus className="h-3.5 w-3.5" />新增案例</button>
      </div>
      {message ? <p aria-live="polite" className="px-4 py-2 text-[12px] text-[#475467]">{message}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-[12px]">
          <thead className="bg-[#f8fafc] text-[11px] text-[#667085]">
            <tr><th className="px-3 py-2">封面</th><th className="px-3 py-2">标题 / 作者</th><th className="px-3 py-2">标签</th><th className="px-3 py-2">状态</th><th className="px-3 py-2">排序</th><th className="px-3 py-2">操作</th></tr>
          </thead>
          <tbody>
            {pager.pageItems.map((row) => (
              <tr className="border-t border-[#edf1f6] text-[#344054]" key={row.slug}>
                <td className="px-3 py-2"><img alt="" className="h-12 w-9 rounded object-cover" src={row.coverPath} /></td>
                <td className="px-3 py-2"><div className="font-semibold text-[#1d2939]">{row.title}</div><div className="text-[11px] text-[#98a2b3]">{row.creator} · {row.slug}</div></td>
                <td className="px-3 py-2">{row.tags.join(", ") || "—"}</td>
                <td className="px-3 py-2"><button className={row.status === "published" ? "rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700" : "rounded-full bg-[#f2f4f7] px-2 py-0.5 text-[11px] text-[#667085]"} disabled={busy} onClick={() => void toggleStatus(row)} type="button">{row.status === "published" ? "已发布" : "草稿"}</button></td>
                <td className="px-3 py-2 font-mono text-[11px]">{row.sortOrder}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-1.5">
                    <button aria-label={`编辑 ${row.title}`} className="admin_btn inline-flex h-[28px] w-[28px] items-center justify-center p-0" onClick={() => { setForm({ ...row, videoPath: row.videoPath ?? "" }); setMessage(""); }} type="button"><Pencil className="h-3.5 w-3.5" /></button>
                    <button aria-label={`删除 ${row.title}`} className="admin_btn inline-flex h-[28px] w-[28px] items-center justify-center p-0 text-[#b42318]" disabled={busy} onClick={() => void remove(row)} type="button"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {videos.length === 0 ? <tr><td className="px-3 py-8 text-center text-[12px] text-[#98a2b3]" colSpan={6}>还没有精选案例。</td></tr> : null}
          </tbody>
        </table>
      </div>
      {videos.length ? <div className="px-4 pb-3"><PlatformListPager onPageChange={pager.setPage} onPageSizeChange={pager.setPageSize} page={pager.page} pageCount={pager.pageCount} pageSize={pager.pageSize} total={pager.total} unit="个案例" /></div> : null}

      {form ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setForm(null); }}>
        <div className="max-h-[86vh] w-full max-w-[720px] overflow-auto rounded-xl bg-white p-5 shadow-2xl">
          <div className="mb-3 flex items-center justify-between"><h4 className="text-[15px] font-semibold text-[#1d2939]">{form.slug ? "编辑案例" : "新增案例"}</h4><button className="admin_btn h-8 px-3 text-[12px]" onClick={() => setForm(null)} type="button">关闭</button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-[12px] text-[#475467]">标题<input className="erp-input" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">作者<input className="erp-input" value={form.creator} onChange={(event) => setForm({ ...form, creator: event.target.value })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467] sm:col-span-2">封面路径<input className="erp-input font-mono text-[11px]" value={form.coverPath} onChange={(event) => setForm({ ...form, coverPath: event.target.value })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467] sm:col-span-2">预览视频（可选）<input className="erp-input font-mono text-[11px]" value={form.videoPath} onChange={(event) => setForm({ ...form, videoPath: event.target.value })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">时长（秒）<input className="erp-input" type="number" min={1} value={form.durationSeconds ?? 15} onChange={(event) => setForm({ ...form, durationSeconds: Number(event.target.value) || null })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">比例<input className="erp-input" value={form.aspect} onChange={(event) => setForm({ ...form, aspect: event.target.value })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">标签（逗号分隔）<input className="erp-input" value={form.tags.join(", ")} onChange={(event) => setForm({ ...form, tags: event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean) })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">排序<input className="erp-input" type="number" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) || 100 })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">状态<select className="erp-input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value === "draft" ? "draft" : "published" })}><option value="published">已发布</option><option value="draft">草稿</option></select></label>
            <label className="grid gap-1 text-[12px] text-[#475467] sm:col-span-2">提示词模板<textarea className="erp-input min-h-[110px]" value={form.promptTemplate} onChange={(event) => setForm({ ...form, promptTemplate: event.target.value })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467] sm:col-span-2">参考帧（逗号分隔，复刻时最多取模型上限）<textarea className="erp-input min-h-[64px] font-mono text-[11px]" value={form.referenceFrames.join(", ")} onChange={(event) => setForm({ ...form, referenceFrames: event.target.value.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 6) })} /></label>
          </div>
          <div className="mt-4 flex justify-end gap-2"><button className="admin_btn h-9 px-3 text-[12px]" onClick={() => setForm(null)} type="button">取消</button><button className="admin_btn h-9 px-4 text-[12px]" disabled={busy} onClick={() => void save()} type="button">{busy ? "保存中…" : "保存"}</button></div>
        </div>
      </div> : null}
    </section>
  );
}
