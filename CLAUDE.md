# QAlaunch — start here

The app is in `web/`. Before writing code, read `web/AGENTS.md` (this Next.js
version differs from what you know) and `web/ARCHITECTURE.md` (scan pipeline,
paywall, free checkers).

**This repository is public.** Never commit sales, revenue, traffic or ad
numbers, customer or lead details, account ids, credentials, or notes on
unfixed weaknesses. That includes this file and commit messages. If a task
needs those numbers, ask the owner for them.

## Working with the owner

- Not a developer. Lead with the outcome, use plain language, and give exact
  steps for anything they must do in Paddle, Supabase, Vercel or Google.
- "Do not break anything": keep changes small and existing behaviour intact.
- Commit, push and deploy only when asked. Approval for one deploy does not
  carry over to the next.
- They run SQL themselves in the Supabase editor. Give one complete query,
  read-only unless they asked for a change.
- Draft emails and posts; never send or publish them on the owner's behalf.
- Say plainly what was not tested or not known, and correct earlier mistakes.

## Rules the product must keep

- Never invent or overstate findings. The plan popup must not claim anything
  about a visitor's site beyond "it loads", because no scan has run yet.
- Never call a plan "most popular", or similar, without sales to support it.
- Free checkers stay passive; the rules are in `web/ARCHITECTURE.md`.
- All enquiry forms go to `contact@getqalaunch.com` and keep the shared rate
  limit, honeypot and escaping.
- Do not submit a URL in the live homepage or tool-page boxes to test them: it
  sends false Lead events to the ad pixels. Test locally, where the pixels are
  off, or use curl against production.

## Commands and gotchas (run in `web/`)

- Node 22 and pnpm: `pnpm install`, `pnpm test`, `npx tsc --noEmit`,
  `pnpm lint`, `pnpm build`.
- Five tests in `scripts/validation/check-regression.test.ts` fail without
  Supabase variables. That is expected; any other failure is real.
- There are no credentials in the repo. Without them, scans, payment, email and
  `/admin` cannot be exercised end to end. Say so instead of assuming.
- Builds fail now and then, locally and probably on Vercel, with
  "next/font/google queries have exactly one entry". Likely cause, tested
  2026-12-31: `web/app/layout.tsx` fetches its fonts from Google at build time,
  and Google sometimes (about 1 in 16 requests) answers with
  `/l/font?kit=…&skey=…` addresses that this Next.js version cannot parse. It is
  not the app code. Move `.next` aside and build again. The Vercel log itself
  has not been read.
- Database changes are `web/supabase/*.sql` files that the owner applies by
  hand. There is no migration runner.
- Release flow: commit on `staging`, push, `git merge --no-ff staging` into
  `main`, push. Vercel deploys `main` to production in about 1.5 to 3 minutes.
- After every push, check that the deploy succeeded (the Vercel status on the
  commit in GitHub). If it failed and a clean clone builds, retry with an empty
  commit. A failed deploy leaves the previous version live.

## Changing a price

1. The owner changes the amount in Paddle first and confirms. If the site goes
   first, buyers are charged more than the page says.
2. `PACKAGE_PRICE_USD` in `web/components/pricing/pricing-plans.ts` drives the
   pages, emails and structured data. Move the old prices and date into
   `PREVIOUS_PACKAGE_PRICE_USD` and `PRICES_SINCE`, which holds only one earlier
   list, so extend it if older sales must keep their value.
3. Update `web/public/llms.txt` by hand (a test checks it), then deploy.

# Handoff — 2026-12-31

Delete or rewrite this section when it goes out of date.

## Current state

- `main` and `staging` have the same app code, and it is live.
- 12-17: free scans switched off. A URL gets a free reachability check, then the
  plan popup, then checkout; the scan starts after payment. Five free checkers
  added.
- 12-21: the popup gained a real sample-report finding above the prices and a
  "Not ready to pay?" form that emails a lead.
- 12-22: prices lowered to $7 / $15 / $30. Paddle charges the same amounts.
- A paid scan row is created when a buyer presses "Continue to payment", so an
  empty scan list means nobody got that far, not that scanning is broken.
- Google Analytics receives no custom events. URL checks and plan clicks are
  only in the `paywall_events` table.

## Decisions

- **No free scan.** Each one cost money and they were not converting. Do not
  bring it back or show free findings in the popup without the owner's say.
- **No further price cuts for now.**
- **No Google Ads for the $7–$30 scan.** A click costs too much against that
  price. If ads are tested later, they should sell the human QA service, with
  its own page and enquiry tracking in place first. This was the
  recommendation; the owner has not replied to it yet.
- **Human QA work is sold through QAlaunch enquiries**, at a price agreed per
  project. `/qa-testing-cost` shows the ranges.
- **Stronger upsell on the free checkers is on hold** by the owner's choice
  until traffic justifies it. The list: move "not tested" and the button under
  the result headline; reword the all-passed headline; show a sample finding by
  the button; say above the address box that the main service is the full
  browser test; record which checker a plan click came from.
- **Affiliate links** wait for the owner's own affiliate account, and never go
  on pages that sell reports.
- **No automated or disguised posting** on Reddit or elsewhere.

## Next steps

Owner:

1. Run this and share the result. It shows whether people leave before the
   popup, at the prices, or at checkout:

   ```sql
   select event_type, outcome, package, count(distinct url) as sites
   from paywall_events
   where created_at >= '2026-12-22'
   group by 1, 2, 3 order by 1, 4 desc;
   ```

   Leave out the owner's own test sites when reading it.
2. In Paddle, set Premium's tax option to match the other two (tax included).
   It currently adds tax on top, so some buyers pay more than $30.
3. Send one test message through the popup form and confirm it arrives. Real
   delivery has not been verified.
4. Follow up past free-scan users from `/admin` ("Free scans to follow up").
   Drafts are ready; check each finding is real before sending.

Claude, only once the owner says yes:

1. Host the three fonts in the repo with `next/font/local` (same families and
   weights), so builds stop depending on Google. Check that the pages look the
   same.
2. Checkout page: on phones, put the website, email and pay button before the
   plan details, and change "Most popular" to "Recommended"
   (`web/components/checkout/`, and `web/components/pricing/pricing-grid.tsx`).
   Useful, but most checkout visitors were on computers, so this is not the
   main leak.
3. Choose the next popup or offer change from the query result, not by guessing.
4. An admin view of the paywall funnel, so the owner does not need SQL.
