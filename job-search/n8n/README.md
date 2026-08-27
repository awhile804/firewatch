# Monday scouting sweep → Google Calendar

Every Monday at 7am, pulls upcoming AI/builder/founder events from 14 Luma
calendars, filters them to the Bay Area against a thesis, and drops the
survivors onto your calendar as **free/transparent** blocks — they appear, they
don't make you look busy, you decide later.

Verified end to end 27 Aug 2026: 125 events scanned → 35 kept, dedupe clean on
a repeat run.

## Already done for you

**17 events are already on `morganawhitelaw@gmail.com`** — seeded directly on
27 Aug 2026, covering the next three weeks at fit score 6 and above. All marked
**free**, so none of them block your time. Go look; the setup below is only
about keeping the flow going after those run out.

Those 17 Luma IDs are **preseeded into the dedupe list** in the workflow, so the
first scheduled run won't add them a second time. Don't clear the static data
unless you want duplicates.

## Setup (~5 minutes, one manual step)

1. **Import** `luma-events-to-calendar.json` — n8n → Workflows → Import from File.
2. **Connect Google Calendar.** Click *Add to Google Calendar* → Credential →
   Create New → OAuth2. Needs a Google Cloud project with the Calendar API on;
   n8n's modal walks it. This is the one step nobody can do for you.
3. **Point it at a side calendar.** Make one called "Scouting" in Google
   Calendar first, then change the node's Calendar field from `primary` to it.
   Keeps noise off your main grid and lets you hide the whole thing in one click
   on a bad week.
4. **Execute manually once** before activating. Expect ~35 events on the first
   run — it backfills the next 45 days. Every Monday after that adds only what's new.

**Optional weekly digest email.** The last node is a Gmail send, **disabled by
default** so you don't have to wire a second OAuth. Enable it and connect Gmail
if you want a Monday summary of the top 5 by fit score. The calendar works fine
without it.

## Sources

All 14 verified live. Global calendars are included deliberately — the Bay Area
filter discards everything outside the geography.

| Group | Calendars |
|---|---|
| **Bay Area AI aggregators** | Bond AI Bay Area, The AI Collective |
| **Builder houses / hackathons** | AGI House, AI Tinkerers, Llama Lounge |
| **South Bay** | AAIF Silicon Valley, Big Brain Lectures |
| **Founder / investor adjacent** | Y Combinator, Air Street, Latent.Space |
| **Vendor dev events** | Claude Community, OpenRouter, Factory, Vercel |

**Bond AI carries this.** In testing it produced 30 of the 35 kept events. The
other thirteen contributed five between them — but those five included the
Sunnyvale and Mountain View events Bond AI missed, which are the ones closest to
you. They cost nothing to keep.

**Adding a source:** open `luma.com/<slug>`, view source, grab the first
`"api_id":"cal-..."`, then confirm you got the right one:

```bash
curl -s 'https://api.lu.ma/ics/get?entity=calendar&id=cal-XXXX' | grep X-WR-CALNAME
```

That check matters — scraping the first `cal-` off a page sometimes grabs an
embedded or featured calendar instead of the page's own. It bit me twice.

## Tuning

All of it sits at the top of the **Filter, score, dedupe** node.

- `INTERESTED` — keyword weights. Hackathons and demo/pitch nights score 4;
  agent/LLM/founder terms 3; generic AI/VC terms 2.
- `BLOCKED` — instant drop: webinars, career fairs, run clubs, office hours.
- `BAY_AREA` — city allowlist, now 29 cities including South Bay. **Load-bearing**:
  several sources are worldwide calendars. Virtual events are dropped outright.
- `MIN_SCORE` — **the main dial.** At 3. Raise to 5 for a much quieter calendar.
- `DAYS_AHEAD` — 45-day horizon.

Events get **+2 for evening or weekend**, since you're in an office 3–4 days.

Titles are score-prefixed (`[11] Agent Harness Hackathon`) so you can triage a
week without opening anything.

## Dedupe

Luma event IDs live in n8n's workflow static data, pruned to the last 1500.
Nothing is added twice — verified against a live double-run.

**Consequence:** delete an event off your calendar and it won't come back. To
force a re-import, clear the workflow's static data.

## What I couldn't wire up, and why

Worth knowing so you don't assume these are missing by oversight:

- **Meetup** — GraphQL API returns 404 without OAuth, and the legacy per-group
  iCal endpoint (`/events/ical/`) is dead. Would need an authed partner app.
- **Eventbrite** — public event *search* was withdrawn from third parties; the
  endpoint 404s. You can only read events you own.
- **Cerebral Valley** — the events page is client-rendered with no Luma links in
  the static HTML. Would need a headless browser step, which is a lot of moving
  parts for one source. Their hackathons usually cross-post to the Luma
  calendars already wired up.
- **Partiful / private dinners** — invite-only by design. This is the part
  automation can't reach, and it's where the best rooms are. That's what the
  in-person cadence is for.

## The two-minute fallback

If this ever breaks and you just want events flowing again — Google Calendar →
*Other calendars → + → From URL*:

```
https://api.lu.ma/ics/get?entity=calendar&id=cal-JTdFQadEz0AOxyV
```

No filtering, everything lands, Google refreshes on its own lazy schedule
(12–24h+). But it's one paste.

## Known limits

- **`api.lu.ma` is an internal API, not a documented public one.** Stable, no
  auth, but nobody promised it won't change. If the sweep goes quiet, check the
  HTTP node's response first.
- **AGI House and AI Tinkerers post most events off-Luma.** Their calendars are
  real but sparse. A thin week isn't necessarily a broken workflow.
- **City matching is string-based.** An event with a blank `city` gets dropped
  even if it's in SF. Deliberate — better to miss a few than to import Lagos.
