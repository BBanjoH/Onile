/**
 * End-to-end payment flow, against the mock Flutterwave in
 * scripts/mock-flutterwave.mjs.
 *
 * The unit tests cover the decision rules and the webhook's HTTP layer, but
 * until this existed nothing exercised the path all the way through — quote,
 * checkout, webhook, fulfilment — because every call to the real API failed
 * and the webhook could therefore only ever be seen refusing things. This
 * proves the happy path works, and that each failure path is refused for the
 * right reason rather than by accident.
 *
 * Run:
 *   node scripts/mock-flutterwave.mjs 4010 &
 *   FLW_V3_BASE_URL=http://localhost:4010 \
 *   FLW_SECRET_KEY=mock-key-not-real \
 *   FLW_SECRET_HASH=test-secret-hash-value \
 *   npm run start &
 *   npx tsx scripts/test-payment-flow.ts
 */
import { prisma } from "@/lib/db";

const APP = process.env.APP_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_URL ?? "http://localhost:4010";
const HASH = process.env.FLW_SECRET_HASH ?? "test-secret-hash-value";

/**
 * Tags every row this run creates. paymentRef is unique in the schema, so
 * fixed references would have each run collide with the last one's leftovers
 * — which is exactly what happened the first time this was re-run.
 */
const RUN = Date.now().toString(36);
const TAG = `Flow Test ${RUN}`;

let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function login(email: string): Promise<string> {
  const res = await fetch(`${APP}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "password123" }),
  });
  const cookie = res.headers.get("set-cookie");
  if (!cookie) throw new Error(`login failed for ${email}`);
  return cookie.split(";")[0];
}

async function seedMockTransaction(id: string, tx: Record<string, unknown>) {
  await fetch(`${MOCK}/__transactions/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tx),
  });
}

async function sendWebhook(id: string, txRef: string, hash = HASH) {
  const res = await fetch(`${APP}/api/webhooks/flutterwave`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "verif-hash": hash },
    body: JSON.stringify({ data: { id: Number(id), tx_ref: txRef, status: "successful" } }),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** A fresh quoted referral, so each scenario starts from the same place. */
async function freshQuotedReferral(userEmail: string, feeKobo: number) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email: userEmail } });
  const referral = await prisma.valuationReferral.create({
    data: {
      requestedById: user.id,
      contactName: TAG,
      contactPhone: "2348012349999",
      consentToShareAt: new Date(),
      purpose: "MORTGAGE",
      state: "Lagos",
      area: "Ikoyi",
      propertyType: "APARTMENT",
      bedrooms: 3,
      feeKobo,
      feeStatus: "QUOTED",
      feeQuotedAt: new Date(),
    },
  });
  return referral;
}

async function cleanup(label: string) {
  const rows = await prisma.valuationReferral.findMany({
    where: { contactName: { startsWith: "Flow Test" } },
    select: { id: true },
  });
  await prisma.paymentEvent.deleteMany({
    where: { OR: [{ referralId: { in: rows.map((r) => r.id) } }, { txRef: { startsWith: "onile-flow-" } }] },
  });
  await prisma.valuationReferral.deleteMany({ where: { contactName: { startsWith: "Flow Test" } } });
  if (rows.length) console.log(`${label}: removed ${rows.length} test referral(s)`);
}

async function main() {
  // Before, not only after. A run that dies half way through would otherwise
  // leave rows whose unique paymentRef blocks every run after it.
  await cleanup("pre-run sweep");
  const cookie = await login("bisi.tenant@example.com");

  // ── Happy path ────────────────────────────────────────────────────────
  console.log("\n── the full path: quote, checkout, webhook, fulfilment");
  const r1 = await freshQuotedReferral("bisi.tenant@example.com", 2_500_000);

  const payRes = await fetch(`${APP}/api/referrals/${r1.id}/pay`, {
    method: "POST",
    headers: { cookie },
  });
  const payBody = (await payRes.json()) as { link?: string; error?: string };
  check("checkout opens and returns a link", payRes.ok && Boolean(payBody.link), payBody.error ?? payBody.link);

  const after = await prisma.valuationReferral.findUniqueOrThrow({ where: { id: r1.id } });
  check("a payment reference was issued and stored", Boolean(after.paymentRef), after.paymentRef ?? "");
  check("the link carries that same reference",
    Boolean(after.paymentRef && payBody.link?.includes(encodeURIComponent(after.paymentRef))));
  check("still unpaid merely for having opened checkout", after.feeStatus === "QUOTED", after.feeStatus);

  // Flutterwave will now report a matching, successful transaction.
  const txId = "900001";
  await seedMockTransaction(txId, {
    tx_ref: after.paymentRef,
    status: "successful",
    amount: 25000, // major units, as Flutterwave quotes them
    currency: "NGN",
  });
  const hook = await sendWebhook(txId, after.paymentRef!);
  check("webhook accepted", hook.status === 200 && (hook.body as { accepted?: boolean }).accepted === true,
    JSON.stringify(hook.body));

  const paid = await prisma.valuationReferral.findUniqueOrThrow({ where: { id: r1.id } });
  check("referral is now PAID", paid.feeStatus === "PAID", paid.feeStatus);
  check("payment timestamp recorded", Boolean(paid.feePaidAt));
  check("provider transaction id stored for reconciliation", paid.providerTxId === txId, paid.providerTxId);

  // A redelivery of that same transaction must change nothing.
  const replay = await sendWebhook(txId, after.paymentRef!);
  check("redelivery recognised as duplicate", (replay.body as { duplicate?: boolean }).duplicate === true);
  const events = await prisma.paymentEvent.count({ where: { eventId: txId } });
  check("only one event recorded for that transaction", events === 1, String(events));

  // ── Failure paths, each all the way through ───────────────────────────
  console.log("\n── what must be refused, end to end");

  type Case = { name: string; tx: Record<string, unknown>; expectReason: string };
  const cases: Case[] = [
    { name: "short payment", tx: { status: "successful", amount: 24999, currency: "NGN" }, expectReason: "Short payment" },
    { name: "token payment on a large fee", tx: { status: "successful", amount: 100, currency: "NGN" }, expectReason: "Short payment" },
    { name: "wrong currency", tx: { status: "successful", amount: 25000, currency: "USD" }, expectReason: "Currency mismatch" },
    { name: "transaction not successful", tx: { status: "failed", amount: 25000, currency: "NGN" }, expectReason: "reports the transaction" },
  ];

  let nextId = 910000;
  for (const c of cases) {
    const r = await freshQuotedReferral("bisi.tenant@example.com", 2_500_000);
    const ref = `onile-flow-${RUN}-${nextId}`;
    await prisma.valuationReferral.update({
      where: { id: r.id },
      data: { paymentRef: ref, paymentProvider: "FLUTTERWAVE", paymentCurrency: "NGN" },
    });
    const id = String(nextId++);
    await seedMockTransaction(id, { tx_ref: ref, ...c.tx });
    await sendWebhook(id, ref);

    const row = await prisma.valuationReferral.findUniqueOrThrow({ where: { id: r.id } });
    const ev = await prisma.paymentEvent.findFirst({ where: { eventId: id } });
    check(`${c.name}: not marked paid`, row.feeStatus === "QUOTED", row.feeStatus);
    check(`${c.name}: rejection explains itself`,
      Boolean(ev && !ev.accepted && ev.rejectedReason.includes(c.expectReason)),
      ev?.rejectedReason ?? "no event");
  }

  // Paying against someone else's reference.
  const victim = await freshQuotedReferral("bisi.tenant@example.com", 2_500_000);
  await prisma.valuationReferral.update({
    where: { id: victim.id },
    data: { paymentRef: `onile-flow-${RUN}-victim`, paymentCurrency: "NGN" },
  });
  const crossId = String(nextId++);
  await seedMockTransaction(crossId, {
    tx_ref: `onile-flow-${RUN}-somebody-else`,
    status: "successful",
    amount: 25000,
    currency: "NGN",
  });
  await sendWebhook(crossId, `onile-flow-${RUN}-victim`);
  const victimRow = await prisma.valuationReferral.findUniqueOrThrow({ where: { id: victim.id } });
  const crossEv = await prisma.paymentEvent.findFirst({ where: { eventId: crossId } });
  check("a transaction for another reference cannot settle this one", victimRow.feeStatus === "QUOTED");
  check("and says so", Boolean(crossEv && crossEv.rejectedReason.includes("Reference mismatch")),
    crossEv?.rejectedReason ?? "");

  // Leave nothing behind: debris quietly changes what the next run, and the
  // demo data, look like.
  await cleanup("cleanup");

  console.log(fails ? `\n${fails} CHECK(S) FAILED` : "\nFull payment flow verified against the mock.");
  await prisma.$disconnect();
  process.exit(fails ? 1 : 0);
}

main();
