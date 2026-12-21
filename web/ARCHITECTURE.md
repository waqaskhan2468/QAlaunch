# QAlaunch Web — Architecture

High-level data flow for the scan pipeline. See also `docs/architecture-review.md` for product context.

## End-to-end flow

```mermaid
sequenceDiagram
  participant User
  participant API as POST /api/scan/start
  participant DB as Supabase
  participant Inngest
  participant Scan as lib/scan
  participant AI as lib/scan/ai
  participant Report as lib/report

  User->>API: URL + package
  API->>DB: create scan row
  API->>Inngest: scan/process.requested
  Inngest->>Scan: detect pages, PageSpeed, Playwright per URL
  Scan->>DB: scan_pages, screenshots, programmatic data
  Inngest->>AI: Claude per page
  AI->>DB: issues + ai_analysis JSON
  alt paid package
    Inngest->>Report: HTML → PDF (Browserbase)
    Report->>DB: report URL
    Inngest->>User: report email
  end
  Inngest->>DB: scan status = done
```

## Before a scan exists: check, then plans

Since 2026-12-17 nothing on the site starts a free scan. Every URL box (homepage
hero, `ScanBox` on tool / fix / platform / compare pages, the retry on a failed
result) goes through `useSitePaywall` in `components/paywall/site-paywall.tsx`:

1. `POST /api/scan/check` — normalise, refuse private and blocklisted hosts,
   then `validateScanTarget` (one plain fetch: reachable, not an editor link,
   web-app detection). No browser, no AI, no scan row.
2. Plan picker dialog, with the checked URL carried into
   `/checkout?package=…&url=…` (`&ack=1` when the web-app notice was shown).
   Above the prices it shows one real finding from the public sample report;
   below them, `AskQaForm` lets a visitor who will not pay send a lead to
   `/api/audit-enquiry` (`source: "plan_popup"`).
3. Checkout → `POST /api/scan/start` with a paid package → Paddle → webhook
   starts the Inngest run below.

`/api/scan/start` refuses `package: "free"` with 403 `free_scan_disabled` unless
`FREE_SCAN_ENABLED=true` (`lib/scan/free-scan-flag.ts`). The free pipeline and
finished free results are untouched, so the switch is reversible.

Pre-scan events (`site_checked`, `plan_clicked`) go to `paywall_events`
(`supabase/paywall_events.sql`), because `funnel_events` needs a scan id.

## Free checkers (no scan, no cost)

Added 2026-12-17. `/website-launch-checker`, `/ai-app-checker`,
`/google-index-checker`, `/ai-crawler-checker` and `/website-qa-checklist` all
run on one engine, `lib/site-check/`:

- `fetch.ts` — `safeFetch`: plain HTTP with redirects followed by hand so every
  hop is checked against private addresses.
- `robots.ts` — robots.txt parsed and resolved the way crawlers do (RFC 9309).
- `parse.ts` — page facts, builder fingerprints, secret patterns (kind only,
  never the value).
- `run.ts` — `runSiteCheck(url, slice)` with slices `launch | builder | index | ai`;
  at most nine requests, no browser, no AI.
- `checklist.ts` — the QA checklist items; `autoFrom` ties an item to a check id.

`POST /api/site-check` is the only entry point (6 per minute per IP). The shared
UI is `components/site-check/`. Rules these must keep: report only what a
response showed, end every result with what was not tested, stop on 401/403/429/503
instead of retrying, never send a crawler's user agent, never query a site's
database. Usage is logged to `paywall_events` as `tool_used` with the slice in
`outcome`.

## Directory map (`web/`)

| Path | Role |
|------|------|
| `app/api/scan/check` | Pre-payment check: is this URL testable (no scan row, no cost) |
| `components/paywall/` | `useSitePaywall` hook + plan picker dialog |
| `app/api/site-check` | Free checkers: fetch-only checks, no scan row |
| `lib/site-check/` | Engine behind the free checkers and the QA checklist |
| `app/api/scan/start` | Validate URL, enqueue Inngest job |
| `lib/inngest/functions/run-scan.ts` | Orchestrates Inngest steps |
| `lib/scan/steps/` | Thin step handlers (DB, env checks, errors) |
| `lib/scan/runner.ts` | Playwright run + persist per page |
| `lib/scan/services/` | Browserbase session, axe, SEO, links, screenshots |
| `lib/scan/ai/` | Claude analysis + issue schemas |
| `lib/utils/` | URL normalize, site detection, page selection, PageSpeed helper |
| `lib/report/` | PDF generation and email payload |
| `lib/api/` | PageSpeed PSI, Paddle, queue helpers |
| `types/zod.ts` | Shared API/scan package schemas |

## Inngest pipeline (`run-scan`)

Steps run in `lib/inngest/functions/run-scan.ts`:

1. **mark-crawling** — scan status → crawling
2. **detect-and-select-pages** — homepage HTML → website type + page list (`lib/utils/detect`, `page-selection`)
3. **persist-metadata** — detection + selected pages on `scans`
4. **prepare-scanner** — env + scanner row prep
5. **collect-pagespeed** — PSI scores per URL → `scan_pages.page_speed_data`
6. **scan-browser:{url}** — Playwright scan; screenshots → storage, payload → `scan_pages` (`lib/scan/scan-writer`). On failure: **scan-persist-failed:{url}** writes a minimal `playwright_data` stub only.
8. **finalize-scanner** — aggregate scanner status; exit early if failed
9. **reload-scan** — fresh scan row for AI inputs
10. **clear-ai-issues** — reset prior AI issues
11. **ai-page:{url}** — parallel Claude analysis per page
12. **persist-ai-issues** — merge into `issues` table
13. **generate-pdf** + **send-email** — paid packages only
14. **mark-done** — final status

Free scans skip PDF and email. (Free scans can no longer be started; see above.)

## External services

- **Supabase** — Postgres, storage (screenshots, reports)
- **Browserbase** — headless Chromium for Playwright and PDF render
- **Anthropic** — Claude for visual + heuristic issues
- **Google PageSpeed Insights** — Lighthouse scores
- **Inngest** — durable step execution on Vercel
- **Paddle** — checkout (separate from scan pipeline)

## Import conventions

- `@/lib/utils` — `cn()` and shared scan prep helpers
- `@/lib/scan` — runner, PDF, Playwright entrypoints, scan types
- `@/lib/scan/ai` — AI analysis functions and issue types
- `@/types/zod` — cross-cutting Zod schemas (packages, API bodies)
