#!/usr/bin/env bash
# The shop's uptime check (docs/uptime-check.md). Run every five minutes by
# .github/workflows/uptime.yml, from outside Vercel and Supabase, so it still works when they don't.
# It only reads two public pages: the sign-in page (the site answers) and the shop (the database
# answers: the page lists products). It signs in nowhere and changes nothing.
#
# SITE        the address to check (default: the live shop)
# NTFY_TOPIC  the private ntfy.sh topic the alarm is sent to (a GitHub secret; never in the repo)
# ALERT_EMAIL optional: an address that also gets an email when the shop goes down or comes back
# PREVIOUS    how the last run ended ("success" or "failure"), so an email is sent only on a change
# TEST        "true" sends one test alarm and checks nothing
set -u

SITE="${SITE:-https://sparklebeauty.vercel.app}"
SITE="${SITE%/}"
TRIES="${TRIES:-3}"
WAIT="${WAIT:-30}"
now() { TZ=Africa/Nairobi date '+%a %d %b, %H:%M'; }

# notify <title> <priority> <tag> <email: yes|no> <message>
notify() {
  if [ -z "${NTFY_TOPIC:-}" ]; then
    echo "No alarm sent: the NTFY_TOPIC secret is not set (docs/uptime-check.md)."
    return 0
  fi
  local args=(-s -m 20 -o /dev/null -w '%{http_code}' -H "Title: $1" -H "Priority: $2" -H "Tags: $3" -H "Click: $SITE")
  if [ "$4" = yes ] && [ -n "${ALERT_EMAIL:-}" ]; then args+=(-H "Email: $ALERT_EMAIL"); fi
  local code
  code=$(curl "${args[@]}" -d "$5" "https://ntfy.sh/$NTFY_TOPIC") || code="no answer"
  echo "Alarm sent ($code): $1"
}

if [ "${TEST:-}" = true ]; then
  notify "Sparkle alarm test" urgent rotating_light no "This is only a test, sent $(now) Nairobi time. The shop is not being reported as down."
  exit 0
fi

# page <path> <words the page must contain>: prints nothing when it is fine, the reason when not
page() {
  local body code
  body=$(mktemp)
  code=$(curl -s -L -m 30 -o "$body" -w '%{http_code}' "$SITE$1") || code="no answer"
  if [ "$code" != 200 ]; then echo "$1 answered: $code"
  elif ! grep -q "$2" "$body"; then echo "$1 opened without its content"
  fi
  rm -f "$body"
}

reason=""
for try in $(seq 1 "$TRIES"); do
  reason=$(page /login "Username")
  [ -z "$reason" ] && reason=$(page /shop 'href="/product/')
  [ -z "$reason" ] && break
  echo "Try $try of $TRIES failed: $reason"
  [ "$try" -lt "$TRIES" ] && sleep "$WAIT"
done

if [ -z "$reason" ]; then
  echo "The shop is up ($(now) Nairobi)."
  if [ "${PREVIOUS:-}" = failure ]; then
    notify "Sparkle shop is back" high white_check_mark yes "The shop is answering again as of $(now) Nairobi time."
  fi
  exit 0
fi

# Down: the phone sounds on every run while it lasts; the email goes once, when it starts.
first=yes
[ "${PREVIOUS:-}" = failure ] && first=no
notify "Sparkle shop is DOWN" urgent rotating_light "$first" "The shop did not answer properly at $(now) Nairobi time, after $TRIES tries. What failed: $reason. You will hear this every five minutes until it is back."
exit 1
