import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentAdmin } from "@/lib/auth";
import { createValuerSchema } from "@/lib/validation";

/**
 * Add a valuer to the directory.
 *
 * Created as PENDING, always. Nothing here confirms a registration — that
 * takes a person checking the ESVARBON register — and a firm stays invisible
 * to users until someone has done it.
 */
export async function POST(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Admin access required" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const parsed = createValuerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { statesCovered, specialisms, esvarbonNumber, ...rest } = parsed.data;

  // A registration number belongs to one practitioner. A second entry
  // claiming it means someone has copied another's credentials, which is
  // exactly the impersonation this directory exists to prevent.
  const clash = await prisma.valuer.findUnique({
    where: { esvarbonNumber },
    select: { id: true, firmName: true },
  });
  if (clash) {
    return NextResponse.json(
      { error: `That ESVARBON number is already on file for ${clash.firmName}. Check the register before adding it again.` },
      { status: 409 },
    );
  }

  const valuer = await prisma.valuer.create({
    data: {
      ...rest,
      esvarbonNumber,
      statesCovered: statesCovered.join(","),
      specialisms: specialisms.join(","),
      verificationStatus: "PENDING",
    },
  });

  return NextResponse.json(
    {
      valuer: { id: valuer.id, verificationStatus: valuer.verificationStatus },
      note: "Added as pending. Confirm the ESVARBON registration before this firm is shown to anyone.",
    },
    { status: 201 },
  );
}
