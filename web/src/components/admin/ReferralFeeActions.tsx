"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatKobo } from "@/lib/referral-pricing";

export default function ReferralFeeActions({
  referralId,
  feeKobo,
  feeStatus,
  chargeable,
  refund,
  packIssued,
}: {
  referralId: string;
  feeKobo: number;
  feeStatus: string;
  chargeable: boolean;
  refund: { due: boolean; reason: string };
  packIssued: boolean;
}) {
  const router = useRouter();
  const [naira, setNaira] = useState(feeKobo ? String(feeKobo / 100) : "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: string) {
    if (action === "REFUND" && note.trim().length < 5) {
      setError("Record why the money is going back");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/referrals/${referralId}/fee`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "QUOTE"
            ? { feeKobo: Math.round(Number(naira.replace(/[^0-9.]/g, "") || "0") * 100) }
            : {}),
          note: note.trim(),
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
    <div className="mt-3 space-y-2 rounded-md border border-gray-200 bg-gray-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-600">Fee</p>
        <span className="text-sm font-medium text-gray-900">
          {feeStatus === "NONE" ? "Not quoted" : `${formatKobo(feeKobo)} · ${feeStatus.toLowerCase()}`}
          {packIssued ? " · pack issued" : ""}
        </span>
      </div>

      {/* Surfaced rather than left to whoever is working the queue to
          remember. A refund that depends on someone noticing does not happen. */}
      {refund.due && (
        <p className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          <strong>Refund owed.</strong> {refund.reason}
        </p>
      )}

      {!chargeable && (
        <p className="text-xs text-gray-600">
          This kind of referral is never charged for.
        </p>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap items-end gap-2">
        {chargeable && feeStatus !== "PAID" && (
          <label className="block">
            <span className="mb-1 block text-xs text-gray-600">Amount (₦)</span>
            <input
              value={naira}
              onChange={(e) => setNaira(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              className="w-28 rounded-md border border-gray-300 px-2 py-1.5 text-sm"
            />
          </label>
        )}
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (required to refund)"
          className="min-w-[14rem] flex-1 rounded-md border border-gray-300 px-2 py-1.5 text-sm"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {chargeable && feeStatus !== "PAID" && (
          <button onClick={() => run("QUOTE")} disabled={busy} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-60">
            Quote
          </button>
        )}
        {feeStatus === "QUOTED" && (
          <button onClick={() => run("MARK_PAID")} disabled={busy} className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
            Record payment received
          </button>
        )}
        {feeStatus !== "WAIVED" && feeStatus !== "PAID" && (
          <button onClick={() => run("WAIVE")} disabled={busy} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-60">
            Waive
          </button>
        )}
        {feeStatus === "PAID" && (
          <button onClick={() => run("REFUND")} disabled={busy} className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-sm text-amber-800 hover:bg-amber-50 disabled:opacity-60">
            Refund
          </button>
        )}
        {!packIssued && (
          <button onClick={() => run("ISSUE_PACK")} disabled={busy} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-60">
            Mark pack issued
          </button>
        )}
        <a
          href={`/evidence-pack/${referralId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-brand-700 hover:bg-gray-100"
        >
          View pack
        </a>
      </div>

      <p className="text-xs text-gray-500">
        Recording payment notes that money arrived; it does not take one. No payment provider is
        connected.
      </p>
    </div>
  );
}
