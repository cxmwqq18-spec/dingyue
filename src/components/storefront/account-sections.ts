import type { LucideIcon } from "lucide-react";
import {
  CreditCard,
  Download,
  KeyRound,
  Layers3,
  PackageCheck,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  UserRound,
  WalletCards
} from "lucide-react";
import type { AccountSection } from "./customer-account-data-island";

export type { AccountSection } from "./customer-account-data-island";

export type AccountNavItem = {
  id: AccountSection;
  hash: string;
  icon: LucideIcon;
  label: string;
  description: string;
};

export const ACCOUNT_NAV_ITEMS: AccountNavItem[] = [
  { id: "overview", hash: "account-overview", icon: WalletCards, label: "Overview", description: "Balance and activity" },
  { id: "profile", hash: "account-profile", icon: UserRound, label: "Profile", description: "Identity and email" },
  { id: "security", hash: "account-security", icon: KeyRound, label: "Security", description: "Password and sessions" },
  { id: "subscription", hash: "account-subscription", icon: PackageCheck, label: "Subscription", description: "Plan and billing" },
  { id: "credits", hash: "account-credits", icon: CreditCard, label: "Credits", description: "Balance and ledger" },
  { id: "purchases", hash: "account-purchases", icon: ReceiptText, label: "Purchases", description: "Orders and receipts" },
  { id: "generation", hash: "account-generation", icon: Sparkles, label: "Generation", description: "Request history" },
  { id: "downloads", hash: "account-downloads", icon: Download, label: "Downloads", description: "Delivered assets" },
  { id: "albums", hash: "account-albums", icon: Layers3, label: "Albums", description: "Private collections" },
  { id: "models", hash: "account-models", icon: ShieldCheck, label: "Models", description: "Private profiles" }
];

export const ACCOUNT_RAIL_GROUPS: Array<{ label: string; items: AccountSection[] }> = [
  { label: "Account", items: ["overview", "profile", "security"] },
  { label: "Billing", items: ["subscription", "credits", "purchases"] },
  { label: "Studio", items: ["generation", "downloads", "albums", "models"] }
];

const legacySectionAliases: Record<string, AccountSection> = {
  "account-plan": "subscription",
  plan: "subscription",
  "account-orders": "purchases",
  orders: "purchases",
  "account-progress": "generation",
  jobs: "generation"
};

export function accountSectionFromHash(hash: string): AccountSection {
  const normalized = hash.replace(/^#/, "");
  return legacySectionAliases[normalized]
    ?? ACCOUNT_NAV_ITEMS.find((item) => item.hash === normalized || item.id === normalized)?.id
    ?? "overview";
}

export function accountHashFor(section: AccountSection): string {
  return ACCOUNT_NAV_ITEMS.find((item) => item.id === section)?.hash ?? "account-overview";
}
