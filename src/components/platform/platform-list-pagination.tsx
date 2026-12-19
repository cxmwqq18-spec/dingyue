"use client";

import { useEffect, useMemo, useState } from "react";

export const PLATFORM_DEFAULT_PAGE_SIZE = 10;
export const PLATFORM_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

/**
 * 平台控制台统一列表分页：默认 10 条/页，可切换每页 10/20/50/100 条。
 * 调用方传入 resetKey（搜索/筛选/视图等），变化时自动回到第 1 页。
 */
export function usePlatformListPagination<T>(items: T[], resetKey?: string | number | boolean | null) {
  const [pageState, setPageState] = useState(1);
  const [pageSizeState, setPageSizeState] = useState<number>(PLATFORM_DEFAULT_PAGE_SIZE);
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / Math.max(pageSizeState, 1)));
  const page = Math.min(Math.max(1, pageState), pageCount);
  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSizeState, page * pageSizeState),
    [items, page, pageSizeState]
  );

  useEffect(() => {
    setPageState(1);
  }, [resetKey]);

  function setPageSize(nextPageSize: number) {
    setPageSizeState(nextPageSize > 0 ? nextPageSize : PLATFORM_DEFAULT_PAGE_SIZE);
    setPageState(1);
  }

  return {
    page,
    setPage: setPageState,
    pageSize: pageSizeState,
    setPageSize,
    total,
    pageCount,
    pageItems
  };
}

export function PlatformListPager({
  total,
  page,
  pageCount,
  pageSize,
  onPageChange,
  onPageSizeChange,
  unit = "条",
  compact = false
}: {
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  unit?: string;
  compact?: boolean;
}) {
  if (!total) return null;
  const safePageCount = Math.max(1, pageCount);
  const safePage = Math.min(Math.max(1, page), safePageCount);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(total, safePage * pageSize);

  return (
    <div className={`${compact ? "mt-2" : "mt-3"} flex flex-col gap-2 rounded-[8px] border border-[#e5eaf1] bg-[#f8fafc] px-3 py-2 text-[11px] text-[#667085] sm:flex-row sm:items-center sm:justify-between`} data-platform-pager="true">
      <div className="flex flex-wrap items-center gap-2">
        <span className="whitespace-nowrap">{`共 ${total} ${unit} · 第 ${start}-${end} 条`}</span>
        <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
          每页
          <select
            aria-label="每页条数"
            className="h-[28px] rounded-[6px] border border-[#d5dbe5] bg-white px-2 text-[12px] text-[#18212f]"
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            value={pageSize}
          >
            {PLATFORM_PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          条
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          aria-label="首页"
          className="admin_btn inline-flex h-[28px] items-center px-2.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={safePage <= 1}
          onClick={() => onPageChange(1)}
          type="button"
        >首页</button>
        <button
          aria-label="上一页"
          className="admin_btn inline-flex h-[28px] items-center px-2.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          type="button"
        >上一页</button>
        <span aria-live="polite" className="min-w-[84px] text-center font-mono text-[11px] text-[#475467]">{`第 ${safePage} / ${safePageCount} 页`}</span>
        <button
          aria-label="下一页"
          className="admin_btn inline-flex h-[28px] items-center px-2.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={safePage >= safePageCount}
          onClick={() => onPageChange(safePage + 1)}
          type="button"
        >下一页</button>
        <button
          aria-label="末页"
          className="admin_btn inline-flex h-[28px] items-center px-2.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={safePage >= safePageCount}
          onClick={() => onPageChange(safePageCount)}
          type="button"
        >末页</button>
      </div>
    </div>
  );
}
