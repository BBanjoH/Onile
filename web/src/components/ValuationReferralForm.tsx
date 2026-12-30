"use client";

import { useState } from "react";
import Link from "next/link";
import StateAreaFields from "@/components/StateAreaFields";
import {
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
  REFERRAL_PURPOSES,
  REFERRAL_PURPOSE_LABELS,
  type PropertyType,
  type ReferralPurpose,
} from "@/lib/constants";
import { useCurrentUser } from "@/lib/useCurrentUser";

export type ReferralPrefill = {
  state: string;
  area: string;
  propertyType: string;
  bedrooms: number | null;
  priceCheckId: string;
};

export default function ValuationReferralForm({ prefill }: { prefill: ReferralPrefill | null }) {
  const { user, loading } = useCurrentUser();

  const [purpose, setPurpose] = useState<ReferralPurpose>("MORTGAGE");
  const [purposeNote, setPurposeNote] = useState("");
  const [stateName, setStateName] = useState(prefill?.state ?? "Lagos");
  const [area, setArea] = useState(prefill?.area ?? "");
  const [propertyType, setPropertyType] = useState<PropertyType>(
    (prefill?.propertyType as PropertyType) ?? "APARTMENT",
  );
  const [bedrooms, setBedrooms] = useState(prefill?.bedrooms != null ? String(prefill.bedrooms) : "");
  const [address, setAddress] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/valuation-referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose,
          purposeNote: purposeNote.trim(),
          state: stateName,
          area,
          propertyType,
          bedrooms: bedrooms === "" ? null : Number(bedrooms),
          address: address.trim(),
          contactName: contactName.trim(),
          contactPhone: contactPhone.trim(),
          contactEmail: contactEmail.trim(),
          priceCheckId: prefill?.priceCheckId,
          consentToShare: consent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not send that");
      setDone(data.note ?? "Request received.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send that");
    } finally {
      setSaving(false);
    }
  }

  if (!loading && !user) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 text-center">
        <p className="text-gray-700">
          You need a free account to ask for an introduction — we are passing your name and number to
          an outside professional, so we need to know who asked, and how to tell you what happened.
        </p>
        <div className="mt-4 flex justify-center gap-3">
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

  if (done) {
    return (
      <div className="rounded-lg border border-brand-100 bg-brand-50 p-6">
        <h2 className="font-semibold text-brand-700">Request received</h2>
        <p className="mt-2 text-sm text-gray-700">{done}</p>
        <p className="mt-3 text-sm text-gray-600">
          The valuer sets their own fee and you deal with them directly. Onile does not take a share
          of it, and does not see what you agree.
        </p>
        <Link href="/price-check" className="mt-4 inline-block text-sm font-medium text-brand-700 underline">
          Back to the price check
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-gray-200 bg-white p-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">What do you need it for?</span>
        <select
          value={purpose}
          onChange={(e) => setPurpose(e.target.value as ReferralPurpose)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        >
          {REFERRAL_PURPOSES.map((p) => (
            <option key={p} value={p}>
              {REFERRAL_PURPOSE_LABELS[p]}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs text-gray-500">
          Different firms take on different work, so this decides who we introduce you to.
        </span>
      </label>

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
                {b === "" ? "Not applicable" : b === "0" ? "Studio" : `${b} bedroom`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">
          Property address <span className="font-normal text-gray-500">(optional)</span>
        </span>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          maxLength={300}
          placeholder="The valuer will need this eventually, but you can give it to them directly"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">
          Anything the valuer should know <span className="font-normal text-gray-500">(optional)</span>
        </span>
        <textarea
          value={purposeNote}
          onChange={(e) => setPurposeNote(e.target.value)}
          maxLength={1000}
          rows={3}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
      </label>

      <fieldset className="rounded-md border border-gray-200 bg-gray-50 p-3">
        <legend className="px-1 text-sm font-medium text-gray-800">How they reach you</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-700">Name</span>
            <input
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              required
              maxLength={100}
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-700">Phone</span>
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              required
              placeholder="2348012345678"
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-gray-700">
              Email <span className="font-normal text-gray-500">(optional)</span>
            </span>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
            />
          </label>
        </div>
      </fieldset>

      <label className="flex items-start gap-2 rounded-md border border-gray-200 p-3">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5"
        />
        <span className="text-sm text-gray-700">
          Onile may pass my name and phone number to a registered valuer so they can contact me about
          this property. Nothing else from my account is shared, and no tenant&apos;s report is ever
          identified.
        </span>
      </label>

      {error && <p className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={saving}
        className="w-full rounded-md bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-50"
      >
        {saving ? "Sending…" : "Ask for an introduction"}
      </button>
    </form>
  );
}
