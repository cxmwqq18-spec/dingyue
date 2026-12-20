/**
 * Read-only campaign budget and test suggestions derived only from the
 * customer's imported performance report. Nothing here calls an ad platform
 * or changes a budget.
 */

export type CampaignPlanCreativeInput = {
  key: string;
  name: string;
  provider: string;
  providerAccountId: string;
  creativeId: string;
  spend: string | number;
  impressions: string | number;
  clicks: string | number;
  conversions: string | number;
  cpa: string | number | null;
};

export type CampaignPlanAction = "scale" | "maintain" | "test" | "watch" | "pause";

export type CampaignRecommendation = {
  key: string;
  name: string;
  action: CampaignPlanAction;
  actionLabel: string;
  reason: string;
  successCriteria: string;
  suggestedBudget: number | null;
  cpa: number | null;
  conversions: number;
  spend: number;
};

export type CampaignPlan = {
  currency: string;
  overallCpa: number | null;
  targetCpa: number | null;
  budget: number | null;
  reviewAfterDays: number;
  recommendations: CampaignRecommendation[];
  nextTest: string;
};

const ACTION_LABELS: Record<CampaignPlanAction, string> = {
  scale: "Scale",
  maintain: "Maintain",
  test: "Test",
  watch: "Watch",
  pause: "Pause"
};

const BUDGET_WEIGHTS: Record<CampaignPlanAction, number> = {
  scale: 4,
  maintain: 2.5,
  test: 1.5,
  watch: 1,
  pause: 0
};

function numeric(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCampaignMoney(currency: string, value: number): string {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : "USD";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  } catch {
    return `${safeCurrency} ${value.toFixed(2)}`;
  }
}

function countLabel(value: number): string {
  return value.toLocaleString();
}

function targetLabel(currency: string, cpa: number | null): string {
  return cpa == null ? "your best current cost per conversion" : formatCampaignMoney(currency, cpa);
}

function classifyCreative(
  creative: CampaignPlanCreativeInput,
  currency: string,
  targetCpa: number | null
): { action: CampaignPlanAction; reason: string; successCriteria: string } {
  const spend = numeric(creative.spend);
  const impressions = numeric(creative.impressions);
  const clicks = numeric(creative.clicks);
  const conversions = numeric(creative.conversions);
  const rawCpa = creative.cpa === null || creative.cpa === "" ? null : Number(creative.cpa);
  const cpa = rawCpa != null && Number.isFinite(rawCpa) && rawCpa > 0
    ? rawCpa
    : conversions > 0 && spend > 0
      ? spend / conversions
      : null;

  if (conversions > 0 && cpa != null && targetCpa != null) {
    if (cpa <= targetCpa * 1.05) {
      return {
        action: "scale",
        reason: `Delivered ${countLabel(conversions)} ${conversions === 1 ? "conversion" : "conversions"} at ${formatCampaignMoney(currency, cpa)}, within target ${formatCampaignMoney(currency, targetCpa)}.`,
        successCriteria: `Cost per conversion stays at or below ${formatCampaignMoney(currency, targetCpa)} after the budget increase.`
      };
    }
    if (cpa <= targetCpa * 1.3) {
      return {
        action: "maintain",
        reason: `Cost per conversion is ${formatCampaignMoney(currency, cpa)}, close to target ${formatCampaignMoney(currency, targetCpa)}.`,
        successCriteria: `Cost per conversion stays at or below ${formatCampaignMoney(currency, roundMoney(targetCpa * 1.3))}.`
      };
    }
    if (cpa <= targetCpa * 1.8) {
      return {
        action: "watch",
        reason: `Cost per conversion is ${formatCampaignMoney(currency, cpa)}, above target ${formatCampaignMoney(currency, targetCpa)}. Review again before adding budget.`,
        successCriteria: `Cost per conversion improves to ${formatCampaignMoney(currency, targetCpa)} or below.`
      };
    }
    return {
      action: "pause",
      reason: `Cost per conversion is ${formatCampaignMoney(currency, cpa)}, well above target ${formatCampaignMoney(currency, targetCpa)}.`,
      successCriteria: `Move budget away from this creative and test a new angle instead.`
    };
  }

  if (conversions > 0) {
    return {
      action: "maintain",
      reason: `Delivered ${countLabel(conversions)} ${conversions === 1 ? "conversion" : "conversions"}. Keep it running while testing new versions.`,
      successCriteria: `Cost per conversion stays at or below ${targetLabel(currency, targetCpa)}.`
    };
  }

  if (impressions >= 1000 && clicks >= 20) {
    return {
      action: "pause",
      reason: `Received ${countLabel(clicks)} clicks and ${countLabel(impressions)} impressions without a conversion.`,
      successCriteria: `Stop spending on this creative; the next test reaches ${targetLabel(currency, targetCpa)} within ${7} days.`
    };
  }
  if (impressions >= 1000) {
    return {
      action: "test",
      reason: `Received ${countLabel(impressions)} impressions with ${countLabel(clicks)} clicks and no conversions yet. Test a stronger headline or opening.`,
      successCriteria: `At least one conversion at ${targetLabel(currency, targetCpa)} or below within 7 days.`
    };
  }
  return {
    action: "watch",
    reason: `Only ${countLabel(impressions)} impressions so far — not enough delivery to judge.`,
    successCriteria: `Collect enough delivery to compare cost per conversion at or below ${targetLabel(currency, targetCpa)}.`
  };
}

export function buildCampaignPlan(input: {
  creatives: CampaignPlanCreativeInput[];
  currency: string;
  overallCpa?: string | number | null;
  budget?: number | null;
  targetCpa?: number | null;
}): CampaignPlan {
  const currency = /^[A-Z]{3}$/.test(input.currency) ? input.currency : "USD";
  const budget = input.budget != null && Number.isFinite(input.budget) && input.budget > 0 ? roundMoney(input.budget) : null;
  const explicitTarget = input.targetCpa != null && Number.isFinite(input.targetCpa) && input.targetCpa > 0 ? input.targetCpa : null;

  const creatives = input.creatives.map((creative) => {
    const spend = numeric(creative.spend);
    const conversions = numeric(creative.conversions);
    const rawCpa = creative.cpa === null || creative.cpa === "" ? null : Number(creative.cpa);
    const cpa = rawCpa != null && Number.isFinite(rawCpa) && rawCpa > 0
      ? rawCpa
      : conversions > 0 && spend > 0
        ? spend / conversions
        : null;
    return { ...creative, spendValue: spend, conversionsValue: conversions, cpaValue: cpa };
  });

  const totalConversions = creatives.reduce((sum, creative) => sum + creative.conversionsValue, 0);
  const totalSpend = creatives.reduce((sum, creative) => sum + creative.spendValue, 0);
  const overallCpa = numeric(input.overallCpa) || (totalConversions > 0 && totalSpend > 0 ? totalSpend / totalConversions : null);
  const bestCpa = creatives.reduce<number | null>((best, creative) => {
    if (creative.conversionsValue <= 0 || creative.cpaValue == null) return best;
    return best == null || creative.cpaValue < best ? creative.cpaValue : best;
  }, null);
  const targetCpa = explicitTarget ?? bestCpa ?? overallCpa;

  const recommendations = creatives.map((creative): CampaignRecommendation => {
    const classification = classifyCreative(creative, currency, targetCpa);
    return {
      key: creative.key,
      name: creative.name,
      action: classification.action,
      actionLabel: ACTION_LABELS[classification.action],
      reason: classification.reason,
      successCriteria: classification.successCriteria,
      suggestedBudget: null,
      cpa: creative.cpaValue,
      conversions: creative.conversionsValue,
      spend: creative.spendValue
    };
  });

  if (budget != null) {
    for (const recommendation of recommendations) recommendation.suggestedBudget = 0;
    const active = recommendations.filter((recommendation) => BUDGET_WEIGHTS[recommendation.action] > 0);
    const totalWeight = active.reduce((sum, recommendation) => sum + BUDGET_WEIGHTS[recommendation.action], 0);
    if (totalWeight > 0) {
      let remaining = budget;
      active.forEach((recommendation, index) => {
        const allocation = index === active.length - 1
          ? remaining
          : roundMoney((budget * BUDGET_WEIGHTS[recommendation.action]) / totalWeight);
        const safeAllocation = Math.max(0, Math.min(remaining, allocation));
        recommendation.suggestedBudget = roundMoney(safeAllocation);
        remaining = roundMoney(remaining - safeAllocation);
      });
    }
  }

  const baseline = recommendations.find((recommendation) => recommendation.action === "scale")
    ?? recommendations.find((recommendation) => recommendation.action === "maintain")
    ?? recommendations[0];
  const nextTest = baseline
    ? `Prepare 2 new test versions based on “${baseline.name}” — change only the headline or opening in each — and compare them after 7 days against ${targetLabel(currency, targetCpa)}.`
    : `Add a creative to the report to choose a test baseline.`;

  return {
    currency,
    overallCpa,
    targetCpa,
    budget,
    reviewAfterDays: 7,
    recommendations,
    nextTest
  };
}
