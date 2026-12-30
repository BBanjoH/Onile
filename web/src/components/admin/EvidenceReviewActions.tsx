"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Action = "PROMOTE_DOCUMENTED" | "EXCLUDE" | "REINSTATE";

export default function EvidenceReviewActions({
  evidenceId,
  hasProof,
  isExcluded,
  isDocumented,
}: {
  evidenceId: string;
  hasProof: boolean;
  isExcluded: boolean;
  isDocumented: boolean;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: Action) {
    // Excluding without saying why leaves the next moderator — or whoever
    // audits this later — unable to tell a judgement from a mistake.
    if (action === "EXCLUDE" && reason.trim().length < 5) {
      setError("Give a reason for excluding this, so the decision can be reviewed later");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/rent-evidence/${evidenceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not update");
        return;
      }
      setReason("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2 border-t border-gray-100 pt-3">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={isExcluded ? "Optional note" : "Reason (required to exclude)"}
        className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
      />
      <div className="flex flex-wrap gap-2">
        {hasProof && !isDocumented && (
          <button
            onClick={() => run("PROMOTE_DOCUMENTED")}
            disabled={busy}
            className="rounded-md bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            Receipt checks out — mark documented
          </button>
        )}
        {!isExcluded && (
          <button
            onClick={() => run("EXCLUDE")}
            disabled={busy}
            className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-60"
          >
            Exclude from benchmarks
          </button>
        )}
        {isExcluded && (
          <button
            onClick={() => run("REINSTATE")}
            disabled={busy}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            Reinstate
          </button>
        )}
      </div>
    </div>
  );
}
