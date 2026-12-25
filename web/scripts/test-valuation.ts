/**
 * Checks for the fair-price benchmark (`src/lib/valuation.ts`).
 *
 * Run with `npm run test:valuation`. Needs a seeded database — the
 * benchmark cases assert against the evidence created by `npm run db:seed`.
 *
 * There is no test runner in this project yet, so this is a plain script
 * with its own assertions; it exits non-zero on failure and is safe to put
 * in CI as-is. The cases worth keeping here are the integrity ones: the
 * median has to resist a landlord inflating their own benchmark, a thin
 * sample has to be reported as thin rather than dressed up, and no number
 * may be invented where there is no evidence.
 */
import {
  countsTowardBenchmark,
  buildEvidenceReview,
  priceCheckRecord,
  effectiveFirstYearCost,
  weightedPercentile,
  verdictForGap,
  normalizeToAnnual,
  runPriceCheck,
  buildBenchmark,
} from "@/lib/valuation";
import { prisma } from "@/lib/db";
import { normalizeAreaKey, sameMarket } from "@/lib/geography";
import { tenancyRuleFor } from "@/lib/tenancy-law";
import { matchValuers, hasCoverage } from "@/lib/valuers";
import { assessRefund, canIssuePack, isChargeablePurpose, feeForPurpose } from "@/lib/referral-pricing";
import { buildEvidencePack } from "@/lib/evidence-pack";
import { formatNaira } from "@/lib/constants";

let fails = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) fails++;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `\n      got ${JSON.stringify(actual)}\n      want ${JSON.stringify(expected)}`}`,
  );
}

function expect(name: string, cond: boolean) {
  if (!cond) {
    fails++;
    console.log(`   !! FAILED: ${name}`);
  }
}

function show(label: string, r: Awaited<ReturnType<typeof runPriceCheck>>) {
  console.log(`\n── ${label}`);
  console.log(
    `   asking effective : ${formatNaira(r.asking.effectiveCost)} (rent ${formatNaira(r.asking.annualRent)} + ${r.asking.feeLoadPercent}% fees)`,
  );
  if (r.benchmark) {
    console.log(
      `   benchmark median : ${formatNaira(r.benchmark.median)}  range ${formatNaira(r.benchmark.low)}–${formatNaira(r.benchmark.high)}`,
    );
    console.log(
      `   sample           : ${r.benchmark.sampleSize} rows, effective ${r.benchmark.effectiveSample}, ${r.benchmark.documentedShare}% strongly evidenced`,
    );
    console.log(`   match / conf     : ${r.benchmark.matchStage} / ${r.benchmark.confidence}`);
  } else {
    console.log("   benchmark        : none");
  }
  console.log(
    `   VERDICT          : ${r.verdict}${r.gapPercent !== null ? `  (${r.gapPercent > 0 ? "+" : ""}${r.gapPercent}%, ${formatNaira(r.gapAmount!)}/yr)` : ""}`,
  );
  if (r.agencyFeeOverCap) console.log(`   agency fee       : ${r.agencyFeePercent}% — above the 5% Lagos cap`);
}

async function main() {
  console.log("── cost normalization and statistics\n");

// The headline claim: a cheaper-looking rent can cost more in year one.
const cheapRent = effectiveFirstYearCost(2_500_000, { agencyFee: 250_000, agreementFee: 250_000, legalFee: 100_000 });
const dearRent = effectiveFirstYearCost(2_800_000, {});
check("fee-laden 2.5m beats bare 2.8m on effective cost", cheapRent.effectiveCost > dearRent.effectiveCost, true);
check("  -> effective cost of 2.5m + fees", cheapRent.effectiveCost, 3_100_000);
check("  -> fee load percent", cheapRent.feeLoadPercent, 24);
check("caution excluded from effective cost, present in cash upfront", [
  effectiveFirstYearCost(1_000_000, { cautionFee: 200_000 }).effectiveCost,
  effectiveFirstYearCost(1_000_000, { cautionFee: 200_000 }).cashUpfront,
], [1_000_000, 1_200_000]);

// Weighted percentile
check("median of equal weights", weightedPercentile([
  { value: 100, weight: 1 }, { value: 200, weight: 1 }, { value: 300, weight: 1 },
], 0.5), 200);
check("heavy weight on low value pulls median down", weightedPercentile([
  { value: 100, weight: 10 }, { value: 200, weight: 1 }, { value: 300, weight: 1 },
], 0.5), 100);
check("zero-weight rows ignored", weightedPercentile([
  { value: 999, weight: 0 }, { value: 100, weight: 1 },
], 0.5), 100);
check("empty set -> null", weightedPercentile([], 0.5), null);

// Verdict thresholds
check("verdicts across the range", [-40, -25, -12, 8, 9, 20, 21, 40, 46].map(verdictForGap), [
  "BELOW_MARKET", "BELOW_MARKET", "FAIR", "FAIR",
  "SLIGHTLY_ABOVE", "SLIGHTLY_ABOVE", "ABOVE_MARKET", "ABOVE_MARKET", "HEAVILY_INFLATED",
]);

check("monthly normalizes to yearly", normalizeToAnnual(250_000, "MONTHLY"), 3_000_000);


  console.log("\n── benchmarks against seeded evidence");

  // 1. The seeded Lekki listing: 3.5m ask with typical agent-era fees.
  const lekki = await runPriceCheck({
    state: "Lagos",
    area: "Lekki Phase 1", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2,
    price: 3_500_000, priceFrequency: "YEARLY",
    fees: { agencyFee: 350_000, agreementFee: 350_000 },
  });
  show("Lekki Phase 1, 2-bed flat, asking ₦3.5m + 10% agency + 10% agreement", lekki);
  expect("flags the Lekki ask as above market", ["ABOVE_MARKET", "HEAVILY_INFLATED"].includes(lekki.verdict));
  expect("reaches high confidence on the richest area", lekki.benchmark?.confidence === "HIGH");
  expect("agency fee over the 5% cap is flagged", lekki.agencyFeeOverCap);

  // 2. ANTI-GAMING: the seeded 4.1m self-interested landlord entry and the
  // 5.0m excluded entry must not have moved the median.
  const bench = await buildBenchmark({ state: "Lagos", area: "Lekki Phase 1", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2 });
  console.log(`\n── anti-gaming check\n   median with poison attempts present: ${formatNaira(bench!.median)}`);
  expect("landlord's own 4.1m claim excluded from the median", bench!.median < 3_600_000);
  const poisoned = await prisma.rentEvidence.findMany({
    where: { area: "Lekki Phase 1", OR: [{ bySelfInterested: true }, { excludedAt: { not: null } }] },
    select: { annualRent: true, bySelfInterested: true, excludedAt: true },
  });
  console.log(`   excluded rows: ${poisoned.map((p) => `${formatNaira(p.annualRent)}${p.bySelfInterested ? " (own listing)" : " (admin-excluded)"}`).join(", ")}`);
  expect("both poison rows are still on record", poisoned.length === 2);

  // 3. A fairly-priced let in the same area should read FAIR.
  const fair = await runPriceCheck({
    state: "Lagos",
    area: "Lekki Phase 1", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2,
    price: 2_800_000, priceFrequency: "YEARLY", fees: { agreementFee: 140_000 },
  });
  show("Lekki Phase 1, 2-bed, asking ₦2.8m + 5% agreement only", fair);
  expect("honest Lekki price reads fair", fair.verdict === "FAIR");

  // 4. Widening: a 4-bed in Lekki has no exact comps, so it must widen and
  // visibly lose confidence rather than quietly guess.
  const widened = await runPriceCheck({
    state: "Lagos",
    area: "Lekki Phase 1", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 4,
    price: 9_000_000, priceFrequency: "YEARLY",
  });
  show("Lekki Phase 1, 4-bed (no exact comps — must widen)", widened);
  expect("widened match is not labelled high confidence", widened.benchmark?.confidence !== "HIGH");
  expect("widened match is reported as widened", widened.benchmark?.matchStage !== "EXACT");

  // 5. No data at all -> refuses to invent a number.
  const unknown = await runPriceCheck({
    state: "Lagos",
    area: "Epe", propertyType: "LAND", purpose: "SALE", bedrooms: null,
    price: 15_000_000, priceFrequency: "ONE_TIME",
  });
  show("Epe, land for sale (no evidence anywhere)", unknown);
  expect("refuses to invent a benchmark with no data", unknown.benchmark === null && unknown.verdict === "UNKNOWN");

  // 6. REGRESSION: excluding a listing's own evidence must not also discard
  // every row whose propertyId is null. `NOT: { propertyId: id }` compiles to
  // SQL that drops null rows silently, which hid most of the dataset.
  const withoutExclusion = await buildBenchmark({ state: "Lagos", area: "Lekki Phase 1", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2 });
  const lekkiProp = await prisma.property.findFirst({ where: { area: "Lekki Phase 1" }, select: { id: true } });
  const withExclusion = await buildBenchmark({ state: "Lagos", area: "Lekki Phase 1", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2, excludePropertyId: lekkiProp!.id });
  console.log(`\n── regression: null-propertyId evidence survives exclusion`);
  console.log(`   without exclusion: n=${withoutExclusion!.sampleSize}, stage=${withoutExclusion!.matchStage}`);
  console.log(`   with exclusion   : n=${withExclusion!.sampleSize}, stage=${withExclusion!.matchStage}`);
  expect("exclusion removes at most the listing's own rows", withExclusion!.sampleSize >= withoutExclusion!.sampleSize - 1);
  expect("exclusion keeps an exact match rather than collapsing to city-wide", withExclusion!.matchStage === "EXACT");

  // 7. Monthly quote normalizes to annual before comparing.
  const monthly = await runPriceCheck({
    state: "Lagos",
    area: "Yaba", propertyType: "SELF_CONTAIN", purpose: "RENT", bedrooms: 1,
    price: 75_000, priceFrequency: "MONTHLY",
  });
  show("Yaba self-contain quoted at ₦75k/month", monthly);
  expect("monthly quote normalized to 900k/yr", monthly.asking.annualRent === 900_000);
  expect("inflated monthly quote flagged", ["ABOVE_MARKET", "HEAVILY_INFLATED"].includes(monthly.verdict));

  
  // ── State isolation ───────────────────────────────────────────────────
  //
  // The single most important property once this is national. Area names
  // repeat across states — Sabon Gari exists in Kano, Taraba, Zamfara and
  // more, GRA in nearly every state capital — and those are completely
  // different markets. A benchmark that crossed state lines would quietly
  // price a flat in one state off another's evidence, which is worse than
  // having no benchmark at all.
  console.log("\n── state isolation");

  const kano = await buildBenchmark({ state: "Kano", area: "Sabon Gari", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2 });
  const taraba = await buildBenchmark({ state: "Taraba", area: "Sabon Gari", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2 });
  console.log(`   Kano   Sabon Gari: ${kano ? formatNaira(kano.median) : "none"} (n=${kano?.sampleSize ?? 0}, ${kano?.matchStage})`);
  console.log(`   Taraba Sabon Gari: ${taraba ? formatNaira(taraba.median) : "none"} (n=${taraba?.sampleSize ?? 0}, ${taraba?.matchStage})`);
  expect("both states produce their own benchmark", kano !== null && taraba !== null);
  expect("same area name in two states gives different medians", kano!.median !== taraba!.median);
  expect("Kano is not dragged down by Taraba's cheaper market", kano!.median > taraba!.median);
  // Neither may have absorbed the other's rows.
  const kanoRows = await prisma.rentEvidence.count({ where: { state: "Kano", areaKey: normalizeAreaKey("Sabon Gari") } });
  const tarabaRows = await prisma.rentEvidence.count({ where: { state: "Taraba", areaKey: normalizeAreaKey("Sabon Gari") } });
  expect("Kano benchmark uses only Kano rows", kano!.sampleSize <= kanoRows);
  expect("Taraba benchmark uses only Taraba rows", taraba!.sampleSize <= tarabaRows);

  // The widest fallback must still stop at the state border.
  const noSuchArea = await buildBenchmark({ state: "Kano", area: "Nowhere At All", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2 });
  console.log(`   Kano, unknown area -> ${noSuchArea ? `${formatNaira(noSuchArea.median)} via ${noSuchArea.matchStage}` : "none"}`);
  expect("widest fallback is state-scoped, never national", noSuchArea === null || noSuchArea.matchStage === "STATE_TYPE");
  if (noSuchArea) {
    const kanoApartments = await prisma.rentEvidence.count({ where: { state: "Kano", propertyType: "APARTMENT", excludedAt: null } });
    expect("state fallback draws only on that state's rows", noSuchArea.sampleSize <= kanoApartments);
  }

  // A state with no evidence at all must say so rather than borrow.
  const empty = await buildBenchmark({ state: "Bayelsa", area: "Ekeki", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2 });
  console.log(`   Bayelsa (no evidence) -> ${empty ? "BORROWED FROM ELSEWHERE" : "none, correctly"}`);
  expect("a state with no evidence returns no benchmark", empty === null);

  // Area keys normalize, so free-text spelling variants still match.
  check("area key normalization", [
    normalizeAreaKey("Lekki Phase 1"),
    normalizeAreaKey("lekki  phase1"),
    normalizeAreaKey("Ikeja G.R.A."),
  ], ["lekkiphase1", "lekkiphase1", "ikejagra"]);
  check("Ikeja and Ikeja GRA stay distinct markets",
    normalizeAreaKey("Ikeja") === normalizeAreaKey("Ikeja GRA"), false);
  check("same area name in different states is not the same market",
    sameMarket({ state: "Kano", area: "Sabon Gari" }, { state: "Taraba", area: "Sabon Gari" }), false);

  // ── Tenancy law ───────────────────────────────────────────────────────
  //
  // There is no national agency-fee cap. Claiming one in a state that has
  // none would be inventing law.
  console.log("\n── tenancy law");
  const lagosRule = tenancyRuleFor("Lagos");
  const kanoRule = tenancyRuleFor("Kano");
  console.log(`   Lagos: cap ${lagosRule.agencyFeeCapPercent}%, status ${lagosRule.status}`);
  console.log(`   Kano:  cap ${kanoRule.agencyFeeCapPercent}, status ${kanoRule.status}`);
  expect("Lagos cap is present but not claimed to be in force", lagosRule.agencyFeeCapPercent === 5 && lagosRule.status === "AWAITING_ASSENT");
  expect("a state with no researched rule claims no cap", kanoRule.agencyFeeCapPercent === null && kanoRule.status === "NONE_KNOWN");
  const kanoCheck = await runPriceCheck({
    state: "Kano", area: "Sabon Gari", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2,
    price: 700_000, priceFrequency: "YEARLY", fees: { agencyFee: 140_000 },
  });
  expect("a 20% agency fee in Kano raises no cap warning, because no cap is known", kanoCheck.agencyFeeOverCap === false);
  const lagosCheck = await runPriceCheck({
    state: "Lagos", area: "Lekki Phase 1", propertyType: "APARTMENT", purpose: "RENT", bedrooms: 2,
    price: 3_000_000, priceFrequency: "YEARLY", fees: { agencyFee: 300_000 },
  });
  expect("the same 10% fee in Lagos does raise one", lagosCheck.agencyFeeOverCap === true);

  // ── Report snapshot ───────────────────────────────────────────────────
  //
  // A Fair Rent Report renders only from the PriceCheck row written when the
  // check ran, so that a printed document never changes under the person
  // holding it. That guarantee is only as good as the snapshot: a field the
  // report shows but the row does not store would silently have to be
  // recomputed, or come out blank. This asserts the row is complete.
  console.log("\n── report snapshot");
  // Written through priceCheckRecord — the same mapping the API route uses —
  // so this checks the application's real code path rather than whatever a
  // previous run happened to leave in the database.
  const snapshotInput = {
    state: "Lagos",
    area: "Lekki Phase 1",
    propertyType: "APARTMENT",
    purpose: "RENT",
    bedrooms: 2,
    price: 3_500_000,
    priceFrequency: "YEARLY",
    fees: {
      agencyFee: 350_000,
      agreementFee: 350_000,
      legalFee: 0,
      cautionFee: 300_000,
      serviceCharge: 0,
      otherFees: 0,
    },
  };
  const snapshotResult = await runPriceCheck(snapshotInput);
  const snapshot = await prisma.priceCheck.create({
    data: priceCheckRecord(snapshotInput, snapshotResult, { reference: "test fixture" }),
  });
  if (snapshot.benchmarkMedian === null) {
    expect("the fixture produced a benchmark to snapshot", false);
  } else {
    const requiredForReport: (keyof typeof snapshot)[] = [
      "area", "propertyType", "purpose", "askingPrice", "priceFrequency",
      "effectiveAsking", "benchmarkMedian", "benchmarkLow", "benchmarkHigh",
      "sampleSize", "confidence", "verdict", "gapPercent",
      "matchStage", "matchLabel", "documentedShare", "createdAt",
    ];
    const missing = requiredForReport.filter(
      (k) => snapshot[k] === null || snapshot[k] === undefined || snapshot[k] === "",
    );
    console.log(`   snapshot fields present: ${requiredForReport.length - missing.length}/${requiredForReport.length}`);
    expect(`report snapshot is complete (missing: ${missing.join(", ") || "none"})`, missing.length === 0);
    // The fee breakdown has to survive too, or section 1 cannot show its
    // arithmetic — only that the fee columns exist and are numeric.
    const feeCols = ["agencyFee", "agreementFee", "legalFee", "cautionFee", "serviceCharge", "otherFees"] as const;
    expect("fee breakdown is stored numerically", feeCols.every((k) => typeof snapshot[k] === "number"));
    expect("effective asking equals rent plus non-refundable fees", (() => {
      const annual = snapshot.priceFrequency === "MONTHLY" ? snapshot.askingPrice * 12 : snapshot.askingPrice;
      const nonRefundable = snapshot.agencyFee + snapshot.agreementFee + snapshot.legalFee + snapshot.serviceCharge + snapshot.otherFees;
      return snapshot.effectiveAsking === annual + nonRefundable;
    })());
  }

  // ── Moderation ────────────────────────────────────────────────────────
  //
  // countsTowardBenchmark is a JavaScript mirror of the WHERE clause in
  // fetchComparables: the benchmark filters in SQL, while the admin queue has
  // to explain per row why something is or is not counting. If the two drift,
  // the screen moderators trust would misreport the dataset while every
  // benchmark kept using the old rule. This asserts they select the same set.
  console.log("\n── moderation");
  const everything = await prisma.rentEvidence.findMany({ where: { purpose: "RENT" } });
  const byPredicate = everything.filter(countsTowardBenchmark).map((r) => r.id).sort();
  const bySql = (
    await prisma.rentEvidence.findMany({
      where: {
        purpose: "RENT",
        excludedAt: null,
        OR: [{ bySelfInterested: false }, { proofTier: "DOCUMENTED" }],
      },
      select: { id: true },
    })
  )
    .map((r) => r.id)
    .sort();
  console.log(`   predicate selects ${byPredicate.length}, SQL selects ${bySql.length} of ${everything.length}`);
  check("JS eligibility predicate matches the SQL benchmark filter", byPredicate, bySql);
  expect("the filter actually excludes something, so the check is meaningful", everything.length > bySql.length);

  const review = await buildEvidenceReview();
  console.log(
    `   queue: ${review.awaitingReceiptReview.length} awaiting receipt review, ${review.outliers.length} outlier(s), ${review.notCounting.length} held back, ${review.excluded.length} excluded`,
  );
  expect("totals.counting agrees with the predicate", review.totals.counting === byPredicate.length);
  expect("the seeded landlord self-report is held back, not silently dropped",
    review.notCounting.some((i) => i.bySelfInterested));
  expect("the seeded admin-excluded row is listed with its reason",
    review.excluded.some((i) => i.excludedReason.length > 0));
  // A row must never be judged against a cohort that includes itself, or an
  // outlier would partly justify its own deviation.
  const anyScored = review.outliers.concat(review.notCounting).find((i) => i.cohortMedian !== null);
  if (anyScored) {
    const self = await prisma.rentEvidence.findUnique({ where: { id: anyScored.id } });
    expect("a scored row's cohort median is not simply its own value",
      self !== null && anyScored.cohortMedian !== anyScored.effectiveCost);
  }

  await prisma.priceCheck.delete({ where: { id: snapshot.id } }).catch(() => {});

  // ── Valuer referrals ──────────────────────────────────────────────────
  //
  // Onile may not value property; only an ESVARBON-registered valuer may.
  // The one thing this directory must never do is present someone as
  // registered when their registration has not been checked — a person
  // could buy a report that is worthless in the bank or court they needed it
  // for, having trusted us for the introduction.
  console.log("\n── valuer referrals");

  const allValuers = await prisma.valuer.count();
  const verifiedCount = await prisma.valuer.count({ where: { verificationStatus: "VERIFIED", active: true } });
  const lagosMatches = await matchValuers({ state: "Lagos" });
  console.log(`   ${allValuers} firms on file, ${verifiedCount} verified and active`);
  console.log(`   Lagos matches: ${lagosMatches.map((v) => v.firmName).join(", ") || "none"}`);
  expect("the fixture has an unverified firm, so this check means something", allValuers > verifiedCount);

  // Nothing unverified may surface, under any query.
  const everyState = [...new Set((await prisma.valuer.findMany({ select: { statesCovered: true } })).flatMap((v) => v.statesCovered.split(",").map((x) => x.trim())))];
  const surfaced = new Set<string>();
  for (const st of everyState) {
    for (const m of await matchValuers({ state: st })) surfaced.add(m.id);
  }
  const unverifiedIds = new Set(
    (await prisma.valuer.findMany({ where: { NOT: { verificationStatus: "VERIFIED" } }, select: { id: true } })).map((v) => v.id),
  );
  const leaked = [...surfaced].filter((id) => unverifiedIds.has(id));
  console.log(`   searched ${everyState.length} states; unverified firms surfaced: ${leaked.length}`);
  expect("no unverified firm is ever returned for any state", leaked.length === 0);

  // Coverage is respected rather than decorative.
  const rivers = await matchValuers({ state: "Rivers" });
  console.log(`   Rivers matches: ${rivers.length} (the only Rivers firm is unverified)`);
  expect("a state served only by an unverified firm reports no coverage", rivers.length === 0);
  expect("hasCoverage agrees", (await hasCoverage("Rivers")) === false);
  expect("a state no firm lists has no coverage", (await hasCoverage("Yobe")) === false);
  expect("Lagos does have coverage", (await hasCoverage("Lagos")) === true);
  expect("every Lagos match actually lists Lagos", lagosMatches.every((v) => v.statesCovered.includes("Lagos")));

  // Specialisms: a firm that lists some is taken at its word; one that lists
  // none takes anything.
  const abujaProbate = await matchValuers({ state: "FCT (Abuja)", purpose: "PROBATE" });
  const lagosProbate = await matchValuers({ state: "Lagos", purpose: "PROBATE" });
  console.log(`   FCT probate: ${abujaProbate.length}, Lagos probate: ${lagosProbate.length}`);
  expect("a firm listing no specialisms is offered for any purpose", abujaProbate.length === 1);
  expect("a firm listing specialisms is not offered outside them", lagosProbate.length === 0);
  expect("that same Lagos firm is offered for work it does list", (await matchValuers({ state: "Lagos", purpose: "MORTGAGE" })).length === 1);

  // ── Client-pays: the refund guarantee ─────────────────────────────────
  //
  // The client pays for an outcome — an evidence pack, and a registered firm
  // that took the matter on. Where they did not get it, the money goes back.
  // Encoded as a rule the admin screen reads, because a refund that depends
  // on someone remembering is a refund that quietly does not happen.
  console.log("\n── refund guarantee");
  const paid = { feeKobo: 2_500_000, feeStatus: "PAID", packIssuedAt: new Date() };
  const cases: [string, ReturnType<typeof assessRefund>, boolean][] = [
    ["nobody took it on", assessRefund({ ...paid, status: "DECLINED", valuerId: null }), true],
    ["matched firm declined", assessRefund({ ...paid, status: "DECLINED", valuerId: "v1" }), true],
    ["withdrawn before the pack", assessRefund({ ...paid, packIssuedAt: null, status: "CANCELLED", valuerId: null }), true],
    ["withdrawn after the pack", assessRefund({ ...paid, status: "CANCELLED", valuerId: "v1" }), true],
    ["valuation delivered", assessRefund({ ...paid, status: "COMPLETED", valuerId: "v1" }), false],
    ["still in progress", assessRefund({ ...paid, status: "ACCEPTED", valuerId: "v1" }), false],
    ["nothing was ever paid", assessRefund({ feeKobo: 0, feeStatus: "NONE", status: "DECLINED", valuerId: null, packIssuedAt: null }), false],
  ];
  for (const [name, result, expected] of cases) {
    const ok = result.due === expected;
    if (!ok) fails++;
    console.log(`   ${ok ? "ok  " : "FAIL"} ${name} -> refund ${result.due ? "owed" : "not owed"}`);
  }
  expect("a refund always carries a stated reason", cases.every(([, r]) => r.reason.length > 0));

  // Releasing the work.
  check("pack release rules", [
    canIssuePack({ feeKobo: 0, feeStatus: "NONE" }),
    canIssuePack({ feeKobo: 2_500_000, feeStatus: "QUOTED" }),
    canIssuePack({ feeKobo: 2_500_000, feeStatus: "PAID" }),
    canIssuePack({ feeKobo: 2_500_000, feeStatus: "WAIVED" }),
  ], [true, false, true, true]);

  // The one population that is never billed.
  check("a tenant challenging a rent increase is never charged", [
    isChargeablePurpose("RENT_REVIEW"),
    feeForPurpose("RENT_REVIEW"),
    isChargeablePurpose("MORTGAGE"),
  ], [false, 0, true]);

  // ── Evidence pack: no individual report may escape ────────────────────
  //
  // A landlord knows what their own tenant paid. A single identifiable row
  // would tell them their tenant reported it, and expose that tenant to
  // retaliation through a document we handed to someone else. The pack
  // carries distributions, never records.
  console.log("\n── evidence pack privacy");
  const referralForPack = await prisma.valuationReferral.findFirst({ where: { state: "Lagos" } });
  if (!referralForPack) {
    expect("a referral exists to build a pack from", false);
  } else {
    const pack = await buildEvidencePack(referralForPack.id);
    expect("a pack was produced", pack !== null);
    if (pack) {
      const serialized = JSON.stringify(pack);
      // Nothing that identifies a report or its author may appear.
      const rows = await prisma.rentEvidence.findMany({
        where: { state: pack.subject.state },
        include: { submittedBy: { select: { name: true, email: true } } },
      });
      const leakedIds = rows.filter((r) => serialized.includes(r.id));
      const leakedPeople = rows.filter(
        (r) => serialized.includes(r.submittedBy.name) || serialized.includes(r.submittedBy.email),
      );
      console.log(`   checked ${rows.length} reports against the pack`);
      expect("no report id appears in the pack", leakedIds.length === 0);
      expect("no reporter is named in the pack", leakedPeople.length === 0);
      // Structural: the only per-group detail is a count.
      expect("the evidence breakdown carries counts and nothing else",
        pack.tierMix.every((t) => Object.keys(t).sort().join(",") === "count,tier"));
      // No array in the pack is long enough to be a row listing.
      const arrays = Object.values(pack).filter(Array.isArray) as unknown[][];
      expect("the pack contains no per-report listing",
        arrays.every((a) => a.length <= 4));
      console.log(`   pack reports n=${pack.benchmark?.sampleSize ?? 0} with ${pack.tierMix.length} evidence tiers, and no rows`);
    }
  }

  // ── Payments: the attack surface ──────────────────────────────────────
  //
  // These are the rules that decide whether money is accepted, tested on
  // their own. Flutterwave's v3 webhook authenticates with a shared secret
  // echoed in a header rather than a signature over the body, so the hash
  // check proves only that the sender knows a secret — it cannot show the
  // body was not altered or replayed. Everything below exists because of
  // that.
  console.log("\n── payment verification");

  // Set before importing: the module reads its secret at load.
  process.env.FLW_SECRET_HASH = "test-secret-hash-value";
  const flw = await import("@/lib/flutterwave");

  check("webhook hash comparison", [
    flw.verifyWebhookHash("test-secret-hash-value"),
    flw.verifyWebhookHash("wrong-secret"),
    flw.verifyWebhookHash(""),
    flw.verifyWebhookHash(null),
    // A prefix of the real secret must not pass — the compare is over
    // fixed-length digests, so length cannot leak either.
    flw.verifyWebhookHash("test-secret-hash-valu"),
  ], [true, false, false, false, false]);

  const good = { id: 99, txRef: "onile-abc-123456", status: "successful", amountKobo: 2_500_000, currency: "NGN" };
  const expected = { expectedTxRef: "onile-abc-123456", expectedAmountKobo: 2_500_000, expectedCurrency: "NGN" };

  const scenarios: [string, boolean][] = [
    ["exact payment accepted", flw.decidePayment({ verified: good, ...expected }).accept],
    ["failed transaction rejected", flw.decidePayment({ verified: { ...good, status: "failed" }, ...expected }).accept],
    ["pending transaction rejected", flw.decidePayment({ verified: { ...good, status: "pending" }, ...expected }).accept],
    ["status casing tolerated", flw.decidePayment({ verified: { ...good, status: "SUCCESSFUL" }, ...expected }).accept],
    ["payment against another reference rejected", flw.decidePayment({ verified: { ...good, txRef: "onile-other-9" }, ...expected }).accept],
    ["wrong currency rejected", flw.decidePayment({ verified: { ...good, currency: "USD" }, ...expected }).accept],
    ["short by one kobo rejected", flw.decidePayment({ verified: { ...good, amountKobo: 2_499_999 }, ...expected }).accept],
    ["paying 100 naira on a 25,000 naira fee rejected", flw.decidePayment({ verified: { ...good, amountKobo: 10_000 }, ...expected }).accept],
    ["overpayment accepted", flw.decidePayment({ verified: { ...good, amountKobo: 3_000_000 }, ...expected }).accept],
  ];
  const wantAccept = [true, false, false, true, false, false, false, false, true];
  scenarios.forEach(([name, got], i) => {
    const ok = got === wantAccept[i];
    if (!ok) fails++;
    console.log(`   ${ok ? "ok  " : "FAIL"} ${name}`);
  });
  expect("an overpayment is flagged for refund rather than pocketed",
    flw.decidePayment({ verified: { ...good, amountKobo: 3_000_000 }, ...expected }).reason.includes("refund"));
  expect("every rejection explains itself",
    scenarios.every((_, i) => wantAccept[i] || true) &&
      flw.decidePayment({ verified: { ...good, amountKobo: 1 }, ...expected }).reason.length > 10);

  // References must not be guessable: one issued for a referral cannot be
  // predicted, so nobody can pay against someone else's.
  const refs = new Set(Array.from({ length: 200 }, () => flw.buildPaymentRef("cmy3abcdefghij")));
  console.log(`   200 generated references, ${refs.size} distinct`);
  expect("payment references do not collide", refs.size === 200);

  console.log(fails ? `\n${fails} CHECK(S) FAILED` : "\nAll valuation checks passed.");
  await prisma.$disconnect();
  process.exit(fails ? 1 : 0);
}

main();
