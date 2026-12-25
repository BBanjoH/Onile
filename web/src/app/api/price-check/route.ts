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
  const { propertyId, reference, ...input } = parsed.data;

  const result = await runPriceCheck({ ...input, excludePropertyId: propertyId });
  const user = await getCurrentUser();

  // Stored in full, not as keys to recompute from: this row is the printable
  // Fair Rent Report at /rent-report/[id], and a document that changes after
  // it has been handed to a landlord is worse than no document. It is also
  // the audit trail, and the rows with no benchmark name the areas we most
  // need evidence for, ranked by real demand.
  const check = await prisma.priceCheck.create({
    data: {
      propertyId: propertyId ?? null,
      reference,
      area: input.area,
      propertyType: input.propertyType,
      purpose: input.purpose,
      bedrooms: input.bedrooms ?? null,
      askingPrice: input.price,
      priceFrequency: input.priceFrequency,
      agencyFee: input.fees.agencyFee,
      agreementFee: input.fees.agreementFee,
      legalFee: input.fees.legalFee,
      cautionFee: input.fees.cautionFee,
      serviceCharge: input.fees.serviceCharge,
      otherFees: input.fees.otherFees,
      effectiveAsking: result.asking.effectiveCost,
      benchmarkMedian: result.benchmark?.median ?? null,
      benchmarkLow: result.benchmark?.low ?? null,
      benchmarkHigh: result.benchmark?.high ?? null,
      sampleSize: result.benchmark?.sampleSize ?? 0,
      confidence: result.benchmark?.confidence ?? "INDICATIVE",
      verdict: result.verdict,
      gapPercent: result.gapPercent,
      matchStage: result.benchmark?.matchStage ?? "",
      matchLabel: result.benchmark?.matchLabel ?? "",
      documentedShare: result.benchmark?.documentedShare ?? 0,
      newestYear: result.benchmark?.newestYear ?? null,
      requestedById: user?.id ?? null,
    },
  });

  // reportId is only meaningful where there is a benchmark; the report page
  // refuses to issue a document without one.
  return NextResponse.json({
    result,
    reportId: result.benchmark ? check.id : null,
  });
}
