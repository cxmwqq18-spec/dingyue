import { NextResponse } from "next/server";

import { requireSiteMutation } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { StoreError } from "@/lib/server-store";
import { activateProductPriceRelational } from "@/lib/stores/billing-store";
import { FakeStripePriceAdapter } from "@/lib/stripe-price-verification";
import { StripeApiPriceReadAdapter } from "@/lib/stripe-price-read-adapter";
import type { Price } from "@/lib/types";
import type { NextRequest } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ siteId: string; productId: string; priceId: string }> }
) {
  const { siteId, productId, priceId } = await params;
  const guard = await requireSiteMutation(request, siteId, { key: `${siteId}:price-activate:${priceId}` });
  if (!guard.ok) return guard.response;
  const body = await request.json().catch(() => ({})) as { providerSnapshot?: { id: string; amountCents: number; currency: string; interval: Price["interval"]; active?: boolean } };

  // Local/unit tests may pass a fake snapshot; production always reads the
  // connected account through Stripe's API and ignores client snapshots.
  const allowFakeSnapshot = process.env.NODE_ENV !== "production" && Boolean(body.providerSnapshot);
  let adapter;
  if (allowFakeSnapshot && body.providerSnapshot) {
    adapter = new FakeStripePriceAdapter([body.providerSnapshot]);
  } else {
    const site = await prisma.site.findUnique({
      where: { id: siteId },
      select: { connect: { select: { stripeAccountId: true } } }
    });
    const stripeAccountId = site?.connect?.stripeAccountId?.trim();
    if (!stripeAccountId || !stripeAccountId.startsWith("acct_")) {
      return NextResponse.json({ error: "connect_not_ready" }, { status: 409 });
    }
    adapter = new StripeApiPriceReadAdapter(stripeAccountId);
  }

  try {
    const result = await activateProductPriceRelational({
      siteId,
      productId,
      priceId,
      adapter
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const status = error instanceof StoreError ? error.status : 409;
    return NextResponse.json({ error: error instanceof Error ? error.message : "price_activation_failed" }, { status });
  }
}
