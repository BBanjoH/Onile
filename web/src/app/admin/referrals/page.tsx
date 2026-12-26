import { prisma } from "@/lib/db";
import ReferralActions from "@/components/admin/ReferralActions";
import ReferralFeeActions from "@/components/admin/ReferralFeeActions";
import { assessRefund, isChargeablePurpose } from "@/lib/referral-pricing";
import { matchValuers } from "@/lib/valuers";
import {
  PROPERTY_TYPE_LABELS,
  REFERRAL_PURPOSE_LABELS,
  REFERRAL_STATUS_LABELS,
  formatNaira,
  type PropertyType,
  type ReferralPurpose,
  type ReferralStatus,
} from "@/lib/constants";

const STATUS_STYLES: Record<ReferralStatus, string> = {
  NEW: "bg-amber-50 text-amber-700",
  MATCHED: "bg-blue-50 text-blue-700",
  ACCEPTED: "bg-brand-50 text-brand-700",
  COMPLETED: "bg-brand-50 text-brand-700",
  DECLINED: "bg-gray-100 text-gray-600",
  CANCELLED: "bg-gray-100 text-gray-600",
};

export default async function AdminReferralsPage() {
  const referrals = await prisma.valuationReferral.findMany({
    orderBy: { createdAt: "desc" },
    include: { valuer: { select: { firmName: true } } },
    take: 200,
  });

  // Candidate firms per state, worked out once for the states in play rather
  // than per referral.
  const states = [...new Set(referrals.map((r) => r.state))];
  const candidatesByState = new Map<string, { id: string; firmName: string }[]>();
  for (const state of states) {
    const matches = await matchValuers({ state, limit: 25 });
    candidatesByState.set(
      state,
      matches.map((m) => ({ id: m.id, firmName: m.firmName })),
    );
  }

  const checkIds = referrals.map((r) => r.priceCheckId).filter((id): id is string => Boolean(id));
  const checks = checkIds.length
    ? await prisma.priceCheck.findMany({
        where: { id: { in: checkIds } },
        select: { id: true, askingPrice: true, benchmarkMedian: true, verdict: true },
      })
    : [];
  const checkById = new Map(checks.map((c) => [c.id, c]));

  const open = referrals.filter((r) => ["NEW", "MATCHED", "ACCEPTED"].includes(r.status));
  const closed = referrals.filter((r) => !["NEW", "MATCHED", "ACCEPTED"].includes(r.status));

  function Card({ r }: { r: (typeof referrals)[number] }) {
    const status = r.status as ReferralStatus;
    const check = r.priceCheckId ? checkById.get(r.priceCheckId) : null;
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-medium text-gray-900">
              {REFERRAL_PURPOSE_LABELS[r.purpose as ReferralPurpose] ?? r.purpose}
            </p>
            <p className="text-xs text-gray-500">
              {r.bedrooms != null ? `${r.bedrooms}-bed ` : ""}
              {PROPERTY_TYPE_LABELS[r.propertyType as PropertyType] ?? r.propertyType} · {r.area},{" "}
              {r.state}
              {r.address ? ` · ${r.address}` : ""}
            </p>
          </div>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
            {REFERRAL_STATUS_LABELS[status]}
          </span>
        </div>

        <p className="mt-2 text-sm text-gray-700">
          <strong>{r.contactName}</strong> · {r.contactPhone}
          {r.contactEmail ? ` · ${r.contactEmail}` : ""}
        </p>
        <p className="text-xs text-gray-500">
          Agreed to share these details on {new Date(r.consentToShareAt).toLocaleDateString("en-NG")}
        </p>

        {r.purposeNote && (
          <p className="mt-2 rounded bg-gray-50 p-2 text-sm text-gray-700">{r.purposeNote}</p>
        )}

        {check && (
          <p className="mt-2 text-xs text-gray-600">
            From a price check: quoted {formatNaira(check.askingPrice)}
            {check.benchmarkMedian !== null
              ? `, benchmark ${formatNaira(check.benchmarkMedian)}`
              : ", no benchmark"}{" "}
            ({check.verdict.toLowerCase().replace(/_/g, " ")})
          </p>
        )}

        {r.valuer && (
          <p className="mt-2 text-sm text-gray-700">
            Introduced to <strong>{r.valuer.firmName}</strong>
            {r.matchedAt ? ` on ${new Date(r.matchedAt).toLocaleDateString("en-NG")}` : ""}
          </p>
        )}
        {r.statusNote && <p className="mt-1 text-xs text-gray-600">{r.statusNote}</p>}

        <ReferralActions
          referralId={r.id}
          status={r.status}
          currentValuerId={r.valuerId}
          candidates={candidatesByState.get(r.state) ?? []}
        />

        <ReferralFeeActions
          referralId={r.id}
          feeKobo={r.feeKobo}
          feeStatus={r.feeStatus}
          chargeable={isChargeablePurpose(r.purpose)}
          refund={assessRefund(r)}
          packIssued={Boolean(r.packIssuedAt)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="font-semibold text-gray-900">Valuation referrals</h2>
        <p className="mt-1 text-sm text-gray-600">
          People who need the regulated thing Onile must not provide. Each gave explicit permission
          for their name and number to go to a registered valuer — that is the only reason you can
          see their details here, so use them for this and nothing else.
        </p>
        <p className="mt-2 text-sm text-gray-600">
          A firm can only be chosen if its ESVARBON registration is confirmed and it covers that
          state. The API refuses anything else.
        </p>
        <p className="mt-2 text-sm text-gray-600">
          Any fee here is for Onile&apos;s own work — checking documents, preparing the evidence
          pack, finding a firm — never for the introduction itself, and never a share of the
          valuer&apos;s fee. Where a refund is owed it is flagged on the referral; it should not
          depend on anyone remembering.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-gray-900">Open ({open.length})</h2>
        {open.length === 0 ? (
          <p className="mt-1 text-sm text-gray-500">Nothing waiting.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {open.map((r) => (
              <Card key={r.id} r={r} />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-gray-900">Closed ({closed.length})</h2>
        {closed.length === 0 ? (
          <p className="mt-1 text-sm text-gray-500">Nothing closed yet.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {closed.map((r) => (
              <Card key={r.id} r={r} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
