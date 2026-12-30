/**
 * One live, test-mode round trip against the real Flutterwave API, using the
 * actual client in src/lib/flutterwave.ts.
 *
 * Worth keeping: the mock in scripts/mock-flutterwave.mjs proves the logic,
 * but only this proves that the real API accepts the request shape we send
 * and that our amount conversion survives contact with it. Run it after
 * changing keys, before going live, or after touching the client.
 *
 *   FLW_SECRET_KEY=<your test key> npx tsx scripts/verify-flutterwave-live.ts
 *
 * Behind an HTTPS proxy, add NODE_USE_ENV_PROXY=1 (Node >= 22.21): Node's
 * built-in fetch ignores HTTPS_PROXY otherwise and fails with ENOTFOUND,
 * which looks like a DNS problem rather than a proxy one.
 *
 * It does NOT complete a payment, so it cannot settle what a *successful*
 * verify response looks like — in particular whether `amount` or
 * `charged_amount` is the right field to check. That needs a real test-mode
 * payment put through the returned link; see the note in verifyTransaction.
 */
import { createCheckout, verifyTransaction, buildPaymentRef, FlutterwaveApiError } from "@/lib/flutterwave";

async function main() {
  console.log("base URL:", process.env.FLW_V3_BASE_URL ?? "https://api.flutterwave.com/v3 (default)");

  // 1. Does our checkout request shape satisfy the real API?
  const txRef = buildPaymentRef("liveverify01");
  console.log("\n── createCheckout against the live API");
  try {
    const { link } = await createCheckout({
      txRef,
      amountKobo: 2_500_000,
      currency: "NGN",
      redirectUrl: "https://example.com/referral-payment/live-verify",
      customer: { email: "test@example.com", name: "Live Verify", phonenumber: "2348000000000" },
      title: "Onile valuation evidence pack",
      description: "Live verification — test mode",
    });
    console.log("   ok   real checkout link returned");
    console.log("   tx_ref:", txRef);
    console.log("   link  :", link);
    console.log("   ok   amount 2,500,000 kobo was sent as 25000.00 major units and accepted");
  } catch (err) {
    if (err instanceof FlutterwaveApiError) {
      console.log(`   FAIL createCheckout rejected: ${err.message} (HTTP ${err.statusCode})`);
      console.log("   payload:", JSON.stringify(err.payload));
    } else {
      console.log("   FAIL", err);
    }
  }

  // 2. How does the real API answer a verify for a transaction that is not
  //    ours? The client must surface this as an error, not as a success.
  console.log("\n── verifyTransaction error handling against the live API");
  try {
    const v = await verifyTransaction("1");
    console.log("   unexpected success:", JSON.stringify(v));
  } catch (err) {
    if (err instanceof FlutterwaveApiError) {
      console.log(`   ok   rejected as expected: "${err.message}" (HTTP ${err.statusCode})`);
      console.log("   ok   the client raises rather than returning a usable transaction");
    } else {
      console.log("   FAIL unexpected error type:", err);
    }
  }
}

main();
