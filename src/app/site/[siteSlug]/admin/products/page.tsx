import Link from "next/link";
import { AdminShell } from "@/components/admin/admin-shell";
import { ErpInfoList } from "@/components/admin/erp-primitives";
import { ProductsPageClient } from "@/components/admin/products-page-client";
import { OpsCard, StatusPill } from "@/components/ui";
import {
  getSiteAdminData,
  modulePath,
  siteAdminAccount,
  siteAdminModuleLinks,
  siteAdminNav,
  siteAdminStats,
  siteAdminWorkspace
} from "../_lib/site-admin-context";

export default async function ProductsPage({ params }: { params: Promise<{ siteSlug: string }> }) {
  const { siteSlug } = await params;
  const data = await getSiteAdminData(siteSlug, { include: [], summary: false, take: 0 });

  return (
    <AdminShell
      activeModuleCode="products"
      account={siteAdminAccount(data.site, data.current)}
      action={{ label: "打开定价页", href: modulePath(data.site, "/pricing") }}
      breadcrumbs={[
        { label: "店铺管理", href: modulePath(data.site, "/admin") },
        { label: "商品与套餐" }
      ]}
      brand={data.site.branding.logoText}
      moduleLinks={siteAdminModuleLinks}
      nav={siteAdminNav(data.site, data)}
      siteSlug={data.site.slug}
      stats={siteAdminStats(data)}
      subtitle={data.site.id === "site_aidreamcapes" ? "维护当前收款商品、价格和 Stripe 激活状态；旧 DreamShoot 拍摄包与旧视频主题默认移入历史资产。" : "统一维护付费价格、Credit 包和 AI 拍摄包。页面先打开，商品与拍摄包数据随后加载。"}
      title="商品中心"
      titleBadge={String(data.productCount)}
      workspace={siteAdminWorkspace(data, "product workspace")}
      rightRailMode="stacked"
      rightRail={
        <>
          <OpsCard className="p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">上线检查</p>
            <h2 className="mt-2 text-lg font-semibold">付费上线状态</h2>
            <div className="mt-4 rounded-[12px] border border-zinc-200 bg-white p-4">
              <StatusPill label={data.site.connect.chargesEnabled ? "收款账户可用" : "收款配置待完成"} tone={data.site.connect.chargesEnabled ? "good" : "warn"} />
              <p className="mt-3 text-sm leading-6 text-zinc-600">
                收款账户可用不等于商品可付款；请在下方核对 Stripe 验证状态、当前 Stripe 模式和前台定价对账。
              </p>
            </div>
            <Link className="mt-4 inline-flex w-full justify-center whitespace-nowrap rounded-xl bg-[#2563eb] px-4 py-2.5 text-sm font-medium text-white" href={modulePath(data.site, "/pricing")}>
              打开前台定价页
            </Link>
          </OpsCard>

          <OpsCard className="p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">商品总览</p>
            <h2 className="mt-2 text-lg font-semibold">商品数据概览</h2>
            <div className="mt-4">
              <ErpInfoList
                items={[
                  { label: "商品总数", value: String(data.productCount), tone: data.productCount ? "good" : "warn" },
                  { label: "有效商品", value: String(data.activeProducts), tone: data.activeProducts ? "good" : "warn" },
                  { label: "真实价格", value: String(data.totalPrices), tone: data.totalPrices ? "good" : "warn" }
                ]}
              />
            </div>
          </OpsCard>
        </>
      }
      eyebrow="store commerce"
    >
      <ProductsPageClient
        siteId={data.site.id}
        siteSlug={data.site.slug}
      />
    </AdminShell>
  );
}
