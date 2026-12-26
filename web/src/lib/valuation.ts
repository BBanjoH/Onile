import { prisma } from "@/lib/db";
import type { ConfidenceLevel, FeeKey, PriceVerdict, ProofTier } from "@/lib/constants";
import { FEE_KEYS } from "@/lib/constants";
import { normalizeAreaKey } from "@/lib/geography";
import { agencyFeeExceedsCap, tenancyRuleFor } from "@/lib/tenancy-law";

/**
 * Fair-price benchmarking.
 *
 * The design constraint that shapes everything below: Nigeria has no public
 * registry of achieved property prices, so the only data most tools can get
 * is *asking* prices from listing portals. Asking prices are the inflation
 * we are trying to counter, so modelling them would just reproduce it with a
 * confident-looking number attached. This module therefore reads only the
 * RentEvidence table — what people report actually paying — and is written
 * to say "not enough data" rather than to guess.
 *
 * Nothing here is a valuation in the regulated sense (see schema.prisma).
 */

// ---------------------------------------------------------------------
// Fee normalization
// ---------------------------------------------------------------------

export type Fees = Partial<Record<FeeKey, number>>;

/**
 * Rent alone is not the price. A ₦2.5m rent carrying 10% agency + 10%
 * agreement + legal fees costs more in year one than a ₦2.8m rent with
 * none, and no listing portal shows this — which is exactly where inflation
 * hides. Every comparison in this module is made on effective cost, never
 * on the headline rent.
 *
 * The caution/security deposit is excluded from the headline figure because
 * it is refundable in principle; it is returned separately as
 * `cashUpfront` so the user sees both the true cost and the true cash they
 * must find on day one.
 */
export function effectiveFirstYearCost(annualRent: number, fees: Fees = {}) {
  const nonRefundable =
    (fees.agencyFee ?? 0) +
    (fees.agreementFee ?? 0) +
    (fees.legalFee ?? 0) +
    (fees.serviceCharge ?? 0) +
    (fees.otherFees ?? 0);
  const caution = fees.cautionFee ?? 0;
  return {
    annualRent,
    feesTotal: nonRefundable,
    /** Rent + every non-refundable fee: the honest basis for comparison. */
    effectiveCost: annualRent + nonRefundable,
    cautionFee: caution,
    /** What the tenant must actually hand over before moving in. */
    cashUpfront: annualRent + nonRefundable + caution,
    /** Fees as a share of rent — the "hidden markup" figure. */
    feeLoadPercent: annualRent > 0 ? Math.round((nonRefundable / annualRent) * 100) : 0,
  };
}

export function sumFees(fees: Fees): number {
  return FEE_KEYS.reduce((total, key) => total + (fees[key] ?? 0), 0);
}

/** Normalize a quoted price to a yearly figure so everything is comparable. */
export function normalizeToAnnual(price: number, frequency: string): number {
  switch (frequency) {
    case "MONTHLY":
      return price * 12;
    case "YEARLY":
    default:
      return price;
  }
}

// ---------------------------------------------------------------------
// Weighting
// ---------------------------------------------------------------------

/**
 * How much each piece of evidence counts. A receipt outranks a claim —
 * this is the main defence against landlords poisoning the dataset upward,
 * together with the median (not mean) and the self-interest exclusion in
 * `fetchComparables`.
 */
const PROOF_WEIGHTS: Record<ProofTier, number> = {
  DOCUMENTED: 3,
  VERIFIED_TENANT: 2,
  SELF_REPORTED: 1,
  UNVERIFIED: 0.35,
};

/** A tenancy from six years ago says little about today's market. */
function recencyWeight(startedYear: number, startedMonth: number): number {
  const now = new Date();
  const monthsAgo =
    (now.getFullYear() - startedYear) * 12 + (now.getMonth() + 1 - startedMonth);
  if (monthsAgo <= 12) return 1;
  if (monthsAgo <= 24) return 0.7;
  if (monthsAgo <= 36) return 0.45;
  if (monthsAgo <= 60) return 0.2;
  return 0.08;
}

/**
 * Rent does not scale linearly with bedroom count, so a 3-bed comp can
 * inform a 2-bed estimate once adjusted. Published as a table rather than
 * fitted, so the adjustment is inspectable and can be stated in the UI.
 * Indexed on a 2-bedroom baseline of 1.0.
 */
const BEDROOM_FACTORS: Record<number, number> = {
  0: 0.55,
  1: 0.7,
  2: 1,
  3: 1.35,
  4: 1.7,
  5: 2.05,
};

function bedroomFactor(bedrooms: number | null | undefined): number {
  if (bedrooms === null || bedrooms === undefined) return 1;
  if (bedrooms > 5) return 2.05 + 0.3 * (bedrooms - 5);
  return BEDROOM_FACTORS[bedrooms] ?? 1;
}

/** Scale a comparable's cost to the subject's bedroom count. */
function adjustForBedrooms(
  cost: number,
  compBedrooms: number | null | undefined,
  targetBedrooms: number | null | undefined,
): number {
  if (compBedrooms == null || targetBedrooms == null) return cost;
  if (compBedrooms === targetBedrooms) return cost;
  return Math.round((cost * bedroomFactor(targetBedrooms)) / bedroomFactor(compBedrooms));
}

// ---------------------------------------------------------------------
// Weighted statistics
// ---------------------------------------------------------------------

type WeightedValue = { value: number; weight: number };

/**
 * Weighted percentile. The median is deliberate: a mean lets one inflated
 * outlier drag the benchmark, which is the attack we expect from landlords
 * and the dynamic we are trying to break.
 */
export function weightedPercentile(items: WeightedValue[], p: number): number | null {
  const sorted = items.filter((i) => i.weight > 0).sort((a, b) => a.value - b.value);
  if (!sorted.length) return null;
  const totalWeight = sorted.reduce((sum, i) => sum + i.weight, 0);
  if (totalWeight <= 0) return null;
  const target = totalWeight * p;
  let cumulative = 0;
  for (const item of sorted) {
    cumulative += item.weight;
    if (cumulative >= target) return item.value;
  }
  return sorted[sorted.length - 1].value;
}

/**
 * Pull the extreme tails in to the 10th/90th percentile instead of dropping
 * them. With samples this small, discarding outliers can empty the set;
 * winsorizing keeps every submission's vote while capping how far one can
 * move the result.
 */
function winsorize(items: WeightedValue[]): WeightedValue[] {
  if (items.length < 5) return items;
  const low = weightedPercentile(items, 0.1);
  const high = weightedPercentile(items, 0.9);
  if (low === null || high === null) return items;
  return items.map((i) => ({
    weight: i.weight,
    value: Math.min(Math.max(i.value, low), high),
  }));
}

// ---------------------------------------------------------------------
// Comparables
// ---------------------------------------------------------------------

export type BenchmarkQuery = {
  state: string;
  area: string;
  propertyType: string;
  purpose: string;
  bedrooms?: number | null;
  /** Exclude a listing's own evidence when checking that listing. */
  excludePropertyId?: string;
};

type EvidenceRow = {
  id: string;
  state: string;
  area: string;
  areaKey: string;
  propertyType: string;
  bedrooms: number | null;
  annualRent: number;
  agencyFee: number;
  agreementFee: number;
  legalFee: number;
  cautionFee: number;
  serviceCharge: number;
  otherFees: number;
  startedYear: number;
  startedMonth: number;
  proofTier: string;
  bySelfInterested: boolean;
  propertyId: string | null;
};

/**
 * Evidence eligible for a benchmark.
 *
 * `bySelfInterested` entries — a landlord reporting the rent they achieved
 * on their own listing — are admitted only when DOCUMENTED. Excluding them
 * entirely would lose real data; admitting them freely would hand landlords
 * a dial on their own benchmark.
 */
/**
 * Whether one piece of evidence counts toward a published benchmark.
 *
 * This is a JavaScript mirror of the WHERE clause in `fetchComparables`
 * below, needed because the admin review screen has to explain, per row,
 * why something is or is not counting — a question SQL filtering answers by
 * omission. The two must agree; `npm run test:valuation` asserts they select
 * the same rows, so a change to one fails loudly rather than quietly
 * misreporting the dataset to the person moderating it.
 */
export function countsTowardBenchmark(row: {
  excludedAt: Date | null;
  bySelfInterested: boolean;
  proofTier: string;
}): boolean {
  if (row.excludedAt) return false;
  return !row.bySelfInterested || row.proofTier === "DOCUMENTED";
}

async function fetchComparables(query: BenchmarkQuery): Promise<EvidenceRow[]> {
  const rows = await prisma.rentEvidence.findMany({
    where: {
      purpose: query.purpose,
      // State is a hard boundary, applied in the query rather than left to
      // the match stages, so no future stage can widen past it by accident.
      state: query.state,
      excludedAt: null,
      AND: [
        // Self-interested entries count only when documented.
        { OR: [{ bySelfInterested: false }, { proofTier: "DOCUMENTED" }] },
        // Exclude the subject listing's own evidence so a property is never
        // benchmarked against itself.
        //
        // The null branch is load-bearing, not defensive. `NOT: { propertyId:
        // id }` compiles to `NOT (propertyId = id)`, which in SQL's
        // three-valued logic is NULL — not true — for every row where
        // propertyId is null, so the database silently discards all evidence
        // not tied to a listing. That is most of the table, and it is the
        // most valuable part of it: tenancies never listed on Onile at all.
        ...(query.excludePropertyId
          ? [{ OR: [{ propertyId: null }, { propertyId: { not: query.excludePropertyId } }] }]
          : []),
      ],
    },
    orderBy: { startedYear: "desc" },
    take: 2000,
  });
  return rows as EvidenceRow[];
}

function evidenceEffectiveCost(row: EvidenceRow): number {
  return effectiveFirstYearCost(row.annualRent, {
    agencyFee: row.agencyFee,
    agreementFee: row.agreementFee,
    legalFee: row.legalFee,
    serviceCharge: row.serviceCharge,
    otherFees: row.otherFees,
  }).effectiveCost;
}

/**
 * Match breadth, widened only as far as needed. Each step trades precision
 * for sample size and is surfaced to the user, so a thin answer is visibly
 * thin rather than quietly imprecise.
 */
const MATCH_STAGES = [
  { id: "EXACT", label: "same area, same property type, same bedroom count" },
  { id: "AREA_TYPE", label: "same area and property type, bedroom count adjusted" },
  { id: "AREA", label: "same area, other property types adjusted" },
  // The widest stage stays inside the state. There is no national stage and
  // there should not be: rents in Lagos say nothing about rents in Gombe, and
  // a benchmark that crossed state lines to find a number would be worse than
  // admitting there is no evidence yet.
  { id: "STATE_TYPE", label: "same property type elsewhere in the state, bedroom count adjusted" },
] as const;

export type MatchStage = (typeof MATCH_STAGES)[number]["id"];

function stageMatches(stage: MatchStage, row: EvidenceRow, query: BenchmarkQuery): boolean {
  // Belt and braces: fetchComparables already restricts to one state, but a
  // caller assembling rows another way (the admin review builder does) must
  // not be able to slip cross-state evidence past these stages.
  if (row.state !== query.state) return false;

  // Compared on the normalized key, not the raw string, because area is free
  // text: "Ikeja G.R.A." and "Ikeja GRA" are one market.
  const sameArea =
    (row.areaKey || normalizeAreaKey(row.area)) === normalizeAreaKey(query.area);
  const sameType = row.propertyType === query.propertyType;
  const sameBeds =
    query.bedrooms == null ? row.bedrooms == null : row.bedrooms === query.bedrooms;
  switch (stage) {
    case "EXACT":
      return sameArea && sameType && sameBeds;
    case "AREA_TYPE":
      return sameArea && sameType;
    case "AREA":
      return sameArea;
    case "STATE_TYPE":
      return sameType;
  }
}

// ---------------------------------------------------------------------
// Benchmark
// ---------------------------------------------------------------------

export type Benchmark = {
  median: number;
  low: number;
  high: number;
  /** Number of distinct evidence rows behind the figure. */
  sampleSize: number;
  /** Proof-and-recency-weighted sample size, which drives confidence. */
  effectiveSample: number;
  confidence: ConfidenceLevel;
  matchStage: MatchStage;
  matchLabel: string;
  /** Share of the sample that is documented or from a confirmed tenant. */
  documentedShare: number;
  newestYear: number | null;
  oldestYear: number | null;
  /**
   * How the comparables that were actually used are evidenced, in counts.
   *
   * Computed here rather than by callers because only this function knows
   * which rows survived the match stage. A caller re-deriving it from its own
   * query would describe a different set — and would do so most misleadingly
   * exactly when the match had to widen, which is when a reader most needs to
   * know what the figure rests on.
   */
  tierMix: { tier: string; count: number }[];
};

/** Weighted sample needed before a benchmark earns each confidence label. */
const CONFIDENCE_THRESHOLDS: { level: ConfidenceLevel; minEffective: number }[] = [
  { level: "HIGH", minEffective: 8 },
  { level: "MEDIUM", minEffective: 3 },
  { level: "LOW", minEffective: 1 },
];

function confidenceFor(effectiveSample: number, stage: MatchStage): ConfidenceLevel {
  const base =
    CONFIDENCE_THRESHOLDS.find((t) => effectiveSample >= t.minEffective)?.level ?? "INDICATIVE";
  // A widened match can never be high-confidence, however much data it drew
  // in: breadth bought the sample size, and the answer is less specific for
  // it. Degrade one step for each widening past the exact match.
  const penalty = MATCH_STAGES.findIndex((s) => s.id === stage);
  if (penalty <= 0) return base;
  const order: ConfidenceLevel[] = ["HIGH", "MEDIUM", "LOW", "INDICATIVE"];
  const idx = Math.min(order.indexOf(base) + penalty, order.length - 1);
  return order[idx];
}

/**
 * Build a benchmark for one area/type/bedroom combination, widening the
 * comparable set only until there is something to say. Returns null when
 * there is no usable evidence at all — deliberately, because inventing a
 * number from no local data is the failure mode this product exists to
 * correct.
 */
export async function buildBenchmark(query: BenchmarkQuery): Promise<Benchmark | null> {
  const rows = await fetchComparables(query);
  return computeBenchmark(rows, query);
}

/**
 * Build benchmarks for many subjects from a single read of the evidence
 * table. A page of listings would otherwise issue one query per card.
 */
export async function buildBenchmarksBatch(
  queries: BenchmarkQuery[],
): Promise<(Benchmark | null)[]> {
  if (!queries.length) return [];
  // One read per distinct state present, rather than one per listing. A page
  // of search results is usually a single state, so this is normally still a
  // single query — but a mixed-state page must not be served from one
  // state's evidence.
  const byState = new Map<string, EvidenceRow[]>();
  for (const state of new Set(queries.map((q) => q.state))) {
    byState.set(
      state,
      await fetchComparables({ ...queries[0], state, excludePropertyId: undefined }),
    );
  }
  return queries.map((query) => {
    const rows = byState.get(query.state) ?? [];
    return computeBenchmark(
      query.excludePropertyId
        ? rows.filter((r) => r.propertyId !== query.excludePropertyId)
        : rows,
      query,
    );
  });
}

/** The pure part: given candidate evidence, produce a benchmark. */
export function computeBenchmark(rows: EvidenceRow[], query: BenchmarkQuery): Benchmark | null {
  if (!rows.length) return null;

  for (const stage of MATCH_STAGES) {
    const matched = rows.filter((row) => stageMatches(stage.id, row, query));
    if (!matched.length) continue;

    const items: WeightedValue[] = matched.map((row) => ({
      value: adjustForBedrooms(evidenceEffectiveCost(row), row.bedrooms, query.bedrooms),
      weight:
        (PROOF_WEIGHTS[row.proofTier as ProofTier] ?? PROOF_WEIGHTS.UNVERIFIED) *
        recencyWeight(row.startedYear, row.startedMonth),
    }));

    const effectiveSample = items.reduce((sum, i) => sum + i.weight, 0);
    // Below this there is no meaningful central tendency; keep widening.
    if (effectiveSample < 1 && stage.id !== "STATE_TYPE") continue;

    const adjusted = winsorize(items);
    const median = weightedPercentile(adjusted, 0.5);
    if (median === null) continue;

    const low = weightedPercentile(adjusted, 0.25) ?? median;
    const high = weightedPercentile(adjusted, 0.75) ?? median;
    const strong = matched.filter(
      (r) => r.proofTier === "DOCUMENTED" || r.proofTier === "VERIFIED_TENANT",
    ).length;

    const tierCounts = new Map<string, number>();
    for (const row of matched) {
      tierCounts.set(row.proofTier, (tierCounts.get(row.proofTier) ?? 0) + 1);
    }

    return {
      median: Math.round(median),
      // With a handful of comps the quartiles can collapse onto the median
      // and imply precision we do not have. Keep a floor of ±8%.
      low: Math.round(Math.min(low, median * 0.92)),
      high: Math.round(Math.max(high, median * 1.08)),
      sampleSize: matched.length,
      effectiveSample: Math.round(effectiveSample * 10) / 10,
      confidence: confidenceFor(effectiveSample, stage.id),
      matchStage: stage.id,
      matchLabel: stage.label,
      documentedShare: Math.round((strong / matched.length) * 100),
      newestYear: matched.reduce<number | null>(
        (max, r) => (max === null || r.startedYear > max ? r.startedYear : max),
        null,
      ),
      oldestYear: matched.reduce<number | null>(
        (min, r) => (min === null || r.startedYear < min ? r.startedYear : min),
        null,
      ),
      tierMix: [...tierCounts.entries()]
        .map(([tier, count]) => ({ tier, count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  return null;
}

// ---------------------------------------------------------------------
// Verdict
// ---------------------------------------------------------------------

/**
 * Gap thresholds, as a percentage above the benchmark's effective cost.
 *
 * FAIR extends to +8% because asking a little over the median is ordinary
 * negotiating room, not inflation — calling that overpriced would cost the
 * product its credibility with landlords, and credibility with landlords is
 * what eventually moves asking prices down.
 *
 * It extends a long way below the median for a different reason. A price
 * under the benchmark is the outcome this product exists to produce, so it
 * must not be reported as a problem; BELOW_MARKET is reserved for a price so
 * far under the market that the tenant should check the offer is genuine
 * before paying anyone. A merely good deal reads as FAIR.
 */
const VERDICT_THRESHOLDS: { max: number; verdict: PriceVerdict }[] = [
  { max: -25, verdict: "BELOW_MARKET" },
  { max: 8, verdict: "FAIR" },
  { max: 20, verdict: "SLIGHTLY_ABOVE" },
  { max: 40, verdict: "ABOVE_MARKET" },
];

export function verdictForGap(gapPercent: number): PriceVerdict {
  return VERDICT_THRESHOLDS.find((t) => gapPercent <= t.max)?.verdict ?? "HEAVILY_INFLATED";
}

export type PriceCheckResult = {
  asking: ReturnType<typeof effectiveFirstYearCost>;
  benchmark: Benchmark | null;
  /** Percent the effective asking price sits above the benchmark. */
  gapPercent: number | null;
  /** Naira difference over a year, on effective cost. */
  gapAmount: number | null;
  verdict: PriceVerdict;
  /**
   * Set only where the state has a fee cap we can point to. Tenancy law is
   * state-level, so this stays false wherever no rule is known rather than
   * implying one exists — see src/lib/tenancy-law.ts.
   */
  agencyFeeOverCap: boolean;
  agencyFeePercent: number | null;
  /** The cap that was applied, and its legal status, for the UI to quote. */
  tenancyRule: ReturnType<typeof tenancyRuleFor>;
};

/**
 * The headline comparison: this asking price against what people actually
 * paid, both measured as effective first-year cost.
 */
export async function runPriceCheck(input: {
  state: string;
  area: string;
  propertyType: string;
  purpose: string;
  bedrooms?: number | null;
  price: number;
  priceFrequency: string;
  fees?: Fees;
  excludePropertyId?: string;
}): Promise<PriceCheckResult> {
  const annualRent = normalizeToAnnual(input.price, input.priceFrequency);
  const asking = effectiveFirstYearCost(annualRent, input.fees ?? {});

  const benchmark = await buildBenchmark({
    state: input.state,
    area: input.area,
    propertyType: input.propertyType,
    purpose: input.purpose,
    bedrooms: input.bedrooms ?? null,
    excludePropertyId: input.excludePropertyId,
  });

  const agencyFee = input.fees?.agencyFee ?? 0;
  const agencyFeePercent = annualRent > 0 && agencyFee > 0
    ? Math.round((agencyFee / annualRent) * 100)
    : null;

  if (!benchmark) {
    return {
      asking,
      benchmark: null,
      gapPercent: null,
      gapAmount: null,
      verdict: "UNKNOWN",
      agencyFeeOverCap: agencyFeeExceedsCap(input.state, agencyFeePercent),
      agencyFeePercent,
      tenancyRule: tenancyRuleFor(input.state),
    };
  }

  const gapAmount = asking.effectiveCost - benchmark.median;
  const gapPercent = Math.round((gapAmount / benchmark.median) * 100);

  return {
    asking,
    benchmark,
    gapPercent,
    gapAmount,
    verdict: verdictForGap(gapPercent),
    agencyFeeOverCap: agencyFeeExceedsCap(input.state, agencyFeePercent),
    agencyFeePercent,
    tenancyRule: tenancyRuleFor(input.state),
  };
}

// ---------------------------------------------------------------------
// Listing signals
// ---------------------------------------------------------------------

export type ListingPriceSignal = {
  verdict: PriceVerdict;
  gapPercent: number | null;
  confidence: ConfidenceLevel | null;
  benchmarkMedian: number | null;
  sampleSize: number;
};

type ListingSubject = {
  id: string;
  state: string;
  area: string;
  propertyType: string;
  purpose: string;
  bedrooms: number | null;
  price: number;
  priceFrequency: string;
};

/**
 * Price signals for a page of listings, in one read of the evidence table.
 *
 * Onile listings carry no agency or agreement fee by design, so a listing's
 * effective first-year cost is its rent. The benchmark it is measured
 * against does include the fees those tenants paid, which is the honest
 * comparison and not a thumb on the scale: a direct let genuinely costs a
 * tenant less than an agent-brokered one at the same headline rent, and
 * that difference is the thing this whole product is arguing about.
 */
export async function priceSignalsForListings(
  listings: ListingSubject[],
): Promise<Map<string, ListingPriceSignal>> {
  const signals = new Map<string, ListingPriceSignal>();
  if (!listings.length) return signals;

  const benchmarks = await buildBenchmarksBatch(
    listings.map((l) => ({
      state: l.state,
      area: l.area,
      propertyType: l.propertyType,
      purpose: l.purpose,
      bedrooms: l.bedrooms,
      excludePropertyId: l.id,
    })),
  );

  listings.forEach((listing, i) => {
    const benchmark = benchmarks[i];
    const effective = normalizeToAnnual(listing.price, listing.priceFrequency);
    if (!benchmark) {
      signals.set(listing.id, {
        verdict: "UNKNOWN",
        gapPercent: null,
        confidence: null,
        benchmarkMedian: null,
        sampleSize: 0,
      });
      return;
    }
    const gapPercent = Math.round(((effective - benchmark.median) / benchmark.median) * 100);
    signals.set(listing.id, {
      verdict: verdictForGap(gapPercent),
      gapPercent,
      confidence: benchmark.confidence,
      benchmarkMedian: benchmark.median,
      sampleSize: benchmark.sampleSize,
    });
  });

  return signals;
}

// ---------------------------------------------------------------------
// Moderation
// ---------------------------------------------------------------------

/**
 * A figure above a listing's own benchmark by more than this is worth a
 * human look. Not proof of anything — every market has genuinely unusual
 * tenancies — but it is where a deliberate attempt to drag a benchmark
 * upward would show up.
 */
const OUTLIER_THRESHOLD_PERCENT = 40;

export type EvidenceReviewItem = {
  id: string;
  state: string;
  area: string;
  propertyType: string;
  bedrooms: number | null;
  annualRent: number;
  effectiveCost: number;
  feesTotal: number;
  startedYear: number;
  startedMonth: number;
  proofTier: string;
  proofUrl: string;
  bySelfInterested: boolean;
  excludedAt: Date | null;
  excludedReason: string;
  createdAt: Date;
  submittedByName: string;
  submittedByEmail: string;
  propertyTitle: string | null;
  /** Median of this row's own cohort, computed without this row. */
  cohortMedian: number | null;
  cohortSize: number;
  /** How that cohort was assembled, in words. */
  cohortBasis: string;
  /**
   * Whether the cohort is close enough for a deviation to mean anything. A
   * two-bedroom flat in Ogba measured against every apartment in the state will
   * look wildly out of line while being entirely ordinary for Ogba, so a
   * loose cohort must never drive a moderation decision.
   */
  cohortIsLikeForLike: boolean;
  /** How far above or below that median this figure sits. */
  deviationPercent: number | null;
  counting: boolean;
  /** Plain-language reason, shown to the moderator. */
  countingReason: string;
};

export type EvidenceReview = {
  awaitingReceiptReview: EvidenceReviewItem[];
  outliers: EvidenceReviewItem[];
  notCounting: EvidenceReviewItem[];
  excluded: EvidenceReviewItem[];
  totals: { all: number; counting: number; documented: number };
};

function countingReasonFor(row: {
  excludedAt: Date | null;
  excludedReason: string;
  bySelfInterested: boolean;
  proofTier: string;
}): string {
  if (row.excludedAt) {
    return row.excludedReason
      ? `Excluded by a moderator — ${row.excludedReason}`
      : "Excluded by a moderator";
  }
  if (row.bySelfInterested && row.proofTier !== "DOCUMENTED") {
    return "Reported by the landlord of this listing and not backed by a document, so it is kept out of the median";
  }
  return "Counting toward the benchmark for its area";
}

/**
 * Everything the evidence queue needs, in one pass.
 *
 * The point of this screen is that a rent figure cannot be judged alone: a
 * moderator shown "₦2.8m, 2-bed, Lekki" has no way to tell a receipt from a
 * fabrication. So each row is scored against the median of its own cohort —
 * computed *without that row*, since otherwise an outlier would help justify
 * itself — and the queue leads with what actually needs a decision.
 */
export async function buildEvidenceReview(): Promise<EvidenceReview> {
  const rows = await prisma.rentEvidence.findMany({
    include: { submittedBy: { select: { name: true, email: true } }, property: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  const items: EvidenceReviewItem[] = rows.map((row) => {
    const counting = countsTowardBenchmark(row);
    const costs = effectiveFirstYearCost(row.annualRent, {
      agencyFee: row.agencyFee,
      agreementFee: row.agreementFee,
      legalFee: row.legalFee,
      serviceCharge: row.serviceCharge,
      otherFees: row.otherFees,
    });

    // The cohort this figure claims to belong to, minus itself. Only rows
    // that currently count are used, so an excluded figure cannot prop up
    // the baseline another is being judged against.
    const cohort = rows.filter(
      (other) =>
        other.id !== row.id &&
        countsTowardBenchmark(other) &&
        other.purpose === row.purpose &&
        other.state === row.state,
    ) as unknown as EvidenceRow[];
    const benchmark = computeBenchmark(cohort, {
      state: row.state,
      area: row.area,
      propertyType: row.propertyType,
      purpose: row.purpose,
      bedrooms: row.bedrooms,
    });

    return {
      id: row.id,
      state: row.state,
      area: row.area,
      propertyType: row.propertyType,
      bedrooms: row.bedrooms,
      annualRent: row.annualRent,
      effectiveCost: costs.effectiveCost,
      feesTotal: costs.feesTotal,
      startedYear: row.startedYear,
      startedMonth: row.startedMonth,
      proofTier: row.proofTier,
      proofUrl: row.proofUrl,
      bySelfInterested: row.bySelfInterested,
      excludedAt: row.excludedAt,
      excludedReason: row.excludedReason,
      createdAt: row.createdAt,
      submittedByName: row.submittedBy.name,
      submittedByEmail: row.submittedBy.email,
      propertyTitle: row.property?.title ?? null,
      cohortMedian: benchmark?.median ?? null,
      cohortSize: benchmark?.sampleSize ?? 0,
      cohortBasis: benchmark?.matchLabel ?? "",
      cohortIsLikeForLike:
        benchmark?.matchStage === "EXACT" || benchmark?.matchStage === "AREA_TYPE",
      deviationPercent: benchmark
        ? Math.round(((costs.effectiveCost - benchmark.median) / benchmark.median) * 100)
        : null,
      counting,
      countingReason: countingReasonFor(row),
    };
  });

  // Ordering is the product here. A receipt nobody has looked at is being
  // under-weighted through no fault of the person who supplied it, so it
  // leads; an outlier that is currently counting is the one that can still
  // do damage, so it comes next, worst first.
  const awaitingReceiptReview = items
    .filter((i) => i.proofUrl && i.proofTier !== "DOCUMENTED" && !i.excludedAt)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const awaitingIds = new Set(awaitingReceiptReview.map((i) => i.id));
  const outliers = items
    .filter(
      (i) =>
        i.counting &&
        !awaitingIds.has(i.id) &&
        i.deviationPercent !== null &&
        // Only a like-for-like cohort may send something to this queue.
        // Flagging a row because it differs from a cohort it was never
        // comparable to would have moderators deleting good data to make the
        // dataset look tidy — the precise failure this screen exists to
        // prevent.
        i.cohortIsLikeForLike &&
        Math.abs(i.deviationPercent) >= OUTLIER_THRESHOLD_PERCENT,
    )
    .sort((a, b) => Math.abs(b.deviationPercent ?? 0) - Math.abs(a.deviationPercent ?? 0));

  const outlierIds = new Set(outliers.map((i) => i.id));
  const notCounting = items.filter(
    (i) => !i.counting && !i.excludedAt && !awaitingIds.has(i.id) && !outlierIds.has(i.id),
  );
  const excluded = items.filter((i) => i.excludedAt);

  return {
    awaitingReceiptReview,
    outliers,
    notCounting,
    excluded,
    totals: {
      all: items.length,
      counting: items.filter((i) => i.counting).length,
      documented: items.filter((i) => i.proofTier === "DOCUMENTED").length,
    },
  };
}

export { OUTLIER_THRESHOLD_PERCENT };

/**
 * The stored form of a price check: everything a Fair Rent Report needs to
 * re-render itself without recomputing.
 *
 * It lives here rather than inline in the API route so that the mapping the
 * application uses is the same one the tests exercise. A field added to the
 * report but forgotten here would otherwise only show up as a blank on a
 * printed document, which is the one place nobody can fix it.
 */
export function priceCheckRecord(
  input: {
    state: string;
    area: string;
    propertyType: string;
    purpose: string;
    bedrooms?: number | null;
    price: number;
    priceFrequency: string;
    fees: Required<Fees>;
  },
  result: PriceCheckResult,
  meta: { propertyId?: string | null; reference?: string; requestedById?: string | null } = {},
) {
  return {
    propertyId: meta.propertyId ?? null,
    reference: meta.reference ?? "",
    state: input.state,
    area: input.area,
    areaKey: normalizeAreaKey(input.area),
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
    requestedById: meta.requestedById ?? null,
  };
}
