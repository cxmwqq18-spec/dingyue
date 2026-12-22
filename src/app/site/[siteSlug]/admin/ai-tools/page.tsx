import { AdminShell } from "@/components/admin/admin-shell";
import { AiToolsPageClient } from "@/components/admin/ai-tools-page-client";
import {
  getSiteAdminData,
  modulePath,
  siteAdminAccount,
  siteAdminModuleLinks,
  siteAdminNav,
  siteAdminStats,
  siteAdminWorkspace
} from "../_lib/site-admin-context";

export default async function AiToolsPage({ params }: { params: Promise<{ siteSlug: string }> }) {
  const { siteSlug } = await params;
  const data = await getSiteAdminData(siteSlug, { include: [], summary: false, take: 0 });

  return (
    <AdminShell
      activeModuleCode="ai"
      account={siteAdminAccount(data.site, data.current)}
      action={{ label: "打开 AI 创作页", href: `/site/${data.site.slug}/app/create/home` }}
      breadcrumbs={[
        { label: "店铺管理", href: modulePath(data.site, "/admin") },
        { label: "AI 生成与任务" }
      ]}
      brand={data.site.branding.logoText}
      eyebrow="AI 工厂运营"
      moduleLinks={siteAdminModuleLinks}
      nav={siteAdminNav(data.site, data)}
      siteSlug={data.site.slug}
      stats={siteAdminStats(data)}
      subtitle="维护当前工作台使用的 SiteAiApp 启用状态、Credit 扣费和 worker routeKey，并查看生成任务队列与失败重跑。"
      title="AI 生成与任务"
      titleBadge={`${data.activeAiApps}/${data.appCount}`}
      workspace={siteAdminWorkspace(data, "AI 工作台")}
    >
      <AiToolsPageClient
        initialActiveAiApps={data.activeAiApps}
        initialAppCount={data.appCount}
        initialFailedJobs={data.failedJobs}
        initialOpenJobs={data.openJobs}
        initialReservedCredits={data.reservedCredits}
        siteId={data.site.id}
        siteSlug={data.site.slug}
      />
    </AdminShell>
  );
}
