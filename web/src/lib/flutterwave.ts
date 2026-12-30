import { createHash, timingSafeEqual, randomBytes } from "crypto";

/**
 * Flutterwave integration.
 *
 * THE ONE RULE: nothing is ever marked paid because somebody said so.
 *
 * Neither the browser coming back from checkout nor the webhook body is
 * trusted on its own. Both are attacker-controllable — the redirect
 * obviously so, and the webhook because Flutterwave v3 authenticates it with
 * a *shared secret echoed in a header* (`verif-hash`) rather than an HMAC
 * over the payload. That secret proves the sender knows it; it does not
 * prove the body was not altered, and it cannot prove the body was not
 * replayed.
 *
 * So the hash check is a cheap filter, not the decision. Fulfilment happens
 * only after calling back to Flutterwave for the transaction and checking
 * what *they* say the status, amount and currency are. That is the only
 * statement about money this code believes.
 *
 * CARD DATA NEVER TOUCHES THIS SERVER. Checkout is hosted: the payer is sent
 * to Flutterwave's own page. Taking card details here would pull the whole
 * application into PCI DSS scope for no benefit.
 */

const V3_BASE_URL = process.env.FLW_V3_BASE_URL ?? "https://api.flutterwave.com/v3";
const SECRET_KEY = process.env.FLW_SECRET_KEY;
const SECRET_HASH = process.env.FLW_SECRET_HASH;

export type FlwResponse<T> = {
  status: "success" | "error";
  message: string;
  data: T;
};

export class FlutterwaveApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly payload?: unknown,
  ) {
    super(message);
    this.name = "FlutterwaveApiError";
  }
}

/** Whether payments can run at all. Checked before anything is offered. */
export function paymentsConfigured(): boolean {
  return Boolean(SECRET_KEY);
}

export function webhookConfigured(): boolean {
  return Boolean(SECRET_HASH);
}

async function flwRequest<T>(path: string, init: RequestInit = {}): Promise<FlwResponse<T>> {
  if (!SECRET_KEY) throw new Error("Missing FLW_SECRET_KEY");

  const response = await fetch(`${V3_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SECRET_KEY}`,
      ...(init.headers ?? {}),
    },
  });

  const body = (await response.json()) as FlwResponse<T>;
  if (!response.ok || body.status === "error") {
    throw new FlutterwaveApiError(
      body.message || "Flutterwave request failed",
      response.status,
      body,
    );
  }
  return body;
}

/**
 * Our reference for a payment attempt.
 *
 * Carries the referral id so a stray payment can always be traced back, plus
 * random bytes so a reference is never guessable or reusable — a predictable
 * tx_ref invites someone to pay against a reference that is not theirs.
 */
export function buildPaymentRef(referralId: string): string {
  return `onile-${referralId.slice(-10)}-${randomBytes(6).toString("hex")}`;
}

export type CheckoutRequest = {
  txRef: string;
  amountKobo: number;
  currency: string;
  redirectUrl: string;
  customer: { email: string; name: string; phonenumber?: string };
  title: string;
  description: string;
};

/**
 * Open a hosted checkout and return the link to send the payer to.
 *
 * Flutterwave quotes amounts in major units, while everything here is held in
 * kobo. The conversion happens once, here, and the webhook converts back the
 * same way before comparing — so a mismatch shows up as a rejected payment
 * rather than as silent under-collection.
 */
export async function createCheckout(req: CheckoutRequest): Promise<{ link: string }> {
  const body = await flwRequest<{ link: string }>("/payments", {
    method: "POST",
    body: JSON.stringify({
      tx_ref: req.txRef,
      amount: (req.amountKobo / 100).toFixed(2),
      currency: req.currency,
      redirect_url: req.redirectUrl,
      customer: req.customer,
      customizations: { title: req.title, description: req.description },
    }),
  });
  return { link: body.data.link };
}

export type VerifiedTransaction = {
  id: number;
  txRef: string;
  status: string;
  amountKobo: number;
  currency: string;
};

/**
 * Ask Flutterwave what actually happened. This is the statement that counts.
 *
 * On which amount field to read — settled against a real transaction.
 *
 * The verify response carries `amount`, `charged_amount`, `app_fee` and
 * `amount_settled`. A live NGN bank transfer of 500 on 30 December 2026
 * returned:
 *
 *     amount: 500, charged_amount: 500, app_fee: 7, amount_settled: 493
 *
 * So the provider's fee comes out at settlement; it does not reduce
 * `charged_amount`. We read `amount`, which is what the customer was asked
 * for and therefore the right answer to "did this person pay the fee we
 * quoted them".
 *
 * The trap this avoids is `amount_settled`. It is the figure that lands in
 * the merchant account, so it reads like the honest one to check — and
 * checking it would have rejected that 500 payment as short by 7. An honest
 * payer refused, for paying exactly what they were asked.
 *
 * What that transaction did NOT exercise: a card payment, or anything
 * crossing currencies, where `charged_amount` may genuinely diverge. The log
 * line below stays for that reason — the first time the two differ is worth
 * looking at.
 */
export async function verifyTransaction(transactionId: string | number): Promise<VerifiedTransaction> {
  const body = await flwRequest<{
    id: number;
    tx_ref: string;
    status: string;
    amount: number;
    /** Read deliberately for logging only — see the note above. */
    charged_amount?: number;
    currency: string;
  }>(`/transactions/${transactionId}/verify`, { method: "GET" });

  if (
    typeof body.data.charged_amount === "number" &&
    body.data.charged_amount !== body.data.amount
  ) {
    // Not an error, and not acted on — but worth a line in the log the first
    // time it appears, because it is the moment to check the assumption above
    // against a real transaction.
    console.info(
      `Flutterwave ${body.data.tx_ref}: amount ${body.data.amount} differs from charged_amount ${body.data.charged_amount}; verification uses amount`,
    );
  }

  return {
    id: body.data.id,
    txRef: body.data.tx_ref,
    status: body.data.status,
    amountKobo: Math.round(body.data.amount * 100),
    currency: body.data.currency,
  };
}

/**
 * Compare the `verif-hash` header against our configured secret.
 *
 * Constant-time, because a byte-by-byte compare that returns early leaks the
 * secret to anyone willing to measure the difference. Hashing both sides
 * first means the comparison is over equal-length buffers, which
 * timingSafeEqual requires and which also stops the length of the header
 * leaking the length of the secret.
 *
 * Passing this proves the sender knows a shared secret. It proves nothing
 * about the body, which is why callers must still verify server-side.
 */
export function verifyWebhookHash(header: string | null): boolean {
  if (!SECRET_HASH || !header) return false;
  const a = createHash("sha256").update(header).digest();
  const b = createHash("sha256").update(SECRET_HASH).digest();
  return timingSafeEqual(a, b);
}

export type PaymentDecision =
  | { accept: true; reason: string }
  | { accept: false; reason: string };

/**
 * Whether a verified transaction may settle a particular quoted fee.
 *
 * Pure, and separated from both the network and the database so the rules
 * that decide whether money is accepted can be read, and tested, on their
 * own. The checks that matter:
 *
 *  - the transaction succeeded, as Flutterwave reports it, not as the
 *    webhook claimed;
 *  - the reference matches the one we issued for this referral, so a payment
 *    for one matter cannot settle another;
 *  - the currency matches, since 25,000 of some other unit is not the fee;
 *  - the amount is not short. Underpayment is accepted nowhere, and a
 *    tolerance here would be an invitation.
 *
 * Overpayment is allowed through rather than rejected: refusing it would
 * leave the payer out of pocket with nothing to show, which is worse for
 * them than being owed a small refund.
 */
export function decidePayment(opts: {
  verified: VerifiedTransaction;
  expectedTxRef: string;
  expectedAmountKobo: number;
  expectedCurrency: string;
}): PaymentDecision {
  const { verified, expectedTxRef, expectedAmountKobo, expectedCurrency } = opts;

  if (verified.status.toLowerCase() !== "successful") {
    return { accept: false, reason: `Flutterwave reports the transaction as "${verified.status}"` };
  }
  if (verified.txRef !== expectedTxRef) {
    return {
      accept: false,
      reason: `Reference mismatch: paid against ${verified.txRef}, expected ${expectedTxRef}`,
    };
  }
  if (verified.currency !== expectedCurrency) {
    return {
      accept: false,
      reason: `Currency mismatch: paid in ${verified.currency}, expected ${expectedCurrency}`,
    };
  }
  if (verified.amountKobo < expectedAmountKobo) {
    return {
      accept: false,
      reason: `Short payment: ${verified.amountKobo} kobo against ${expectedAmountKobo} kobo quoted`,
    };
  }
  return {
    accept: true,
    reason:
      verified.amountKobo > expectedAmountKobo
        ? `Paid ${verified.amountKobo} kobo against ${expectedAmountKobo} quoted — overpaid, refund the difference`
        : "Verified against Flutterwave: status, reference, currency and amount all match",
  };
}
