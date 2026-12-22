import { WorkspaceEntryLink } from "@/components/aidreamcapes-workspace/entry-link";
import "./shell-header.css";
import { CustomerAccountMenu } from "@/components/storefront/customer-account-menu";
import { StorefrontSpeculationRules } from "@/components/storefront/speculation-rules";
import { CreditCard } from "lucide-react";
import { isValidElement, type ReactNode } from "react";
import { aidreamcapesV2ResponsiveImagePropsFor } from "@/lib/aidreamcapes-v2-responsive-images";
import { aidreamcapesV2IntrinsicImageSize } from "@/lib/aidreamcapes-v2-image-dimensions";
import type { AidreamcapesPartnerBadge, AidreamcapesV2Navigation, ThemeNavLink, SectionInstance } from "@/lib/types";
import { AidreamcapesV2MenuBehavior } from "./behavior";
import type { V2Company } from "./company";
import { BRAND_ALT, BRAND_ICON, BRAND_NAME, CompanyDetails, withStartLinks } from "./parts";
import { aidreamcapesV2ThemeCssHref } from "./styles";
import type { V2Resolvers } from "./types";
import { copyLabel } from "./types";
import { homePresentationValue, type HomeExperienceData } from "./home-experience-types";
import { AidreamcapesSocialLinks, type AidreamcapesSocialLink } from "./social-links";
import socialStyles from "./social-links.module.css";
import articleStyles from "./footer-articles.module.css";
import type { AidreamcapesFooterArticle } from "./latest-articles";

const Chevron = () => (
  <svg aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 12 12">
    <path d="M2.5 4.5 6 8l3.5-3.5" />
  </svg>
);

// Friend-link badges are data-driven: maintained in the admin workbench and
// stored on the homepage LivePage under siteNavigation.footer.partnerBadges.

function MenuLink({ link, r }: { link: ThemeNavLink; r: V2Resolvers }) {
  if (link.image || link.description) {
    return (
      <WorkspaceEntryLink className="mi" href={r.href(link.href)}>
        {link.image ? <img {...aidreamcapesV2ResponsiveImagePropsFor(link.image, "120px", r.asset)} alt={link.alt ?? link.label} decoding="async" height={46} loading="lazy" src={r.asset(link.image)} width={46} /> : null}
        <div>
          <b>{link.label}</b>
          {link.description ? <span>{link.description}</span> : null}
        </div>
      </WorkspaceEntryLink>
    );
  }
  return <WorkspaceEntryLink href={r.href(link.href)}>{link.label}</WorkspaceEntryLink>;
}

export type AidreamcapesHeaderCustomer = {
  name: string;
  email: string;
  balance?: { available?: number } | null;
  profile?: { avatarUrl?: string } | null;
};

/**
 * Header workspace CTA + account menu share one fixed workspace entry point.
 * Published homepage `actions.getStarted` is editable content (and may point to
 * `/` or another marketing destination), so only reuse it when it already
 * targets the workspace; otherwise fall back to `/app/create`.
 */
function workspaceHrefFor(navigation: AidreamcapesV2Navigation, r: V2Resolvers): string {
  const configured = navigation.actions?.getStarted?.href?.trim() ?? "";
  const href = /(?:^|\/)app\/create(?:\/|\?|#|$)/.test(configured) ? configured : "/app/create";
  return withStartLinks(r).href(href);
}

export function AidreamcapesV2Header({ navigation, r, headerAccount, headerCustomer, siteId }: { navigation: AidreamcapesV2Navigation; r: V2Resolvers; headerAccount?: { href: string; label: string }; headerCustomer?: AidreamcapesHeaderCustomer; siteId?: string }) {
  const workspaceHref = workspaceHrefFor(navigation, r);
  const workspaceLabel = copyLabel(r, "Workspace");
  return (
    <header className="site">
      <div className="wrap hbar">
        <WorkspaceEntryLink aria-label={copyLabel(r, "AIVideosUGC home")} className="logo" href={r.href("/")}>
          <img alt={BRAND_ALT} className="logo-mark" height={28} src={r.asset(BRAND_ICON)} width={28} />
          {BRAND_NAME}
        </WorkspaceEntryLink>
        <nav aria-label={copyLabel(r, "Main")} className="main" id="adc2-main-nav">
          {navigation.menus.map((menu) => {
            if (!menu.groups.length && menu.href) {
              // A menu without groups is a plain destination; it keeps its
              // place in the bar instead of opening an empty panel.
              return <WorkspaceEntryLink className="nav-btn" href={r.href(menu.href)} key={menu.label}>{menu.label}</WorkspaceEntryLink>;
            }
            const rich = menu.groups.length === 1 && menu.groups[0].items.some((item) => item.description);
            const wideDirectory = !rich && menu.groups.some((group) => group.columns);
            const sceneGroupIndex = wideDirectory
              ? menu.groups.findIndex((group) => group.columns === "2")
              : -1;
            return (
              <div className="nav-item" key={menu.label}>
                <button aria-expanded="false" className="nav-btn" type="button">
                  {menu.label}
                  <Chevron />
                </button>
                <div className={rich && menu.popular?.length ? "panel two" : wideDirectory ? "panel directory-wide" : !rich && menu.groups.length >= 2 ? "panel trio" : "panel"}>
                  {rich ? (
                    <div>
                      <div className="ph">{menu.groups[0].label}</div>
                      <div className="mlist">
                        {menu.groups[0].items.map((item) => <MenuLink key={item.href} link={item} r={r} />)}
                      </div>
                    </div>
                  ) : (
                    menu.groups.map((group, index) => (
                      // A long flat list (the 19-facet By industry group) reads
                      // better in two columns; the group title stays centered
                      // above the grid. Other groups keep the single column.
                      <div className={group.columns ? `pcol tlist cols3${index === sceneGroupIndex ? " scene-directory" : ""}` : group.items.length >= 12 ? "pcol tlist cols2" : "pcol tlist single-column"} key={group.label}>
                        {group.hubHref
                          ? <a className="ph ph-link" href={r.href(group.hubHref)}>{group.label}</a>
                          : <div className="ph">{group.label}</div>}
                        {group.items.map((item) => <MenuLink key={item.href} link={item} r={r} />)}
                      </div>
                    ))
                  )}
                  {rich && menu.popular?.length ? (
                    <div className="pop">
                      <div className="ph">{copyLabel(r, "Popular templates")}</div>
                      <div className="popc">
                        {menu.popular.map((item) => (
                          <WorkspaceEntryLink href={r.href(item.href)} key={item.href}>
                            {item.image ? (
                              <img
                                alt={item.alt ?? item.label}
                                decoding="async"
                                height={aidreamcapesV2IntrinsicImageSize(item.image)?.height}
                                loading="lazy"
                                src={r.asset(item.image)}
                                width={aidreamcapesV2IntrinsicImageSize(item.image)?.width}
                              />
                            ) : null}
                            {item.label}
                          </WorkspaceEntryLink>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {menu.hubLink || menu.footerLink ? (
                    <div className="pfoot">
                      {[menu.hubLink, menu.footerLink].map((link) => (link ? <WorkspaceEntryLink href={r.href(link.href)} key={link.href}>{link.label}</WorkspaceEntryLink> : null))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
          {navigation.links.map((link) => (
            <WorkspaceEntryLink className="nav-btn" href={r.href(link.href)} key={link.href}>{link.label}</WorkspaceEntryLink>
          ))}
        </nav>
        <div className="hright">
          {headerCustomer && siteId ? (
            <>
              {/* Signed-in visitors keep the primary Workspace button beside the
                  avatar menu; both route to the workspace backend. */}
              <WorkspaceEntryLink className="btn btn-primary" href={workspaceHref} data-workspace-cta="header">{workspaceLabel}</WorkspaceEntryLink>
              <CustomerAccountMenu
                accountHref={headerAccount ? headerAccount.href : r.href("/account")}
                creditsHref={`${headerAccount ? headerAccount.href : r.href("/account")}#account-credits`}
                customer={headerCustomer}
                logoutHref={`/api/sites/${siteId}/auth/logout`}
                receiptsHref={`${headerAccount ? headerAccount.href : r.href("/account")}#account-purchases`}
                redirectHref={r.href("/login")}
                showName
                siteId={siteId}
                surface="storefront"
                tone="dark"
                workspaceHref={workspaceHref}
              />
            </>
          ) : (
            <>
              <WorkspaceEntryLink className="login" href={headerAccount ? headerAccount.href : r.href(navigation.actions.login.href)}>{headerAccount ? headerAccount.label : navigation.actions.login.label}</WorkspaceEntryLink>
              <WorkspaceEntryLink className="btn btn-primary" href={workspaceHref} data-workspace-cta="header">{workspaceLabel}</WorkspaceEntryLink>
            </>
          )}
          <button aria-controls="adc2-main-nav" aria-expanded="false" aria-label={copyLabel(r, "Open menu")} className="menu-toggle" id="adc2-menu-toggle" type="button">
            <svg fill="none" height="20" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 20 20" width="20">
              <path d="M3 6h14M3 10h14M3 14h14" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}

export function AidreamcapesV2Footer({ navigation, r, company, articles = [], articlesTitle }: { navigation: AidreamcapesV2Navigation; r: V2Resolvers; company?: V2Company; articles?: AidreamcapesFooterArticle[]; articlesTitle?: string }) {
  const footer = navigation.footer as typeof navigation.footer & { socialLinks?: AidreamcapesSocialLink[]; partnerBadges?: AidreamcapesPartnerBadge[] };
  const partnerBadges = footer.partnerBadges ?? [];
  const footerCompany = company ? homePresentationValue(company, r.copy ?? {}) : undefined;
  return (
    <footer className="site">
      <div className="wrap">
        <div className="fgrid seo">
          <div>
            <WorkspaceEntryLink className="logo" href={r.href("/")}>
              <img alt={BRAND_ALT} className="logo-mark" height={28} loading="lazy" src={r.asset(BRAND_ICON)} width={28} />
              {BRAND_NAME}
            </WorkspaceEntryLink>
            <p style={{ marginTop: 12, maxWidth: 280 }}>{navigation.footer.tagline}</p>
            {footerCompany ? <CompanyDetails className="company-foot" company={footerCompany} labels={r.copy} /> : null}
            {articles.length ? (
              <section aria-labelledby="aidreamcapes-latest-articles-title" className={articleStyles.articles}>
                <h4 id="aidreamcapes-latest-articles-title">{articlesTitle || copyLabel(r, "Latest articles")}</h4>
                <ol className={articleStyles.list}>
                  {articles.map((article) => (
                    <li className={articleStyles.item} key={article.href}>
                      <WorkspaceEntryLink className={articleStyles.link} href={r.href(article.href)} title={article.title}>{article.title}</WorkspaceEntryLink>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
          </div>
          {navigation.footer.groups.map((group) => (
            <div key={group.label}>
              <h4>{group.label}</h4>
              <ul>
                {group.items.map((item) => (
                  <li key={item.href}><WorkspaceEntryLink href={r.href(item.href)}>{item.label}</WorkspaceEntryLink></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className={`fbottom ${socialStyles.bottom}`}>
          <span>{navigation.footer.copyright}</span>
          <div className={socialStyles.footerTools}>
            <AidreamcapesSocialLinks compact links={footer.socialLinks} />
            <span aria-label="Card payments" className={socialStyles.paymentCard} role="img"><CreditCard aria-hidden="true" size={25} strokeWidth={1.6} /></span>
          </div>
          <span>
            {navigation.footer.legal.map((item, index) => (
              <span key={item.href}>
                {index > 0 ? " · " : null}
                <WorkspaceEntryLink href={r.href(item.href)}>{item.label}</WorkspaceEntryLink>
              </span>
            ))}
          </span>
        </div>
        {partnerBadges.length ? (
          <div className="flinks">
            {partnerBadges.map((badge) => (
              <a aria-label={badge.label} data-partner-badge={badge.key} href={badge.href} key={badge.key} rel="noopener" target="_blank" title={badge.label}>
                <img alt={badge.label} decoding="async" height={badge.imageHeight ?? 40} loading="lazy" src={badge.imageUrl} />
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </footer>
  );
}

/** Full page chrome for Aidreamcapes.com v2: scoped styles, header, main content, footer. */
// `legacyPublicPage` keeps the existing Aidreamcapes page styles (scoped to
// main[data-aidreamcapes-public-page]) for pages that still render their own sections,
// such as login, search, cart and the album page.
export function AidreamcapesV2Shell({ navigation, r, children, mainId = "main-content", legacyPublicPage = false, company, articles = [], articlesTitle, headerAccount, headerCustomer, siteId }: { navigation: AidreamcapesV2Navigation; r: V2Resolvers; children: ReactNode; mainId?: string; legacyPublicPage?: boolean; company?: V2Company; articles?: AidreamcapesFooterArticle[]; articlesTitle?: string; headerAccount?: { href: string; label: string }; headerCustomer?: AidreamcapesHeaderCustomer; siteId?: string }) {
  // The shell's page element already carries the current LivePage section. Use
  // its presentation labels only for this homepage, leaving other routes alone.
  const pageSection = isValidElement<{ section?: SectionInstance }>(children) ? children.props.section : undefined;
  const settings = pageSection?.settings as { layout?: string; data?: { homeExperience?: HomeExperienceData } } | undefined;
  const homeExperience = settings?.layout === "home" ? settings.data?.homeExperience : undefined;
  const homeCopy = homeExperience?.labels;
  if (homeCopy) {
    r = { ...r, copy: homeCopy };
    navigation = homePresentationValue(navigation, homeCopy);
  }
  return (
    <div className={`adc2${homeExperience?.language === "zh-CN" ? " adc-home-locale" : ""}`} lang={homeExperience?.language}>
      {/* The v2 theme ships as one shared, content-hashed stylesheet instead of
        * inline <style> markup: inline server styles inside client boundaries
        * were serialized into the RSC flight payload as well as the markup,
        * duplicating ~135KB of CSS in every document. React hoists the
        * stylesheet link into <head>, keeping first-paint semantics intact. */}
      <link href={aidreamcapesV2ThemeCssHref()} precedence="high" rel="stylesheet" />
      <StorefrontSpeculationRules />
      <AidreamcapesV2Header headerAccount={headerAccount} headerCustomer={headerCustomer} navigation={navigation} r={r} siteId={siteId} />
      <main
        className={legacyPublicPage ? "bg-[#06070b] text-white" : undefined}
        data-aidreamcapes-public-page={legacyPublicPage ? "true" : undefined}
        data-aidreamcapes-v2="true"
        data-theme-sections-root={legacyPublicPage ? "" : undefined}
        id={mainId}
      >
        {children}
      </main>
      <AidreamcapesV2Footer articles={articles} articlesTitle={articlesTitle} company={company} navigation={navigation} r={r} />
      <AidreamcapesV2MenuBehavior />
    </div>
  );
}
