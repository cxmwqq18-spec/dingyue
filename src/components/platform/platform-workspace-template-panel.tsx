"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { platformJsonHeaders } from "@/lib/client-csrf";
import { PlatformListPager, usePlatformListPagination } from "@/components/platform/platform-list-pagination";

type WorkspaceTemplateRow = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  prompt: string;
  aspect: string;
  duration: number | null;
  coverPath: string;
  tags: string[];
  status: "draft" | "published";
  sortOrder: number;
};

type FormState = Omit<WorkspaceTemplateRow, "id">;

const CANONICAL_SLUGS = ["general_product", "hook_ad", "ugc_review", "product_demo", "voiceover_explainer", "cinematic_launch"] as const;

const EMPTY: FormState = {
  slug: "general_product",
  title: "",
  summary: "",
  prompt: "",
  aspect: "9:16",
  duration: 15,
  coverPath: "",
  tags: [],
  status: "published",
  sortOrder: 100
};

function errorLabel(code: string): string {
  if (code === "workspace_template_required_fields") return "标题、摘要、封面路径与提示词为必填。";
  if (code === "workspace_template_cover_path_invalid") return "封面路径需为站内真实图片（/assets/sites/site_aidreamcapes/ 下的 jpg、png 或 webp），不能使用占位 SVG。";
  if (code === "workspace_template_aspect_invalid") return "比例仅支持 9:16、1:1 或 16:9。";
  if (code === "workspace_template_duration_invalid") return "时长需为 1–60 秒的整数。";
  if (code === "workspace_template_slug_invalid") return "模板 ID 只能包含小写字母、数字与连字符。";
  return code || "保存失败";
}

export function PlatformWorkspaceTemplatePanel() {
  const [templates, setTemplates] = useState<WorkspaceTemplateRow[]>([]);
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pager = usePlatformListPagination(templates);

  async function load() {
    try {
      const response = await fetch("/api/platform/workspace-video-templates", { credentials: "same-origin" });
      const payload = (await response.json().catch(() => ({}))) as { templates?: WorkspaceTemplateRow[] };
      if (response.ok && Array.isArray(payload.templates)) setTemplates(payload.templates);
    } catch {
      setMessage("无法读取工作台视频模板。");
    }
  }

  useEffect(() => { void load(); }, []);

  async function save() {
    if (!form || busy) return;
    if (!form.title.trim() || !form.summary.trim() || !form.prompt.trim() || !form.coverPath.trim()) {
      setMessage("标题、摘要、封面路径与提示词为必填。");
      return;
    }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/platform/workspace-video-templates", {
        method: "PUT",
        credentials: "same-origin",
        headers: platformJsonHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(form)
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(errorLabel(payload.error || ""));
      setForm(null);
      await load();
      setMessage("已保存并更新工作台模板。");
    } catch (error) {
      setMessage(`保存失败：${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: WorkspaceTemplateRow) {
    if (!window.confirm(`删除模板「${row.title}」？`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/platform/workspace-video-templates", {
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

  async function toggleStatus(row: WorkspaceTemplateRow) {
    setBusy(true);
    try {
      const response = await fetch("/api/platform/workspace-video-templates", {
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

  const slugOptions = form && !CANONICAL_SLUGS.includes(form.slug as (typeof CANONICAL_SLUGS)[number])
    ? [form.slug, ...CANONICAL_SLUGS]
    : [...CANONICAL_SLUGS];

  return (
    <section className="rounded-xl border border-[#e5eaf1] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf1f6] px-4 py-3">
        <div>
          <h3 className="text-[14px] font-semibold text-[#1d2939]">工作台视频模板（Video templates）</h3>
          <p className="mt-0.5 text-[11px] leading-5 text-[#667085]">控制工作台 Templates 弹层里的模板与封面；封面请使用站内真实图片路径，保存后立即生效。</p>
        </div>
        <button className="admin_btn inline-flex h-[32px] items-center gap-1 px-3 text-[12px]" onClick={() => { setForm({ ...EMPTY }); setMessage(""); }} type="button"><Plus className="h-3.5 w-3.5" />新增模板</button>
      </div>
      {message ? <p aria-live="polite" className="px-4 py-2 text-[12px] text-[#475467]">{message}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-[12px]">
          <thead className="bg-[#f8fafc] text-[11px] text-[#667085]">
            <tr><th className="px-3 py-2">封面</th><th className="px-3 py-2">模板 / 摘要</th><th className="px-3 py-2">规格</th><th className="px-3 py-2">标签</th><th className="px-3 py-2">状态</th><th className="px-3 py-2">排序</th><th className="px-3 py-2">操作</th></tr>
          </thead>
          <tbody>
            {pager.pageItems.map((row) => (
              <tr className="border-t border-[#edf1f6] text-[#344054]" key={row.slug}>
                <td className="px-3 py-2"><img alt="" className="h-10 w-16 rounded object-cover" src={row.coverPath} /></td>
                <td className="px-3 py-2"><div className="font-semibold text-[#1d2939]">{row.title}</div><div className="max-w-[280px] truncate text-[11px] text-[#98a2b3]">{row.slug} · {row.summary}</div></td>
                <td className="px-3 py-2 font-mono text-[11px]">{row.aspect || "—"} · {row.duration ? `${row.duration}s` : "—"}</td>
                <td className="px-3 py-2">{row.tags.join(", ") || "—"}</td>
                <td className="px-3 py-2"><button className={row.status === "published" ? "rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700" : "rounded-full bg-[#f2f4f7] px-2 py-0.5 text-[11px] text-[#667085]"} disabled={busy} onClick={() => void toggleStatus(row)} type="button">{row.status === "published" ? "已发布" : "草稿"}</button></td>
                <td className="px-3 py-2 font-mono text-[11px]">{row.sortOrder}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-1.5">
                    <button aria-label={`编辑 ${row.title}`} className="admin_btn inline-flex h-[28px] w-[28px] items-center justify-center p-0" onClick={() => { setForm({ slug: row.slug, title: row.title, summary: row.summary, prompt: row.prompt, aspect: row.aspect, duration: row.duration, coverPath: row.coverPath, tags: row.tags, status: row.status, sortOrder: row.sortOrder }); setMessage(""); }} type="button"><Pencil className="h-3.5 w-3.5" /></button>
                    <button aria-label={`删除 ${row.title}`} className="admin_btn inline-flex h-[28px] w-[28px] items-center justify-center p-0 text-[#b42318]" disabled={busy} onClick={() => void remove(row)} type="button"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {templates.length === 0 ? <tr><td className="px-3 py-8 text-center text-[12px] text-[#98a2b3]" colSpan={7}>还没有工作台视频模板。</td></tr> : null}
          </tbody>
        </table>
      </div>
      {templates.length ? <div className="px-4 pb-3"><PlatformListPager onPageChange={pager.setPage} onPageSizeChange={pager.setPageSize} page={pager.page} pageCount={pager.pageCount} pageSize={pager.pageSize} total={pager.total} unit="个模板" /></div> : null}
      {form ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setForm(null); }}>
        <div className="max-h-[86vh] w-full max-w-[720px] overflow-auto rounded-xl bg-white p-5 shadow-2xl">
          <div className="mb-3 flex items-center justify-between"><h4 className="text-[15px] font-semibold text-[#1d2939]">编辑视频模板</h4><button className="admin_btn h-8 px-3 text-[12px]" onClick={() => setForm(null)} type="button">关闭</button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-[12px] text-[#475467]">模板 ID<select className="erp-input" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })}>{slugOptions.map((slug) => <option key={slug} value={slug}>{slug}</option>)}</select></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">标题<input className="erp-input" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467] sm:col-span-2">摘要<input className="erp-input" value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467] sm:col-span-2">真实封面路径（jpg / png / webp）<input className="erp-input font-mono text-[11px]" placeholder="/assets/sites/site_aidreamcapes/..." value={form.coverPath} onChange={(event) => setForm({ ...form, coverPath: event.target.value })} /></label>
            {form.coverPath ? <div className="sm:col-span-2"><img alt="封面预览" className="h-28 w-auto max-w-full rounded-lg border border-[#e5eaf1] object-cover" src={form.coverPath} /></div> : null}
            <label className="grid gap-1 text-[12px] text-[#475467]">比例<select className="erp-input" value={form.aspect} onChange={(event) => setForm({ ...form, aspect: event.target.value })}><option value="9:16">9:16</option><option value="1:1">1:1</option><option value="16:9">16:9</option><option value="">不设置</option></select></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">时长（秒）<input className="erp-input" type="number" min={1} max={60} value={form.duration ?? ""} onChange={(event) => setForm({ ...form, duration: event.target.value ? Number(event.target.value) : null })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">标签（逗号分隔）<input className="erp-input" value={form.tags.join(", ")} onChange={(event) => setForm({ ...form, tags: event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean) })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">排序<input className="erp-input" type="number" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) || 100 })} /></label>
            <label className="grid gap-1 text-[12px] text-[#475467]">状态<select className="erp-input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value === "draft" ? "draft" : "published" })}><option value="published">已发布</option><option value="draft">草稿</option></select></label>
            <label className="grid gap-1 text-[12px] text-[#475467] sm:col-span-2">提示词模板<textarea className="erp-input min-h-[110px]" value={form.prompt} onChange={(event) => setForm({ ...form, prompt: event.target.value })} /></label>
          </div>
          <div className="mt-4 flex justify-end gap-2"><button className="admin_btn h-9 px-3 text-[12px]" onClick={() => setForm(null)} type="button">取消</button><button className="admin_btn h-9 px-4 text-[12px]" disabled={busy} onClick={() => void save()} type="button">{busy ? "保存中…" : "保存"}</button></div>
        </div>
      </div> : null}
    </section>
  );
}
