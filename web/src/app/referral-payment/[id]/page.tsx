import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { formatKobo } from "@/lib/referral-pricing";
import { paymentsConfigured } from "@/lib/flutterwave";
import PayReferralButton from "@/components/PayReferralButton";

export const metadata = { robots: { index: false, follow: false } };

/**
 * Where the payer lands after checkout.
 *
 * Flutterwave appends its own `status`, `tx_ref` and `transaction_id` to this
 * URL. None of them are read. They arrive through the payer's browser, which
 * means anyone can type them, and a page that believed them would hand over
 * the work for free to whoever edited the address bar.
 *
 * What is shown is the stored status of the referral — which only the webhook
 * can have changed, and only after asking Flutterwave directly. The cost is
 * that a payer can arrive a second or two before the webhook does, and see
 * "not confirmed yet" on a payment that did succeed. That is the right way
 * round: a moment's uncertainty for an honest payer beats giving the work
 * away to a dishonest one.
 */
export default async function ReferralPaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const referral = await prisma.valuationReferral.findUnique({ where: { id } });
  if (!referral) notFound();
  if (referral.requestedById !== user.id && user.role !== "ADMIN") notFound();

  const paid = referral.feeStatus === "PAID" || referral.feeStatus === "WAIVED";
  const owing = referral.feeStatus === "QUOTED" && referral.feeKobo > 0;
  const canPayOnline = paymentsConfigured();

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      {paid ? (
        <div className="rounded-lg border border-brand-100 bg-brand-50 p-6">
          <h1 className="text-xl font-bold text-brand-700">Payment confirmed</h1>
          <p className="mt-2 text-sm text-gray-700">
            Thank you. Your evidence pack is ready, and we are matching you with a registered valuer
            whose ESVARBON registration we have checked.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href={`/evidence-pack/${referral.id}`}
              className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Open my evidence pack
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-6">
          <h1 className="text-xl font-bold text-amber-900">Payment not confirmed yet</h1>
          <p className="mt-2 text-sm text-gray-700">
            We have not had confirmation from the payment provider for{" "}
            {formatKobo(referral.feeKobo)} yet. If you have just paid, this usually clears within a
            minute — refresh this page shortly.
          </p>
          <p className="mt-2 text-sm text-gray-700">
            We confirm every payment directly with the provider rather than taking the browser&apos;s
            word for it, which is why this can lag a moment behind. Nothing is lost either way: if
            the money left your account it will be matched to this request, and if it did not, you
            have not been charged.
          </p>
          {owing && canPayOnline && (
            <div className="mt-4">
              <PayReferralButton
                referralId={referral.id}
                label={`Pay ${formatKobo(referral.feeKobo)}`}
              />
            </div>
          )}
          {owing && !canPayOnline && (
            <p className="mt-3 rounded border border-gray-200 bg-white p-2 text-sm text-gray-700">
              Online payment is not switched on yet. We will send you payment details directly.
            </p>
          )}
          <Link
            href="/price-check"
            className="mt-4 inline-block text-sm font-medium text-brand-700 underline"
          >
            Back to the price check
          </Link>
        </div>
      )}
    </div>
  );
}
