import {
  CONFIDENCE_LABELS,
  PRICE_VERDICT_LABELS,
  formatNaira,
  type ConfidenceLevel,
  type PriceVerdict,
} from "@/lib/constants";
import type { PriceCheckResult as Result } from "@/lib/valuation";

const VERDICT_BANNER: Record<PriceVerdict, string> = {
  BELOW_MARKET: "border-sky-200 bg-sky-50 text-sky-900",
  FAIR: "border-brand-100 bg-brand-50 text-brand-700",
  SLIGHTLY_ABOVE: "border-amber-200 bg-amber-50 text-amber-900",
  ABOVE_MARKET: "border-orange-200 bg-orange-50 text-orange-900",
  HEAVILY_INFLATED: "border-red-200 bg-red-50 text-red-900",
  UNKNOWN: "border-gray-200 bg-gray-50 text-gray-700",
};

const CONFIDENCE_STYLES: Record<ConfidenceLevel, string> = {
  HIGH: "bg-brand-50 text-brand-700",
  MEDIUM: "bg-amber-50 text-amber-700",
  LOW: "bg-orange-50 text-orange-700",
  INDICATIVE: "bg-gray-100 text-gray-600",
};

function Row({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <span className={`text-sm ${muted ? "text-gray-500" : "text-gray-700"}`}>{label}</span>
      <span className={`text-sm font-medium ${muted ? "text-gray-500" : "text-gray-900"}`}>{value}</span>
    </div>
  );
}

export default function PriceCheckResult({ result }: { result: Result }) {
  const { asking, benchmark, gapPercent, gapAmount, verdict } = result;

  return (
    <div className="space-y-4">
      <div className={`rounded-lg border p-4 ${VERDICT_BANNER[verdict]}`}>
        <p className="text-lg font-bold">{PRICE_VERDICT_LABELS[verdict]}</p>
        {benchmark && gapPercent !== null && gapAmount !== null ? (
          <p className="mt-1 text-sm">
            {gapPercent > 0 ? (
              <>
                This costs <strong>{formatNaira(Math.abs(gapAmount))} more per year</strong> than what
                tenants nearby report actually paying — about {gapPercent}% above the going rate.
              </>
            ) : gapPercent < 0 ? (
              <>
                This is <strong>{formatNaira(Math.abs(gapAmount))} less per year</strong> than what
                tenants nearby report actually paying.
              </>
            ) : (
              <>This matches what tenants nearby report actually paying.</>
            )}
          </p>
        ) : (
          <p className="mt-1 text-sm">
            Nobody has told us yet what they actually paid for this kind of place in this area, so
            there is nothing honest to compare your quote against. If you have rented here, adding
            what you paid is what makes the next person&apos;s check work.
          </p>
        )}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <h3 className="mb-2 font-semibold text-gray-900">What you are being asked for</h3>
        <Row label="Rent (per year)" value={formatNaira(asking.annualRent)} />
        {asking.feesTotal > 0 && (
          <Row label={`Fees on top (${asking.feeLoadPercent}% of rent)`} value={formatNaira(asking.feesTotal)} />
        )}
        <div className="mt-1 border-t border-gray-200 pt-2">
          <Row label="True first-year cost" value={formatNaira(asking.effectiveCost)} />
        </div>
        {asking.cautionFee > 0 && (
          <Row
            label="Caution deposit (refundable in principle)"
            value={formatNaira(asking.cautionFee)}
            muted
          />
        )}
        {asking.cautionFee > 0 && (
          <Row label="Cash needed before you move in" value={formatNaira(asking.cashUpfront)} />
        )}
        {/*
          Only where that state has a cap we can actually point to. Tenancy
          law is state-level, so claiming a ceiling where none is known would
          be inventing law — see src/lib/tenancy-law.ts.
        */}
        {result.agencyFeeOverCap && result.tenancyRule.agencyFeeCapPercent !== null && (
          <p className="mt-3 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
            The agency fee here is {result.agencyFeePercent}% of the rent, against a{" "}
            {result.tenancyRule.agencyFeeCapPercent}% ceiling. {result.tenancyRule.note}
          </p>
        )}
      </div>

      {benchmark && (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-gray-900">What people actually paid</h3>
            <span
              className={`rounded px-2 py-0.5 text-xs font-medium ${CONFIDENCE_STYLES[benchmark.confidence]}`}
            >
              {CONFIDENCE_LABELS[benchmark.confidence]}
            </span>
          </div>
          <p className="text-2xl font-bold text-gray-900">{formatNaira(benchmark.median)}</p>
          <p className="text-sm text-gray-600">
            typical true first-year cost · most fall between {formatNaira(benchmark.low)} and{" "}
            {formatNaira(benchmark.high)}
          </p>
          <dl className="mt-3 space-y-1 border-t border-gray-200 pt-3 text-xs text-gray-600">
            <div className="flex justify-between gap-4">
              <dt>Based on</dt>
              <dd className="text-right">
                {benchmark.sampleSize} tenant report{benchmark.sampleSize === 1 ? "" : "s"}
                {benchmark.newestYear ? `, most recent from ${benchmark.newestYear}` : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Backed by a receipt or confirmed tenant</dt>
              <dd className="text-right">{benchmark.documentedShare}% of them</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Compared against</dt>
              <dd className="text-right">{benchmark.matchLabel}</dd>
            </div>
          </dl>
        </div>
      )}

      {/*
        Required, not decorative. Only an ESVARBON-registered Estate Surveyor
        and Valuer may issue a valuation in Nigeria, and a tenant may well
        take this page to a landlord, so it has to be clear about what it is.
      */}
      <p className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
        This is market information, not a property valuation. It compares your quote with what
        tenants have reported actually paying nearby — not with other asking prices, which are the
        very thing that drives rents up. A formal valuation for a mortgage, a court or company
        accounts can only be issued by an Estate Surveyor and Valuer registered with ESVARBON.
      </p>
    </div>
  );
}
