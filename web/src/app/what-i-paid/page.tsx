"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FEE_KEYS,
  FEE_LABELS,
  LAGOS_AREAS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
  type FeeKey,
  type PropertyType,
} from "@/lib/constants";
import { useCurrentUser } from "@/lib/useCurrentUser";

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

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function WhatIPaidPage() {
  const { user, loading: loadingUser } = useCurrentUser();
  const now = new Date();

  const [area, setArea] = useState("Lekki Phase 1");
  const [propertyType, setPropertyType] = useState<PropertyType>("APARTMENT");
  const [bedrooms, setBedrooms] = useState("2");
  const [price, setPrice] = useState("");
  const [priceFrequency, setPriceFrequency] = useState("YEARLY");
  const [fees, setFees] = useState(emptyFees);
  const [startedYear, setStartedYear] = useState(String(now.getFullYear()));
  const [startedMonth, setStartedMonth] = useState(String(now.getMonth() + 1));
  const [proofUrl, setProofUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const years = Array.from({ length: now.getFullYear() - 2009 }, (_, i) => now.getFullYear() - i);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNote("");
    setSaving(true);
    try {
      const res = await fetch("/api/rent-evidence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          area,
          propertyType,
          purpose: "RENT",
          bedrooms: bedrooms === "" ? null : Number(bedrooms),
          price: toNumber(price),
          priceFrequency,
          fees: Object.fromEntries(FEE_KEYS.map((k) => [k, toNumber(fees[k])])),
          startedYear: Number(startedYear),
          startedMonth: Number(startedMonth),
          proofUrl: proofUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save that");
      setNote(data.note ?? "Thank you.");
      setPrice("");
      setFees(emptyFees);
      setProofUrl("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that");
    } finally {
      setSaving(false);
    }
  }

  if (!loadingUser && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Add what you actually paid</h1>
        <p className="mt-2 text-gray-600">
          You need a free account to add a figure. Not to gate it — because one
          person should only be able to report a tenancy once, and that is what stops
          landlords from quietly voting their own rent up.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/login" className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium">
            Log in
          </Link>
          <Link href="/signup" className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white">
            Create a free account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-gray-900">What did you actually pay?</h1>
        <p className="text-gray-600">
          Not what was advertised — what you handed over, after negotiating, including every fee.
          This is the only figure that can hold an inflated asking price to account, and nobody in
          Nigeria publishes it.
        </p>
        <p className="text-sm text-gray-500">
          Your name is never shown. Only area-level medians are ever published, and only once enough
          people have reported for no single figure to identify anyone.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-gray-200 bg-white p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Area</span>
            <select value={area} onChange={(e) => setArea(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm">
              {LAGOS_AREAS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Property type</span>
            <select value={propertyType} onChange={(e) => setPropertyType(e.target.value as PropertyType)} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm">
              {PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>{PROPERTY_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Bedrooms</span>
            <select value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm">
              {["", "0", "1", "2", "3", "4", "5", "6"].map((b) => (
                <option key={b} value={b}>
                  {b === "" ? "Not applicable" : b === "0" ? "Studio" : `${b} bedroom`}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-gray-700">Moved in</span>
              <select value={startedMonth} onChange={(e) => setStartedMonth(e.target.value)} className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm">
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-gray-700">&nbsp;</span>
              <select value={startedYear} onChange={(e) => setStartedYear(e.target.value)} className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm">
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Rent you actually paid (₦)</span>
            <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 2800000" required className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">Per</span>
            <select value={priceFrequency} onChange={(e) => setPriceFrequency(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm">
              <option value="YEARLY">year</option>
              <option value="MONTHLY">month</option>
            </select>
          </label>
        </div>

        <fieldset className="rounded-md border border-gray-200 bg-gray-50 p-3">
          <legend className="px-1 text-sm font-medium text-gray-800">Fees you were charged on top</legend>
          <p className="mb-3 text-xs text-gray-600">
            Leave blank anything you were not charged. These matter as much as the rent — they are
            how an inflated price gets disguised as a reasonable one.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {FEE_KEYS.map((key) => (
              <label key={key} className="block">
                <span className="mb-1 block text-xs font-medium text-gray-700">{FEE_LABELS[key]}</span>
                <input inputMode="numeric" value={fees[key]} onChange={(e) => setFees((f) => ({ ...f, [key]: e.target.value }))} placeholder="₦0" className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm" />
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">
            Link to a receipt or tenancy agreement <span className="font-normal text-gray-500">(optional)</span>
          </span>
          <input type="url" value={proofUrl} onChange={(e) => setProofUrl(e.target.value)} placeholder="https://…" className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" />
          <span className="mt-1 block text-xs text-gray-500">
            Evidence backed by a document carries the most weight of any report, once our team has
            checked it. Cover or remove anything on it you would rather not share.
          </span>
        </label>

        {error && <p className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        {note && <p className="rounded border border-brand-100 bg-brand-50 p-2 text-sm text-brand-700">{note}</p>}

        <button type="submit" disabled={saving} className="w-full rounded-md bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-50">
          {saving ? "Saving…" : "Add what I paid"}
        </button>
      </form>
    </div>
  );
}
