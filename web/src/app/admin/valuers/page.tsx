import { prisma } from "@/lib/db";
import ValuerReviewActions from "@/components/admin/ValuerReviewActions";
import {
  REFERRAL_PURPOSE_LABELS,
  VALUER_VERIFICATION_LABELS,
  type ReferralPurpose,
  type ValuerVerificationStatus,
} from "@/lib/constants";

const STATUS_STYLES: Record<ValuerVerificationStatus, string> = {
  VERIFIED: "bg-brand-50 text-brand-700",
  PENDING: "bg-amber-50 text-amber-700",
  REJECTED: "bg-red-50 text-red-700",
  SUSPENDED: "bg-gray-100 text-gray-600",
};

export default async function AdminValuersPage() {
  const valuers = await prisma.valuer.findMany({
    orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
    include: { _count: { select: { referrals: true } } },
  });

  const pending = valuers.filter((v) => v.verificationStatus === "PENDING");
  const rest = valuers.filter((v) => v.verificationStatus !== "PENDING");

  function Card({ v }: { v: (typeof valuers)[number] }) {
    const status = v.verificationStatus as ValuerVerificationStatus;
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-medium text-gray-900">{v.firmName}</p>
            <p className="text-xs text-gray-500">
              {v.contactName} · {v.phone} · {v.email}
            </p>
          </div>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
            {VALUER_VERIFICATION_LABELS[status]}
            {!v.active && status === "VERIFIED" ? " · inactive" : ""}
          </span>
        </div>

        <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-gray-500">ESVARBON registration</dt>
            <dd className="font-mono font-medium">{v.esvarbonNumber}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">NIESV membership</dt>
            <dd className="font-mono font-medium">{v.niesvNumber || "—"}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-gray-500">States covered</dt>
            <dd className="font-medium">{v.statesCovered.split(",").join(", ")}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-gray-500">Takes on</dt>
            <dd className="font-medium">
              {v.specialisms
                ? v.specialisms
                    .split(",")
                    .map((p) => REFERRAL_PURPOSE_LABELS[p as ReferralPurpose] ?? p)
                    .join(" · ")
                : "Any referral"}
            </dd>
          </div>
        </dl>

        {v.verificationNote && (
          <p className="mt-2 rounded bg-gray-50 p-2 text-xs text-gray-600">
            Check record: {v.verificationNote}
            {v.verifiedAt ? ` (${new Date(v.verifiedAt).toLocaleDateString("en-NG")})` : ""}
          </p>
        )}
        <p className="mt-2 text-xs text-gray-500">
          {v._count.referrals} referral{v._count.referrals === 1 ? "" : "s"} sent to this firm
        </p>

        <ValuerReviewActions valuerId={v.id} status={v.verificationStatus} active={v.active} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="font-semibold text-gray-900">Registered valuers</h2>
        <p className="mt-1 text-sm text-gray-600">
          Onile may not value property — only an ESVARBON-registered Estate Surveyor and Valuer may.
          These are the firms we hand people on to. <strong>Only verified firms are ever shown to a
          user or given a referral</strong>, because someone presented as registered when they are
          not could sell a report that is worthless in the bank or court it was needed for.
        </p>
        <p className="mt-2 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
          Verify against the ESVARBON register itself, not against what the firm told us. Record
          what you checked — the entry you saw, or who at ESVARBON confirmed it.
        </p>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-gray-900">
          Waiting on a registration check ({pending.length})
        </h2>
        <p className="mb-3 mt-1 text-sm text-gray-600">
          Invisible to users until confirmed, so nobody is referred to them meanwhile.
        </p>
        {pending.length === 0 ? (
          <p className="text-sm text-gray-500">Nothing waiting.</p>
        ) : (
          <div className="space-y-3">
            {pending.map((v) => (
              <Card key={v.id} v={v} />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-gray-900">Checked ({rest.length})</h2>
        {rest.length === 0 ? (
          <p className="mt-1 text-sm text-gray-500">No firms checked yet.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {rest.map((v) => (
              <Card key={v.id} v={v} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
