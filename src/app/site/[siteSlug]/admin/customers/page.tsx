import { AdminShell } from "@/components/admin/admin-shell";
import { CustomersPageClient } from "@/components/admin/customers-page-client";
import {
  getSiteAdminData,
  siteAdminAccount,
  siteAdminModuleLinks,
  siteAdminNav,
  siteAdminStats,
  siteAdminWorkspace
} from "../_lib/site-admin-context";

export default async function CustomersPage({ params }: { params: Promise<{ siteSlug: string }> }) {
  const { siteSlug } = await params;
  const data = await getSiteAdminData(siteSlug, { include: [], summary: false, take: 0 });

  return (
    <AdminShell
      activeModuleCode="customers"
      account={siteAdminAccount(data.site, data.current)}
      action={{ label: "查看客户前台", href: `/site/${data.site.slug}/app` }}
      breadcrumbs={[
        { label: "店铺管理", href: `/site/${data.site.slug}/admin` },
        { label: "顾客管理" }
      ]}
      brand={data.site.branding.logoText}
      eyebrow="顾客体系"
      moduleLinks={siteAdminModuleLinks}
      nav={siteAdminNav(data.site, data)}
      siteSlug={data.site.slug}
      stats={siteAdminStats(data)}
      subtitle="每个站点独立客户体系，同邮箱跨站不共享；这里管理客户状态、余额、私有相册和素材交付。"
      title="顾客管理"
      titleBadge={String(data.customerCount)}
      workspace={siteAdminWorkspace(data, "顾客工作区")}
    >
      <CustomersPageClient
        initialAlbumCount={data.albumCount}
        initialAvailableCredits={data.availableCredits}
        initialCustomerCount={data.customerCount}
        initialGeneratedAssetCount={data.generatedAssetCount}
        initialReadyAlbums={data.readyAlbums}
        initialReservedCredits={data.reservedCredits}
        initialSignupCreditGrant={data.site.signupCreditGrant}
        siteId={data.site.id}
      />
    </AdminShell>
  );
}
