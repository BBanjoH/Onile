"use client";

import { useState } from "react";
import Link from "next/link";
import PriceCheckResult from "@/components/PriceCheckResult";
import StateAreaFields from "@/components/StateAreaFields";
import { DEFAULT_STATE } from "@/lib/geography";
import {
  FEE_KEYS,
  FEE_LABELS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
  formatNaira,
  type FeeKey,
  type PropertyType,
} from "@/lib/constants";
import type { PriceCheckResult as Result } from "@/lib/valuation";

const emptyFees: Record<FeeKey, string> = {
  agencyFee: "",
  agreementFee: "",
  legalFee: "",
  cautionFee: "",
  serviceCharge: "",
  otherFees: "",
};

function toNumber(value: string): number {
  const n = Number(value.replace(/[^0-9]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export default function PriceCheckPage() {
  const [stateName, setStateName] = useState<string>(DEFAULT_STATE);
  const [area, setArea] = useState("Lekki Phase 1");
  const [propertyType, setPropertyType] = useState<PropertyType>("APARTMENT");
  const [purpose, setPurpose] = useState("RENT");
  const [bedrooms, setBedrooms] = useState("2");
  const [price, setPrice] = useState("");
  const [priceFrequency, setPriceFrequency] = useState("YEARLY");
  const [fees, setFees] = useState(emptyFees);
  const [showFees, setShowFees] = useState(false);
  const [reference, setReference] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const annualRent = priceFrequency === "MONTHLY" ? toNumber(price) * 12 : toNumber(price);

  /** Agency and agreement fees are almost always quoted as a percentage of
   *  the rent here, so let people enter them the way they were told them. */
  function applyPercent(key: FeeKey, percent: number) {
    if (!annualRent) return;
    setFees((f) => ({ ...f, [key]: String(Math.round((annualRent * percent) / 100)) }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    setResult(null);
    setReportId(null);
    try {
      const res = await fetch("/api/price-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: stateName,
          area,
          propertyType,
          purpose,
          reference: reference.trim(),
          bedrooms: bedrooms === "" ? null : Number(bedrooms),
          price: toNumber(price),
          priceFrequency,
          fees: Object.fromEntries(FEE_KEYS.map((k) => [k, toNumber(fees[k])])),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not run the check");
      setResult(data.result);
      setReportId(data.reportId ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run the check");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-gray-900">Is this rent fair?</h1>
        <p className="text-gray-600">
          Enter what a landlord or agent is asking you for — any property, anywhere in
          Nigeria, whether or not it is listed on Onile. We compare it against what tenants report{" "}
          <strong>actually paying</strong> nearby, not against other asking prices.
        </p>
        <p className="text-sm text-gray-500">
          No account needed. Asking prices are what inflate rents, so comparing one asking price with
          another tells you nothing — that is the mistake we are built to avoid.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-gray-200 bg-white p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <StateAreaFields
            state={stateName}
            area={area}
            onStateChange={setStateName}
            onAreaChange={setArea}
          />

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Property type</span>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value as PropertyType)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              {PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PROPERTY_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Bedrooms</span>
            <select
              value={bedrooms}
              onChange={(e) => setBedrooms(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              {["", "0", "1", "2", "3", "4", "5", "6"].map((b) => (
                <option key={b} value={b}>
                  {b === "" ? "Not sure / not applicable" : b === "0" ? "Studio" : `${b} bedroom`}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Rent or sale?</span>
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="RENT">To rent</option>
              <option value="SALE">To buy</option>
              <option value="SHORTLET">Shortlet</option>
            </select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Rent / price you are being asked for (₦)
            </span>
            <input
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="e.g. 3500000"
              required
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Per</span>
            <select
              value={priceFrequency}
              onChange={(e) => setPriceFrequency(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="YEARLY">year</option>
              <option value="MONTHLY">month</option>
              <option value="ONE_TIME">one-off</option>
            </select>
          </label>
        </div>

        <div className="rounded-md border border-gray-200 bg-gray-50 p-3">
          <button
            type="button"
            onClick={() => setShowFees((v) => !v)}
            className="flex w-full items-center justify-between text-left text-sm font-medium text-gray-800"
          >
            <span>Add the fees on top {showFees ? "" : "(this is where the real cost hides)"}</span>
            <span className="text-gray-500">{showFees ? "−" : "+"}</span>
          </button>

          {showFees && (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-gray-600">
                A ₦2.5m rent with 10% agency and 10% agreement fees costs more in your first year
                than a ₦2.8m rent with none. We compare true first-year cost on both sides, so the
                more of this you fill in, the more accurate your answer.
              </p>
              {FEE_KEYS.map((key) => (
                <div key={key} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-700">
                      {FEE_LABELS[key]}
                    </span>
                    <input
                      inputMode="numeric"
                      value={fees[key]}
                      onChange={(e) => setFees((f) => ({ ...f, [key]: e.target.value }))}
                      placeholder="₦0"
                      className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
                    />
                  </label>
                  {(key === "agencyFee" || key === "agreementFee") && (
                    <div className="flex gap-1">
                      {[5, 10, 15].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => applyPercent(key, pct)}
                          disabled={!annualRent}
                          className="rounded border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-100 disabled:opacity-40"
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {annualRent > 0 && (
                <p className="text-xs text-gray-500">
                  Percentages are worked out on {formatNaira(annualRent)} of yearly rent.
                </p>
              )}
            </div>
          )}
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Which property is this? <span className="font-normal text-gray-500">(optional)</span>
          </span>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            maxLength={120}
            placeholder="e.g. Flat 3, 12 Admiralty Close"
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          />
          <span className="mt-1 block text-xs text-gray-500">
            Only used to label your printable report, so you can tell one from another. Anyone you
            send the report link to can read it, so leave out anything you would not want shared.
          </span>
        </label>

        {error && <p className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {loading ? "Checking…" : "Check this price"}
        </button>
      </form>

      {result && (
        <section className="space-y-4">
          <PriceCheckResult result={result} />
          {reportId && (
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="font-semibold text-gray-900">Take this to the landlord</h3>
              <p className="mt-1 text-sm text-gray-700">
                A Fair Rent Report sets out the quote, what tenants actually paid, and how the
                comparison was made — in a form you can print, save as a PDF, or send as a link. It
                shows its own workings and its own limits, which is what makes it hard to wave away.
              </p>
              <Link
                href={`/rent-report/${reportId}`}
                className="mt-3 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                Open my Fair Rent Report
              </Link>
            </div>
          )}

          {reportId && (
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="font-semibold text-gray-900">Need this for a bank, a court or probate?</h3>
              <p className="mt-1 text-sm text-gray-700">
                What you see above is market information. A bank, a court or an auditor will not
                accept it — those need a valuation, and only an ESVARBON-registered Estate Surveyor
                and Valuer may issue one. We will introduce you to a registered valuer and pass on
                the figures you already have. The introduction is free and we take no share of
                their fee.
              </p>
              <Link
                href={`/formal-valuation?check=${reportId}`}
                className="mt-3 inline-block rounded-md border border-brand-600 px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50"
              >
                Get a formal valuation
              </Link>
            </div>
          )}

          <div className="rounded-lg border border-brand-100 bg-brand-50 p-4">
            <h3 className="font-semibold text-brand-700">Have you rented before?</h3>
            <p className="mt-1 text-sm text-gray-700">
              Every honest check above runs on what past tenants were willing to share. Adding what
              you actually paid — and the fees you were charged — is what makes the next
              person&apos;s answer possible, in your area.
            </p>
            <Link
              href="/what-i-paid"
              className="mt-3 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Add what I actually paid
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
