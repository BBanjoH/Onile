import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createRentEvidenceSchema } from "@/lib/validation";
import { normalizeToAnnual } from "@/lib/valuation";
import { normalizeAreaKey } from "@/lib/geography";

/**
 * Submit what was actually paid.
 *
 * This is the dataset the whole product rests on, so the integrity rules
 * live here rather than in the client:
 *
 *  - The evidence tier is decided server-side from facts we can check, never
 *    taken from the request. A client that could declare its own tier could
 *    mint maximum weight at will.
 *  - DOCUMENTED is unreachable from this route. A proof URL is stored and
 *    queued for admin review; only an admin can promote it, the same way
 *    ownership documents already work.
 *  - A landlord submitting against their own listing is recorded as
 *    self-interested and excluded from medians unless later documented.
 *  - One submission per person per tenancy, so a single account cannot
 *    stack votes.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Log in to add what you actually paid — it keeps the benchmark honest" },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = createRentEvidenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { propertyId, price, priceFrequency, fees, proofUrl, ...data } = parsed.data;

  let bySelfInterested = false;
  if (propertyId) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      select: { landlordId: true },
    });
    if (!property) return NextResponse.json({ error: "Property not found" }, { status: 404 });
    bySelfInterested = property.landlordId === user.id;
  }

  // One voice per tenancy. Keyed on the listing where there is one, and
  // otherwise on the area/type/start-date the submitter described.
  const duplicate = await prisma.rentEvidence.findFirst({
    where: {
      submittedById: user.id,
      ...(propertyId
        ? { propertyId }
        : {
            state: data.state,
            areaKey: normalizeAreaKey(data.area),
            propertyType: data.propertyType,
            startedYear: data.startedYear,
            startedMonth: data.startedMonth,
          }),
    },
    select: { id: true },
  });
  if (duplicate) {
    return NextResponse.json(
      { error: "You have already added what you paid for this tenancy" },
      { status: 409 },
    );
  }

  // A confirmed past tenant on this listing carries more weight than an
  // anonymous claim. Reuses the review the tenant already left rather than
  // asking them to prove themselves twice.
  let proofTier: string = "SELF_REPORTED";
  if (propertyId) {
    const tenancyReview = await prisma.review.findFirst({
      where: { propertyId, authorId: user.id, livedThere: true },
      select: { id: true },
    });
    if (tenancyReview) proofTier = "VERIFIED_TENANT";
  }

  const evidence = await prisma.rentEvidence.create({
    data: {
      ...data,
      areaKey: normalizeAreaKey(data.area),
      propertyId: propertyId ?? null,
      annualRent: normalizeToAnnual(price, priceFrequency),
      agencyFee: fees.agencyFee,
      agreementFee: fees.agreementFee,
      legalFee: fees.legalFee,
      cautionFee: fees.cautionFee,
      serviceCharge: fees.serviceCharge,
      otherFees: fees.otherFees,
      proofTier,
      proofUrl,
      bySelfInterested,
      submittedById: user.id,
    },
  });

  return NextResponse.json(
    {
      evidence: { id: evidence.id, proofTier: evidence.proofTier },
      // Said plainly so a landlord submitting on their own listing is not
      // misled into thinking they have moved their own benchmark.
      note: bySelfInterested
        ? "Recorded. Because this is your own listing, it is kept out of the benchmark unless you attach a receipt or tenancy agreement for review."
        : proofUrl
          ? "Thank you. Your receipt is queued for review — once confirmed it will carry the most weight of any evidence."
          : "Thank you. This now counts towards the benchmark for your area.",
    },
    { status: 201 },
  );
}
