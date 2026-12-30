import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createReferralSchema } from "@/lib/validation";
import { matchValuers } from "@/lib/valuers";

/**
 * Ask to be introduced to a registered valuer.
 *
 * Login is required here, unlike the price check, which is deliberately open
 * to anyone. The difference is what the two do: a price check returns public
 * market information, while this hands a named person's phone number to an
 * outside professional. An account means there is an accountable identity
 * behind the request, that nobody can submit a stranger's details at scale,
 * and that there is a way to tell the requester what happened.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Log in so we can introduce you to a valuer and tell you what happens next" },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = createReferralSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { consentToShare, priceCheckId, ...data } = parsed.data;

  // Carried only when it exists; a stale or invented id must not silently
  // attach someone else's price check to this request.
  let linkedPriceCheckId: string | null = null;
  if (priceCheckId) {
    const check = await prisma.priceCheck.findUnique({
      where: { id: priceCheckId },
      select: { id: true },
    });
    linkedPriceCheckId = check?.id ?? null;
  }

  // One open request per person per property at a time. A second identical
  // request does not get them seen sooner; it just sends the same person to
  // two firms, which wastes a professional's time and reads as a duplicate.
  const openDuplicate = await prisma.valuationReferral.findFirst({
    where: {
      requestedById: user.id,
      state: data.state,
      area: data.area,
      status: { in: ["NEW", "MATCHED", "ACCEPTED"] },
    },
    select: { id: true, status: true },
  });
  if (openDuplicate) {
    return NextResponse.json(
      {
        error:
          "You already have an open request for a property in this area. We will come back to you on that one rather than start a second.",
      },
      { status: 409 },
    );
  }

  const referral = await prisma.valuationReferral.create({
    data: {
      ...data,
      bedrooms: data.bedrooms ?? null,
      priceCheckId: linkedPriceCheckId,
      requestedById: user.id,
      // Recorded as a timestamp rather than a boolean: what matters later is
      // when someone agreed, not merely that a flag was set.
      consentToShareAt: new Date(),
      status: "NEW",
    },
  });

  // Told honestly, including when the answer is that nobody covers this state
  // yet — which is better than a promise we cannot keep.
  const available = await matchValuers({ state: data.state, purpose: data.purpose, limit: 3 });

  return NextResponse.json(
    {
      referral: { id: referral.id, status: referral.status },
      coverage: available.length,
      note: available.length
        ? `Request received. ${available.length} registered valuer${available.length === 1 ? " covers" : "s cover"} ${data.state}; we will introduce you and be in touch on ${data.contactPhone}.`
        : `Request received. We do not yet have a registered valuer covering ${data.state}, so this may take longer — we will tell you either way rather than leave you waiting.`,
    },
    { status: 201 },
  );
}
