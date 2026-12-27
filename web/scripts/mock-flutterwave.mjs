#!/usr/bin/env node
/**
 * A stand-in for Flutterwave's v3 API, for testing the payment path without
 * credentials or network access.
 *
 * It exists because the parts of a payment integration most likely to be
 * wrong — the shape of the request, how amounts are converted, whether the
 * webhook actually marks anything paid — cannot be exercised at all while
 * every call to the real API fails. Pointing FLW_V3_BASE_URL here runs the
 * genuine client code in src/lib/flutterwave.ts against controllable
 * responses, so the happy path can be proven to work and each failure path
 * proven to be refused.
 *
 * What it does NOT establish: that Flutterwave's real responses match the
 * documented shape this mock imitates. Only a live test-mode call settles
 * that, and it is the one step left.
 *
 * Usage:
 *   node scripts/mock-flutterwave.mjs [port]
 *
 * Control endpoint, to decide what a later verify returns:
 *   POST /__transactions/:id   { tx_ref, status, amount, currency }
 */
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 4010);
const transactions = new Map();

function send(res, code, body) {
  const payload = JSON.stringify(body);
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(payload);
}

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return {};
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const path = url.pathname;

  // Seed what a verify call should return for a given transaction id.
  const control = path.match(/^\/__transactions\/([^/]+)$/);
  if (control && req.method === "POST") {
    transactions.set(control[1], await readJson(req));
    return send(res, 200, { ok: true });
  }

  // Every real endpoint requires the secret key, so a missing or malformed
  // Authorization header is caught here rather than in production.
  const auth = req.headers.authorization ?? "";
  if (!auth.startsWith("Bearer ") || auth.length < 12) {
    return send(res, 401, { status: "error", message: "Authorization required", data: null });
  }

  if (path === "/payments" && req.method === "POST") {
    const body = await readJson(req);
    if (!body.tx_ref || !body.amount || !body.currency) {
      return send(res, 400, { status: "error", message: "Missing fields", data: null });
    }
    return send(res, 200, {
      status: "success",
      message: "Hosted Link",
      data: { link: `http://localhost:${port}/checkout/${encodeURIComponent(body.tx_ref)}` },
    });
  }

  const verify = path.match(/^\/transactions\/([^/]+)\/verify$/);
  if (verify && req.method === "GET") {
    const tx = transactions.get(verify[1]);
    if (!tx) {
      return send(res, 404, { status: "error", message: "No transaction found", data: null });
    }
    return send(res, 200, {
      status: "success",
      message: "Transaction fetched successfully",
      data: {
        id: Number(verify[1]),
        tx_ref: tx.tx_ref,
        status: tx.status ?? "successful",
        amount: tx.amount,
        // Present on real responses and deliberately allowed to differ, so
        // the client's handling of the distinction can be exercised.
        charged_amount: tx.charged_amount ?? tx.amount,
        currency: tx.currency ?? "NGN",
      },
    });
  }

  send(res, 404, { status: "error", message: `No mock route for ${req.method} ${path}`, data: null });
});

server.listen(port, () => console.log(`mock flutterwave listening on ${port}`));
