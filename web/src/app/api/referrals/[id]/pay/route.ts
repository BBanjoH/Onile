import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { buildPaymentRef, createCheckout, paymentsConfigured } from "@/lib/flutterwave";
import { formatKobo } from "@/lib/referral-pricing";

/**
 * Start a payment for a quoted referral and return the hosted checkout link.
 *
 * The amount comes from the referral row, never from the request. A client
 * that could name its own price is not a payment system, and this is the
 * single most common way they are broken.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Log in to pay for this" }, { status: 401 });

  if (!paymentsConfigured()) {
    return NextResponse.json(
      { error: "Online payment is not switched on yet. We will send you payment details instead." },
      { status: 503 },
    );
  }

  const { id } = await params;
  const referral = await prisma.valuationReferral.findUnique({ where: { id } });
  if (!referral) return NextResponse.json({ error: "Referral not found" }, { status: 404 });
  if (referral.requestedById !== user.id) {
    // Not 403: whether a referral exists is itself none of a stranger's
    // business.
    return NextResponse.json({ error: "Referral not found" }, { status: 404 });
  }

  if (referral.feeStatus === "PAID") {
    return NextResponse.json({ error: "This is already paid" }, { status: 409 });
  }
  if (referral.feeStatus !== "QUOTED" || referral.feeKobo <= 0) {
    return NextResponse.json(
      { error: "There is no fee outstanding on this referral" },
      { status: 400 },
    );
  }

  // A fresh reference each attempt, so an abandoned checkout cannot later be
  // completed against a fee that has since changed or been waived.
  const txRef = buildPaymentRef(referral.id);
  await prisma.valuationReferral.update({
    where: { id },
    data: { paymentRef: txRef, paymentProvider: "FLUTTERWAVE", paymentCurrency: "NGN" },
  });

  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  try {
    const { link } = await createCheckout({
      txRef,
      amountKobo: referral.feeKobo,
      currency: "NGN",
      // Where the payer lands afterwards. It confirms nothing by itself —
      // the page it returns to reads the stored status, which only the
      // webhook, after server-side verification, can have changed.
      redirectUrl: `${base}/referral-payment/${referral.id}`,
      customer: {
        email: referral.contactEmail || user.email,
        name: referral.contactName,
        phonenumber: referral.contactPhone,
      },
      title: "Onile valuation evidence pack",
      description: `Preparing your evidence pack — ${formatKobo(referral.feeKobo)}`,
    });
    return NextResponse.json({ link });
  } catch (err) {
    // The provider's own error text can name internal detail, so it is
    // logged rather than returned.
    console.error("Flutterwave checkout failed", err);
    return NextResponse.json(
      { error: "Could not start the payment. Please try again shortly." },
      { status: 502 },
    );
  }
}
