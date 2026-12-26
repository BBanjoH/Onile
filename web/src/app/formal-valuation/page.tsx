import Link from "next/link";
import ValuationReferralForm, { type ReferralPrefill } from "@/components/ValuationReferralForm";
import { referralContextFromPriceCheck, hasCoverage } from "@/lib/valuers";
import { formatNaira } from "@/lib/constants";

export const metadata = {
  title: "Get a formal valuation — Onile",
};

/**
 * The handover point.
 *
 * Everything else on Onile is market information, which is all it may
 * lawfully produce. This page exists for the moment someone needs the
 * regulated thing instead, and its job is to be straight about the
 * difference rather than blur it to keep the user on the site.
 */
export default async function FormalValuationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const context = sp.check ? await referralContextFromPriceCheck(sp.check) : null;

  const prefill: ReferralPrefill | null =
    context && sp.check
      ? {
          state: context.state,
          area: context.area,
          propertyType: context.propertyType,
          bedrooms: context.bedrooms,
          priceCheckId: sp.check,
        }
      : null;

  const covered = context ? await hasCoverage(context.state) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-3">
        <h1 className="text-2xl font-bold text-gray-900">Need a formal valuation?</h1>
        <p className="text-gray-600">
          Onile tells you what tenants and buyers actually paid nearby. That is market information,
          and for most decisions it is what you need. It is <strong>not a valuation</strong>, and a
          bank, a court or an auditor will not accept it as one.
        </p>
        <p className="text-gray-600">
          Under the Estate Surveyors and Valuers (Registration) Act, only an Estate Surveyor and
          Valuer registered with <strong>ESVARBON</strong> may value property in Nigeria. We will
          introduce you to one, and we check that registration ourselves before anyone appears on
          our list.
        </p>
      </header>

      {context && (
        <section className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="font-semibold text-gray-900">What we will pass on</h2>
          <p className="mt-1 text-sm text-gray-600">
            The valuer starts with the work you have already done, rather than from nothing.
          </p>
          <dl className="mt-3 space-y-1 border-t border-gray-100 pt-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-gray-600">Property</dt>
              <dd className="font-medium">
                {context.bedrooms != null ? `${context.bedrooms}-bed ` : ""}
                {context.area}, {context.state}
              </dd>
            </div>
            {context.askingPrice !== null && (
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">Price you were quoted</dt>
                <dd className="font-medium">{formatNaira(context.askingPrice)}</dd>
              </div>
            )}
            {context.benchmarkMedian !== null && (
              <div className="flex justify-between gap-4">
                <dt className="text-gray-600">What tenants reported paying</dt>
                <dd className="font-medium">{formatNaira(context.benchmarkMedian)}</dd>
              </div>
            )}
          </dl>
          {covered === false && (
            <p className="mt-3 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
              We do not yet have a registered valuer covering {context.state}. You can still ask —
              we will either find one or tell you plainly that we could not, rather than leave you
              waiting.
            </p>
          )}
        </section>
      )}

      <ValuationReferralForm prefill={prefill} />

      <section className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
        <h2 className="font-medium text-gray-800">What this costs</h2>
        <p className="mt-1">
          The introduction is free. The valuer sets their own fee under the professional scale of
          charges, you agree it with them directly, and Onile takes no share of it.
        </p>
        <p className="mt-2">
          Check any valuer&apos;s registration yourself with ESVARBON before you pay anyone. We
          verify it before listing a firm, and you should never have to take our word for it.{" "}
          <Link href="/price-check" className="font-medium text-brand-700 underline">
            Back to the price check
          </Link>
        </p>
      </section>
    </div>
  );
}
