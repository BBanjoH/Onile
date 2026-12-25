"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { REFERRAL_STATUSES, REFERRAL_STATUS_LABELS, type ReferralStatus } from "@/lib/constants";

export default function ReferralActions({
  referralId,
  status,
  currentValuerId,
  candidates,
}: {
  referralId: string;
  status: string;
  currentValuerId: string | null;
  candidates: { id: string; firmName: string }[];
}) {
  const router = useRouter();
  const [valuerId, setValuerId] = useState(currentValuerId ?? "");
  const [nextStatus, setNextStatus] = useState<ReferralStatus>(status as ReferralStatus);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/referrals/${referralId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          valuerId: valuerId || null,
          statusNote: note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not update");
        return;
      }
      setNote("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2 border-t border-gray-100 pt-3">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-700">Introduce to</span>
          <select
            value={valuerId}
            onChange={(e) => setValuerId(e.target.value)}
            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
          >
            <option value="">No firm yet</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.firmName}
              </option>
            ))}
          </select>
          {/* Only verified firms covering this state are offered; the API
              refuses anything else even if this list were tampered with. */}
          <span className="mt-1 block text-xs text-gray-500">
            {candidates.length
              ? `${candidates.length} verified firm${candidates.length === 1 ? "" : "s"} cover this state`
              : "No verified firm covers this state yet"}
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-700">Status</span>
          <select
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value as ReferralStatus)}
            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
          >
            {REFERRAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {REFERRAL_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note — what was agreed, or why it closed"
        className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
      />
      <button
        onClick={save}
        disabled={busy}
        className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        Save
      </button>
    </div>
  );
}
