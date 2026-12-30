"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ValuerReviewActions({
  valuerId,
  status,
  active,
}: {
  valuerId: string;
  status: string;
  active: boolean;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(verificationStatus: string, nextActive?: boolean) {
    // Confirming a registration puts this firm in front of the public, so it
    // has to be attributable to something somebody actually checked.
    if (verificationStatus === "VERIFIED" && note.trim().length < 5) {
      setError("Record how you confirmed the registration before verifying");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/valuers/${valuerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          verificationStatus,
          verificationNote: note.trim(),
          ...(nextActive !== undefined ? { active: nextActive } : {}),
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
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="How was the ESVARBON registration confirmed? (required to verify)"
        className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
      />
      <div className="flex flex-wrap gap-2">
        {status !== "VERIFIED" && (
          <button
            onClick={() => run("VERIFIED", true)}
            disabled={busy}
            className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            Registration confirmed — verify
          </button>
        )}
        {status !== "REJECTED" && (
          <button
            onClick={() => run("REJECTED", false)}
            disabled={busy}
            className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-60"
          >
            Could not confirm — reject
          </button>
        )}
        {status === "VERIFIED" && active && (
          <button
            onClick={() => run("SUSPENDED", false)}
            disabled={busy}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            Suspend from referrals
          </button>
        )}
      </div>
    </div>
  );
}
