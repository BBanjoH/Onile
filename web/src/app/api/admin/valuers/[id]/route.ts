import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";
import { reviewValuerSchema } from "@/lib/validation";

/**
 * Confirm, refuse or suspend a valuer's registration.
 *
 * VERIFIED is the only state in which a firm is shown to users, so this is
 * the gate between someone's claim to be a registered valuer and a member of
 * the public acting on it. The note is kept whatever the outcome, so a later
 * reviewer can see what was checked rather than guess.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Admin access required" }, { status: 403 });

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = reviewValuerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { verificationStatus, verificationNote, active } = parsed.data;

  const valuer = await prisma.valuer.findUnique({ where: { id } });
  if (!valuer) return NextResponse.json({ error: "Valuer not found" }, { status: 404 });

  // Confirming a registration is the one action here with a member of the
  // public on the other end of it, so it must be attributable.
  if (verificationStatus === "VERIFIED" && verificationNote.trim().length < 5) {
    return NextResponse.json(
      { error: "Record how the registration was confirmed — the register entry, or who at ESVARBON confirmed it" },
      { status: 400 },
    );
  }

  const updated = await prisma.valuer.update({
    where: { id },
    data: {
      verificationStatus,
      verificationNote,
      ...(active !== undefined ? { active } : {}),
      verifiedAt: verificationStatus === "VERIFIED" ? new Date() : null,
      verifiedById: verificationStatus === "VERIFIED" ? admin.id : null,
    },
  });

  return NextResponse.json({ valuer: updated });
}
