"use client";

import { useState } from "react";

export default function PayReferralButton({
  referralId,
  label,
}: {
  referralId: string;
  label: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/referrals/${referralId}/pay`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not start the payment");
        return;
      }
      // Off to Flutterwave's own hosted page. Card details are entered there,
      // never here, which keeps this application out of PCI scope entirely.
      window.location.href = data.link;
    } catch {
      setError("Could not start the payment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        onClick={pay}
        disabled={busy}
        className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {busy ? "Opening secure checkout…" : label}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
