import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";
import { updateReferralSchema } from "@/lib/validation";

/**
 * Move a referral along: match it to a firm, or record the outcome.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Admin access required" }, { status: 403 });

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = updateReferralSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { status, valuerId, statusNote } = parsed.data;

  const referral = await prisma.valuationReferral.findUnique({ where: { id } });
  if (!referral) return NextResponse.json({ error: "Referral not found" }, { status: 404 });

  if (valuerId) {
    const valuer = await prisma.valuer.findUnique({ where: { id: valuerId } });
    if (!valuer) return NextResponse.json({ error: "Valuer not found" }, { status: 404 });
    // The check that matters. Matching a person to an unverified firm would
    // undo the whole point of the directory, and it would be done in the
    // user's name — so it is refused here, not merely discouraged in the UI.
    if (valuer.verificationStatus !== "VERIFIED" || !valuer.active) {
      return NextResponse.json(
        { error: "That firm's ESVARBON registration is not confirmed, so it cannot be given a referral" },
        { status: 400 },
      );
    }
    if (!valuer.statesCovered.split(",").map((s) => s.trim()).includes(referral.state)) {
      return NextResponse.json(
        { error: `${valuer.firmName} does not cover ${referral.state}` },
        { status: 400 },
      );
    }
  }

  const closing = status === "COMPLETED" || status === "DECLINED" || status === "CANCELLED";

  const updated = await prisma.valuationReferral.update({
    where: { id },
    data: {
      ...(status ? { status } : {}),
      ...(valuerId !== undefined ? { valuerId } : {}),
      statusNote,
      ...(valuerId ? { matchedAt: referral.matchedAt ?? new Date() } : {}),
      ...(closing ? { closedAt: new Date() } : { closedAt: null }),
    },
  });

  return NextResponse.json({ referral: updated });
}
