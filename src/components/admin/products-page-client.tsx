"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Film,
  History,
  ImageIcon,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { fetchAdminJson } from "@/components/admin/admin-api-client";
import { CreativePackEditor } from "@/components/admin/creative-pack-editor";
import {
  ErpSection,
  ErpStatGrid,
  ErpToolbar,
  ErpToolbarAction,
  ErpToolbarField,
} from "@/components/admin/erp-primitives";
import { PricingEditor } from "@/components/admin/pricing-editor";
import { VideoThemeEditor } from "@/components/admin/video-theme-editor";
import {
  isCurrentAidreamcapesCheckoutProduct,
  isVerifiedStripePrice,
  type CatalogConsistencySummary,
} from "@/lib/checkout-catalog-consistency";
import type { CreativePack, Product, SiteAiApp } from "@/lib/types";

type StripeMode = "test" | "live" | "unconfigured";

type ProductsPagePayload = {
  currency: string;
  stripeMode?: StripeMode;
  catalogSummary?: CatalogConsistencySummary;
  products: Product[];
  packs?: CreativePack[];
  packCounts?: {
    all: number;
    active: number;
    draft: number;
    paused: number;
  };
  packTotal?: number;
  siteAiApps: SiteAiApp[];
  publishState: { ok: boolean; reason?: string };
  error?: string;
};

type ProductsPageClientProps = {
  siteId: string;
  siteSlug: string;
};

type ProductsTab = "checkout" | "legacy";

function ProductsPageSkeleton() {
  return (
    <div className="grid min-w-0 max-w-full gap-5 overflow-x-clip">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-5"
            key={index}
          >
            <div className="h-3 w-24 animate-pulse rounded bg-[#e8edf5]" />
            <div className="mt-8 h-9 w-20 animate-pulse rounded bg-[#e8edf5]" />
            <div className="mt-4 h-3 w-36 animate-pulse rounded bg-[#eef2f7]" />
          </div>
        ))}
      </div>
      <div className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-5">
        <div className="h-5 w-36 animate-pulse rounded bg-[#e8edf5]" />
        <div className="mt-5 h-24 w-full animate-pulse rounded bg-[#eef2f7]" />
      </div>
    </div>
  );
}

function modulePath(siteSlug: string, path: string) {
  return `/site/${siteSlug}${path}`;
}

function StandardProductsView({
  payload,
  siteId,
  siteSlug,
}: {
  payload: ProductsPagePayload;
  siteId: string;
  siteSlug: string;
}) {
  return (
    <div className="grid gap-5">
      <div className="min-w-0 max-w-full" id="pricing-center">
        <ErpSection title="价格套餐" eyebrow="pricing">
          <PricingEditor products={payload.products} siteId={siteId} />
        </ErpSection>
      </div>
      <div className="min-w-0 max-w-full" id="creative-packs">
        <ErpSection title="拍摄包入口" eyebrow="creative packs">
          <CreativePackEditor
            initialCounts={payload.packCounts}
            initialTotal={payload.packTotal}
            packs={payload.packs ?? []}
            siteAiApps={payload.siteAiApps}
            siteId={siteId}
          />
        </ErpSection>
      </div>
      <div className="min-w-0 max-w-full" id="video-themes">
        <ErpSection title="视频主题" eyebrow="video themes">
          <VideoThemeEditor siteId={siteId} />
        </ErpSection>
      </div>
    </div>
  );
}

function stripeModeLabel(mode: StripeMode | undefined): string {
  if (mode === "live") return "Live";
  if (mode === "test") return "Test";
  return "未配置";
}

export function ProductsPageClient({
  siteId,
  siteSlug,
}: ProductsPageClientProps) {
  const [payload, setPayload] = useState<ProductsPagePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProductsTab>("checkout");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function loadProductsPage() {
      try {
        setError(null);
        const response = await fetchAdminJson<ProductsPagePayload>(
          `/api/sites/${siteId}/admin/products-page`,
          { init: { signal: controller.signal } },
        );
        const result = response.data;
        if (!active) return;
        if (!response.ok) {
          setError(result.error ?? "商品套餐数据加载失败。");
          return;
        }
        setPayload(result);
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        setError(
          error instanceof Error ? error.message : "商品套餐数据加载失败。",
        );
      }
    }
    void loadProductsPage();
    return () => {
      active = false;
      controller.abort();
    };
  }, [siteId]);

  const derived = useMemo(() => {
    const products = payload?.products ?? [];
    const current = products.filter(isCurrentAidreamcapesCheckoutProduct);
    const legacy = products.filter((product) => !isCurrentAidreamcapesCheckoutProduct(product));
    const activeCurrent = current.filter((product) => product.status === "active");
    const activePrices = current.flatMap((product) => product.prices.filter((price) => price.status === "active"));
    const verifiedPrices = activePrices.filter(isVerifiedStripePrice).length;
    const summary = payload?.catalogSummary;
    return {
      current,
      legacy,
      activeCurrent,
      activePrices: summary?.activePrices ?? activePrices.length,
      verifiedPrices: summary?.verifiedPrices ?? verifiedPrices,
      pendingPrices: summary?.pendingPrices ?? Math.max(0, activePrices.length - verifiedPrices),
      issues: summary?.issues ?? [],
      errorCount: (summary?.issues ?? []).filter((issue) => issue.severity === "error").length,
      warningCount: (summary?.issues ?? []).filter((issue) => issue.severity === "warning").length,
      activeLegacy: legacy.filter((product) => product.status === "active").length,
    };
  }, [payload]);

  const packTotal = payload?.packTotal ?? payload?.packs?.length ?? 0;

  if (error) {
    return (
      <div className="rounded-[8px] border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!payload) {
    return <ProductsPageSkeleton />;
  }

  if (siteId !== "site_aidreamcapes") {
    return <StandardProductsView payload={payload} siteId={siteId} siteSlug={siteSlug} />;
  }

  return (
    <div className="grid gap-5">
      <ErpStatGrid
        items={[
          {
            label: "当前可售 SKU",
            value: `${derived.activeCurrent.length}`,
            detail: `${derived.current.length} 个当前结账商品（套餐 + 积分包 + First Video）`,
            icon: ShoppingBag,
            tone: derived.activeCurrent.length ? "good" : "warn",
          },
          {
            label: "Stripe 已验证价格",
            value: `${derived.verifiedPrices}/${derived.activePrices}`,
            detail: derived.pendingPrices ? `${derived.pendingPrices} 个价格待验证` : "当前 active 价格都已验证",
            icon: ShieldCheck,
            tone: derived.pendingPrices ? "warn" : "good",
          },
          {
            label: "Stripe 模式",
            value: stripeModeLabel(payload.stripeMode),
            detail: payload.stripeMode === "live" ? "正式收款模式" : payload.stripeMode === "test" ? "测试模式，客户不会真实扣款" : "尚未配置 STRIPE_SECRET_KEY",
            icon: CreditCard,
            tone: payload.stripeMode === "live" ? "good" : "warn",
          },
          {
            label: "前台定价对账",
            value: derived.issues.length ? `${derived.errorCount} 错 / ${derived.warningCount} 提醒` : "一致",
            detail: derived.issues.length ? "查看下方一致性问题清单" : "前台可见价格均匹配数据库",
            icon: derived.errorCount ? AlertTriangle : CheckCircle2,
            tone: derived.errorCount ? "bad" : derived.warningCount ? "warn" : "good",
          },
          {
            label: "历史商品",
            value: String(derived.legacy.length),
            detail: `${derived.activeLegacy} 个历史 active 商品默认隐藏`,
            icon: History,
            tone: "neutral",
          },
        ]}
        columns={5}
      />

      <div className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-2 shadow-[0_12px_24px_-30px_rgba(15,23,42,0.14)]">
        <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="商品与历史资产">
          {([
            { key: "checkout", label: "收款商品与价格", badge: `${derived.current.length} SKU` },
            { key: "legacy", label: "历史 DreamShoot 资产", badge: `${packTotal} 拍摄包 / 视频主题` },
          ] as Array<{ key: ProductsTab; label: string; badge: string }>).map((item) => {
            const selected = item.key === activeTab;
            return (
              <button
                aria-selected={selected}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-[8px] border px-3 text-[12px] font-medium transition ${
                  selected
                    ? "border-[var(--admin-accent)] bg-[var(--admin-accent)] text-white"
                    : "border-[var(--admin-border-soft)] bg-white text-[var(--admin-muted)] hover:border-[var(--admin-accent-soft)] hover:text-[var(--admin-accent)]"
                }`}
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                role="tab"
                type="button"
              >
                <span>{item.label}</span>
                <span className={`rounded-full border px-1.5 py-0.5 font-mono text-[10px] ${selected ? "border-white/20 bg-white/15 text-white" : "border-[var(--admin-border-soft)] bg-[var(--admin-panel)] text-[#8a94a6]"}`}>
                  {item.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "checkout" ? (
        <>
          <ErpSection
            action={
              derived.issues.length ? (
                <ErpToolbarAction href="#catalog-consistency" label="查看对账问题" />
              ) : null
            }
            description="当前收款结账只依赖这里的 Product / Price。前台 /pricing 的展示文案在内容/页面中维护；下面会检查展示价格是否与数据库、Stripe 状态一致。"
            eyebrow="checkout catalog"
            title="前台定价对账"
          >
            {derived.issues.length ? (
              <div id="catalog-consistency" className="grid gap-2">
                {derived.issues.map((issue, index) => (
                  <div
                    className={`flex items-start gap-2 rounded-[8px] border px-3 py-2 text-[12px] leading-5 ${
                      issue.severity === "error"
                        ? "border-red-200 bg-red-50 text-red-800"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                    key={`${issue.code}:${index}`}
                  >
                    {issue.severity === "error" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />}
                    <span>{issue.message}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>当前前台可见的套餐和积分包均能匹配数据库 active 价格。</span>
              </div>
            )}
            <p className="mt-3 text-[12px] leading-5 text-[#667085]">
              6 个月 / 12 个月套餐当前已在前台定价页和结账页隐藏；后台仍保留相关配置，后续启用需要补齐对应 Price、结账与到账规则。
            </p>
          </ErpSection>

          <div className="min-w-0 max-w-full scroll-mt-24" id="pricing-center">
            <ErpSection
              action={
                <ErpToolbarAction
                  href={modulePath(siteSlug, "/pricing")}
                  label="打开前台定价页"
                  primary
                />
              }
              description="只维护当前收款 SKU 的金额、周期、到账 Credits 与 Stripe Price。点击显示历史商品可以查看旧订阅/镜像商品，但这些商品默认不参与当前结账。"
              eyebrow="pricing"
              title="收款商品与价格"
            >
              <ErpToolbar>
                <div className="flex flex-wrap gap-3">
                  <ErpToolbarField label="当前商品" value={String(derived.current.length)} />
                  <ErpToolbarField label="已验证价格" value={`${derived.verifiedPrices}/${derived.activePrices}`} />
                  <ErpToolbarField label="Stripe 模式" value={stripeModeLabel(payload.stripeMode)} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <ErpToolbarAction
                    href={modulePath(siteSlug, "/admin/design")}
                    label="装修页面内容"
                  />
                </div>
              </ErpToolbar>
              <div className="mt-5">
                <PricingEditor products={payload.products} siteId={siteId} />
              </div>
            </ErpSection>
          </div>
        </>
      ) : (
        <>
          <ErpSection
            description="这里保留旧 DreamShoot 体系的拍摄包入口和图片转视频主题，不再作为 AIVideosUGC 当前收款商品展示。"
            eyebrow="legacy dreamshoot assets"
            title="历史资产说明"
          >
            <div className="rounded-[8px] border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] leading-6 text-amber-900">
              当前主工作台使用 Prompt style、Templates、Inspirations、AI Image presets 和 AI Actors。下面的 {packTotal} 个拍摄包与旧视频主题仅为历史兼容，默认不应修改，也不要和收款 SKU 混用。
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-3">
                <p className="flex items-center gap-2 text-[12px] font-semibold text-[var(--admin-text)]"><ImageIcon className="h-4 w-4" />旧拍摄包</p>
                <p className="mt-1 text-[12px] leading-5 text-[#667085]">状态：active {payload.packCounts?.active ?? 0} / inactive {payload.packCounts?.paused ?? 0} / draft {payload.packCounts?.draft ?? 0}</p>
              </div>
              <div className="rounded-[8px] border border-[var(--admin-border-soft)] bg-white p-3">
                <p className="flex items-center gap-2 text-[12px] font-semibold text-[var(--admin-text)]"><Film className="h-4 w-4" />旧图片转视频主题</p>
                <p className="mt-1 text-[12px] leading-5 text-[#667085]">旧任务仍可能引用，但当前 AIVideosUGC 创作页不向用户展示这些主题入口。</p>
              </div>
            </div>
          </ErpSection>

          <div className="min-w-0 max-w-full scroll-mt-24" id="creative-packs">
            <ErpSection
              description="旧 DreamShoot 拍摄主题入口，保留历史维护，不再作为当前前台主链路。"
              eyebrow="legacy creative packs"
              title="拍摄包入口（历史）"
            >
              <CreativePackEditor
                initialCounts={payload.packCounts}
                initialTotal={payload.packTotal}
                packs={payload.packs ?? []}
                siteAiApps={payload.siteAiApps}
                siteId={siteId}
              />
            </ErpSection>
          </div>

          <div className="min-w-0 max-w-full scroll-mt-24" id="video-themes">
            <ErpSection
              description="旧图片转视频主题配置，保留历史维护；当前工作台的视频生成不使用这里的用户主题选择入口。"
              eyebrow="legacy video themes"
              title="视频主题（历史）"
            >
              <VideoThemeEditor siteId={siteId} />
            </ErpSection>
          </div>
        </>
      )}
    </div>
  );
}
