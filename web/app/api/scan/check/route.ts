import { NextResponse } from 'next/server';
import { z } from 'zod';

import { logPaywallEvent } from '@/lib/analytics/paywall';
import { AppError, asyncHandler } from '@/lib/api/error';
import { getClientIp } from '@/lib/api/scan-start-rate-limit';
import { isBlockedDomain } from '@/lib/scan/blocklist';
import { editorUrlMessage, validateScanTarget } from '@/lib/scan/validate-target';
import { isPrivateUrl, normalizeUrl, resolvesToPrivateAddress } from '@/lib/utils/url';

export const runtime = 'nodejs';

/**
 * POST /api/scan/check
 *
 * The step between "typed a URL" and "shown the plans". Answers one question —
 * can this address be tested at all — so nobody is asked to pay for a site
 * that is unreachable, is an editor link rather than a published site, or is
 * somebody else's.
 *
 * Costs nothing: one plain HTTP fetch of the homepage. No cloud browser, no
 * AI call, no scan row. That is the point of it. Until 2026-12-17 the same
 * submit started a free scan at roughly $0.30–0.40 each.
 *
 * These are the same checks /api/scan/start runs for a paid package, in the
 * same order, and start still runs them again when Pay is pressed — this
 * route is a courtesy to the visitor, never the security boundary.
 */

const bodySchema = z.object({
	url: z.string().trim().min(3).max(2048),
	attribution: z
		.object({
			utmSource: z.string().max(120).optional(),
			referrerHost: z.string().max(120).optional(),
			landingPath: z.string().max(120).optional(),
		})
		.optional(),
});

/**
 * Per-IP, per-instance. This route fetches whatever public address it is
 * given, so without a cap it is a free request proxy. In-memory is weak on
 * serverless (each warm instance counts separately) but the thing protected
 * is one cheap GET, not a paid scan, and start has its own database-backed
 * limits where money is involved.
 */
const PER_IP_PER_MINUTE = 8;
const WINDOW_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function withinLimit(ip: string): boolean {
	const now = Date.now();
	for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);

	const b = buckets.get(ip);
	if (!b || b.resetAt <= now) {
		buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
		return true;
	}
	if (b.count >= PER_IP_PER_MINUTE) return false;
	b.count += 1;
	return true;
}

export const POST = asyncHandler(async (req: Request) => {
	if (!withinLimit(getClientIp(req))) {
		throw new AppError(
			429,
			'rate_limit_exceeded',
			'Too many checks from your network. Please wait a minute and try again.',
		);
	}

	let json: unknown;
	try {
		json = await req.json();
	} catch {
		throw new AppError(400, 'invalid_request', 'Invalid request body.');
	}

	const parsed = bodySchema.safeParse(json);
	if (!parsed.success) {
		throw new AppError(400, 'invalid_request', 'Enter your website address.');
	}

	let normalized: string;
	try {
		normalized = normalizeUrl(parsed.data.url);
	} catch {
		throw new AppError(400, 'invalid_url', 'That does not look like a website address.');
	}

	if (isPrivateUrl(normalized) || (await resolvesToPrivateAddress(normalized))) {
		throw new AppError(
			400,
			'private_url_not_allowed',
			'Private or local addresses cannot be tested. Please enter a public website URL.',
		);
	}

	if (isBlockedDomain(normalized)) {
		throw new AppError(
			400,
			'blocked_domain',
			"This looks like an established site rather than one you own or manage. QAlaunch is built for testing your own projects — try your site's URL instead.",
		);
	}

	const validation = await validateScanTarget(normalized);
	const attribution = parsed.data.attribution;
	const log = (outcome: 'ok' | 'web_app' | 'unreachable' | 'editor_url') =>
		logPaywallEvent({
			eventType: 'site_checked',
			url: normalized,
			outcome,
			utmSource: attribution?.utmSource,
			referrerHost: attribution?.referrerHost,
			landingPath: attribution?.landingPath,
		});

	if (validation.status === 'unreachable') {
		await log('unreachable');
		return NextResponse.json(
			{
				ok: false,
				code: 'unreachable',
				message: "We couldn't load this website. Please check the address and try again.",
			},
			{ status: 422 },
		);
	}

	if (validation.status === 'editor_url') {
		await log('editor_url');
		return NextResponse.json(
			{ ok: false, code: 'editor_url', message: editorUrlMessage(validation) },
			{ status: 422 },
		);
	}

	await log(validation.isWebApp ? 'web_app' : 'ok');

	let host = normalized;
	try {
		host = new URL(normalized).hostname;
	} catch {
		/* normalized already parsed once above */
	}

	return NextResponse.json({
		ok: true,
		url: normalized,
		host,
		// The homepage is a login screen or an app shell. Still testable — the
		// public pages are — but the visitor must know that before paying.
		isWebApp: validation.isWebApp,
	});
});

/** Records which plan was chosen in the popup. Same best-effort rules. */
const planClickSchema = z.object({
	url: z.string().trim().min(3).max(2048),
	package: z.enum(['basic', 'standard', 'premium']),
});

export const PUT = asyncHandler(async (req: Request) => {
	if (!withinLimit(getClientIp(req))) return NextResponse.json({ ok: true });

	const parsed = planClickSchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

	await logPaywallEvent({
		eventType: 'plan_clicked',
		url: parsed.data.url,
		package: parsed.data.package,
	});
	return NextResponse.json({ ok: true });
});
