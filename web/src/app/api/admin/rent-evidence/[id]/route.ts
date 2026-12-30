import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";
import { moderateRentEvidenceSchema } from "@/lib/validation";

/**
 * Moderate one piece of achieved-price evidence.
 *
 * PROMOTE_DOCUMENTED is the only path to the DOCUMENTED tier, and it exists
 * here rather than on the public route so that top-weight evidence always
 * passes a human who has seen the receipt.
 *
 * EXCLUDE sets a flag instead of deleting the row, so an attempt to poison
 * the benchmark leaves a trail that can still be investigated afterwards.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Admin access required" }, { status: 403 });

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = moderateRentEvidenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { action, reason } = parsed.data;

  const evidence = await prisma.rentEvidence.findUnique({ where: { id } });
  if (!evidence) return NextResponse.json({ error: "Evidence not found" }, { status: 404 });

  if (action === "PROMOTE_DOCUMENTED" && !evidence.proofUrl) {
    return NextResponse.json(
      { error: "This entry has no receipt or agreement attached to verify" },
      { status: 400 },
    );
  }

  const data =
    action === "PROMOTE_DOCUMENTED"
      ? { proofTier: "DOCUMENTED", excludedAt: null, excludedReason: "" }
      : action === "EXCLUDE"
        ? { excludedAt: new Date(), excludedReason: reason }
        : { excludedAt: null, excludedReason: "" };

  const updated = await prisma.rentEvidence.update({ where: { id }, data });
  return NextResponse.json({ evidence: updated });
}
