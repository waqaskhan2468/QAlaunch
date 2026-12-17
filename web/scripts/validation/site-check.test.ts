import { describe, expect, it } from 'vitest';

import { builderDefaults, detectBuilder, findSecrets, parsePage } from '@/lib/site-check/parse';
import { parseRobots, robotsVerdict } from '@/lib/site-check/robots';

/**
 * The free checkers report facts read from a response. These tests pin the
 * two places where a wrong reading would put a false statement in front of a
 * site owner: how robots.txt rules are resolved, and what counts as a secret.
 */

describe('robots.txt is read the way crawlers read it', () => {
	it('a group naming the crawler overrides the * group, in both directions', () => {
		const blocked = parseRobots('User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /');
		expect(robotsVerdict(blocked, 'GPTBot').allowed).toBe(false);
		expect(robotsVerdict(blocked, 'GPTBot').decidedBy).toBe('named');
		expect(robotsVerdict(blocked, 'ClaudeBot').allowed).toBe(true);

		const opened = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: OAI-SearchBot\nAllow: /');
		expect(robotsVerdict(opened, 'OAI-SearchBot').allowed).toBe(true);
		expect(robotsVerdict(opened, 'PerplexityBot').allowed).toBe(false);
		expect(robotsVerdict(opened, 'PerplexityBot').decidedBy).toBe('wildcard');
	});

	it('the longest matching rule wins, and Allow wins a tie', () => {
		const robots = parseRobots('User-agent: *\nDisallow: /\nAllow: /$\nAllow: /blog/');
		expect(robotsVerdict(robots, 'Googlebot', '/').allowed).toBe(true);
		expect(robotsVerdict(robots, 'Googlebot', '/blog/post').allowed).toBe(true);
		expect(robotsVerdict(robots, 'Googlebot', '/pricing').allowed).toBe(false);

		const tie = parseRobots('User-agent: *\nDisallow: /a\nAllow: /a');
		expect(robotsVerdict(tie, 'Googlebot', '/a').allowed).toBe(true);
	});

	it('treats an empty Disallow, a missing file and comments as "nothing blocked"', () => {
		expect(robotsVerdict(parseRobots('User-agent: *\nDisallow:'), 'Googlebot').allowed).toBe(true);
		expect(robotsVerdict(parseRobots(''), 'Googlebot')).toMatchObject({ allowed: true, decidedBy: 'none' });
		expect(robotsVerdict(parseRobots('# Disallow: /\nUser-agent: * # everyone\nAllow: /'), 'Bingbot').allowed).toBe(true);
	});

	it('shares rules between consecutive user-agent lines and collects sitemaps', () => {
		const robots = parseRobots('User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nSitemap: https://example.com/sitemap.xml');
		expect(robotsVerdict(robots, 'GPTBot').allowed).toBe(false);
		expect(robotsVerdict(robots, 'CCBot').allowed).toBe(false);
		expect(robotsVerdict(robots, 'Googlebot').allowed).toBe(true);
		expect(robots.sitemaps).toEqual(['https://example.com/sitemap.xml']);
	});

	it('matches wildcards in the middle and honours the $ anchor', () => {
		const robots = parseRobots('User-agent: *\nDisallow: /*.pdf$\nDisallow: /private*/draft\nDisallow: /a*b*c');
		expect(robotsVerdict(robots, 'Googlebot', '/files/report.pdf').allowed).toBe(false);
		expect(robotsVerdict(robots, 'Googlebot', '/files/report.pdf?x=1').allowed).toBe(true);
		expect(robotsVerdict(robots, 'Googlebot', '/private-2026/x/draft/1').allowed).toBe(false);
		expect(robotsVerdict(robots, 'Googlebot', '/private-2026/x/final').allowed).toBe(true);
		expect(robotsVerdict(robots, 'Googlebot', '/a1b2c3').allowed).toBe(false);
		expect(robotsVerdict(robots, 'Googlebot', '/a1c2b3').allowed).toBe(true);
	});

	it('a robots.txt built to stall the matcher is answered at once', () => {
		// As a regular expression this pattern needs minutes against this path.
		const hostile = `User-agent: *\nDisallow: /${'*a'.repeat(40)}$`;
		const path = `/${'a'.repeat(2000)}b`;
		const started = performance.now();
		expect(robotsVerdict(parseRobots(hostile), 'Googlebot', path).allowed).toBe(true);
		expect(performance.now() - started).toBeLessThan(200);
	});

	it('does not confuse Googlebot with Googlebot-Image or Google-Extended', () => {
		const robots = parseRobots('User-agent: Googlebot-Image\nDisallow: /\n\nUser-agent: Google-Extended\nDisallow: /');
		expect(robotsVerdict(robots, 'Googlebot').allowed).toBe(true);
		expect(robotsVerdict(robots, 'Google-Extended').allowed).toBe(false);
	});
});

describe('page parsing', () => {
	const shell = '<!doctype html><html lang="en"><head><title>Vite + React</title><meta name="description" content="Lovable Generated Project"><meta name="author" content="Lovable"><meta property="og:image" content="https://lovable.dev/opengraph-image-p98pqg.png"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/assets/index-abc.js"></script></body></html>';

	it('sees a client-rendered shell for what it is', () => {
		const facts = parsePage(shell);
		expect(facts.textLength).toBe(0);
		expect(facts.hasEmptyMount).toBe(true);
		expect(facts.scriptSrcs).toEqual(['/assets/index-abc.js']);
		expect(facts.lang).toBe('en');
	});

	it('names template defaults a builder left behind', () => {
		const facts = parsePage(shell);
		const defaults = builderDefaults(facts).join(' | ');
		expect(defaults).toContain('Vite + React');
		expect(defaults).toContain('Lovable Generated Project');
		expect(defaults).toContain('Lovable’s default');
		expect(detectBuilder('myapp.com', facts)?.name).toBe('Lovable');
	});

	it('finds nothing to complain about on an ordinary finished page', () => {
		const facts = parsePage('<html lang="en"><head><title>Acme Plumbing in Leeds</title><meta name="description" content="Emergency plumbers."><link rel="canonical" href="https://acme.example/"><link rel="icon" href="/icon.png"></head><body><h1>Plumbers</h1><p>We fix leaks across Leeds, day and night, with a fixed call-out fee.</p><img src="/van.jpg" alt="Our van"><img src="http://old.example/logo.png"></body></html>');
		expect(builderDefaults(facts)).toEqual([]);
		expect(detectBuilder('acme.example', facts)).toBeNull();
		expect(facts.h1Count).toBe(1);
		expect(facts.imgMissingAlt).toBe(1);
		expect(facts.insecureResources).toEqual(['http://old.example/logo.png']);
		expect(facts.placeholders).toEqual([]);
		expect(facts.canonical).toBe('https://acme.example/');
	});

	it('spots placeholder text and reads noindex from either robots tag', () => {
		const facts = parsePage('<html><head><meta name="googlebot" content="noindex"></head><body><p>Lorem ipsum dolor sit amet. Contact Your Company Name at john@example.com</p></body></html>');
		expect(facts.robotsMeta).toContain('noindex');
		expect(facts.placeholders.length).toBe(3);
	});
});

describe('secret detection', () => {
	const jwt = (payload: object) =>
		`eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.c2lnbmF0dXJlc2lnbmF0dXJl`;

	it('never reports a Supabase anon key, which is public by design', () => {
		const anon = jwt({ iss: 'supabase', ref: 'abcdefghijklmnopqrst', role: 'anon', iat: 1700000000, exp: 2000000000 });
		expect(findSecrets(`const key = "${anon}"`, 'the page source')).toEqual([]);
	});

	it('reports a service_role key, by kind and never by value', () => {
		const service = jwt({ iss: 'supabase', ref: 'abcdefghijklmnopqrst', role: 'service_role', iat: 1700000000, exp: 2000000000 });
		const hits = findSecrets(`createClient(url, "${service}")`, '/assets/index.js');
		expect(hits).toHaveLength(1);
		expect(hits[0].kind).toContain('service_role');
		expect(JSON.stringify(hits)).not.toContain(service);
	});

	it('a script file built to stall the search is scanned at once', () => {
		const started = performance.now();
		expect(findSecrets('eyJ'.repeat(600_000), 'x')).toEqual([]);
		expect(findSecrets('a'.repeat(2_000_000), 'x')).toEqual([]);
		expect(performance.now() - started).toBeLessThan(1500);
	});

	it('recognises live keys and ignores test and publishable ones', () => {
		// Assembled at runtime so no secret-shaped literal lives in this repo.
		const live = ['sk', 'live', 'A'.repeat(24)].join('_');
		expect(findSecrets(`stripe("${live}")`, 'x').map((h) => h.kind)).toEqual(['a live Stripe secret key']);
		expect(findSecrets(`stripe("${['pk', 'live', 'A'.repeat(24)].join('_')}")`, 'x')).toEqual([]);
		expect(findSecrets(`stripe("${['sk', 'test', 'A'.repeat(24)].join('_')}")`, 'x')).toEqual([]);
		expect(findSecrets('const s = "just some ordinary text about sk and keys"', 'x')).toEqual([]);
	});
});
