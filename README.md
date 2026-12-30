# Onile

*"Onile"* is Yoruba for "landlord" / "owner of the house" — fitting, since
that's exactly who this app connects you with.

Lagos's rental and property market is heavily distorted by agents/middlemen
whose commissions (commonly 10%+ of a year's rent, on top of "agreement" and
"caution" fees) inflate the real cost of housing. Onile lets tenants and
buyers find and contact landlords **directly**, and lets past tenants leave
**honest reviews and complaints** about a property so the next person isn't
walking in blind.

## What's in this repo

```
web/      Next.js web app + JSON API + database (the core product)
mobile/   Expo React Native app — a wrapper that builds into a real,
          downloadable, installable Android/iOS app
```

### `web/` — the core app

- Landlords/owners post listings directly. Posting can be done honestly
  "on behalf of" the actual owner (by a child, caretaker, or property
  manager) instead of forcing a lie about who's typing.
- Tenants/buyers search by area, price, type, bedrooms, rent vs. sale vs.
  shortlet.
- Anyone logged in can leave a star-rated **review**, a **complaint**, or
  a dedicated **"report as agent"** flag on a property page — visible to
  future prospective tenants before they pay anyone a fee to view or move
  in.
- Contacting the landlord (phone number + a one-tap WhatsApp link) is gated
  behind a free login, which cuts spam/scraping while keeping contact
  itself free and direct — no agent in the middle.
- **Five-layer landlord verification** to tell a real owner from an agent
  pretending to be one: honest proxy posting, owner phone OTP (works on a
  basic feature phone), a staff phone-call confirmation, ownership
  document review, and a duplicate-phone fraud detector plus an agent-report
  moderation queue at `/admin`. Full write-up in `web/README.md`.
- **Fair-price check** that counters inflated asking prices. Nigeria has no
  public registry of achieved prices, so every other "AI valuation" tool is
  trained on listing portal asking prices — which are the inflation itself.
  Onile benchmarks a quote against what tenants report *actually paying* in
  that same state and area,
  compares on true first-year cost (rent **plus** agency, agreement and legal
  fees, where the real markup hides), and says "not enough data" rather than
  inventing a number. Public at `/price-check` for any Lagos property, listed
  here or not. Any check with a benchmark behind it can be opened as a
  printable **Fair Rent Report** — a document setting out the quote, what
  tenants actually paid, the finding and the method, which a tenant can take
  to a landlord or use in support of a challenge to a rent increase. Full
  write-up, including how the dataset is defended against landlords inflating
  it, in `web/README.md`.
- **Valuation referrals.** Onile may not value property — only an
  ESVARBON-registered Estate Surveyor and Valuer may — so people who need a
  valuation for a mortgage, a court or probate are introduced to one at
  `/formal-valuation`, carrying the figures they already have. Firms are
  invisible until their registration has been checked against the ESVARBON
  register. See `web/README.md`, including why there is deliberately no
  referral-commission field.
- Ships as an installable PWA (add-to-home-screen on any phone) in addition
  to being a normal website.

**Database**: Prisma ORM, SQLite by default for zero-setup local dev, with
the schema written to switch to Postgres (Supabase/Railway/Neon/RDS) with a
one-line change — see `web/README.md`.

### `mobile/` — downloadable MVP mobile app

An Expo app that wraps the deployed web app in a native WebView shell
(hardware back button, pull-to-refresh, offline screen, branded icon and
splash screen). It builds into a real installable `.apk` via a single
command against Expo's free cloud build service (`eas build`) — no
Android Studio/Xcode needed. See `mobile/README.md` for exact steps and why
a WebView wrapper is the right call for an MVP versus a full native
rebuild.

## Quick start

```bash
cd web
npm install
cp .env.example .env
npx prisma db push
npm run db:seed
npm run dev
```

Then open http://localhost:3000. Seeded demo accounts (password
`password123` for all): `tunde.owner@example.com` (landlord),
`bisi.tenant@example.com` (tenant), `admin@onile.app` (Trust & Safety
dashboard at `/admin`) — the full table of demo accounts, including ones
that demonstrate each verification tier and the fraud detector, is in
`web/README.md`. Full details on moving to a production Postgres database
and deploying are there too.

To get the mobile app running, see `mobile/README.md` — it needs the web
app deployed somewhere reachable over HTTPS first.

## Roadmap beyond MVP

- Wire up a real SMS provider (Termii/Africa's Talking) for OTP delivery —
  currently a dev-mode stub, see `web/README.md`.
- Photo uploads instead of pasted image URLs (also needed for rent receipts,
  which currently take a pasted URL).
- Server-side PDF generation for the Fair Rent Report, so it can be attached
  to an email or WhatsApp message without the reader needing the link (today
  it prints from the browser).
- In-app messaging as an alternative to WhatsApp for tenants without it.
- Map view and saved searches/alerts.
- An admin signup/promotion flow — the only way to create an `ADMIN`
  account today is directly in the database (or via the seed script).
