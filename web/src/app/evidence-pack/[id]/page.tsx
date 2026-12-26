import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import PrintButton from "@/components/PrintButton";
import { buildEvidencePack, packReference } from "@/lib/evidence-pack";
import { canIssuePack, formatKobo } from "@/lib/referral-pricing";
import {
  CONFIDENCE_LABELS,
  PROOF_TIER_LABELS,
  PROPERTY_TYPE_LABELS,
  REFERRAL_PURPOSE_LABELS,
  formatNaira,
  type ConfidenceLevel,
  type ProofTier,
  type PropertyType,
  type ReferralPurpose,
} from "@/lib/constants";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Valuation Evidence Pack ${packReference(id)} — Onile`,
    robots: { index: false, follow: false },
  };
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 border-b border-gray-100 py-1.5 last:border-0 ${
        strong ? "border-t-2 border-t-gray-300 font-semibold" : ""
      }`}
    >
      <span className="text-gray-700">{label}</span>
      <span className="tabular-nums text-gray-900">{value}</span>
    </div>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section data-print-block className="mt-6">
      <h2 className="mb-2 border-b border-gray-300 pb-1 text-sm font-bold uppercase tracking-wide text-gray-800">
        {n}. {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * The deliverable the client pays for, prepared for the valuer.
 *
 * Readable by the person who requested it and by an admin, and by nobody
 * else: unlike the Fair Rent Report this is not a document meant to be
 * handed around, and it is reached through the client, who passes it to
 * their own valuer.
 */
export default async function EvidencePackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const referral = await prisma.valuationReferral.findUnique({ where: { id } });
  if (!referral) notFound();
  if (referral.requestedById !== user.id && user.role !== "ADMIN") notFound();

  if (!canIssuePack(referral)) {
    return (
      <div className="mx-auto max-w-2xl py-10 text-center">
        <h1 className="text-xl font-bold text-gray-900">Your evidence pack is not ready yet</h1>
        <p className="mt-3 text-gray-600">
          The fee of {formatKobo(referral.feeKobo)} has not been settled, so the pack has not been
          released. Nothing has been lost — it is prepared and waiting.
        </p>
        <Link href="/price-check" className="mt-6 inline-block text-sm font-medium text-brand-700 underline">
          Back to the price check
        </Link>
      </div>
    );
  }

  const pack = await buildEvidencePack(id);
  if (!pack) notFound();

  const issued = pack.issuedAt.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const b = pack.benchmark;

  return (
    <article className="mx-auto max-w-3xl bg-white p-6 text-sm leading-relaxed text-gray-800 shadow-sm print:max-w-none print:p-0 print:shadow-none">
      <div
        data-print-hide
        className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-gray-200 bg-gray-50 p-3"
      >
        <p className="text-xs text-gray-600">
          Give this to your valuer. It saves them assembling the market evidence from scratch.
        </p>
        <PrintButton />
      </div>

      <header data-print-block className="border-b-2 border-gray-800 pb-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-lg font-bold text-brand-700">Onile</p>
            <h1 className="text-xl font-bold text-gray-900">Valuation Evidence Pack</h1>
            <p className="text-xs text-gray-600">
              Market evidence prepared in support of a valuation. Not a valuation.
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-semibold text-gray-900">{pack.referenceNumber}</p>
            <p className="text-gray-600">Issued {issued}</p>
          </div>
        </div>
      </header>

      <Section n={1} title="Subject property and instruction">
        <Line
          label="Property"
          value={`${pack.subject.bedrooms != null ? `${pack.subject.bedrooms}-bedroom ` : ""}${
            PROPERTY_TYPE_LABELS[pack.subject.propertyType as PropertyType] ?? pack.subject.propertyType
          }`}
        />
        <Line label="Location" value={`${pack.subject.area}, ${pack.subject.state}`} />
        {pack.subject.address && <Line label="Address" value={pack.subject.address} />}
        <Line
          label="Valuation required for"
          value={REFERRAL_PURPOSE_LABELS[pack.purpose as ReferralPurpose] ?? pack.purpose}
        />
        {pack.preparedFor && <Line label="Prepared for" value={pack.preparedFor} />}
        {pack.purposeNote && (
          <p className="mt-2 rounded bg-gray-50 p-2 text-sm text-gray-700">{pack.purposeNote}</p>
        )}
      </Section>

      {pack.subjectQuote && (
        <Section n={2} title="The price under consideration, normalized">
          <Line
            label={`As quoted (per ${pack.subjectQuote.priceFrequency === "MONTHLY" ? "month" : "year"})`}
            value={formatNaira(pack.subjectQuote.askingPrice)}
          />
          {pack.subjectQuote.priceFrequency === "MONTHLY" && (
            <Line label="Annualised" value={formatNaira(pack.subjectQuote.annualRent)} />
          )}
          {pack.subjectQuote.feesTotal > 0 && (
            <Line
              label={`Non-refundable fees (${pack.subjectQuote.feeLoadPercent}% of rent)`}
              value={formatNaira(pack.subjectQuote.feesTotal)}
            />
          )}
          <Line
            label="Effective first-year cost"
            value={formatNaira(pack.subjectQuote.effectiveCost)}
            strong
          />
          {pack.subjectQuote.cautionFee > 0 && (
            <Line
              label="Caution deposit (refundable, excluded above)"
              value={formatNaira(pack.subjectQuote.cautionFee)}
            />
          )}
          <p className="mt-2 text-xs text-gray-600">
            All figures in this pack are effective first-year cost: rent plus every non-refundable
            fee. Headline rents in this market are not comparable without it, since a lower rent
            carrying agency and agreement fees routinely costs more in year one than a higher rent
            carrying none.
          </p>
        </Section>
      )}

      <Section n={pack.subjectQuote ? 3 : 2} title="Market evidence">
        {b ? (
          <>
            {/*
              At INDICATIVE confidence the comparable set had to widen past
              the subject's own area entirely. Leading with a bold median
              above a quiet "no local data" line would attach certainty to a
              figure that has none — the same failure the listing badge
              refuses to commit. In a document someone paid for and hands to
              a professional, the caveat goes first and in their way.
            */}
            {b.confidence === "INDICATIVE" && (
              <p className="mb-3 rounded border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
                <strong>There is no achieved-price evidence for {pack.subject.area} itself.</strong>{" "}
                The figures below are drawn from {b.matchLabel} and are offered as background only.
                They are not comparables for this property and should not be relied on as such. The
                honest position is that this area has not yet been reported on.
              </p>
            )}
            <Line
              label={
                b.confidence === "INDICATIVE"
                  ? "State-wide median (background only, not a comparable)"
                  : "Median effective first-year cost"
              }
              value={formatNaira(b.median)}
              strong={b.confidence !== "INDICATIVE"}
            />
            <Line
              label="Interquartile range"
              value={`${formatNaira(b.low)} – ${formatNaira(b.high)}`}
            />
            <Line label="Reports in the comparable set" value={String(b.sampleSize)} />
            <Line
              label="Weighted sample (proof and recency)"
              value={b.effectiveSample.toFixed(1)}
            />
            <Line label="Comparable basis" value={b.matchLabel} />
            <Line
              label="Confidence in this as a comparable"
              value={CONFIDENCE_LABELS[b.confidence as ConfidenceLevel] ?? b.confidence}
            />
            {pack.yearSpan && (
              <Line
                label="Tenancies commencing"
                value={
                  pack.yearSpan.from === pack.yearSpan.to
                    ? String(pack.yearSpan.to)
                    : `${pack.yearSpan.from} – ${pack.yearSpan.to}`
                }
              />
            )}

            {pack.tierMix.length > 0 && (
              <div className="mt-3 border-t border-gray-200 pt-3">
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-600">
                  How the reports are evidenced
                </p>
                {pack.tierMix.map((t) => (
                  <Line
                    key={t.tier}
                    label={PROOF_TIER_LABELS[t.tier as ProofTier] ?? t.tier}
                    value={String(t.count)}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="text-gray-700">
            No achieved-price evidence has yet been reported for this property type in{" "}
            {pack.subject.area}, {pack.subject.state}. There is nothing to offer in support, and
            rather than widen the comparison until it produced a number, this pack says so.
          </p>
        )}
      </Section>

      <Section n={pack.subjectQuote ? 4 : 3} title="How the evidence was assembled">
        <ol className="list-decimal space-y-1.5 pl-5 text-gray-700">
          <li>
            Every figure is <strong>achieved</strong>, reported by the person who paid it. Asking
            prices and listing advertisements are not used at any point, in any weighting.
          </li>
          <li>
            Comparables are matched within the state only, then on area, property type and bedroom
            count, widening one step at a time and recording the confidence cost of each widening.
            Area names repeat across states, so no comparison crosses a state boundary.
          </li>
          <li>
            The central figure is a <strong>weighted median</strong>. Reports are weighted by
            evidential quality — a receipt or tenancy agreement counts for most — and by recency.
            The extremes are winsorized to the 10th and 90th percentiles before the median is taken,
            so no single report can move it materially.
          </li>
          <li>
            A landlord&apos;s report of the rent achieved on their own property is excluded unless
            supported by a document, and one person may report a given tenancy only once.
          </li>
        </ol>
      </Section>

      <Section n={pack.subjectQuote ? 5 : 4} title="Status of this document">
        <p className="text-gray-700">
          This is <strong>market information compiled from tenant reports</strong>, prepared to
          assist a valuer. It is <strong>not a valuation</strong> and does not express an opinion of
          value. Under the Estate Surveyors and Valuers (Registration) Act, a valuation of an
          interest in property in Nigeria may be issued only by an Estate Surveyor and Valuer
          registered with ESVARBON. The valuer forms their own opinion, on their own responsibility,
          and may give this evidence whatever weight they judge it to deserve — including none.
        </p>
        <p className="mt-2 text-gray-700">
          <strong>No individual report appears in this pack, at any sample size.</strong> Onile
          publishes distributions, never records. A landlord knows what their own tenant paid, and a
          single identifiable row could expose that tenant to retaliation — so the pack states how
          many reports stand behind each figure and how well evidenced they are, and stops there.
        </p>
      </Section>

      <footer data-print-block className="mt-8 border-t border-gray-300 pt-3 text-xs text-gray-500">
        <p>
          {pack.referenceNumber} · issued {issued} · Onile is not a firm of Estate Surveyors and
          Valuers and does not value property.
        </p>
      </footer>
    </article>
  );
}
