import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";
import { referralFeeSchema } from "@/lib/validation";
import { isChargeablePurpose } from "@/lib/referral-pricing";

/**
 * Move money on a referral: quote it, record payment, waive it, refund it, or
 * release the evidence pack.
 *
 * No payment provider is wired up. Marking a referral paid records that money
 * arrived by whatever means it arrived — it does not take a payment, and must
 * not be mistaken for doing so. Wiring a gateway is a separate decision that
 * needs the operator's own account and keys.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Admin access required" }, { status: 403 });

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = referralFeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { action, feeKobo, note } = parsed.data;

  const referral = await prisma.valuationReferral.findUnique({ where: { id } });
  if (!referral) return NextResponse.json({ error: "Referral not found" }, { status: 404 });

  switch (action) {
    case "QUOTE": {
      // Some purposes are never charged for. A tenant challenging a rent
      // increase is precisely the person this product exists to help, and
      // billing them to defend themselves would be the wrong business.
      if (!isChargeablePurpose(referral.purpose)) {
        return NextResponse.json(
          { error: "This kind of referral is never charged for — see src/lib/referral-pricing.ts" },
          { status: 400 },
        );
      }
      if (referral.feeStatus === "PAID") {
        return NextResponse.json(
          { error: "This referral is already paid. Refund it before re-quoting." },
          { status: 409 },
        );
      }
      const updated = await prisma.valuationReferral.update({
        where: { id },
        data: { feeKobo: feeKobo ?? 0, feeStatus: "QUOTED", feeQuotedAt: new Date(), statusNote: note },
      });
      return NextResponse.json({ referral: updated });
    }

    case "MARK_PAID": {
      if (referral.feeStatus !== "QUOTED") {
        return NextResponse.json(
          { error: "Quote a fee before recording payment against it" },
          { status: 400 },
        );
      }
      const updated = await prisma.valuationReferral.update({
        where: { id },
        data: { feeStatus: "PAID", feePaidAt: new Date(), statusNote: note },
      });
      return NextResponse.json({ referral: updated });
    }

    case "WAIVE": {
      const updated = await prisma.valuationReferral.update({
        where: { id },
        data: { feeStatus: "WAIVED", feeKobo: 0, statusNote: note },
      });
      return NextResponse.json({ referral: updated });
    }

    case "REFUND": {
      if (referral.feeStatus !== "PAID") {
        return NextResponse.json({ error: "Nothing has been paid on this referral" }, { status: 400 });
      }
      const updated = await prisma.valuationReferral.update({
        where: { id },
        data: { feeStatus: "REFUNDED", refundedAt: new Date(), refundReason: note },
      });
      return NextResponse.json({ referral: updated });
    }

    case "ISSUE_PACK": {
      const updated = await prisma.valuationReferral.update({
        where: { id },
        data: { packIssuedAt: referral.packIssuedAt ?? new Date(), statusNote: note },
      });
      return NextResponse.json({ referral: updated });
    }
  }
}
