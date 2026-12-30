import { prisma } from "@/lib/db";
import type { ReferralPurpose } from "@/lib/constants";

/**
 * Introductions to registered valuers.
 *
 * Onile produces market information and stops there, because under the
 * Estate Surveyors and Valuers (Registration) Act only an ESVARBON-registered
 * valuer may value property in Nigeria. People who need the regulated thing —
 * a mortgage valuation, a report for court, probate — are handed on from here.
 *
 * The one rule this module exists to enforce: a valuer who has not had their
 * registration confirmed is never shown to anyone. Presenting an unregistered
 * person as registered is the worst outcome this product could produce. Someone
 * could pay for a report that is worthless in the bank or the court they needed
 * it for, and they would have trusted us for it.
 */

/** Comma-separated columns are the schema's portable list type. */
function splitList(value: string): string[] {
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

export type MatchableValuer = {
  id: string;
  firmName: string;
  contactName: string;
  esvarbonNumber: string;
  niesvNumber: string;
  phone: string;
  email: string;
  statesCovered: string[];
  specialisms: string[];
};

/**
 * Valuers who may lawfully and practically take a referral in this state.
 *
 * Verification and active status are applied in the query, not filtered
 * afterwards, so there is no code path on which an unverified firm reaches a
 * caller that forgot to check.
 */
export async function matchValuers(opts: {
  state: string;
  purpose?: ReferralPurpose;
  limit?: number;
}): Promise<MatchableValuer[]> {
  const rows = await prisma.valuer.findMany({
    where: { verificationStatus: "VERIFIED", active: true },
    orderBy: { createdAt: "asc" },
    take: 200,
  });

  return rows
    .map((v) => ({
      id: v.id,
      firmName: v.firmName,
      contactName: v.contactName,
      esvarbonNumber: v.esvarbonNumber,
      niesvNumber: v.niesvNumber,
      phone: v.phone,
      email: v.email,
      statesCovered: splitList(v.statesCovered),
      specialisms: splitList(v.specialisms),
    }))
    .filter((v) => v.statesCovered.includes(opts.state))
    // A firm that lists no specialisms takes anything; one that lists some is
    // taken at its word, so a probate matter is not sent to a firm that only
    // does mortgage work.
    .filter((v) => !opts.purpose || !v.specialisms.length || v.specialisms.includes(opts.purpose))
    .slice(0, opts.limit ?? 10);
}

/** Whether anyone can serve this state at all — drives honest UI copy. */
export async function hasCoverage(state: string): Promise<boolean> {
  const matches = await matchValuers({ state, limit: 1 });
  return matches.length > 0;
}

export type ReferralContext = {
  state: string;
  area: string;
  propertyType: string;
  bedrooms: number | null;
  /** The benchmark we produced, if the referral came from a price check. */
  benchmarkMedian: number | null;
  askingPrice: number | null;
};

/**
 * The context a referral carries over from a price check.
 *
 * Deliberately a handful of fields rather than the whole row: the valuer needs
 * to know what the person was quoted and what the market looked like, and
 * nothing about who else contributed evidence. It also makes the handover
 * honest — here is market information, which is not a valuation, and that is
 * exactly why you are being asked.
 */
export async function referralContextFromPriceCheck(
  priceCheckId: string,
): Promise<ReferralContext | null> {
  const check = await prisma.priceCheck.findUnique({
    where: { id: priceCheckId },
    select: {
      state: true,
      area: true,
      propertyType: true,
      bedrooms: true,
      benchmarkMedian: true,
      askingPrice: true,
    },
  });
  if (!check) return null;
  return {
    state: check.state,
    area: check.area,
    propertyType: check.propertyType,
    bedrooms: check.bedrooms,
    benchmarkMedian: check.benchmarkMedian,
    askingPrice: check.askingPrice,
  };
}
