# Uptime check: the phone sounds when the shop stops answering

Built 2026-12-31 for Nicholas. It costs nothing and no card is on file anywhere, so nothing can charge.

## How it works

- Every five minutes GitHub runs `.github/workflows/uptime.yml`, which runs `scripts/uptime-check.sh`. It runs on GitHub's machines, outside Vercel and Supabase, so it still works when either of them does not.
- It opens two public pages as a visitor would: `/login` (the site answers) and `/shop` (the database answers, because the page must list products). It tries three times, half a minute apart, before deciding the shop is down, so one slow answer does not raise a false alarm.
- It signs in nowhere and changes nothing.
- When the shop is down, it sends an urgent message through ntfy.sh (a free notification service, no account) to a private topic. Every phone subscribed to that topic in the ntfy app sounds at once. It repeats on every run until the shop is back, then sends one "back" message.
- With the optional `ALERT_EMAIL` secret, an email also goes when the shop goes down and when it comes back.
- GitHub can start a scheduled run some minutes late. Expect to hear of an outage within about five to fifteen minutes, not within seconds.

## Set-up (once)

1. On the phone, install the **ntfy** app (Play Store or App Store). No account is needed.
2. In the app, press **+** and subscribe to a topic with a long name nobody could guess, for example `sparkle-` followed by 20 random letters and numbers. The name works like a password: anyone who knows it can read and send the alarms. Never write it in this repository (it is public).
3. On GitHub: the repository, **Settings**, **Secrets and variables**, **Actions**, **New repository secret**. Name `NTFY_TOPIC`, value the topic name. Optionally a second secret `ALERT_EMAIL` with the address that should also get an email.
4. Test it: **Actions**, **Uptime**, **Run workflow**, tick "Send a test alarm", **Run workflow**. The phone should sound within a minute.

## The sound

The alarm is sent as ntfy's highest priority ("urgent"), which has its own notification category on Android: in the ntfy app, **Settings**, **Notifications**, **Channel settings**, **Max priority**, choose a sound used for nothing else, and allow it to override Do Not Disturb. On an iPhone, urgent messages use the app's own alert sound.

## What it cannot see

- A customer whose own network blocks the shop's address: the shop is up, so nothing sounds.
- A fault on one screen only (for example the POS); the smoke tests after each release cover those.

## Limits

- GitHub switches off scheduled checks in a repository with no changes for 60 days, and emails first. Any release restarts the count.
- ntfy.sh's free service allows 250 messages a day; an outage lasting all day would use 288. Emails through it are limited to a few a day, which is why the email goes only when the state changes.
- When the shop has its own domain, change the address in `scripts/uptime-check.sh` (`SITE`).
