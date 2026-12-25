import { prisma } from "@/lib/db";
import { buildBenchmark, effectiveFirstYearCost, type Benchmark } from "@/lib/valuation";

/**
 * The Valuation Evidence Pack: what Onile prepares for the valuer.
 *
 * WHAT IT DELIBERATELY DOES NOT CONTAIN
 *
 * Individual tenant reports. Not one, at any sample size.
 *
 * The temptation is obvious — a valuer assessing comparables would genuinely
 * like to see the rows. But a landlord knows what their own tenant paid, and
 * a row reading "3-bed, Independence Layout, Q1 2026, ₦1,400,000" would tell
 * them their tenant reported it. That is a tenant exposed to retaliation by
 * their own landlord, through a document we sold to someone else.
 *
 * The whole dataset depends on tenants believing that cannot happen, so the
 * pack reports the distribution and the quality of the evidence behind it,
 * and never the evidence itself. A valuer needs to know how many reports,
 * how well evidenced, how recent, and how closely matched — which is what
 * lets them judge the weight to give it. They do not need the rows to do
 * that, and no price justifies handing them over.
 */

export type TierMix = { tier: string; count: number }[];

export type EvidencePack = {
  referenceNumber: string;
  issuedAt: Date;
  subject: {
    state: string;
    area: string;
    propertyType: string;
    bedrooms: number | null;
    address: string;
  };
  purpose: string;
  purposeNote: string;
  preparedFor: string | null;
  benchmark: Benchmark | null;
  /** How the supporting reports are evidenced, in counts. */
  tierMix: TierMix;
  /** Oldest and newest tenancy start years behind the figure. */
  yearSpan: { from: number; to: number } | null;
  /** The quote that prompted it, normalized, where there was one. */
  subjectQuote: {
    askingPrice: number;
    priceFrequency: string;
    annualRent: number;
    feesTotal: number;
    effectiveCost: number;
    feeLoadPercent: number;
    cautionFee: number;
  } | null;
};

export function packReference(id: string): string {
  return `ONILE-VEP-${id.slice(-8).toUpperCase()}`;
}

export async function buildEvidencePack(referralId: string): Promise<EvidencePack | null> {
  const referral = await prisma.valuationReferral.findUnique({
    where: { id: referralId },
    include: { valuer: { select: { firmName: true } } },
  });
  if (!referral) return null;

  const benchmark = await buildBenchmark({
    state: referral.state,
    area: referral.area,
    propertyType: referral.propertyType,
    purpose: "RENT",
    bedrooms: referral.bedrooms,
  });

  // Taken from the benchmark itself, which is the only thing that knows which
  // rows survived its match stage. Re-deriving these from a separate query
  // described a different set whenever the match had to widen — reporting a
  // median drawn from fifteen reports beside an empty evidence breakdown,
  // which is the one case a reader most needs it.
  const tierMix: TierMix = benchmark?.tierMix ?? [];

  let subjectQuote: EvidencePack["subjectQuote"] = null;
  if (referral.priceCheckId) {
    const check = await prisma.priceCheck.findUnique({ where: { id: referral.priceCheckId } });
    if (check) {
      const annualRent =
        check.priceFrequency === "MONTHLY" ? check.askingPrice * 12 : check.askingPrice;
      const costs = effectiveFirstYearCost(annualRent, {
        agencyFee: check.agencyFee,
        agreementFee: check.agreementFee,
        legalFee: check.legalFee,
        serviceCharge: check.serviceCharge,
        otherFees: check.otherFees,
        cautionFee: check.cautionFee,
      });
      subjectQuote = {
        askingPrice: check.askingPrice,
        priceFrequency: check.priceFrequency,
        annualRent: costs.annualRent,
        feesTotal: costs.feesTotal,
        effectiveCost: costs.effectiveCost,
        feeLoadPercent: costs.feeLoadPercent,
        cautionFee: costs.cautionFee,
      };
    }
  }

  return {
    referenceNumber: packReference(referral.id),
    issuedAt: referral.packIssuedAt ?? new Date(),
    subject: {
      state: referral.state,
      area: referral.area,
      propertyType: referral.propertyType,
      bedrooms: referral.bedrooms,
      address: referral.address,
    },
    purpose: referral.purpose,
    purposeNote: referral.purposeNote,
    preparedFor: referral.valuer?.firmName ?? null,
    benchmark,
    tierMix,
    yearSpan:
      benchmark?.oldestYear != null && benchmark?.newestYear != null
        ? { from: benchmark.oldestYear, to: benchmark.newestYear }
        : null,
    subjectQuote,
  };
}
