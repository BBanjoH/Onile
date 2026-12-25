import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { priceCheckSchema } from "@/lib/validation";
import { runPriceCheck } from "@/lib/valuation";

/**
 * Public on purpose — no login required.
 *
 * The highest-value user of this endpoint is a tenant holding a quote for a
 * property that was never listed on Onile, usually from an agent, and often
 * on a phone with little data left. Putting a signup wall in front of that
 * check would lose exactly the person the product exists for. Contributing
 * evidence is gated (see /api/rent-evidence); reading a benchmark is not.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = priceCheckSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { propertyId, ...input } = parsed.data;

  const result = await runPriceCheck({ ...input, excludePropertyId: propertyId });
  const user = await getCurrentUser();

  // Logged for two reasons: it is the evidence trail behind a report a
  // tenant may show a landlord, and the rows with no benchmark tell us
  // which areas to collect data for next, ranked by real demand.
  await prisma.priceCheck.create({
    data: {
      propertyId: propertyId ?? null,
      area: input.area,
      propertyType: input.propertyType,
      purpose: input.purpose,
      bedrooms: input.bedrooms ?? null,
      askingPrice: input.price,
      effectiveAsking: result.asking.effectiveCost,
      benchmarkMedian: result.benchmark?.median ?? null,
      benchmarkLow: result.benchmark?.low ?? null,
      benchmarkHigh: result.benchmark?.high ?? null,
      sampleSize: result.benchmark?.sampleSize ?? 0,
      confidence: result.benchmark?.confidence ?? "INDICATIVE",
      verdict: result.verdict,
      gapPercent: result.gapPercent,
      requestedById: user?.id ?? null,
    },
  });

  return NextResponse.json({ result });
}
