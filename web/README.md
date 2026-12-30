# Onile — Web App

Next.js 16 (App Router) + Prisma + Tailwind CSS. This is the web app and the
JSON API that both the website and the mobile app run on.

## Features

- **Direct listings** — only landlord accounts can post properties, and
  posting requires confirming the listing is owner-authorized and
  commission-free.
- **Search & filters** — by area, property type, rent/sale/shortlet, price
  range, and bedroom count.
- **Tenant reviews & complaints** — anyone logged in can leave a star-rated
  review or a complaint on a property's page, visible to everyone browsing
  that listing, so prospective tenants know what they're getting into before
  they pay any fees.
- **Direct contact, gated by login** — a property's owner name and phone
  number (and a one-tap WhatsApp deep link) are only shown to logged-in
  users, which cuts down on scraping/spam while keeping contact free and
  direct.
- **Landlord ≠ agent verification, in five layers** — see below.
- **Landlord dashboard** — manage your own listings' status (available /
  rented / sold / taken down), see complaint counts at a glance, and run
  each listing's verification from the same page.
- **Installable as a mobile app (PWA)** — a web manifest, icons, and a
  service worker mean a phone browser can "Add to Home Screen" and get an
  app-like, standalone experience without visiting an app store. See
  `/mobile` for a proper native wrapper you can build into a real APK.

## Telling a landlord from an agent

Agents commonly post as if they were the owner, and many real landlords
(especially older ones) don't operate the account themselves — so a simple
"I am the owner" checkbox proves nothing. Instead:

1. **Honest proxy posting.** Posting a property lets you say "I'm posting
   for the owner" and give their name, phone number, and your relationship
   to them (child, caretaker, property manager, etc.) instead of quietly
   pretending to be them. Every downstream verification step targets that
   *owner's* phone, not the poster's account.
2. **Owner phone verification (OTP).** A one-time code is sent by SMS to
   the effective owner's number (`src/lib/sms.ts`, currently a dev-mode
   stub that logs/echoes the code — swap in Termii or Africa's Talking for
   production). This works on a basic feature phone: the owner just needs
   to read the code aloud over a call, no app or data connection required.
3. **Confirmed by a phone call.** Staff can call the owner directly and log
   the confirmation (`ownerCallVerifiedAt`/`ownerCallNote` on `Property`,
   done from `/admin/verifications`) — the option for owners who can't
   manage even the OTP step themselves.
4. **Ownership document review.** Landlords can submit a C of O, Deed of
   Assignment, Land Use Charge/utility bill, etc. for a specific listing
   (`PropertyVerificationDocument`); an admin approves or rejects it from
   the same admin queue. This is the highest trust badge, and it's tied to
   the property, not just an account.
5. **Fraud signals + reporting.** `findDuplicatePhoneSignals()`
   (`src/lib/verification.ts`) flags any phone number claimed as the
   "owner" across more than one account or owner name — the classic
   fingerprint of an agent posing as several different landlords — visible
   at `/admin/fraud-signals`. Tenants can also flag a listing directly with
   a dedicated "Report as Agent" option (distinct from a normal review/
   complaint), which lands in `/admin/agent-reports` for follow-up.

None of this makes verification instant or free — it's staff-review work by
design, the same way early Airbnb/marketplace trust was bootstrapped. The
trust badge shown on every listing (`src/components/TrustBadge.tsx`) always
reflects the *strongest* tier actually reached, so tenants can weigh it for
themselves rather than trusting an unqualified "Verified" label.

## Countering inflated prices: the fair-price check

Lagos asking prices are inflated by herd anchoring — one landlord's
optimistic figure becomes the reference the next one quotes, and the gap
between what is asked and what is achieved never shows up anywhere public.

The trap every other tool in this market falls into is training on listing
portal data. Nigeria has **no public registry of achieved property prices**,
so the only prices available in bulk are asking prices — which *are* the
inflation. A model fitted to them launders an inflated ask into an
authoritative-looking "valuation" that the landlord then quotes back at the
tenant. Onile therefore does the opposite: the benchmark reads *only* from
tenant-reported achieved prices (`RentEvidence`), and says "not enough data"
rather than guessing.

**Everything is compared on true first-year cost, never headline rent.** A
₦2.5m rent with 10% agency and 10% agreement fees costs more in year one
than a ₦2.8m rent with none — fees are where inflation hides, so both sides
of every comparison include them. The refundable caution deposit is reported
separately, as cash needed up front.

Where it shows up:

- `/price-check` — public, no login. Works for any property in Nigeria,
  listed here or not; the tenant holding an agent's quote for an unlisted
  flat is the main user.
- `/what-i-paid` — contribute an achieved price. Login required, one report
  per person per tenancy.
- A badge on each listing card, and a full panel on the property page.
- `/rent-report/[id]` — a printable Fair Rent Report (see below).

**Confidence degrades visibly rather than quietly.** Comparables are matched
exactly first (area + type + bedrooms) and the match is widened only as far
as needed, each widening costing a confidence step and being named in the
UI. `PriceBadge` renders nothing below moderate confidence — a badge reads
as a verdict however it is captioned, and attaching certainty to two data
points is the very thing this feature exists to oppose.

### The Fair Rent Report

`/rent-report/[id]` renders a price check as a document a tenant can print,
save as a PDF, or send as a link — to a landlord, or in support of a
challenge to a rent increase. It sets out the quote and its fee breakdown,
what tenants reported paying, the finding, **how the comparison was made**,
and what the document is not. Showing its own workings and its own limits is
what makes it hard to wave away.

Three things about it are deliberate:

- **It never recomputes.** It renders only from the `PriceCheck` row written
  when the check ran. Evidence arrives continuously and moves the benchmark,
  and a document whose numbers change after it has been handed over is worth
  less than no document. This is why `PriceCheck` stores a complete copy of
  the inputs and the result rather than keys to recompute from, and why the
  date of issue is on its face. `npm run test:valuation` asserts the snapshot
  is complete.
- **No report is issued without a benchmark.** Where there was no evidence to
  compare against, the page explains that and points to `/what-i-paid`
  instead of producing an official-looking page of blanks.
- **The URL is the capability.** The id is an unguessable cuid and the page
  is `noindex`; anyone holding the link can read it, because the tenant has
  to be able to show it to the landlord it concerns. It contains no
  identifying detail about the person who ran the check or about any tenant
  behind the evidence — only aggregates, and the free-text reference the user
  chose to type. The form warns them it will be visible to whoever they send
  it to.

Print styling lives in `src/app/globals.css` under `@media print`: site
chrome is dropped, A4 margins are set, and backgrounds are forced to print so
the finding does not come out white-on-white.

### Working nationally

Onile covers all 36 states and the FCT. Three things make that more than a
longer dropdown:

**State is a hard boundary on every benchmark.** Area names repeat across
Nigeria — Sabon Gari exists in Kano, Taraba and Zamfara; GRA in nearly every
state capital; Tudun Wada in several — and those are entirely different
markets. Comparables are filtered by state in the query *and* re-checked in
`stageMatches`, so no future match stage can widen past a state border by
accident. The widest fallback is `STATE_TYPE`, same property type elsewhere
in the same state. There is deliberately **no national stage**: Lagos rents
say nothing about Gombe rents, and a benchmark that crossed state lines to
find a number would be worse than admitting there is no evidence yet.
`npm run test:valuation` asserts this against a seeded Kano/Taraba
"Sabon Gari" collision.

**Area is free text with per-state suggestions, not a fixed list.** No closed
list of Nigerian neighbourhoods is both complete and honest. Shipping one
would mean inventing place names, or forcing a tenant in an unlisted town to
pick "Other" — which destroys the comparability the benchmark runs on. The
suggestion lists in `src/lib/geography.ts` are a starting point, denser where
the property market is denser, and are expected to be corrected by people who
live in those places. Matching is on a normalized key
(`normalizeAreaKey`), so "Lekki Phase 1", "lekki phase1" and "Ikeja G.R.A."
land where they should. Known gap: word order is not normalized, so
"Phase 1 Lekki" will not match "Lekki Phase 1" — a synonym table is the next
step once real entries show which variants people type.

**Tenancy law is per state, and silence is the default.** Tenancy is
legislated state by state, so there is no national agency-fee cap.
`src/lib/tenancy-law.ts` holds only states whose rules someone has actually
checked; everywhere else returns "nothing known" and the UI says nothing
about the law. Telling a tenant in Kano that their agent breached a Lagos
ceiling would be inventing law, and would discredit every other figure on the
page. Lagos is currently the only entry, and is marked `AWAITING_ASSENT`
rather than in force.

### Keeping the dataset honest

The benchmark is only as good as its resistance to landlords inflating it:

| Attack | Defence |
| --- | --- |
| Landlord reports a high rent on their own listing | Flagged `bySelfInterested` server-side and excluded from medians unless documented |
| One account submits repeatedly | One report per user per tenancy, enforced in the API |
| Client claims top evidence weight | Tier is decided server-side; `DOCUMENTED` is reachable only by admin review of a receipt |
| A few extreme figures drag the benchmark | Weighted **median**, not mean, with tails winsorized to the 10th/90th percentile |
| Stale data presented as current | Recency weighting, down to 8% beyond five years |
| Poisoning attempt deleted and forgotten | Admin exclusion sets a flag; the row and its trail survive |

### The evidence queue

`/admin/evidence` is where receipts get reviewed and poisoning attempts get
excluded. The design premise is that **a rent figure cannot be judged on its
own**: a moderator shown "₦2.8m, 2-bed, Lekki" has no way to tell a receipt
from a fabrication. So every row is scored against the median of its own
cohort, computed *without that row* — otherwise an outlier would help justify
its own deviation — and the queue leads with what needs a decision:

1. **Receipts waiting on review.** Someone attached a document and is being
   under-weighted until a human opens it. These people did the most to
   evidence their figure, so they come first.
2. **Outliers currently counting.** Far from comparable reports and affecting
   live benchmarks.
3. **Held back.** Recorded but not counted, chiefly landlords reporting on
   their own listings.
4. **Excluded.** The audit trail, reinstatable.

Two rules keep the screen from doing harm. An outlier is only flagged when
its cohort is **like-for-like** (an exact or area-and-type match): a
two-bedroom flat in Ogba measured against every apartment in Lagos looks
wildly out of line while being entirely ordinary for Ogba, and a moderator
acting on that would delete good data to make the dataset look tidy. And
exclusion **requires a reason**, since an unexplained exclusion is
indistinguishable later from a mistake.

`countsTowardBenchmark()` is a JavaScript mirror of the SQL filter the
benchmark uses, because the queue must explain per row *why* something is or
is not counting — a question SQL answers by omission. `npm run test:valuation`
asserts the two select the same rows, so they cannot drift.

### This is not a valuation

Under the Estate Surveyors and Valuers (Registration) Act only an
**ESVARBON-registered** valuer may issue a property valuation in Nigeria.
This feature produces *market information* and the UI must never call it
anything else. The natural paid extension is a referral to a registered
valuer when someone needs a formal report.

**Unverified at the time of writing:** the 5% agency-fee ceiling the UI
mentions comes from the Lagos tenancy reform reported as passed by the State
Assembly in December 2026 and awaiting the Governor's assent. Confirm it
against the gazetted text before presenting it as settled law —
`LAGOS_AGENCY_FEE_CAP_PERCENT` in `src/lib/constants.ts` is the single place
to change it.

### Valuation referrals

Onile stops at market information because only an ESVARBON-registered Estate
Surveyor and Valuer may value property in Nigeria. That boundary produces a
steady stream of people who need something Onile must not provide — a
valuation for a mortgage, a court, probate or company accounts — and
`/formal-valuation` hands them to someone who lawfully can.

The flow: a price-check result or a Fair Rent Report offers an introduction,
carrying the context already assembled (`?check=<priceCheckId>`); the request
is reviewed at `/admin/referrals` and matched to a firm from
`/admin/valuers`.

**The rule this exists to enforce: an unverified firm is never shown to
anyone.** Presenting someone as a registered valuer when their registration
has not been checked is the most damaging thing this product could do —
a person could buy a report that is worthless in the bank or court they
needed it for, having trusted us for the introduction. So:

- Valuers are created `PENDING` and are invisible until an admin confirms the
  registration **against the ESVARBON register itself**, not against what the
  firm said.
- Verifying requires recording how it was confirmed; the note is kept whatever
  the outcome.
- `matchValuers()` applies verification in the query rather than filtering
  afterwards, so no caller can forget to check.
- The admin API independently refuses to match a referral to an unverified
  firm, or to one that does not cover that state, so the UI is not the only
  thing standing in the way.
- ESVARBON numbers are unique: a duplicate means someone has copied another
  practitioner's credentials.
- `npm run test:valuation` sweeps every state in the fixture and asserts no
  unverified firm surfaces anywhere.

Contact details go to an outside professional, so the request is refused
without explicit affirmative consent, and the moment of consent is stored as
a timestamp rather than a boolean.

#### The client-pays model

Since a valuer may not pay for introductions, the client pays instead — but
for **work Onile performs**, never for access to a name. A fee charged purely
for an introduction would be the prohibited arrangement with the invoice
pointed the other way, and would deserve to be read that way. What is sold is
the **Valuation Evidence Pack** (`/evidence-pack/[id]`): the market evidence
assembled, normalized and set out for the valuer, so they begin with the work
already done rather than from nothing.

Three rules hold it together, all in `src/lib/referral-pricing.ts`:

**Nobody pays to find out whether their rent is fair.** The price check is
free, needs no login, and stays that way. The population that needs a *formal*
valuation — buying, raising a mortgage, settling an estate, in a dispute — has
a transaction and the means behind it. `RENT_REVIEW` is the one purpose that
can still reach a squeezed tenant, so it can never be charged for; the API
refuses to quote a fee against it.

**The fee is set to zero by default.** A price is a commercial decision and
belongs to whoever runs this. The whole flow works at zero, and
`DEFAULT_FEE_KOBO` is one number to change. Money is stored in **kobo as
integers** — a rounding error on a refund destroys trust out of all proportion
to its size.

**There is a refund guarantee, and it is code, not a promise.**
`assessRefund()` decides when money is owed back — no firm took it on, the
matched firm declined, withdrawn before delivery — and `/admin/referrals`
shows the verdict on the referral itself. A refund that depends on someone
remembering is a refund that quietly does not happen. Note what is *not* a
reason to refund: a valuation the client dislikes. They paid for the work, not
for a number, and refunding on an unwelcome result would put Onile's thumb on
a valuer's independent opinion.

No payment provider is wired up. Recording a payment notes that money arrived
by whatever means; it does not take one.

##### Taking payment

Flutterwave, via **hosted checkout** — the payer goes to Flutterwave's own
page. Card details never reach this server, which keeps the whole application
out of PCI DSS scope. `src/lib/flutterwave.ts` follows the pattern in the
Flutterwave plugin's setup skill.

**Nothing is ever marked paid because somebody said so.** Two inputs claim a
payment succeeded, and neither is trusted:

- *The browser returning from checkout.* Flutterwave appends `status`,
  `tx_ref` and `transaction_id` to the redirect. None are read.
  `/referral-payment/[id]` shows the **stored** status, which only the webhook
  can have changed. The cost is that an honest payer can briefly see "not
  confirmed yet" on a payment that did succeed; that is the right way round.
- *The webhook body.* Flutterwave v3 authenticates webhooks with a shared
  secret echoed in a `verif-hash` header — **not** an HMAC over the payload.
  It proves the sender knows a secret; it cannot show the body was not
  altered or replayed. So the hash check is a filter, not the decision.

The decision comes from calling `/transactions/{id}/verify` and checking what
Flutterwave says: status successful, reference matching the one we issued,
currency matching, and the amount not short. Underpayment is refused with no
tolerance. Overpayment is accepted and flagged for refund, since refusing it
would leave the payer out of pocket with nothing to show.

Idempotency is a unique constraint on `PaymentEvent (provider, eventId)`, not
a check-then-write that two concurrent deliveries would both pass. Providers
retry on any non-2xx and on slow responses retry deliveries that in fact
succeeded, so duplicates are routine. Every notification is recorded whether
accepted or not, because a payment dispute is argued from records.

There is a mock of the Flutterwave API in `scripts/mock-flutterwave.mjs`, so
the whole path can be exercised without credentials or network access:

```bash
npm run mock:flutterwave &
FLW_V3_BASE_URL=http://localhost:4010 \
FLW_SECRET_KEY=mock-key-not-real \
FLW_SECRET_HASH=test-secret-hash-value \
npm run start &
npm run test:payment-flow
```

That covers quote, checkout, webhook and fulfilment end to end — and proves
each failure path is refused for the stated reason: short by one kobo, ₦100
against a ₦25,000 fee, wrong currency, an unsuccessful transaction, and a
transaction paid against somebody else's reference. It is repeatable and
cleans up after itself.

What the mock does **not** establish is that the real API accepts what we
send. `npm run verify:flutterwave` does one live test-mode round trip with
the actual client:

```bash
FLW_SECRET_KEY=<test key> npm run verify:flutterwave
```

**Verified live** on 29 December 2026: the real API accepts our checkout
request shape and returns a hosted link; 2,500,000 kobo is correctly sent as
`25000.00` and accepted; and `verifyTransaction` raises on an unknown id
rather than returning a usable transaction.

**Settled by a real test-mode payment** (₦500 NGN bank transfer, 30 December
2026). The verify response returned `amount: 500`, `charged_amount: 500`,
`app_fee: 7`, `amount_settled: 493`, and the webhook took the referral from
`QUOTED` to `PAID` on that genuine transaction.

The provider's fee therefore comes out at **settlement** and does not reduce
`charged_amount`. Reading `amount` is correct. The trap avoided is
`amount_settled`: it is what actually lands in the account, so it reads like
the honest figure to check — and checking it would have **rejected that ₦500
payment as ₦7 short**, refusing an honest payer for paying exactly what they
were asked.

Not exercised by that transaction: card payments, and anything crossing
currencies, where `charged_amount` may genuinely diverge. The log line in
`verifyTransaction` stays for that reason.

A payment can always be found again from our own `tx_ref` via
`/v3/transactions/verify_by_reference`, which is why the reference is issued
and stored before checkout opens — the test payment above was reconciled that
way after the checkout page hung without showing a transaction id.

Behind an HTTPS proxy, run it with `NODE_USE_ENV_PROXY=1` (Node ≥ 22.21).
Node's built-in `fetch` ignores `HTTPS_PROXY` otherwise and fails with
`ENOTFOUND`, which reads as a DNS fault rather than a proxy one.

Verify the HTTP layer with `npm run test:webhook` against a running server. The decision
rules themselves are covered by `npm run test:valuation`: forged and near-miss
signatures, payment against another reference, wrong currency, short by one
kobo, ₦100 against a ₦25,000 fee, and overpayment.

The property worth re-checking after any change here: a webhook carrying the
**correct secret**, a **real reference** and a claim of success must still
fulfil nothing unless Flutterwave itself confirms it.

**Configuration.** `FLW_SECRET_KEY` and `FLW_SECRET_HASH`, both optional — unset,
the referral flow still works end to end and the app simply says online
payment is not switched on. Use a test key (`FLWSECK_TEST-…`) anywhere that is
not production, and point the dashboard webhook at
`/api/webhooks/flutterwave`.

##### What the pack must never contain

Individual tenant reports. Not one, at any sample size.

A valuer assessing comparables would genuinely like the rows — but a landlord
knows what their own tenant paid, and a row reading "3-bed, Independence
Layout, Q1 2026, ₦1,400,000" would tell them their tenant reported it. That is
a tenant exposed to retaliation through a document we sold to someone else,
and the entire dataset depends on that being impossible. So the pack carries
the distribution, the evidence-quality breakdown, the recency profile and the
method — everything needed to judge what weight the evidence deserves — and
never the evidence itself. `npm run test:valuation` asserts no report id and no
reporter's name can appear in a generated pack.

The evidence breakdown comes from the benchmark itself rather than a separate
query, because only the benchmark knows which rows survived its match stage. A
caller re-deriving it described a different set whenever the match widened —
reporting a median drawn from fifteen reports beside an empty breakdown,
precisely when a reader most needs it.

#### On charging the valuer — read before building billing

**There is deliberately no commission field in the schema.** NIESV practice
material states that a registered valuer may not *"offer to provide ... any
gift or favour whether in money or kind designed to secure instruction for
work or introduction of a client"*, which reads as a bar on a valuer paying
for introductions. A schema column for per-referral commission would quietly
encode a model that may be impermissible, and would be awkward to unwind once
firms were signed up against it.

What this does not rule out: charging the **client** for Onile's own work in
preparing the evidence pack, which is a different transaction from a valuer
paying for leads. The UI currently promises the introduction is free and that
Onile takes no share of the valuer's fee — change that copy only after the
2015 ESVARBON Code of Professional Conduct has been read in full. The claims
above come from course material and press reporting, not the Code itself.

### Tests

`npm run test:valuation` (needs a seeded database) covers the cost
normalization, the weighted statistics, and the integrity properties above —
including a regression test for a bug worth knowing about: excluding a
listing's own evidence with Prisma's `NOT: { propertyId: id }` compiles to
SQL that silently discards every row where `propertyId` is null, which was
most of the dataset.

## Data model

See `prisma/schema.prisma`. Core entities: `User` (tenant/landlord/admin),
`Property` (+ `PropertyImage`, plus the proxy-posting and verification
fields described above), `PropertyVerificationDocument`, `OtpCode`, and
`Review` (doubles as review, complaint, or agent report via a `type`
field), plus `RentEvidence` (achieved prices with their fee breakdown and
evidence tier) and `PriceCheck` (an audit log of every benchmark served,
which doubles as a demand-ranked list of areas needing data). SQLite is the dev default (zero setup); the schema is written to be
Postgres-compatible too (see the comment at the top of the schema file for
the one-line switch).

## Local setup

```bash
npm install
cp .env.example .env        # then edit JWT_SECRET
npx prisma db push          # create the SQLite database from the schema
npm run db:seed             # seed demo landlords, tenants, listings, reviews
npm run dev                 # http://localhost:3000
```

Demo accounts seeded by `db:seed` (password for all: `password123`):

| Role                | Email                          | Notes                                                    |
| ------------------- | ------------------------------ | --------------------------------------------------------- |
| Landlord            | tunde.owner@example.com        | Has a pending doc + an approved (document-verified) listing |
| Landlord            | chioma.owner@example.com       | Has a call-verified listing                               |
| Landlord (caretaker) | yusuf.caretaker@example.com   | Posts on behalf of an elderly relative, phone-verified    |
| Landlord (agent-like) | kunle.suspicious@example.com | Reuses one phone across different "owners" — trips the fraud-signal detector |
| Tenant              | bisi.tenant@example.com        |                                                             |
| Tenant              | femi.tenant@example.com        | Filed the seeded agent report                              |
| Admin               | admin@onile.app                | Trust & Safety dashboard at `/admin`                       |

## Moving to production

1. **Database**: provision a managed Postgres instance (Supabase, Railway,
   Neon, RDS...). In `prisma/schema.prisma`, change the datasource
   `provider` from `"sqlite"` to `"postgresql"`, point `DATABASE_URL` at it,
   then run `npx prisma migrate dev` once to create the migration and apply
   it (subsequent deploys use `npx prisma migrate deploy`).
2. **Secrets**: generate a real `JWT_SECRET` (`openssl rand -base64 48`) and
   set it in your hosting provider's environment variables — never commit
   `.env`.
3. **Deploy**: this is a stock Next.js app, so it deploys as-is to Vercel,
   or any Node host that can run `next build && next start`.
4. **Images**: the MVP takes image URLs directly (paste a link, e.g. from
   any image host) rather than handling file uploads, to keep the MVP
   scope small. A real launch should add uploads to S3/Cloudflare
   R2/Supabase Storage.
5. **SMS delivery**: `src/lib/sms.ts` is a dev-mode stub — it logs the OTP
   and returns it in the API response (only outside `NODE_ENV=production`)
   instead of sending a real text. Replace its body with a real provider
   call before launch; Termii and Africa's Talking both have solid coverage
   for Nigerian numbers. Also remove the `devCode` passthrough in
   `src/app/api/properties/[id]/verify-owner-phone/send/route.ts` once a
   real provider is wired up.
6. **Admin accounts**: there's no signup path for `ADMIN` — the seed script
   creates one demo account. Promote/create admins directly in the
   database (or build an internal tool) before relying on the `/admin`
   Trust & Safety dashboard in production.

## API

All routes are under `/api` and return JSON:

- `POST /api/auth/signup`, `/api/auth/login`, `/api/auth/logout`, `GET /api/auth/me`
- `GET /api/properties` (search/filter), `POST /api/properties` (landlord only)
- `GET|PATCH|DELETE /api/properties/:id`
- `POST /api/properties/:id/verify-owner-phone/send` — send an OTP to the effective owner's phone
- `POST /api/properties/:id/verify-owner-phone/verify` — consume the OTP, mark `ownerPhoneVerifiedAt`
- `POST /api/properties/:id/documents` — submit an ownership document for review
- `POST /api/reviews` — review, complaint, or agent report (`type` field)
- `PATCH /api/admin/documents/:id` — approve/reject a document (admin only)
- `PATCH /api/admin/properties/:id/call-verify` — log a phone-call confirmation (admin only)
- `PATCH /api/admin/reviews/:id/resolve` — resolve an agent report (admin only)
- `POST /api/price-check` — benchmark an asking price against achieved prices (public, no auth)
- `POST /api/rent-evidence` — submit what you actually paid (login required)
- `PATCH /api/admin/rent-evidence/:id` — promote to documented, exclude, or reinstate (admin only), driving `/admin/evidence`
