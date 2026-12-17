-- paywall_events — what happens BEFORE a scan row exists.
-- This repo has no migration runner; apply this in the Supabase SQL editor.
-- The site works without it: inserts are best-effort and a missing table is
-- swallowed. Until it is applied you simply cannot see the top of the funnel.
--
-- Why this table exists:
--
-- From 2026-12-17 the free preview scan is off. A visitor enters a URL, the
-- site checks it is testable, shows the plans, and a scan row is only created
-- when they press Pay. funnel_events cannot record the steps before that,
-- because its scan_id is NOT NULL and there is no scan yet.
--
-- Without this table the only numbers left would be "checkout started" and
-- "paid", and the question the paywall exists to answer — how many people saw
-- the price and left — would be unanswerable. This product has already lost
-- months to not knowing where its funnel broke.
--
-- Events (event_type):
--   site_checked  — a URL was submitted and the pre-payment check ran.
--                   outcome: ok | web_app | unreachable | editor_url
--                   (ok and web_app are the two that show the plans)
--   plan_clicked  — a plan was chosen in the popup. package: basic|standard|premium
--
-- The rest of the path is already recorded against the paid scan row:
-- checkout_started and payment_completed in funnel_events.

create table if not exists public.paywall_events (
  id            uuid        primary key default gen_random_uuid(),
  event_type    text        not null,
  url           text        not null,
  outcome       text,
  package       text,
  utm_source    text,
  referrer_host text,
  landing_path  text,
  created_at    timestamptz not null default now()
);

create index if not exists paywall_events_type_created_idx
  on public.paywall_events (event_type, created_at desc);

-- Written and read only by the server with the service role, which bypasses
-- RLS. Enabling it with no policies closes the table to the anon key.
alter table public.paywall_events enable row level security;

-- The funnel for the last 30 days, in one query:
--
--   select
--     count(*) filter (where event_type = 'site_checked')                                as urls_entered,
--     count(*) filter (where event_type = 'site_checked' and outcome in ('ok','web_app')) as saw_plans,
--     count(*) filter (where event_type = 'plan_clicked')                                as clicked_a_plan
--   from paywall_events
--   where created_at > now() - interval '30 days';
