import { after, NextResponse } from 'next/server';
import { z } from 'zod';

import { logPaywallEvent } from '@/lib/analytics/paywall';
import { AppError, asyncHandler } from '@/lib/api/error';
import { getClientIp } from '@/lib/api/scan-start-rate-limit';
import { isBlockedDomain } from '@/lib/scan/blocklist';
import { runSiteCheck } from '@/lib/site-check/run';
import { isPrivateUrl, resolvesToPrivateAddress } from '@/lib/utils/url';

export const runtime = 'nodejs';
export const maxDuration = 30;

/**
 * POST /api/site-check
 *
 * Runs one of the free checkers (launch, builder, index, ai) against the
 * address a visitor typed. A handful of plain HTTP requests and some parsing:
 * no cloud browser, no AI call, no database row for the site. That is what
 * lets these stay free after the free scan was switched off.
 *
 * It fetches whatever public address it is given, so it is limited per IP and
 * refuses private addresses at every redirect hop (see lib/site-check/fetch).
 */

const bodySchema = z.object({
	url: z.string().trim().min(3).max(2048),
	slice: z.enum(['launch', 'builder', 'index', 'ai']),
});

const PER_IP_PER_MINUTE = 6;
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
		throw new AppError(429, 'rate_limit_exceeded', 'Too many checks from your network. Please wait a minute and try again.');
	}

	const parsed = bodySchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) throw new AppError(400, 'invalid_request', 'Enter a website address.');

	const raw = parsed.data.url;
	let target: URL;
	try {
		target = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
	} catch {
		throw new AppError(400, 'invalid_url', 'That does not look like a website address.');
	}
	if (!['http:', 'https:'].includes(target.protocol) || !target.hostname.includes('.')) {
		throw new AppError(400, 'invalid_url', 'That does not look like a website address.');
	}
	target.hash = '';

	if (isPrivateUrl(target.toString()) || (await resolvesToPrivateAddress(target.toString()))) {
		throw new AppError(400, 'invalid_url', 'That address is not reachable from the internet.');
	}
	if (isBlockedDomain(target.hostname)) {
		throw new AppError(400, 'blocked_domain', 'That website cannot be checked here. Try your own site’s address.');
	}

	const outcome = await runSiteCheck(target.toString(), parsed.data.slice);

	// Best-effort usage count, in the same table as the paywall funnel. Sent
	// after the response so a slow database never delays the result.
	after(() =>
		logPaywallEvent({
			eventType: 'tool_used',
			url: target.toString(),
			outcome: outcome.kind === 'ok' ? parsed.data.slice : `${parsed.data.slice}:${outcome.kind}`,
		}),
	);

	if (outcome.kind === 'unreachable') {
		throw new AppError(502, 'unreachable', 'We could not reach that website. Check the address and try again.');
	}
	if (outcome.kind === 'blocked') {
		return NextResponse.json({ ok: true, blocked: true, httpStatus: outcome.status });
	}
	return NextResponse.json({ ok: true, blocked: false, result: outcome.result });
});
