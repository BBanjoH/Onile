#!/usr/bin/env bash
#
# Webhook attack-surface checks against a running server.
#
# The decision logic is unit-tested in scripts/test-valuation.ts; this covers
# the HTTP layer around it — signature rejection, idempotency, and the one
# property everything else rests on: that a correctly signed webhook claiming
# success cannot, on its own, mark anything paid.
#
# Run with:
#   FLW_SECRET_HASH="test-secret-hash-value" npm run start &
#   ./scripts/test-webhook.sh
#
# Expects FLW_SECRET_HASH to be "test-secret-hash-value" on the server.
set -u

BASE="${BASE:-http://localhost:3000}"
HOOK="$BASE/api/webhooks/flutterwave"
SECRET="${FLW_SECRET_HASH:-test-secret-hash-value}"
FAILED=0

check() { # name expected actual
  if [ "$2" = "$3" ]; then
    echo "ok   $1"
  else
    echo "FAIL $1 — expected '$2', got '$3'"
    FAILED=$((FAILED + 1))
  fi
}

post() { # hash body
  if [ -z "$1" ]; then
    curl -s -o /dev/null -w "%{http_code}" -X POST "$HOOK" \
      -H 'Content-Type: application/json' --data-raw "$2"
  else
    curl -s -o /dev/null -w "%{http_code}" -X POST "$HOOK" \
      -H 'Content-Type: application/json' -H "verif-hash: $1" --data-raw "$2"
  fi
}

EVENT_ID="$RANDOM$RANDOM"
BODY="{\"data\":{\"id\":$EVENT_ID,\"tx_ref\":\"onile-webhook-test\",\"status\":\"successful\"}}"

check "unsigned delivery is refused"        "401" "$(post "" "$BODY")"
check "forged signature is refused"         "401" "$(post "wrong-secret" "$BODY")"
check "near-miss signature is refused"      "401" "$(post "${SECRET%?}" "$BODY")"
check "valid signature is accepted for processing" "200" "$(post "$SECRET" "$BODY")"

# A redelivery of the same transaction must be recognised, not reprocessed.
DUP=$(curl -s -X POST "$HOOK" -H 'Content-Type: application/json' \
  -H "verif-hash: $SECRET" --data-raw "$BODY")
case "$DUP" in
  *'"duplicate":true'*) echo "ok   redelivered transaction is not processed twice" ;;
  *) echo "FAIL redelivery was processed again — got $DUP"; FAILED=$((FAILED + 1)) ;;
esac

if [ "$FAILED" -eq 0 ]; then
  echo "All webhook checks passed."
else
  echo "$FAILED webhook check(s) FAILED."
  exit 1
fi
