import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { FetchResult } from '@/lib/site-check/fetch';

/**
 * End-to-end runs of the free checkers against canned responses.
 *
 * The rule these protect: a checker states only what a response showed. So
 * each test hands it a small fake site and asserts both what it reports and
 * what it must NOT report.
 */

const pages = new Map<string, { status?: number; body?: string; headers?: Record<string, string>; finalUrl?: string }>();
const requested: string[] = [];

vi.mock('@/lib/site-check/fetch', () => ({
	safeFetch: vi.fn(async (url: string): Promise<FetchResult> => {
		requested.push(url);
		const key = [...pages.keys()].find((k) => (k.endsWith('*') ? url.startsWith(k.slice(0, -1)) : k === url));
		const page = key ? pages.get(key) : undefined;
		if (!page) return { ok: true, chain: [{ url, status: 404 }], finalUrl: url, status: 404, headers: {}, body: '', truncated: false };
		return {
			ok: true,
			chain: [{ url, status: page.status ?? 200 }],
			finalUrl: page.finalUrl ?? url,
			status: page.status ?? 200,
			headers: page.headers ?? {},
			body: page.body ?? '',
			truncated: false,
		};
	}),
}));

const { runSiteCheck } = await import('@/lib/site-check/run');

const FINISHED = `<!doctype html><html lang="en"><head><title>Acme Plumbing in Leeds</title>
<meta name="description" content="Emergency plumbers across Leeds with a fixed call-out fee.">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="canonical" href="https://acme.example/">
<meta property="og:title" content="Acme Plumbing"><meta property="og:description" content="Plumbers"><meta property="og:image" content="https://acme.example/og.png">
<link rel="icon" href="/icon.png"></head><body><h1>Plumbers in Leeds</h1><p>${'We fix leaks day and night. '.repeat(20)}</p>
<img src="/van.jpg" alt="Our van"><script src="/app.js"></script></body></html>`;

const SHELL = `<!doctype html><html lang="en"><head><title>Vite + React</title><meta name="description" content="Lovable Generated Project">
<meta name="author" content="Lovable"><meta property="og:image" content="https://lovable.dev/opengraph-image-p98pqg.png">
<meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div>
<script type="module" src="/assets/index-abc.js"></script></body></html>`;

async function run(url: string, slice: 'launch' | 'builder' | 'index' | 'ai') {
	const outcome = await runSiteCheck(url, slice);
	if (outcome.kind !== 'ok') throw new Error(`expected ok, got ${outcome.kind}`);
	const byId = Object.fromEntries(outcome.result.checks.map((c) => [c.id, c]));
	return { result: outcome.result, byId };
}

beforeEach(() => {
	pages.clear();
	requested.length = 0;
});

describe('a finished site', () => {
	beforeEach(() => {
		pages.set('https://acme.example/', { body: FINISHED, headers: { 'strict-transport-security': 'max-age=1' } });
		pages.set('https://acme.example/robots.txt', { body: 'User-agent: *\nAllow: /\nSitemap: https://acme.example/sitemap.xml' });
		pages.set('https://acme.example/sitemap.xml', { body: '<urlset><url><loc>https://acme.example/</loc></url></urlset>' });
		pages.set('https://acme.example/og.png', { headers: { 'content-type': 'image/png' } });
		pages.set('https://acme.example/icon.png', { headers: { 'content-type': 'image/png' } });
		pages.set('http://acme.example/', { finalUrl: 'https://acme.example/' });
		pages.set('https://acme.example/app.js', { body: 'console.log("hi")' });
	});

	it('passes the launch check with no problems invented', async () => {
		const { result, byId } = await run('https://acme.example/', 'launch');
		expect(result.counts.fail).toBe(0);
		expect(byId.noindex.status).toBe('pass');
		expect(byId.canonical.status).toBe('pass');
		expect(byId.sitemap.status).toBe('pass');
		expect(byId.soft404.status).toBe('pass');
		expect(byId['og-image'].status).toBe('pass');
		expect(byId.secrets.status).toBe('pass');
		expect(byId.https.status).toBe('pass');
	});

	it('stays within the request budget and never asks for more than it needs', async () => {
		const { result } = await run('https://acme.example/', 'launch');
		expect(result.requests).toBeLessThanOrEqual(9);
		expect(requested.length).toBe(result.requests);

		requested.length = 0;
		const ai = await run('https://acme.example/', 'ai');
		expect(ai.result.requests).toBe(3);
	});

	it('always says what it did not test', async () => {
		for (const slice of ['launch', 'builder', 'index', 'ai'] as const) {
			const { result } = await run('https://acme.example/', slice);
			expect(result.notTested.length).toBeGreaterThanOrEqual(3);
		}
	});
});

describe('an unfinished AI-built app', () => {
	beforeEach(() => {
		// A single-page app: every address, real or not, returns the shell.
		pages.set('https://myapp.lovable.app/assets/index-abc.js', {
			body: `const s = createClient("https://abcdefghijklmnopqrst.supabase.co", "x"); const k = "${['sk', 'live', 'B'.repeat(24)].join('_')}"`,
		});
		pages.set('https://myapp.lovable.app/*', { body: SHELL });
	});

	it('reports what the builder left behind', async () => {
		const { result, byId } = await run('https://myapp.lovable.app/', 'builder');
		expect(result.builder?.name).toBe('Lovable');
		expect(byId.defaults.status).toBe('fail');
		expect(byId.subdomain.status).toBe('warn');
		expect(byId.rendering.status).toBe('warn');
		expect(byId.soft404.status).toBe('warn');
		// robots.txt returned the app shell, which is not a robots file.
		expect(byId.robots.status).toBe('warn');
	});

	it('reports an exposed key by kind and never repeats its value', async () => {
		const { result, byId } = await run('https://myapp.lovable.app/', 'builder');
		expect(byId.secrets.status).toBe('fail');
		expect(byId.secrets.detail).toContain('Stripe');
		expect(JSON.stringify(result)).not.toContain('B'.repeat(24));
	});

	it('explains Supabase without claiming to have tested the database', async () => {
		const { byId } = await run('https://myapp.lovable.app/', 'builder');
		expect(byId.supabase.status).toBe('info');
		expect(byId.supabase.detail).toContain('does not query your database');
		// No request ever went to the Supabase host.
		expect(requested.some((u) => u.includes('supabase.co'))).toBe(false);
	});

	it('words the empty page as what a plain request receives, not as "Google sees nothing"', async () => {
		const { byId } = await run('https://myapp.lovable.app/', 'index');
		expect(byId.rendering.detail).toContain('Google does run JavaScript');
	});
});

describe('robots.txt verdicts for AI crawlers', () => {
	it('separates a blocked search crawler from a blocked training crawler', async () => {
		pages.set('https://acme.example/', { body: FINISHED });
		pages.set('https://acme.example/robots.txt', { body: 'User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: OAI-SearchBot\nDisallow: /' });
		const { byId } = await run('https://acme.example/', 'ai');
		expect(byId['ai-OAI-SearchBot'].status).toBe('fail');
		expect(byId['ai-GPTBot'].status).toBe('warn');
		expect(byId['ai-GPTBot'].detail).toContain('does not affect search answers');
		expect(byId['ai-PerplexityBot'].status).toBe('pass');
	});

	it('a blanket Disallow blocks every crawler that has no group of its own', async () => {
		pages.set('https://acme.example/', { body: FINISHED });
		pages.set('https://acme.example/robots.txt', { body: 'User-agent: *\nDisallow: /' });
		const ai = await run('https://acme.example/', 'ai');
		expect(ai.byId['ai-OAI-SearchBot'].status).toBe('fail');
		expect(ai.byId['ai-Googlebot'].status).toBe('fail');
		const index = await run('https://acme.example/', 'index');
		expect(index.byId.robots.status).toBe('fail');
	});

	it('never requests the site while naming itself as an AI crawler', async () => {
		pages.set('https://acme.example/', { body: FINISHED });
		const { safeFetch } = await import('@/lib/site-check/fetch');
		await run('https://acme.example/', 'ai');
		for (const call of vi.mocked(safeFetch).mock.calls) {
			expect(JSON.stringify(call[1] ?? {})).not.toMatch(/GPTBot|ClaudeBot|PerplexityBot|user-?agent/i);
		}
	});
});

describe('noindex and canonical', () => {
	it('finds noindex in the header as well as the tag', async () => {
		pages.set('https://acme.example/', { body: FINISHED, headers: { 'x-robots-tag': 'noindex, nofollow' } });
		const { byId } = await run('https://acme.example/', 'index');
		expect(byId.noindex.status).toBe('fail');
		expect(byId.noindex.detail).toContain('X-Robots-Tag');
	});

	it('flags a canonical that points at another address', async () => {
		pages.set('https://acme.example/', { body: FINISHED.replace('https://acme.example/"', 'https://staging.acme.example/"') });
		const { byId } = await run('https://acme.example/', 'index');
		expect(byId.canonical.status).toBe('fail');
	});
});

describe('a site that refuses', () => {
	it.each([401, 403, 429, 503])('HTTP %i is reported as blocked, with one request and no retry', async (status) => {
		pages.set('https://acme.example/', { status, body: 'denied' });
		const outcome = await runSiteCheck('https://acme.example/', 'launch');
		expect(outcome).toEqual({ kind: 'blocked', status });
		expect(requested).toEqual(['https://acme.example/']);
	});
});
