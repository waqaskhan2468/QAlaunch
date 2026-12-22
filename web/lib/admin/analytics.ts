import { getServiceSupabase } from '@/lib/db/supabase';
import type { ScanPackage } from '@/types/zod';
import {
	PACKAGE_PRICE_USD,
	PREVIOUS_PACKAGE_PRICE_USD,
	PRICES_SINCE,
} from '@/components/pricing/pricing-plans';

/**
 * Read-only aggregations for the /admin dashboard.
 *
 * Rows for the selected window are pulled once and aggregated in memory rather
 * than issuing a dozen count queries. Volume is low (tens of scans/day) and
 * ROW_LIMIT caps the worst case; all-time totals use head-only count queries so
 * they stay cheap regardless of table size.
 */

const ROW_LIMIT = 5000;

/**
 * List prices used for revenue estimates. Actual charges are not stored, so a
 * paid scan is counted at the list price in force when it was created: the
 * current one, or the one before PRICES_SINCE. Sales from before that earlier
 * list (e.g. at $9) are still counted at $19.
 */
const PACKAGE_PRICE: Record<string, number> = {
	free: 0,
	...PACKAGE_PRICE_USD,
	enterprise: 0, // custom-quoted; excluded from estimates
};
const PREVIOUS_PACKAGE_PRICE: Record<string, number> = {
	...PACKAGE_PRICE,
	...PREVIOUS_PACKAGE_PRICE_USD,
};
const PRICES_SINCE_MS = Date.parse(PRICES_SINCE);

export function listPriceOf(scan: { package: string | null; created_at: string }): number {
	const table =
		Date.parse(scan.created_at) < PRICES_SINCE_MS ? PREVIOUS_PACKAGE_PRICE : PACKAGE_PRICE;
	return table[scan.package ?? ''] ?? 0;
}

export const RANGES = {
	today: { label: 'Today', days: 0 },
	'7d': { label: 'Last 7 days', days: 7 },
	'30d': { label: 'Last 30 days', days: 30 },
	'90d': { label: 'Last 90 days', days: 90 },
	all: { label: 'All time', days: null },
} as const;

export type RangeKey = keyof typeof RANGES;

export function isRangeKey(value: string | undefined): value is RangeKey {
	return Boolean(value && value in RANGES);
}

/** Window start as an ISO string, or null for all-time. */
function rangeStart(range: RangeKey): string | null {
	if (range === 'all') return null;

	const now = new Date();
	if (range === 'today') {
		return new Date(
			Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
		).toISOString();
	}

	const days = RANGES[range].days ?? 7;
	return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

type ScanRow = {
	id: string;
	url: string | null;
	package: string | null;
	status: string | null;
	payment_status: string | null;
	utm_source: string | null;
	utm_medium: string | null;
	utm_campaign: string | null;
	referrer_host: string | null;
	landing_path: string | null;
	recovery_sent_at?: string | null;
	user_email: string | null;
	website_type: string | null;
	created_at: string;
	followup_sent_at: string | null;
	followup_email: string | null;
	error_message: string | null;
	error_detail: string | null;
};

type FunnelRow = {
	event_type: string;
	scan_id: string;
	created_at: string;
};

function hostOf(url: string | null): string {
	if (!url) return '—';
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}

function dayKey(iso: string): string {
	return iso.slice(0, 10);
}

const isPaidPackage = (pkg: string | null): boolean =>
	Boolean(pkg) && pkg !== 'free';

/**
 * Your own test scans and purchases are not customers.
 *
 * On 26 Oct 2026 the dashboard showed 7 paid scans and 9 abandoned checkouts;
 * 3 of the paid and 8 of the abandoned were internal tests. Every rate on the
 * page was computed from the wrong numbers. Anything at the company domain is
 * excluded automatically; personal test addresses go in ADMIN_EXCLUDED_EMAILS.
 */
const INTERNAL_EMAIL_DOMAINS = ['getqalaunch.com'];

function excludedEmails(): Set<string> {
	return new Set(
		(process.env.ADMIN_EXCLUDED_EMAILS ?? '')
			.split(',')
			.map((e) => e.trim().toLowerCase())
			.filter(Boolean),
	);
}

export function isInternalScan(
	email: string | null | undefined,
	excluded: Set<string> = excludedEmails(),
): boolean {
	const normalized = email?.trim().toLowerCase();
	if (!normalized) return false;
	if (excluded.has(normalized)) return true;
	const domain = normalized.split('@')[1];
	return Boolean(domain) && INTERNAL_EMAIL_DOMAINS.includes(domain);
}

export type AdminAnalytics = Awaited<ReturnType<typeof loadAdminAnalytics>>;

export async function loadAdminAnalytics(range: RangeKey) {
	const supabase = getServiceSupabase();
	const start = rangeStart(range);
	const excluded = excludedEmails();

	// ── Window rows ────────────────────────────────────────────────────────
	let scanQuery = supabase
		.from('scans')
		.select(
			'id, url, package, status, payment_status, user_email, website_type, created_at, followup_sent_at, followup_email, error_message, error_detail, recovery_sent_at, utm_source, utm_medium, utm_campaign, referrer_host, landing_path',
		)
		.order('created_at', { ascending: false })
		.limit(ROW_LIMIT);
	if (start) scanQuery = scanQuery.gte('created_at', start);

	let funnelQuery = supabase
		.from('funnel_events')
		.select('event_type, scan_id, created_at')
		.limit(ROW_LIMIT);
	if (start) funnelQuery = funnelQuery.gte('created_at', start);

	// ── All-time totals (head-only counts, no rows transferred) ────────────
	const totalScansQuery = supabase
		.from('scans')
		.select('id', { count: 'exact', head: true });
	const totalPaidQuery = supabase
		.from('scans')
		.select('id', { count: 'exact', head: true })
		.eq('payment_status', 'paid');

	// scans.source_scan_id (supabase/scans_source_scan.sql) links a sale to the
	// free scan it came from. Queried separately so an older database without
	// the column still gets a dashboard — the join just stays empty.
	let sourceLinkQuery = supabase
		.from('scans')
		.select('id, source_scan_id')
		.not('source_scan_id', 'is', null)
		.limit(ROW_LIMIT);
	if (start) sourceLinkQuery = sourceLinkQuery.gte('created_at', start);

	const [scansRes, funnelRes, totalScansRes, totalPaidRes, sourceLinkRes] =
		await Promise.all([
			scanQuery,
			funnelQuery,
			totalScansQuery,
			totalPaidQuery,
			sourceLinkQuery,
		]);

	if (scansRes.error) throw new Error(`scans query failed: ${scansRes.error.message}`);

	const allRows = (scansRes.data ?? []) as ScanRow[];
	const internalRows = allRows.filter((s) => isInternalScan(s.user_email, excluded));
	const scans = allRows.filter((s) => !isInternalScan(s.user_email, excluded));
	// funnel_events is optional — the table may not exist on an older database.
	const funnel = (funnelRes.error ? [] : (funnelRes.data ?? [])) as FunnelRow[];
	const sourceScanIdOf = new Map(
		sourceLinkRes.error ?
			[]
		:	((sourceLinkRes.data ?? []) as Array<{ id: string; source_scan_id: string | null }>)
				.filter((r) => r.source_scan_id)
				.map((r) => [r.id, r.source_scan_id as string]),
	);

	// ── Headline numbers ───────────────────────────────────────────────────
	const freeScans = scans.filter((s) => s.package === 'free');
	const paidAttempts = scans.filter((s) => isPaidPackage(s.package));
	const paidCompleted = paidAttempts.filter((s) => s.payment_status === 'paid');
	const abandoned = paidAttempts.filter((s) => s.payment_status !== 'paid');
	// Sales traceable to a free scan — the number "free → paid" is meant to be.
	const paidFromFreeScan = paidCompleted.filter((s) => sourceScanIdOf.has(s.id)).length;

	const revenue = paidCompleted.reduce(
		(sum, s) => sum + (listPriceOf(s)),
		0,
	);

	const conversionRate =
		freeScans.length > 0 ?
			(paidCompleted.length / freeScans.length) * 100
		:	null;

	const checkoutCompletionRate =
		paidAttempts.length > 0 ?
			(paidCompleted.length / paidAttempts.length) * 100
		:	null;

	// ── Per-day breakdown ──────────────────────────────────────────────────
	const byDayMap = new Map<
		string,
		{ day: string; free: number; paidStarted: number; paid: number; revenue: number }
	>();
	for (const scan of scans) {
		const day = dayKey(scan.created_at);
		const entry =
			byDayMap.get(day) ??
			{ day, free: 0, paidStarted: 0, paid: 0, revenue: 0 };

		if (scan.package === 'free') {
			entry.free += 1;
		} else if (isPaidPackage(scan.package)) {
			entry.paidStarted += 1;
			if (scan.payment_status === 'paid') {
				entry.paid += 1;
				entry.revenue += listPriceOf(scan);
			}
		}
		byDayMap.set(day, entry);
	}
	const byDay = [...byDayMap.values()].sort((a, b) => b.day.localeCompare(a.day));

	// ── Package split (completed payments only) ────────────────────────────
	const packageMap = new Map<string, { pkg: string; count: number; revenue: number }>();
	for (const scan of paidCompleted) {
		const pkg = scan.package ?? 'unknown';
		const entry = packageMap.get(pkg) ?? { pkg, count: 0, revenue: 0 };
		entry.count += 1;
		entry.revenue += listPriceOf(scan);
		packageMap.set(pkg, entry);
	}
	const byPackage = [...packageMap.values()].sort((a, b) => b.count - a.count);

	// ── Funnel steps ───────────────────────────────────────────────────────
	// Counted as unique scans per step, so repeat client events don't inflate.
	const stepScanIds = new Map<string, Set<string>>();
	for (const row of funnel) {
		const set = stepScanIds.get(row.event_type) ?? new Set<string>();
		set.add(row.scan_id);
		stepScanIds.set(row.event_type, set);
	}
	const FUNNEL_STEPS: Array<{ key: string; label: string }> = [
		{ key: 'scan_started', label: 'Free scan started' },
		{ key: 'scan_completed', label: 'Scan finished' },
		{ key: 'results_viewed', label: 'Results viewed' },
		{ key: 'paywall_viewed', label: 'Saw upgrade section' },
		{ key: 'plan_clicked', label: 'Clicked a plan' },
		{ key: 'checkout_started', label: 'Opened checkout' },
		{ key: 'payment_completed', label: 'Paid' },
	];
	const funnelSteps = FUNNEL_STEPS.map((step, i, arr) => {
		const count = stepScanIds.get(step.key)?.size ?? 0;
		const firstCount = stepScanIds.get(arr[0].key)?.size ?? 0;
		const prevCount = i === 0 ? count : (stepScanIds.get(arr[i - 1].key)?.size ?? 0);
		return {
			...step,
			count,
			pctOfStart: firstCount > 0 ? (count / firstCount) * 100 : null,
			dropFromPrev:
				i === 0 || prevCount === 0 ? null : ((prevCount - count) / prevCount) * 100,
		};
	});

	// ── Scan health ────────────────────────────────────────────────────────
	// A paid package nobody paid for sits at 'pending' forever; it is an
	// abandoned checkout, not a running scan, so it is not counted here.
	const isRunnable = (s: ScanRow) =>
		s.package === 'free' || s.payment_status === 'paid';
	const health = {
		done: scans.filter((s) => s.status === 'done').length,
		failed: scans.filter((s) => s.status === 'failed').length,
		inProgress: scans.filter(
			(s) =>
				isRunnable(s) &&
				s.status &&
				['pending', 'crawling', 'analyzing'].includes(s.status),
		).length,
		// Anything still "running" after 30 minutes has fallen over somewhere.
		stuck: scans.filter(
			(s) =>
				isRunnable(s) &&
				s.status &&
				['pending', 'crawling', 'analyzing'].includes(s.status) &&
				Date.now() - new Date(s.created_at).getTime() > 30 * 60 * 1000,
		).length,
	};

	// ── Top domains ────────────────────────────────────────────────────────
	const domainMap = new Map<string, { host: string; scans: number; paid: number }>();
	for (const scan of scans) {
		const host = hostOf(scan.url);
		const entry = domainMap.get(host) ?? { host, scans: 0, paid: 0 };
		entry.scans += 1;
		if (scan.payment_status === 'paid') entry.paid += 1;
		domainMap.set(host, entry);
	}
	const topDomains = [...domainMap.values()]
		.sort((a, b) => b.paid - a.paid || b.scans - a.scans)
		.slice(0, 15);

	// ── Captured emails (most recent activity per address) ─────────────────
	const emailMap = new Map<
		string,
		{ email: string; scans: number; paid: number; lastSeen: string }
	>();
	for (const scan of scans) {
		const email = scan.user_email?.trim();
		if (!email) continue;
		const entry =
			emailMap.get(email) ??
			{ email, scans: 0, paid: 0, lastSeen: scan.created_at };
		entry.scans += 1;
		if (scan.payment_status === 'paid') entry.paid += 1;
		if (scan.created_at > entry.lastSeen) entry.lastSeen = scan.created_at;
		emailMap.set(email, entry);
	}
	const emails = [...emailMap.values()]
		.sort((a, b) => b.paid - a.paid || b.lastSeen.localeCompare(a.lastSeen))
		.slice(0, 50);

	// ── Recent scans ───────────────────────────────────────────────────────
	const recentScans = scans.slice(0, 50).map((s) => ({
		id: s.id,
		host: hostOf(s.url),
		url: s.url ?? '—',
		pkg: (s.package ?? 'unknown') as ScanPackage | 'unknown',
		status: s.status ?? '—',
		paymentStatus: s.payment_status ?? '—',
		email: s.user_email,
		websiteType: s.website_type,
		createdAt: s.created_at,
		/** Links a sale back to the free scan it was placed from. */
		sourceScanId: sourceScanIdOf.get(s.id) ?? null,
	}));

	// ── Failed scans ───────────────────────────────────────────────────────
	// error_message is the sanitised sentence shown to visitors; error_detail is
	// the raw cause. Both are surfaced so a failure can actually be diagnosed.
	const failedScans = scans
		.filter((s) => s.status === 'failed')
		.slice(0, 40)
		.map((s) => ({
			id: s.id,
			host: hostOf(s.url),
			url: s.url ?? '',
			pkg: s.package ?? 'unknown',
			createdAt: s.created_at,
			reason: s.error_message,
			detail: s.error_detail,
		}));

	// Grouped by user-facing reason so the most common cause is obvious.
	const failureReasonMap = new Map<string, number>();
	for (const f of failedScans) {
		const key = f.reason ?? 'No reason recorded (scan predates failure logging)';
		failureReasonMap.set(key, (failureReasonMap.get(key) ?? 0) + 1);
	}
	const failureReasons = [...failureReasonMap.entries()]
		.map(([reason, count]) => ({ reason, count }))
		.sort((a, b) => b.count - a.count);

	// ── Free scans worth a follow-up ───────────────────────────────────────
	// Completed free scans that have not been emailed yet, richest findings
	// first — the strongest pitch is the one with the most unseen issues.
	const followUpPool = freeScans
		.filter((s) => s.status === 'done' && !s.followup_sent_at)
		.slice(0, 40);

	const issuesByScan = new Map<
		string,
		{ total: number; high: number; lockedTitles: string[] }
	>();

	if (followUpPool.length > 0) {
		const { data: issueRows } = await supabase
			.from('issues')
			.select('scan_id, title, severity, finding_type, is_in_free_preview, display_order')
			.in('scan_id', followUpPool.map((s) => s.id))
			.order('display_order', { ascending: true });

		for (const row of (issueRows ?? []) as Array<{
			scan_id: string;
			title: string | null;
			severity: string | null;
			finding_type: string | null;
			is_in_free_preview: boolean | null;
		}>) {
			// Suggestions are advisory — they never counted toward the bug totals
			// shown to the visitor, so they must not inflate the pitch either.
			if (row.finding_type === 'suggestion') continue;

			const entry =
				issuesByScan.get(row.scan_id) ?? { total: 0, high: 0, lockedTitles: [] };
			entry.total += 1;
			if (row.severity === 'critical' || row.severity === 'high') entry.high += 1;
			if (!row.is_in_free_preview && row.title && entry.lockedTitles.length < 4) {
				entry.lockedTitles.push(row.title);
			}
			issuesByScan.set(row.scan_id, entry);
		}
	}

	const followUps = followUpPool
		.map((s) => {
			const found = issuesByScan.get(s.id) ?? { total: 0, high: 0, lockedTitles: [] };
			return {
				id: s.id,
				host: hostOf(s.url),
				url: s.url ?? '',
				email: s.user_email,
				createdAt: s.created_at,
				totalIssues: found.total,
				highSeverityCount: found.high,
				lockedTitles: found.lockedTitles,
			};
		})
		// Most unseen issues first: that is the most persuasive email to send.
		.sort(
			(a, b) =>
				b.lockedTitles.length - a.lockedTitles.length ||
				b.highSeverityCount - a.highSeverityCount ||
				b.createdAt.localeCompare(a.createdAt),
		)
		.slice(0, 25);

	const followUpsSent = freeScans.filter((s) => s.followup_sent_at).length;

	// Paid rows that never completed payment — the follow-up list. The
	// recovery cron (lib/checkout/recovery.ts) never emails a checkout older
	// than seven days, so those are labelled expired rather than "queued".
	const RECOVERY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
	const abandonedCheckouts = abandoned.slice(0, 25).map((s) => ({
		id: s.id,
		host: hostOf(s.url),
		pkg: s.package ?? 'unknown',
		email: s.user_email,
		createdAt: s.created_at,
		potentialRevenue: listPriceOf(s),
		recoverySentAt: s.recovery_sent_at ?? null,
		recoveryExpired:
			!s.recovery_sent_at &&
			Date.now() - new Date(s.created_at).getTime() > RECOVERY_MAX_AGE_MS,
	}));

	// How much of the abandoned pile the recovery cron has actually reached.
	const recoveryEmailsSent = abandoned.filter((s) => s.recovery_sent_at).length;

	// ── Where the money came from ──────────────────────────────────────────
	//
	// The question nobody could answer before these columns existed: which
	// channel produced a sale. A scan with no utm and no referrer is genuinely
	// direct, and is labelled that way rather than being dropped.
	const sourceMap = new Map<
		string,
		{ source: string; scans: number; paid: number; revenue: number }
	>();
	for (const scan of scans) {
		const source =
			scan.utm_source?.trim() ||
			scan.referrer_host?.trim() ||
			'direct / unknown';
		const entry =
			sourceMap.get(source) ?? { source, scans: 0, paid: 0, revenue: 0 };
		entry.scans += 1;
		if (scan.payment_status === 'paid') {
			entry.paid += 1;
			entry.revenue += listPriceOf(scan);
		}
		sourceMap.set(source, entry);
	}
	const bySource = [...sourceMap.values()]
		.map((s) => ({
			...s,
			conversionRate: s.scans > 0 ? (s.paid / s.scans) * 100 : null,
		}))
		// Revenue first, because that is the decision this table informs.
		.sort((a, b) => b.revenue - a.revenue || b.scans - a.scans)
		.slice(0, 25);

	// Which landing page a paying customer first arrived on. With a few hundred
	// programmatic pages live, "organic" is too coarse to act on.
	const landingMap = new Map<string, { path: string; scans: number; paid: number }>();
	for (const scan of scans) {
		const path = scan.landing_path?.trim();
		if (!path) continue;
		const entry = landingMap.get(path) ?? { path, scans: 0, paid: 0 };
		entry.scans += 1;
		if (scan.payment_status === 'paid') entry.paid += 1;
		landingMap.set(path, entry);
	}
	const byLandingPage = [...landingMap.values()]
		.sort((a, b) => b.paid - a.paid || b.scans - a.scans)
		.slice(0, 25);

	return {
		range,
		rangeLabel: RANGES[range].label,
		truncated: scans.length >= ROW_LIMIT,
		funnelAvailable: !funnelRes.error,
		summary: {
			freeScans: freeScans.length,
			paidScans: paidCompleted.length,
			paidFromFreeScan,
			/** Rows left out of every number above because they are your own tests. */
			internalScans: internalRows.length,
			internalPaid: internalRows.filter((s) => s.payment_status === 'paid').length,
			paidAttempts: paidAttempts.length,
			abandonedCheckouts: abandoned.length,
			recoveryEmailsSent,
			abandonedRevenue: abandoned.reduce(
				(sum, s) => sum + (listPriceOf(s)),
				0,
			),
			revenue,
			conversionRate,
			checkoutCompletionRate,
			totalScansAllTime: totalScansRes.count ?? 0,
			totalPaidAllTime: totalPaidRes.count ?? 0,
		},
		byDay,
		bySource,
		byLandingPage,
		byPackage,
		funnelSteps,
		health,
		topDomains,
		emails,
		recentScans,
		abandonedCheckouts,
		followUps,
		followUpsSent,
		failedScans,
		failureReasons,
	};
}
