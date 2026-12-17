import { getServiceSupabase } from '@/lib/db/supabase';

/**
 * Pre-scan funnel events. See supabase/paywall_events.sql for why these cannot
 * live in funnel_events.
 */
export type PaywallEvent = {
	/** `tool_used`: one of the free checkers ran; `outcome` carries which one. */
	eventType: 'site_checked' | 'plan_clicked' | 'tool_used';
	url: string;
	outcome?: string;
	package?: 'basic' | 'standard' | 'premium';
	utmSource?: string | null;
	referrerHost?: string | null;
	landingPath?: string | null;
};

/** The Supabase client hangs rather than rejecting when its host is unreachable. */
const INSERT_TIMEOUT_MS = 1500;

/**
 * Best-effort insert. Analytics must never be the reason a visitor cannot see
 * the plans, so every failure mode ends in a resolved promise: no credentials
 * (local development), the table not created yet, a slow database, a bad row.
 */
export async function logPaywallEvent(event: PaywallEvent): Promise<void> {
	try {
		const supabase = getServiceSupabase();
		const insert = supabase.from('paywall_events').insert({
			event_type: event.eventType,
			url: event.url.slice(0, 2048),
			outcome: event.outcome?.slice(0, 60) ?? null,
			package: event.package ?? null,
			utm_source: event.utmSource?.slice(0, 120) ?? null,
			referrer_host: event.referrerHost?.slice(0, 255) ?? null,
			landing_path: event.landingPath?.slice(0, 500) ?? null,
		});

		const result = await Promise.race([
			insert.then((r) => r),
			new Promise<null>((resolve) => setTimeout(() => resolve(null), INSERT_TIMEOUT_MS)),
		]);

		// supabase/paywall_events.sql not applied yet: Postgres reports 42P01,
		// PostgREST reports PGRST205 when the table is missing from its cache.
		const missingTable = ['42P01', 'PGRST205'].includes(result?.error?.code ?? '');
		if (result?.error && !missingTable) {
			console.error('[paywall] insert failed', {
				eventType: event.eventType,
				error: result.error.message,
			});
		}
	} catch {
		/* best-effort */
	}
}
