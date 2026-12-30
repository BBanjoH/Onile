/**
 * What a client pays Onile for a valuation referral, and when they get it back.
 *
 * THE SHAPE OF THIS, AND WHY
 *
 * A registered valuer may not pay a third party to secure introductions, so
 * Onile cannot take a commission from the firm (see src/lib/valuers.ts). The
 * client pays instead — but a fee charged to the client purely for *access to
 * a name* would be the same prohibited arrangement with the invoice pointed
 * the other way, and it would deserve to be seen that way. So the fee is for
 * work Onile performs and can be held to: checking the client's own
 * documents, assembling the evidence pack, and chasing the matter until a
 * registered firm has taken it on.
 *
 * WHO PAYS, AND WHO MUST NOT
 *
 * Nobody is charged to find out whether their rent is fair. That check is
 * free, has no login, and must stay that way: this product exists because
 * tenants are being squeezed, and charging them for the thing that protects
 * them would be incoherent. A formal valuation is a different population —
 * someone buying, raising a mortgage, settling an estate, or in a dispute —
 * who has a transaction and the means behind it. RENT_REVIEW is the one
 * purpose that can still reach a tenant under pressure, so it is never
 * charged for.
 */

import type { ReferralPurpose } from "@/lib/constants";

/**
 * The default fee, in kobo. Zero deliberately.
 *
 * A price is a commercial decision and belongs to whoever runs this, not to
 * whoever wrote the code. While this is zero nothing is charged, the whole
 * flow works, and the plumbing is ready for a number to be put in. Set it
 * here, or quote per referral from the admin screen.
 */
export const DEFAULT_FEE_KOBO = 0;

/** Purposes never charged for, whatever the default is set to. */
const ALWAYS_FREE: ReferralPurpose[] = [
  // A tenant challenging a rent increase is exactly the person this product
  // is for. Charging them to defend themselves would be the wrong business.
  "RENT_REVIEW",
];

export function isChargeablePurpose(purpose: string): boolean {
  return !ALWAYS_FREE.includes(purpose as ReferralPurpose);
}

export function feeForPurpose(purpose: string): number {
  return isChargeablePurpose(purpose) ? DEFAULT_FEE_KOBO : 0;
}

export function formatKobo(kobo: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: kobo % 100 === 0 ? 0 : 2,
  }).format(kobo / 100);
}

export type FeeStatus = "NONE" | "QUOTED" | "PAID" | "WAIVED" | "REFUNDED";

type RefundSubject = {
  feeKobo: number;
  feeStatus: string;
  status: string;
  valuerId: string | null;
  packIssuedAt: Date | null;
};

export type RefundAssessment = {
  due: boolean;
  reason: string;
};

/**
 * Whether Onile owes this client their money back.
 *
 * Written as a function the admin screen reads, rather than left to whoever
 * is working the queue to remember, because a refund that depends on someone
 * noticing is a refund that quietly does not happen. The rule is that the
 * client pays for an outcome — an evidence pack, and a registered firm that
 * took the matter on — and if they did not get it, the money goes back.
 *
 * Note what is deliberately NOT a reason to keep the fee: the valuation
 * coming back lower than the client hoped. They paid for the work, not for a
 * number, and refunding on an unwelcome result would put Onile's thumb on a
 * valuer's independent opinion.
 */
export function assessRefund(referral: RefundSubject): RefundAssessment {
  if (referral.feeStatus !== "PAID" || referral.feeKobo <= 0) {
    return { due: false, reason: "Nothing has been paid on this referral." };
  }

  if (referral.status === "DECLINED" && !referral.valuerId) {
    return {
      due: true,
      reason: "No registered valuer took this on, so the client did not get what they paid for.",
    };
  }
  if (referral.status === "DECLINED") {
    return {
      due: true,
      reason:
        "The matched firm declined. Refund unless another registered firm has since taken it on — re-match first if one can.",
    };
  }
  if (referral.status === "CANCELLED" && !referral.packIssuedAt) {
    return {
      due: true,
      reason: "Withdrawn before the evidence pack was issued, so no work was delivered.",
    };
  }
  if (referral.status === "CANCELLED") {
    return {
      due: true,
      reason:
        "Withdrawn after the pack was issued. The pack was delivered, so a partial refund may be fairer than none — decide and record which.",
    };
  }
  return { due: false, reason: "Work delivered and the matter is with a registered firm." };
}

/**
 * Whether the evidence pack may be released.
 *
 * Released on payment, or where the fee was waived or never charged — so a
 * free referral still gets the full pack. Withholding the work from someone
 * who was never asked to pay would be mean and pointless.
 */
export function canIssuePack(referral: { feeKobo: number; feeStatus: string }): boolean {
  if (referral.feeKobo <= 0) return true;
  return referral.feeStatus === "PAID" || referral.feeStatus === "WAIVED";
}

/**
 * The promise shown to the client before they pay. Kept here beside the rule
 * that enforces it, so the words and the behaviour cannot drift apart.
 */
export const REFUND_PROMISE =
  "If no registered valuer takes your matter on, you get every naira back. The fee is for the work we do — checking your documents, preparing the evidence pack and finding you a firm whose registration we have confirmed — not for the valuer's opinion, and never for a particular answer.";
