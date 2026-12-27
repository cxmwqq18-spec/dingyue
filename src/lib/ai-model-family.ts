/**
 * Public model families for the AI gateway.
 *
 * The workspace lists model families (Seedance 2.0, Wan 3.0 …) instead of every
 * upstream model id. A family is derived from the provider's model value by
 * removing the naming noise the relay vendors add — resolution suffixes
 * (`-720p`), speed aliases (`-fast`, `-快速`), reseller tags (`-bukalian`,
 * `-manju`, `-special`) and localized aliases (`种子-2.0`). Everything removed
 * becomes the channel's variant label, which only the admin shows.
 *
 * Rules are pure and deterministic so the migration script and the runtime
 * catalogue can never disagree about which family a channel belongs to.
 */

export type ModelFamilyInfo = {
  /** Stable family identity used by the catalogue, admin and pricing. */
  key: string;
  /** English display name shown to customers, e.g. "Seedance 2.0". */
  displayName: string;
  vendor?: string;
  /** What the vendor-specific suffix said, e.g. "720p" or "快速". Admin only. */
  variantLabel?: string;
  /** False when only the fallback rule matched; the admin flags these. */
  recognized: boolean;
  /** Lower sorts first in the workspace picker. */
  sortOrder: number;
};

/** Localized names the relay catalogue uses for the same model. */
const ALIASES: Readonly<Record<string, string>> = {
  "种子-2.0": "seedance-2.0",
  "种子-2.5": "seedance-2.5",
  "种子2.0": "seedance-2.0",
  "种子2.5": "seedance-2.5",
  "可灵": "kling",
  "万相": "wan",
  "海螺": "minimax-hailuo",
  "即梦": "seedance",
  "可灵-omni": "kling-omni"
};

/** Wrappers a relay puts around a model it resells; the name stays a variant. */
const WRAPPER_PREFIXES: ReadonlyArray<[RegExp, string]> = [[/^dola-/, "dola"]];

/** Prefixes that name the vendor rather than the model. */
const VENDOR_PREFIXES: ReadonlyArray<[RegExp, string]> = [
  [/^doubao-/, ""],
  [/^bytedance-/, ""],
  [/^aliyun-/, ""],
  [/^google-/, ""],
  [/^openai-/, ""],
  [/^jimeng-/, ""],
  [/^volcengine-/, ""]
];

/** Suffixes that describe a delivery option, not a different model. */
const VARIANT_SUFFIXES: ReadonlyArray<RegExp> = [
  /-?(480|540|720|768|1080|1440|2160)p$/i,
  /-?fixed(480|540|720|768|1080|1440|2160)p?$/i, // fixed720 = forced 720p delivery tier
  /-?\d{3,4}p\d+$/i, // p10 / p20 preview renditions
  // `fast` and `mini` are sold as their own models in the market, so they stay
  // part of the family name instead of collapsing into a variant label.
  /-(speed|quick|turbo|pro|max|lite|plus|ultra)$/i,
  /-(快速|极速|高速)$/i,
  /-(bukalian|manju|special|official|stable)$/i,
  /-(特殊|特价|官方)$/i,
  // Internal/relay delivery lanes for the same public model. They must share
  // the official model family; the suffix stays as an admin-only variant label.
  /-(sl|qc|welfare|promo|福利)$/i,
  /-\d{1,3}s$/i, // duration tiers such as -15s / -30s
  /-workflow$/i, // relay workflow wrappers, e.g. seedance-2.5-workflow
  /-v\d+$/i // reseller revision tags such as -v2
];

/** "video" is part of some model names (grok-imagine-video) but just a noun
 * after a Wan version (wan2.6-video), so it is only stripped there. */
function stripDomainNoun(key: string): { key: string; removed?: string } {
  if (!/^wan[-\d.]/.test(key)) return { key };
  const match = /-video$/.exec(key);
  return match ? { key: key.slice(0, match.index), removed: "video" } : { key };
}

const FAMILY_RANK: ReadonlyArray<[RegExp, number]> = [
  [/^seedance/, 10],
  [/^kling/, 20],
  [/^wan/, 30],
  [/^veo/, 40],
  [/^sora/, 50],
  [/^grok/, 60],
  [/^gpt-image/, 70],
  [/^seedream/, 75],
  [/^vidu/, 80],
  [/^pixverse/, 85],
  [/^minimax/, 90],
  [/^doubao/, 15]
];

const VENDORS: ReadonlyArray<[RegExp, string]> = [
  [/^(seedance|doubao-seedance|seedream)/, "ByteDance"],
  [/^gpt-/, "OpenAI"],
  [/^kling/, "Kuaishou"],
  [/^wan/, "Alibaba"],
  [/^veo|^(gemini|nano-banana|imagen)/, "Google"],
  [/^sora/, "OpenAI"],
  [/^grok/, "xAI"],
  [/^gpt-image/, "OpenAI"],
  [/^vidu/, "Vidu"],
  [/^pixverse/, "PixVerse"],
  [/^minimax/, "MiniMax"],
  [/^flux/, "Black Forest Labs"],
  [/^qwen/, "Qwen"],
  [/^magi/, "Sand AI"],
  [/^(muse|meta)/, "Meta"],
  [/^(midjourney|mj[-_])/, "Midjourney"],
  [/^happyhorse/, "Alibaba"]
];

/** "Seedance 2.0", "Kling Omni 4.0", "GPT Image 2". */
function displayNameFor(key: string): string {
  const words = key.split(/[-_]+/).filter(Boolean);
  const spelled = words.map((word) => {
    if (/^\d/.test(word)) return word;
    if (/^gpt$/i.test(word)) return "GPT";
    if (/^ai$/i.test(word)) return "AI";
    return word.charAt(0).toUpperCase() + word.slice(1);
  });
  return spelled.join(" ");
}

function normalizeVersionDashes(value: string): string {
  // seedance-2-0 → seedance-2.0, but leave word-boundary dashes alone.
  return value.replace(/(\d)-(\d)(?=$|[-_.])/g, "$1.$2");
}

/** wan3.0 → wan-3.0 so the version reads as a separate word. */
function separateVendorVersion(value: string): string {
  return value.replace(/^(wan|veo|sora|kling|seedance|vidu|grok|pixverse)(\d)/, "$1-$2");
}

function stripVendorPrefix(value: string): string {
  let next = value;
  for (const [pattern, replacement] of VENDOR_PREFIXES) next = next.replace(pattern, replacement);
  return next;
}

export function modelFamilyFor(input: { modelType?: string | null; label?: string | null }): ModelFamilyInfo {
  const raw = (input.modelType ?? "").trim() || (input.label ?? "").trim();
  const lowered = raw.toLowerCase().replace(/\s+/g, "-").replace(/·/g, "-");
  if (!lowered) {
    return { key: "unspecified", displayName: "Unspecified", recognized: false, sortOrder: 999 };
  }
  const aliased = ALIASES[lowered] ?? lowered;
  const removed: string[] = [];
  let working = stripVendorPrefix(aliased);
  for (const [pattern, token] of WRAPPER_PREFIXES) {
    if (!pattern.test(working)) continue;
    removed.unshift(token);
    working = working.replace(pattern, "");
  }
  const normalized = separateVendorVersion(normalizeVersionDashes(working));
  let key = normalized;
  // Strip repeatedly: "-720p-fast" carries two suffixes.
  for (let pass = 0; pass < 4; pass += 1) {
    const before = key;
    for (const pattern of VARIANT_SUFFIXES) {
      const match = pattern.exec(key);
      if (!match) continue;
      const token = match[0].replace(/^-/, "");
      if (token) removed.unshift(token);
      key = key.slice(0, match.index);
    }
    if (key === before) break;
  }
  const domainNoun = stripDomainNoun(key);
  if (domainNoun.removed) {
    removed.unshift(domainNoun.removed);
    key = domainNoun.key;
  }
  key = key.replace(/[-_.]+$/, "");
  if (key === "wan") key = "wan-3.0";
  if (!key) key = normalized;

  const vendor = VENDORS.find(([pattern]) => pattern.test(key))?.[1];
  const rank = FAMILY_RANK.find(([pattern]) => pattern.test(key))?.[1] ?? 100;
  const variantLabel = removed.length ? removed.join(" · ") : undefined;
  return {
    key,
    displayName: displayNameFor(key),
    vendor,
    variantLabel,
    recognized: Boolean(vendor),
    sortOrder: rank
  };
}

/** Brand mark key for a vendor name; used when a family is created on the fly. */
export function logoForVendor(vendor?: string | null): string | undefined {
  if (!vendor) return undefined;
  if (vendor === "ByteDance") return "seedance";
  if (vendor === "Kuaishou") return "kling";
  if (vendor === "Alibaba") return "wan";
  if (vendor === "OpenAI") return "openai";
  if (vendor === "Google") return "gemini";
  if (vendor === "MiniMax") return "minimax";
  if (vendor === "xAI" || vendor === "xai") return "xai";
  if (vendor === "Vidu" || vendor === "vidu") return "vidu";
  if (vendor === "PixVerse" || vendor === "pixverse" || vendor === "Pixverse") return "pixverse";
  if (vendor === "Sand AI" || vendor === "SandAI" || vendor === "Sand.ai") return "magi";
  if (vendor === "Black Forest Labs" || vendor === "BFL") return "flux";
  if (vendor === "Qwen") return "qwen";
  if (vendor === "Meta") return "meta";
  if (vendor === "Midjourney") return "midjourney";
  return undefined;
}

export type ModelFamilyChannel = {
  id: string;
  label?: string | null;
  modelType?: string | null;
  providerType?: string | null;
  enabled?: boolean;
  preferred?: boolean;
  priceEnabled?: boolean;
  priceCredits?: number;
  /** Stored admin override; the derived label is used when this is empty. */
  variantLabel?: string | null;
};

export type ModelFamilyGroup = {
  key: string;
  displayName: string;
  vendor?: string;
  sortOrder: number;
  recognized: boolean;
  providerType?: string | null;
  channels: Array<ModelFamilyChannel & { variantLabel?: string }>;
  enabledChannels: number;
  totalChannels: number;
  /** Lowest enabled channel base price, when any channel prices itself. */
  fromCredits?: number;
  toCredits?: number;
};

/** Group provider rows into families. Rows without a model value land in the
 * "unspecified" family so nothing silently disappears from the admin. */
export function groupProvidersByFamily(providers: ReadonlyArray<ModelFamilyChannel>): ModelFamilyGroup[] {
  const groups = new Map<string, ModelFamilyGroup>();
  for (const provider of providers) {
    const family = modelFamilyFor(provider);
    const id = family.key;
    let group = groups.get(id);
    if (!group) {
      group = {
        key: family.key,
        displayName: family.displayName,
        vendor: family.vendor,
        sortOrder: family.sortOrder,
        recognized: family.recognized,
        providerType: provider.providerType ?? null,
        channels: [],
        enabledChannels: 0,
        totalChannels: 0
      };
      groups.set(id, group);
    }
    group.channels.push({ ...provider, variantLabel: provider.variantLabel ?? family.variantLabel });
    group.totalChannels += 1;
    if (provider.enabled) group.enabledChannels += 1;
  }
  for (const group of groups.values()) {
    const priced = group.channels
      .filter((channel) => channel.enabled && channel.priceEnabled && Number.isFinite(channel.priceCredits))
      .map((channel) => Number(channel.priceCredits));
    if (priced.length) {
      group.fromCredits = Math.min(...priced);
      group.toCredits = Math.max(...priced);
    }
    group.channels.sort((left, right) => {
      if (Boolean(left.preferred) !== Boolean(right.preferred)) return left.preferred ? -1 : 1;
      const leftPrice = Number.isFinite(left.priceCredits) ? Number(left.priceCredits) : Number.MAX_SAFE_INTEGER;
      const rightPrice = Number.isFinite(right.priceCredits) ? Number(right.priceCredits) : Number.MAX_SAFE_INTEGER;
      if (leftPrice !== rightPrice) return leftPrice - rightPrice;
      return String(left.label ?? left.modelType ?? "").localeCompare(String(right.modelType ?? ""));
    });
  }
  return [...groups.values()].sort((left, right) => {
    if (left.sortOrder !== right.sortOrder) return left.sortOrder - right.sortOrder;
    return left.displayName.localeCompare(right.displayName);
  });
}
