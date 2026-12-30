import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  decidePayment,
  verifyTransaction,
  verifyWebhookHash,
  webhookConfigured,
} from "@/lib/flutterwave";

/**
 * Flutterwave payment notifications.
 *
 * The shape of this handler is dictated by three facts about webhooks.
 *
 * First, the sender is not trusted. The `verif-hash` header proves only that
 * whoever sent it knows a shared secret; it says nothing about the body,
 * which could be altered or replayed. So the body is used for one thing
 * only — finding out which transaction to ask about — and every figure acted
 * on comes from Flutterwave's own verification endpoint.
 *
 * Second, deliveries repeat. Providers retry on any non-2xx, and on a slow
 * response they retry one that in fact succeeded. Processing is therefore
 * idempotent via a unique constraint, not via a check-then-write that two
 * concurrent deliveries would both pass.
 *
 * Third, a rejected notification is still evidence. Everything is recorded,
 * accepted or not, because a payment dispute is argued from records.
 */
export async function POST(req: NextRequest) {
  if (!webhookConfigured()) {
    console.error("Flutterwave webhook received but FLW_SECRET_HASH is not set");
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // Constant-time compare. A failure here is not told apart from any other,
  // so probing learns nothing.
  if (!verifyWebhookHash(req.headers.get("verif-hash"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as
    | { data?: { id?: number | string; tx_ref?: string; status?: string } }
    | null;

  const providerTxId = body?.data?.id;
  const txRef = body?.data?.tx_ref;
  if (!providerTxId || !txRef) {
    return NextResponse.json({ error: "Malformed payload" }, { status: 400 });
  }

  // The idempotency gate. Keyed on the provider's transaction id, so a
  // redelivery of the same payment collides here rather than being processed
  // twice. 200 on collision, because a retry is not an error — returning
  // anything else would make Flutterwave retry it again.
  try {
    await prisma.paymentEvent.create({
      data: {
        provider: "FLUTTERWAVE",
        eventId: String(providerTxId),
        txRef: String(txRef),
        rawStatus: String(body?.data?.status ?? ""),
      },
    });
  } catch {
    return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
  }

  async function close(accepted: boolean, reason: string, extra: Record<string, unknown> = {}) {
    await prisma.paymentEvent.updateMany({
      where: { provider: "FLUTTERWAVE", eventId: String(providerTxId) },
      data: { accepted, rejectedReason: accepted ? "" : reason, ...extra },
    });
    // Always 200 once the event is recorded: a non-2xx would have the
    // provider redeliver something already decided.
    return NextResponse.json({ received: true, accepted }, { status: 200 });
  }

  const referral = await prisma.valuationReferral.findFirst({ where: { paymentRef: String(txRef) } });
  if (!referral) {
    return close(false, `No referral holds the reference ${txRef}`);
  }

  let verified;
  try {
    // The statement that counts. Everything above was a filter.
    verified = await verifyTransaction(providerTxId);
  } catch (err) {
    console.error("Flutterwave verification failed", err);
    return close(false, "Could not verify the transaction with Flutterwave", {
      referralId: referral.id,
    });
  }

  const decision = decidePayment({
    verified,
    expectedTxRef: referral.paymentRef ?? "",
    expectedAmountKobo: referral.feeKobo,
    expectedCurrency: referral.paymentCurrency || "NGN",
  });

  if (!decision.accept) {
    return close(false, decision.reason, {
      referralId: referral.id,
      amountKobo: verified.amountKobo,
      currency: verified.currency,
    });
  }

  // Already settled — accept quietly rather than paying it down twice.
  if (referral.feeStatus === "PAID") {
    return close(true, decision.reason, {
      referralId: referral.id,
      amountKobo: verified.amountKobo,
      currency: verified.currency,
    });
  }

  await prisma.valuationReferral.update({
    where: { id: referral.id },
    data: {
      feeStatus: "PAID",
      feePaidAt: new Date(),
      providerTxId: String(verified.id),
    },
  });

  return close(true, decision.reason, {
    referralId: referral.id,
    amountKobo: verified.amountKobo,
    currency: verified.currency,
  });
}
