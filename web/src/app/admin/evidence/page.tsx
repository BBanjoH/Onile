import {
  PROOF_TIER_LABELS,
  PROPERTY_TYPE_LABELS,
  formatNaira,
  type ProofTier,
  type PropertyType,
} from "@/lib/constants";
import {
  buildEvidenceReview,
  OUTLIER_THRESHOLD_PERCENT,
  type EvidenceReviewItem,
} from "@/lib/valuation";
import EvidenceReviewActions from "@/components/admin/EvidenceReviewActions";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const TIER_STYLES: Record<ProofTier, string> = {
  DOCUMENTED: "bg-brand-50 text-brand-700",
  VERIFIED_TENANT: "bg-blue-50 text-blue-700",
  SELF_REPORTED: "bg-gray-100 text-gray-700",
  UNVERIFIED: "bg-amber-50 text-amber-700",
};

/**
 * Deviation is the single most useful number on this screen, so it is
 * styled to be read at a glance: a figure far above its own cohort is where
 * an attempt to drag a benchmark upward would appear.
 */
function Deviation({ item }: { item: EvidenceReviewItem }) {
  if (item.deviationPercent === null || item.cohortMedian === null) {
    return (
      <span className="text-xs text-gray-500">
        No comparable evidence yet — nothing to judge this against
      </span>
    );
  }
  const d = item.deviationPercent;
  // A deviation from a loose cohort is not evidence of anything, so it is
  // never coloured as a warning — it is shown greyed out, with the basis
  // spelled out, so nobody acts on a comparison that was never like-for-like.
  const tone = !item.cohortIsLikeForLike
    ? "bg-gray-100 text-gray-500"
    : Math.abs(d) >= OUTLIER_THRESHOLD_PERCENT
      ? "bg-red-100 text-red-800"
      : Math.abs(d) >= 20
        ? "bg-amber-50 text-amber-800"
        : "bg-gray-100 text-gray-700";
  return (
    <span className="block space-y-1">
      <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${tone}`}>
        {d > 0 ? "+" : ""}
        {d}% vs {formatNaira(item.cohortMedian)} median of {item.cohortSize} other report
        {item.cohortSize === 1 ? "" : "s"}
      </span>
      <span className="block text-xs text-gray-500">
        {item.cohortIsLikeForLike ? (
          <>Compared against {item.cohortBasis}.</>
        ) : (
          <>
            Only comparable against {item.cohortBasis} — too loose a match to judge this figure by.
            More reports from {item.area} would be needed to say whether it is out of line.
          </>
        )}
      </span>
    </span>
  );
}

function EvidenceCard({ item }: { item: EvidenceReviewItem }) {
  const subject = [
    item.bedrooms == null ? null : item.bedrooms === 0 ? "Studio" : `${item.bedrooms}-bed`,
    PROPERTY_TYPE_LABELS[item.propertyType as PropertyType] ?? item.propertyType,
    `· ${item.area}, ${item.state}`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-gray-900">{subject}</p>
          <p className="text-xs text-gray-500">
            Tenancy began {MONTHS[item.startedMonth - 1]} {item.startedYear}
            {item.propertyTitle ? ` · on listing “${item.propertyTitle}”` : " · not tied to a listing"}
          </p>
        </div>
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium ${TIER_STYLES[item.proofTier as ProofTier] ?? "bg-gray-100 text-gray-700"}`}
        >
          {PROOF_TIER_LABELS[item.proofTier as ProofTier] ?? item.proofTier}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-gray-500">Rent reported</dt>
          <dd className="font-medium tabular-nums">{formatNaira(item.annualRent)}/yr</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">Fees on top</dt>
          <dd className="font-medium tabular-nums">
            {item.feesTotal > 0 ? formatNaira(item.feesTotal) : "none reported"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">True first-year cost</dt>
          <dd className="font-semibold tabular-nums">{formatNaira(item.effectiveCost)}</dd>
        </div>
      </dl>

      <div className="mt-3">
        <Deviation item={item} />
      </div>

      <p className="mt-2 text-xs text-gray-600">
        {item.counting ? "✓ " : "✕ "}
        {item.countingReason}
      </p>

      <p className="mt-1 text-xs text-gray-500">
        Submitted by {item.submittedByName} ({item.submittedByEmail}) on{" "}
        {item.createdAt.toLocaleDateString("en-NG")}
        {item.bySelfInterested && " · is the landlord of this listing"}
      </p>

      {item.proofUrl && (
        <a
          href={item.proofUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-sm text-brand-700 underline"
        >
          Open the receipt or tenancy agreement
        </a>
      )}

      <EvidenceReviewActions
        evidenceId={item.id}
        hasProof={Boolean(item.proofUrl)}
        isExcluded={Boolean(item.excludedAt)}
        isDocumented={item.proofTier === "DOCUMENTED"}
      />
    </div>
  );
}

function Queue({
  title,
  blurb,
  items,
  empty,
}: {
  title: string;
  blurb: string;
  items: EvidenceReviewItem[];
  empty: string;
}) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-gray-900">
        {title} ({items.length})
      </h2>
      <p className="mb-3 mt-1 text-sm text-gray-600">{blurb}</p>
      {items.length === 0 ? (
        <p className="text-sm text-gray-500">{empty}</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <EvidenceCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

export default async function AdminEvidencePage() {
  const review = await buildEvidenceReview();

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="font-semibold text-gray-900">The achieved-price dataset</h2>
        <p className="mt-1 text-sm text-gray-600">
          Every fair-price check and every Fair Rent Report rests on these reports, so what is
          excluded matters as much as what is kept. A rent figure cannot be judged on its own, so
          each one below is scored against the median of its own state, area and property type, worked
          out without that report, and the queue leads with whatever needs a decision.
        </p>
        <dl className="mt-3 grid grid-cols-3 gap-4 border-t border-gray-100 pt-3 text-sm">
          <div>
            <dt className="text-xs text-gray-500">Reports held</dt>
            <dd className="text-lg font-semibold">{review.totals.all}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Counting toward benchmarks</dt>
            <dd className="text-lg font-semibold">{review.totals.counting}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Backed by a document</dt>
            <dd className="text-lg font-semibold">{review.totals.documented}</dd>
          </div>
        </dl>
      </section>

      <Queue
        title="Receipts waiting on review"
        blurb="Someone attached a receipt or tenancy agreement. Until it is checked it carries ordinary weight, not the highest — so these people are being under-counted through no fault of their own. Open the document, confirm it matches the figure, and mark it documented."
        items={review.awaitingReceiptReview}
        empty="Nothing waiting. Every submitted receipt has been looked at."
      />

      <Queue
        title={`Outliers currently counting (${OUTLIER_THRESHOLD_PERCENT}%+ from their cohort)`}
        blurb="These are affecting live benchmarks and sit far from comparable reports in the same state. Every market contains genuinely unusual tenancies, so this is not proof of anything — but a deliberate attempt to drag a benchmark upward would appear here. Exclude only with a reason."
        items={review.outliers}
        empty="No report currently counting sits far from its comparables."
      />

      <Queue
        title="Held back from benchmarks"
        blurb="Recorded but not counted — chiefly landlords reporting the rent achieved on their own listing without a document. Nothing to do unless a receipt arrives."
        items={review.notCounting}
        empty="Nothing is being held back."
      />

      <Queue
        title="Excluded"
        blurb="Kept rather than deleted, so an attempt to poison the benchmark leaves a trail that can still be investigated. Reinstate if the exclusion was wrong."
        items={review.excluded}
        empty="Nothing has been excluded."
      />
    </div>
  );
}
