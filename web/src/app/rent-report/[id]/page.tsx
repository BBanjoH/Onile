import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { tenancyRuleFor } from "@/lib/tenancy-law";
import PrintButton from "@/components/PrintButton";
import {
  CONFIDENCE_LABELS,
  FEE_LABELS,
  PRICE_VERDICT_LABELS,
  PROPERTY_TYPE_LABELS,
  formatNaira,
  type ConfidenceLevel,
  type FeeKey,
  type PriceVerdict,
  type PropertyType,
} from "@/lib/constants";

/**
 * The Fair Rent Report: a printable document a tenant can hand to a
 * landlord, or attach to a rent dispute.
 *
 * It renders only from the PriceCheck snapshot written when the check was
 * run — it never recomputes. New evidence arrives constantly and moves the
 * benchmark, and a document whose numbers change after it has been handed
 * over is worth less than no document at all. The date it was issued is on
 * its face for the same reason.
 *
 * The URL is the capability: the id is an unguessable cuid, and anyone
 * holding the link can read it, because the tenant has to be able to show
 * it to the landlord it concerns. Nothing here identifies the person who
 * ran the check or any tenant behind the evidence — only aggregates and the
 * reference the user chose to type.
 */

function referenceNumber(id: string): string {
  return `ONILE-FRR-${id.slice(-8).toUpperCase()}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Fair Rent Report ${referenceNumber(id)} — Onile`,
    // Not a page anyone should find in a search engine: it is one person's
    // document about one quote, reachable by the link they were given.
    robots: { index: false, follow: false },
  };
}

const VERDICT_TONE: Record<PriceVerdict, string> = {
  BELOW_MARKET: "border-sky-300 bg-sky-50",
  FAIR: "border-brand-500 bg-brand-50",
  SLIGHTLY_ABOVE: "border-amber-400 bg-amber-50",
  ABOVE_MARKET: "border-orange-400 bg-orange-50",
  HEAVILY_INFLATED: "border-red-400 bg-red-50",
  UNKNOWN: "border-gray-300 bg-gray-50",
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-gray-500">{label}</dt>
      <dd className="font-medium text-gray-900">{value}</dd>
    </div>
  );
}

function Line({
  label,
  value,
  strong = false,
  muted = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 border-b border-gray-100 py-1.5 last:border-0 ${
        strong ? "border-t-2 border-t-gray-300 font-semibold" : ""
      }`}
    >
      <span className={muted ? "text-gray-500" : "text-gray-700"}>{label}</span>
      <span className={`tabular-nums ${muted ? "text-gray-500" : "text-gray-900"}`}>{value}</span>
    </div>
  );
}

function Section({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section data-print-block className="mt-6">
      <h2 className="mb-2 border-b border-gray-300 pb-1 text-sm font-bold uppercase tracking-wide text-gray-800">
        {n}. {title}
      </h2>
      {children}
    </section>
  );
}

export default async function RentReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await prisma.priceCheck.findUnique({ where: { id } });
  if (!check) notFound();

  const reference = referenceNumber(check.id);
  const issued = new Date(check.createdAt);
  const issuedLabel = issued.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const subject = [
    check.bedrooms != null ? (check.bedrooms === 0 ? "Studio" : `${check.bedrooms}-bedroom`) : null,
    PROPERTY_TYPE_LABELS[check.propertyType as PropertyType] ?? check.propertyType,
    `in ${check.area}, ${check.state}`,
  ]
    .filter(Boolean)
    .join(" ");

  // A report with no benchmark would be a document that proves nothing, and
  // handing someone an official-looking page of blanks is worse than telling
  // them plainly that the data is not there yet.
  if (check.benchmarkMedian === null) {
    return (
      <div className="mx-auto max-w-2xl py-10 text-center">
        <h1 className="text-xl font-bold text-gray-900">No report could be issued</h1>
        <p className="mt-3 text-gray-600">
          When this check was run on {issuedLabel}, nobody had yet reported what they actually paid
          for a {subject.toLowerCase()}. There was nothing to measure the quote against, so there is
          no finding to put in a document.
        </p>
        <p className="mt-3 text-sm text-gray-500">
          We would rather issue nothing than issue a confident-looking page built on no evidence —
          that is the habit this whole tool exists to break.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/what-i-paid"
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Add what you paid in {check.area}
          </Link>
          <Link
            href="/price-check"
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
          >
            Run another check
          </Link>
        </div>
      </div>
    );
  }

  const feeEntries = (Object.keys(FEE_LABELS) as FeeKey[])
    .map((key) => ({ key, amount: check[key] }))
    .filter((f) => f.amount > 0);
  const nonRefundableFees = feeEntries
    .filter((f) => f.key !== "cautionFee")
    .reduce((sum, f) => sum + f.amount, 0);
  const annualRent =
    check.priceFrequency === "MONTHLY" ? check.askingPrice * 12 : check.askingPrice;
  const feeLoad = annualRent > 0 ? Math.round((nonRefundableFees / annualRent) * 100) : 0;
  const agencyPercent =
    annualRent > 0 && check.agencyFee > 0 ? Math.round((check.agencyFee / annualRent) * 100) : null;

  const rule = tenancyRuleFor(check.state);
  const gap = check.gapPercent ?? 0;
  const gapAmount = check.effectiveAsking - check.benchmarkMedian;

  return (
    <article className="mx-auto max-w-3xl bg-white p-6 text-sm leading-relaxed text-gray-800 shadow-sm print:max-w-none print:p-0 print:shadow-none">
      <div data-print-hide className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-gray-200 bg-gray-50 p-3">
        <p className="text-xs text-gray-600">
          Print this, or save it as a PDF, to show a landlord or attach to a dispute.
        </p>
        <PrintButton />
      </div>

      <header data-print-block className="border-b-2 border-gray-800 pb-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-lg font-bold text-brand-700">Onile</p>
            <h1 className="text-xl font-bold text-gray-900">Fair Rent Report</h1>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-semibold text-gray-900">{reference}</p>
            <p className="text-gray-600">Issued {issuedLabel}</p>
          </div>
        </div>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {check.reference && <Field label="Property" value={check.reference} />}
        <Field label="Area" value={check.area} />
        <Field label="State" value={check.state} />
        <Field
          label="Type"
          value={PROPERTY_TYPE_LABELS[check.propertyType as PropertyType] ?? check.propertyType}
        />
        <Field
          label="Bedrooms"
          value={check.bedrooms == null ? "—" : check.bedrooms === 0 ? "Studio" : String(check.bedrooms)}
        />
        <Field
          label="Basis"
          value={check.purpose === "RENT" ? "Annual rent" : check.purpose === "SALE" ? "Purchase" : "Shortlet"}
        />
      </dl>

      <Section n={1} title="The amount being asked">
        <Line
          label={`Rent as quoted (per ${check.priceFrequency === "MONTHLY" ? "month" : "year"})`}
          value={formatNaira(check.askingPrice)}
        />
        {check.priceFrequency === "MONTHLY" && (
          <Line label="Equivalent annual rent" value={formatNaira(annualRent)} />
        )}
        {feeEntries
          .filter((f) => f.key !== "cautionFee")
          .map((f) => (
            <Line key={f.key} label={FEE_LABELS[f.key]} value={formatNaira(f.amount)} />
          ))}
        <Line label="True first-year cost" value={formatNaira(check.effectiveAsking)} strong />
        {check.cautionFee > 0 && (
          <>
            <Line
              label="Caution / security deposit (refundable in principle)"
              value={formatNaira(check.cautionFee)}
              muted
            />
            <Line
              label="Total cash required before occupation"
              value={formatNaira(check.effectiveAsking + check.cautionFee)}
            />
          </>
        )}
        {nonRefundableFees > 0 && (
          <p className="mt-2 text-xs text-gray-600">
            Fees add {feeLoad}% to the quoted rent. Fees are counted on both sides of the comparison
            below, because a lower rent carrying heavy fees can cost more in the first year than a
            higher rent carrying none.
          </p>
        )}
      </Section>

      <Section n={2} title="What tenants report actually paying">
        <Line label="Typical true first-year cost" value={formatNaira(check.benchmarkMedian)} strong />
        <Line
          label="Range most reports fall within"
          value={`${formatNaira(check.benchmarkLow ?? 0)} – ${formatNaira(check.benchmarkHigh ?? 0)}`}
        />
        <Line
          label="Number of tenant reports"
          value={`${check.sampleSize}${check.newestYear ? `, most recent from ${check.newestYear}` : ""}`}
        />
        <Line
          label="Backed by a receipt, tenancy agreement or confirmed tenant"
          value={`${check.documentedShare}%`}
        />
        <Line label="Comparable set" value={check.matchLabel || "—"} />
        <Line
          label="Confidence"
          value={CONFIDENCE_LABELS[check.confidence as ConfidenceLevel] ?? check.confidence}
        />
      </Section>

      <Section n={3} title="Finding">
        <div className={`rounded-md border-2 p-4 ${VERDICT_TONE[check.verdict as PriceVerdict]}`}>
          <p className="text-lg font-bold text-gray-900">
            {PRICE_VERDICT_LABELS[check.verdict as PriceVerdict] ?? check.verdict}
          </p>
          <p className="mt-1 text-gray-800">
            {gap > 0 ? (
              <>
                The amount being asked is <strong>{formatNaira(Math.abs(gapAmount))} more per year</strong>{" "}
                than the typical amount tenants report paying for a comparable property —{" "}
                <strong>{gap}% above</strong> it.
              </>
            ) : gap < 0 ? (
              <>
                The amount being asked is <strong>{formatNaira(Math.abs(gapAmount))} less per year</strong>{" "}
                than the typical amount tenants report paying for a comparable property —{" "}
                <strong>{Math.abs(gap)}% below</strong> it.
              </>
            ) : (
              <>The amount being asked matches what tenants report paying for a comparable property.</>
            )}
          </p>
        </div>
        {/*
          Shown only where that state has a rule we can point to. Tenancy law
          is made state by state, so asserting a ceiling in a state that has
          none would be inventing law — and would discredit the figures on
          this page that are right.
        */}
        {agencyPercent !== null &&
          rule.agencyFeeCapPercent !== null &&
          agencyPercent > rule.agencyFeeCapPercent && (
            <p className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <strong>Separately on the agency fee:</strong> it is {agencyPercent}% of the annual
              rent, against a {rule.agencyFeeCapPercent}% ceiling for {check.state}. {rule.note}
            </p>
          )}
      </Section>

      <Section n={4} title="How this was worked out">
        <ol className="list-decimal space-y-1.5 pl-5 text-gray-700">
          <li>
            Both figures are <strong>true first-year cost</strong>: the rent plus every
            non-refundable fee. A refundable deposit is listed separately and excluded.
          </li>
          <li>
            The comparison set is drawn only from reports by people stating what they{" "}
            <strong>actually paid</strong>. Asking prices and listing-portal advertisements are not
            used at any point. In a market with no public register of achieved prices, asking prices
            are the mechanism by which rents inflate, so measuring one asking price against others
            would reproduce the problem rather than test it.
          </li>
          <li>
            Comparables were matched on {check.matchLabel || "the closest available basis"}. Where an
            exact match was unavailable the basis was widened, and the confidence stated in section 2
            was reduced accordingly.
          </li>
          <li>
            The typical figure is a <strong>weighted median</strong>, not an average, so that no
            single unusually high or low report can move it. Reports are weighted by how well they
            are evidenced — a receipt or tenancy agreement counts for most — and by how recent the
            tenancy is. The most extreme reports at each end are pulled in to the tenth and ninetieth
            percentiles before the median is taken.
          </li>
          <li>
            A landlord&apos;s report of the rent achieved on their own property is excluded unless
            supported by a document, and one person may report a given tenancy only once.
          </li>
        </ol>
      </Section>

      <Section n={5} title="What this document is, and what it is not">
        <p className="text-gray-700">
          This is <strong>market information</strong>, compiled from reports by tenants. It is{" "}
          <strong>not a property valuation</strong>. Under the Estate Surveyors and Valuers
          (Registration) Act, a valuation of an interest in property in Nigeria may be issued only by
          an Estate Surveyor and Valuer registered with ESVARBON. Where a formal valuation is
          required — for a mortgage, for company accounts, or as expert evidence — one should be
          obtained from a registered valuer.
        </p>
        <p className="mt-2 text-gray-700">
          The finding reflects the evidence available on {issuedLabel} and the number of reports
          stated in section 2. A small number of reports, or a widened comparable set, means the
          figure carries correspondingly less weight, and section 2 states plainly which applies
          here.
        </p>
      </Section>

      <footer data-print-block className="mt-8 border-t border-gray-300 pt-3 text-xs text-gray-500">
        <p>
          Report {reference} · issued {issuedLabel} · verify or re-read this report at
          onile.app/rent-report/{check.id}
        </p>
        <p className="mt-1">
          Onile publishes only aggregated figures. No tenant whose report contributed to this
          document is identified, and the number of reports behind the figure is stated above so the
          reader can judge its weight.
        </p>
      </footer>

      <div data-print-hide className="mt-6 rounded-md border border-gray-200 bg-white p-4">
        <p className="text-sm text-gray-700">
          If you need a valuation a bank, court or auditor will accept, this report is not it — only
          an ESVARBON-registered valuer can issue one.{" "}
          <Link href={`/formal-valuation?check=${check.id}`} className="font-medium text-brand-700 underline">
            Ask us to introduce you to one
          </Link>
          . The introduction is free.
        </p>
      </div>

      <div data-print-hide className="mt-4 rounded-md border border-brand-100 bg-brand-50 p-4">
        <p className="text-sm text-gray-700">
          This report exists because other tenants shared what they paid.{" "}
          <Link href="/what-i-paid" className="font-medium text-brand-700 underline">
            Add what you paid
          </Link>{" "}
          so the next person&apos;s report can be issued too.
        </p>
      </div>
    </article>
  );
}
