import Link from "next/link";
import { AdminShell } from "@/components/admin/admin-shell";
import { OrdersPageClient } from "@/components/admin/orders-page-client";
import { ErpInfoList } from "@/components/admin/erp-primitives";
import { OpsCard } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { stripeSecretKeyMode } from "@/lib/stripe-price-read-adapter";
import {
  getSiteAdminData,
  modulePath,
  siteAdminAccount,
  siteAdminModuleLinks,
  siteAdminNav,
  siteAdminStats,
  siteAdminWorkspace
} from "../_lib/site-admin-context";

type OrdersTab = "overview" | "orders" | "subscriptions" | "ledger" | "events";

function normalizeOrdersTab(value?: string): OrdersTab {
  if (value === "orders" || value === "subscriptions" || value === "ledger" || value === "events") return value;
  return "overview";
}

function stripeModeLabel(mode: "test" | "live" | "unconfigured"): string {
  if (mode === "live") return "Live 正式模式";
  if (mode === "test") return "Test 测试模式";
  return "未配置";
}

export default async function OrdersPage({
  params,
  searchParams
}: {
  params: Promise<{ siteSlug: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const { siteSlug } = await params;
  const data = await getSiteAdminData(siteSlug, { include: [], summary: false, take: 0 });
  const siteId = data.site.id;
  const isAivideosSite = siteId === "site_aidreamcapes";
  const [verifiedPriceCount, activePriceCount, activeSubscriptionPriceCount, checkoutStartedOrders] = await Promise.all([
    prisma.price.count({
      where: {
        siteId,
        status: "active",
        stripePriceId: { startsWith: "price_" },
        providerVerifiedAt: { not: null },
        providerFingerprint: { not: null }
      }
    }).catch(() => 0),
    prisma.price.count({ where: { siteId, status: "active" } }).catch(() => 0),
    prisma.price.count({
      where: {
        siteId,
        status: "active",
        interval: { not: "one_time" },
        providerVerifiedAt: { not: null },
        providerFingerprint: { not: null }
      }
    }).catch(() => 0),
    prisma.order.count({ where: { siteId, status: "checkout_started" } }).catch(() => 0)
  ]);
  const subscriptionEnabled = !isAivideosSite || activeSubscriptionPriceCount > 0;
  const requestedTab = normalizeOrdersTab((await searchParams)?.tab);
  const activeTab: OrdersTab = !subscriptionEnabled && requestedTab === "subscriptions" ? "overview" : requestedTab;
  const pricingHref = modulePath(data.site, "/pricing");
  const stripeMode = stripeSecretKeyMode();
  const pageTitle = subscriptionEnabled ? "订单与订阅" : "订单与支付";
  const tabItems: Array<{ key: OrdersTab; label: string; badge: string; hint: string }> = [
    {
      key: "overview",
      label: "总览指标",
      badge: `${data.orderCount} 单`,
      hint: isAivideosSite ? "先看收入、订单、打开收银台未付款、额度和支付事件是否闭环，再进入具体列表排查。" : "先看收入、订单、订阅、额度和支付事件是否闭环，再进入具体列表排查。"
    },
    {
      key: "orders",
      label: "订单记录",
      badge: String(data.orderCount),
      hint: isAivideosSite ? "查看 Checkout 订单、一次性积分包、支付状态和打开收银台但未付款的记录。" : "订单记录表示一次 Checkout 或额度包购买请求，重点看金额、额度、状态和来源。"
    },
    ...(subscriptionEnabled ? [{
      key: "subscriptions" as const,
      label: "订阅记录",
      badge: String(data.subscriptionCount),
      hint: "订阅记录表示顾客持续生效的套餐权益，不等同于一次支付事件。"
    }] : []),
    {
      key: "ledger",
      label: "额度账本",
      badge: String(data.ledgerCount),
      hint: isAivideosSite ? "额度账本是不可覆盖的积分流水，用来追踪购买入账、生成预扣、扣减、释放和人工调整。" : "额度账本是不可以随意覆盖的积分流水，用来追踪购买入账、生成预扣、扣减、释放和人工调整。"
    },
    {
      key: "events",
      label: "支付事件",
      badge: String(data.paymentEventCount),
      hint: "支付事件是支付确认的幂等记录，用来核对支付、退款和订阅变更是否已经被系统处理。"
    }
  ];

  return (
    <AdminShell
      activeModuleCode="orders"
      account={siteAdminAccount(data.site, data.current)}
      action={{ label: "查看前台定价", href: pricingHref }}
      breadcrumbs={[
        { label: "店铺管理", href: modulePath(data.site, "/admin") },
        { label: pageTitle }
      ]}
      brand={data.site.branding.logoText}
      eyebrow={pageTitle}
      moduleLinks={siteAdminModuleLinks}
      nav={siteAdminNav(data.site, data)}
      siteSlug={data.site.slug}
      stats={siteAdminStats(data)}
      subtitle={!isAivideosSite
        ? "订单、订阅、支付确认入账和额度记录按站点隔离查看。Checkout 跳回不提前发放额度，只以支付确认/记录为准。"
        : subscriptionEnabled
          ? "订单、订阅、支付确认入账和额度记录按站点隔离查看。Checkout 跳回不提前发放额度，只以支付确认/记录为准。"
          : "当前为一次性购买模式（无自动续费）：在这里查看订单、支付确认入账和额度流水。Checkout 跳回不提前发放额度，只以支付确认/记录为准。"}
      title={pageTitle}
      titleBadge={String(data.orderCount)}
      workspace={siteAdminWorkspace(data, isAivideosSite ? "订单与支付工作台" : "订单工作台")}
      rightRailMode="stacked"
      rightRail={isAivideosSite ? (
        <>
          <OpsCard className="p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">支付结算</p>
            <h2 className="mt-2 text-lg font-semibold">支付闭环</h2>
            <div className="mt-4">
              <ErpInfoList
                items={[
                  { label: "Stripe Connect", value: data.site.connect.chargesEnabled ? "已就绪" : "待设置", tone: data.site.connect.chargesEnabled ? "good" : "warn" },
                  { label: "Stripe 模式", value: stripeModeLabel(stripeMode), tone: stripeMode === "live" ? "good" : "warn" },
                  { label: "已验证价格", value: `${verifiedPriceCount}/${activePriceCount}`, tone: activePriceCount > 0 && verifiedPriceCount === activePriceCount ? "good" : "warn" },
                  { label: "支付事件", value: String(data.paymentEventCount), tone: data.paymentEventCount ? "good" : "warn" },
                  { label: "账本记录", value: String(data.ledgerCount), tone: data.ledgerCount ? "good" : "warn" },
                  { label: "预扣额度", value: String(data.reservedCredits), tone: data.reservedCredits === 0 ? "good" : "warn" }
                ]}
              />
            </div>
          </OpsCard>

          <OpsCard className="p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">价格与收款</p>
            <h2 className="mt-2 text-lg font-semibold">检查商品与价格</h2>
            <p className="mt-3 text-sm leading-6 text-zinc-600">
              {stripeMode === "test"
                ? "当前 Stripe 为 Test 测试模式，只能使用测试卡，不会真实扣款。正式收款前需要切换 Live 密钥并重新验证价格。"
                : stripeMode === "live"
                  ? "当前 Stripe 为 Live 正式模式。若仍有未验证价格，请在商品套餐页完成 Stripe 校验。"
                  : "当前服务未配置 Stripe 密钥，结账付款不可用。"}
            </p>
            <div className="mt-3 rounded-[10px] border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs leading-5 text-zinc-600">
              {subscriptionEnabled
                ? "当前存在可用的订阅周期价格。"
                : "当前商品均为一次性购买，无自动续费，也没有启用的订阅计价项。"}
            </div>
            <Link className="mt-5 inline-flex w-full justify-center rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700" href={`${modulePath(data.site, "/admin/products")}#pricing-center`}>
              去商品套餐检查价格
            </Link>
          </OpsCard>
        </>
      ) : (
        <>
          <OpsCard className="p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">支付结算</p>
            <h2 className="mt-2 text-lg font-semibold">支付闭环</h2>
            <div className="mt-4">
              <ErpInfoList
                items={[
                  { label: "Stripe Connect", value: data.site.connect.chargesEnabled ? "已就绪" : "待设置", tone: data.site.connect.chargesEnabled ? "good" : "warn" },
                  { label: "支付事件", value: String(data.paymentEventCount), tone: data.paymentEventCount ? "good" : "warn" },
                  { label: "账本记录", value: String(data.ledgerCount), tone: data.ledgerCount ? "good" : "warn" },
                  { label: "预扣额度", value: String(data.reservedCredits), tone: data.reservedCredits === 0 ? "good" : "warn" }
                ]}
              />
            </div>
          </OpsCard>

          <OpsCard className="p-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">订阅入口</p>
            <h2 className="mt-2 text-lg font-semibold">订阅管理入口</h2>
            <p className="mt-3 text-sm leading-6 text-zinc-600">真实上线时这里应接 Stripe Customer Portal，并继续把 portal 返回后的状态交给 webhook 幂等更新。</p>
            <Link className="mt-5 inline-flex w-full justify-center rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700" href={modulePath(data.site, "/admin/settings")}>
              检查收款设置
            </Link>
          </OpsCard>
        </>
      )}
    >
      <div className="grid gap-5">
        <OrdersPageClient
          activeTab={activeTab}
          currency={data.site.currency}
          initialCounts={{
            activeSubscriptions: data.activeSubscriptions,
            availableCredits: data.availableCredits,
            checkoutStartedOrders,
            ledgerCount: data.ledgerCount,
            orderCount: data.orderCount,
            paidOrders: data.paidOrders,
            paymentEventCount: data.paymentEventCount,
            reservedCredits: data.reservedCredits,
            revenue: data.revenue,
            subscriptionCount: data.subscriptionCount
          }}
          pricingHref={pricingHref}
          siteId={data.site.id}
          subscriptionEnabled={subscriptionEnabled}
          tabItems={tabItems}
        />
      </div>
    </AdminShell>
  );
}
