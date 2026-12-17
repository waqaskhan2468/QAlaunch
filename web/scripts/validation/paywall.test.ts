import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The paywall, pinned.
 *
 * From 2026-12-17 nothing on the site may start a free scan: each one cost
 * roughly $0.30–0.40 in cloud browser and AI time and none converted. A URL
 * is checked for free (one plain fetch), the plans are shown, and the scan
 * starts only after payment.
 *
 * What these tests guard against is the quiet regression — a refactor that
 * puts `package: "free"` back in a form, or moves the API check below the
 * database insert — which would not break anything visible. It would just
 * start costing money again.
 */

const validateScanTarget = vi.fn();
const logPaywallEvent = vi.fn(async (_event: unknown) => {});

vi.mock('@/lib/scan/validate-target', async (original) => ({
	...(await original<typeof import('@/lib/scan/validate-target')>()),
	validateScanTarget: (url: string) => validateScanTarget(url),
}));
vi.mock('@/lib/analytics/paywall', () => ({
	logPaywallEvent: (event: unknown) => logPaywallEvent(event),
}));
// No DNS in tests: the private-range check on a literal host still runs.
vi.mock('@/lib/utils/url', async (original) => ({
	...(await original<typeof import('@/lib/utils/url')>()),
	resolvesToPrivateAddress: async () => false,
}));

let ipCounter = 0;
/** A fresh address per request, so the per-IP limiter never interferes. */
function request(path: string, body: unknown, method = 'POST', ip?: string) {
	ipCounter += 1;
	return new Request(`https://getqalaunch.com${path}`, {
		method,
		headers: {
			'Content-Type': 'application/json',
			'x-forwarded-for': ip ?? `203.0.113.${ipCounter % 250}`,
		},
		body: JSON.stringify(body),
	});
}

describe('free scans are off', () => {
	const env = process.env;
	beforeEach(() => {
		process.env = { ...env };
		delete process.env.FREE_SCAN_ENABLED;
		vi.resetModules();
	});
	afterEach(() => {
		process.env = env;
	});

	it('is off unless FREE_SCAN_ENABLED is exactly "true"', async () => {
		const { freeScansEnabled } = await import('@/lib/scan/free-scan-flag');
		expect(freeScansEnabled()).toBe(false);
		for (const value of ['1', 'yes', 'TRUE', '']) {
			process.env.FREE_SCAN_ENABLED = value;
			expect(freeScansEnabled()).toBe(false);
		}
		process.env.FREE_SCAN_ENABLED = 'true';
		expect(freeScansEnabled()).toBe(true);
	});

	it('refuses a direct POST for a free scan, before any database work', async () => {
		// No Supabase credentials exist in this test. If the refusal came after
		// the rate limiter or the insert, this would be a 500 or a hang, not a 403.
		const { POST } = await import('@/app/api/scan/start/route');
		const res = await POST(request('/api/scan/start', { url: 'https://example.com', package: 'free' }));
		expect(res.status).toBe(403);
		expect((await res.json()).code).toBe('free_scan_disabled');
	});

	it('no form on the site asks for a free scan', () => {
		const files = [
			'components/home/hero.tsx',
			'components/seo/scan-box.tsx',
			'components/audit/audit-experience.tsx',
			'components/home/cta-band.tsx',
			'components/paywall/site-paywall.tsx',
		];
		for (const file of files) {
			const source = readFileSync(join(process.cwd(), file), 'utf8');
			expect(source, file).not.toMatch(/package:\s*['"]free['"]/);
		}
	});
});

describe('POST /api/scan/check', () => {
	beforeEach(() => {
		validateScanTarget.mockReset();
		logPaywallEvent.mockClear();
	});

	async function check(url: string) {
		const { POST } = await import('@/app/api/scan/check/route');
		const res = await POST(request('/api/scan/check', { url }));
		return { status: res.status, body: await res.json() };
	}

	it('passes a reachable site through with its normalised address', async () => {
		validateScanTarget.mockResolvedValue({ status: 'ok', isWebApp: false });
		const { status, body } = await check('WWW.Example-Shop.com/');
		expect(status).toBe(200);
		expect(body).toMatchObject({
			ok: true,
			url: 'https://example-shop.com',
			host: 'example-shop.com',
			isWebApp: false,
		});
		expect(logPaywallEvent).toHaveBeenCalledWith(
			expect.objectContaining({ eventType: 'site_checked', outcome: 'ok' }),
		);
	});

	it('still shows plans for a login-gated app, flagged so the visitor is told first', async () => {
		validateScanTarget.mockResolvedValue({ status: 'ok', isWebApp: true });
		const { status, body } = await check('https://app.example-saas.com');
		expect(status).toBe(200);
		expect(body.isWebApp).toBe(true);
		expect(logPaywallEvent).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'web_app' }));
	});

	it('stops an unreachable site before any plan is shown', async () => {
		validateScanTarget.mockResolvedValue({ status: 'unreachable' });
		const { status, body } = await check('https://this-site-does-not-load.com');
		expect(status).toBe(422);
		expect(body).toMatchObject({ ok: false, code: 'unreachable' });
	});

	it('stops an editor link and says what to paste instead', async () => {
		validateScanTarget.mockResolvedValue({
			status: 'editor_url',
			platform: 'Lovable',
			hint: 'Click Publish in Lovable.',
		});
		const { status, body } = await check('https://lovable.dev/projects/abc');
		expect(status).toBe(422);
		expect(body.code).toBe('editor_url');
		expect(body.message).toContain('Lovable');
	});

	it('refuses private addresses and never fetches them', async () => {
		for (const url of ['http://localhost:3000', 'http://127.0.0.1', 'http://192.168.1.10', 'http://169.254.169.254']) {
			const { status, body } = await check(url);
			expect(status, url).toBe(400);
			expect(body.code, url).toBe('private_url_not_allowed');
		}
		expect(validateScanTarget).not.toHaveBeenCalled();
	});

	it("refuses sites the visitor could not own, without fetching them", async () => {
		const { status, body } = await check('https://www.google.com');
		expect(status).toBe(400);
		expect(body.code).toBe('blocked_domain');
		expect(validateScanTarget).not.toHaveBeenCalled();
	});

	it('rejects junk input', async () => {
		const { POST } = await import('@/app/api/scan/check/route');
		const res = await POST(request('/api/scan/check', { url: '' }));
		expect(res.status).toBe(400);
	});

	it('rate-limits one address so the route cannot be used as a fetch proxy', async () => {
		validateScanTarget.mockResolvedValue({ status: 'ok', isWebApp: false });
		const { POST } = await import('@/app/api/scan/check/route');
		const statuses: number[] = [];
		for (let i = 0; i < 12; i += 1) {
			const res = await POST(request('/api/scan/check', { url: 'https://example.com' }, 'POST', '198.51.100.77'));
			statuses.push(res.status);
		}
		expect(statuses.slice(0, 8).every((s) => s === 200)).toBe(true);
		expect(statuses.slice(8).every((s) => s === 429)).toBe(true);
	});

	it('records a plan click, and only for a real plan', async () => {
		const { PUT } = await import('@/app/api/scan/check/route');
		const ok = await PUT(request('/api/scan/check', { url: 'https://example.com', package: 'standard' }, 'PUT'));
		expect(ok.status).toBe(200);
		expect(logPaywallEvent).toHaveBeenCalledWith(
			expect.objectContaining({ eventType: 'plan_clicked', package: 'standard' }),
		);
		const bad = await PUT(request('/api/scan/check', { url: 'https://example.com', package: 'free' }, 'PUT'));
		expect(bad.status).toBe(400);
	});
});

describe('the plan picker makes no claim about a site that has not been tested', () => {
	const source = readFileSync(join(process.cwd(), 'components/paywall/site-paywall.tsx'), 'utf8');
	// Strip comments: the file explains at length what it must not say.
	const rendered = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

	it('never says issues were found', () => {
		expect(rendered).not.toMatch(/issues? (were |was )?found/i);
		expect(rendered).not.toMatch(/we found/i);
		expect(rendered).not.toMatch(/\bfree\b/i);
	});

	it('carries the checked address into checkout for every plan', () => {
		expect(rendered).toContain('/checkout?package=${slug}&url=${encodeURIComponent(site.url)}');
	});
});
