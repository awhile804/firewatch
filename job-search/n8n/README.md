# Bay Area AI events → Google Calendar

Pulls upcoming AI/builder events from Luma every morning, filters them against a
thesis, and drops the survivors onto your calendar as **free/transparent** blocks —
they show up, they don't make you look busy, and you decide later whether to go.

Verified working 26 Aug 2026.

## Setup (about 5 minutes)

1. **Import** `luma-events-to-calendar.json` — in n8n: Workflows → Import from File.
2. **Connect Google Calendar.** Click the *Add to Google Calendar* node → Credential →
   Create New → OAuth2. You'll need a Google Cloud project with the Calendar API
   enabled; n8n's setup modal walks through it. The node is preset to `primary`.
3. **Point it at a side calendar instead of primary** (recommended). Make a
   calendar called "Scouting" in Google Calendar first, then change the node's
   Calendar field to it. Keeps the noise off your main grid and lets you hide it
   in one click on a bad week.
4. **Test before scheduling.** Hit *Execute Workflow* manually. You should get
   ~25 events on the first run. Check they look right, then activate.

The first run backfills everything in the next 45 days, so it will feel like a lot.
Every run after that only adds what's new.

## What it pulls

| Calendar | Luma ID | Notes |
|---|---|---|
| Bond AI — SF & Bay Area | `cal-JTdFQadEz0AOxyV` | The workhorse. Big aggregator, 300+ events, densest source of SF AI events. |
| AGI House | `cal-miA10DVm0JQ6nT0` | Posts sparsely to Luma — most of their build-a-thons get announced elsewhere. Keep it, it costs nothing. |
| AI Tinkerers | `cal-UCNcNUQEeTHdcnt` | Also quiet on Luma. Same reasoning. |
| Y Combinator | `cal-zwOmjavlPOCH4mp` | Demo-day-adjacent and showcase events. |

**Adding a source:** open `luma.com/<slug>`, view source, grab the first
`"api_id":"cal-..."`. Confirm you got the right one before trusting it:

```bash
curl -s 'https://api.lu.ma/ics/get?entity=calendar&id=cal-XXXX' | grep X-WR-CALNAME
```

That check matters — scraping the first `cal-` off a page sometimes grabs an
embedded or featured calendar rather than the page's own.

## Tuning

Everything you'll want to change sits in the three blocks at the top of the
**Filter, score, dedupe** node.

- `INTERESTED` — keyword weights. Hackathons and demo nights score 4, agent/LLM
  terms 3, generic AI/founder terms 2.
- `BLOCKED` — instant drop. Webinars, career fairs, run clubs.
- `BAY_AREA` — city allowlist. Virtual events are dropped outright.
- `MIN_SCORE` — **the main dial.** Currently 3. Raise to 5 for a much quieter
  calendar; drop to 2 if you want to see more.
- `DAYS_AHEAD` — 45-day horizon.

Events also get **+2 for being an evening or weekend**, since you're in an office
3–4 days a week.

The event title is prefixed with its score (`[9] Agent Native Builders Hackathon`)
so you can triage the week at a glance without opening anything.

## How dedupe works

Luma event IDs are kept in n8n's workflow static data, pruned to the last 800.
Nothing gets added twice. Verified against a live double-run.

Consequence worth knowing: **if you delete an event off your calendar, it won't
come back** — it's already in the seen list. To force a re-import, clear the
workflow's static data.

## The two-minute alternative

If this ever breaks and you just want events flowing, Luma calendars publish
native iCal feeds. In Google Calendar: *Other calendars → + → From URL*, paste:

```
https://api.lu.ma/ics/get?entity=calendar&id=cal-JTdFQadEz0AOxyV
```

Zero filtering, everything lands, and Google refreshes subscribed feeds on its own
lazy schedule (often 12–24h+). But it's one paste and it works. Worth having as
the fallback.

## Known limits

- **AGI House and AI Tinkerers post most events outside Luma.** The Luma
  calendars are real but quiet. The Bond AI aggregator is doing most of the work.
- **`api.lu.ma` is an internal API, not a documented public one.** It's been
  stable and needs no auth, but nobody promised it won't change. If the workflow
  goes silent, check the HTTP node's response first.
- **City matching is string-based.** An event with a blank `city` field gets
  dropped even if it's in SF. That's deliberate — better to miss a few than to
  import Lagos.
