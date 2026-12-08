"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, WalletCards } from "lucide-react";
import { CustomerAccountDataIsland, type AccountSection } from "@/components/storefront/customer-account-data-island";
import {
  ACCOUNT_NAV_ITEMS,
  ACCOUNT_RAIL_GROUPS,
  accountSectionFromHash
} from "@/components/storefront/account-sections";
import type { PublicCustomer } from "@/lib/types";
import styles from "./workspace-account.module.css";

export function WorkspaceAccountPanel({
  basePath,
  customer,
  initialSection,
  loginHref,
  siteId,
  siteSlug,
  tone = "light"
}: {
  basePath: string;
  customer?: PublicCustomer | null;
  initialSection?: AccountSection;
  loginHref: string;
  siteId: string;
  siteSlug: string;
  tone?: "light" | "dark";
}) {
  const [activeSection, setActiveSection] = useState<AccountSection>(initialSection ?? "overview");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => {
      const hasHash = window.location.hash.length > 1;
      setActiveSection(hasHash ? accountSectionFromHash(window.location.hash) : (initialSection ?? "overview"));
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [initialSection]);

  const visibleGroups = useMemo(() => {
    const hidden = siteId === "site_aidreamcapes" ? new Set<AccountSection>(["albums", "models"]) : new Set<AccountSection>();
    return ACCOUNT_RAIL_GROUPS
      .map((group) => ({ ...group, items: group.items.filter((id) => !hidden.has(id)) }))
      .filter((group) => group.items.length > 0);
  }, [siteId]);
  const activeItem = ACCOUNT_NAV_ITEMS.find((item) => item.id === activeSection) ?? ACCOUNT_NAV_ITEMS[0];

  function selectSection(section: AccountSection) {
    setActiveSection(section);
    const item = ACCOUNT_NAV_ITEMS.find((entry) => entry.id === section);
    if (item && typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${item.hash}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  if (!customer) {
    return (
      <section className={styles.guest} aria-labelledby="workspace-account-guest-title">
        <span className={styles.guestIcon} aria-hidden="true"><WalletCards size={26} strokeWidth={1.7} /></span>
        <p className={styles.eyebrow}>Account</p>
        <h1 id="workspace-account-guest-title">Sign in to open your account</h1>
        <p>Your credits, plan, receipts, downloads, and generation history stay in one place after you sign in.</p>
        <a className={`${styles.button} ${styles.primary}`} href={loginHref}>
          Log in <ArrowRight size={16} />
        </a>
      </section>
    );
  }

  return (
    <section
      className={`ac-account-shell ac-classic-account-shell ac-center ac-account-embedded ${styles.shell}`}
      data-cc-theme={tone}
      data-aidreamcapes-account-shell="true"
    >
      <header className={styles.head}>
        <div>
          <p className={styles.eyebrow}>Account</p>
          <h1>My account</h1>
          <p>{customer.name || customer.email}</p>
        </div>
        <span className={styles.balance}>
          <strong>{customer.balance.available.toLocaleString()}</strong>
          <span>{customer.balance.available === 1 ? "credit" : "credits"}</span>
        </span>
      </header>

      <div className="cc-grid">
        <nav className="cc-rail" aria-label="Account sections">
          {visibleGroups.map((group) => (
            <div className="cc-rail-group" key={group.label}>
              <span className="cc-rail-label">{group.label}</span>
              {group.items.map((id) => {
                const item = ACCOUNT_NAV_ITEMS.find((entry) => entry.id === id);
                if (!item) return null;
                const Icon = item.icon;
                return (
                  <button
                    aria-current={activeSection === item.id ? "page" : undefined}
                    className="cc-rail-item"
                    key={item.id}
                    onClick={() => selectSection(item.id)}
                    type="button"
                  >
                    <Icon aria-hidden="true" strokeWidth={1.7} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <main className="cc-panel" aria-live="polite">
          <div className="cc-panel-head">
            <div>
              <h2>{activeItem.label}</h2>
              <p>{activeItem.description}</p>
            </div>
          </div>
          <CustomerAccountDataIsland
            activeSection={activeSection}
            basePath={basePath}
            customer={customer}
            prefetchSections={false}
            siteId={siteId}
            siteSlug={siteSlug}
            variant="statement"
          />
        </main>
      </div>
    </section>
  );
}
