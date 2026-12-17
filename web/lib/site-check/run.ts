import { randomBytes } from 'node:crypto';

import { safeFetch, type FetchResult } from './fetch';
import { builderDefaults, detectBuilder, findSecrets, parsePage, type Builder, type PageFacts, type SecretHit } from './parse';
import { parseRobots, robotsVerdict, type Robots } from './robots';

/**
 * The free checkers. One engine, four questions:
 *
 *   launch  — is this site ready to go live?
 *   builder — what did my AI builder leave unfinished?
 *   index   — can Google index this page?
 *   ai      — can AI search crawlers read this site?
 *
 * Every check reports a FACT read from a response. Nothing here guesses,
 * scores on vibes or implies it tested what it did not: this product has been
 * called out in public twice for overclaiming, and a free tool that invents
 * findings would undo the paid report's credibility. Where a check cannot see
 * something (JavaScript-rendered content, a firewall's bot rules) the wording
 * says so.
 *
 * Cost: at most nine plain HTTP requests per run. No browser, no AI.
 */

export type Slice = 'launch' | 'builder' | 'index' | 'ai';
export type CheckStatus = 'pass' | 'warn' | 'fail' | 'info';

export type CheckItem = {
	id: string;
	group: string;
	status: CheckStatus;
	title: string;
	detail: string;
	fix?: string;
};

export type SiteCheckResult = {
	slice: Slice;
	url: string;
	finalUrl: string;
	host: string;
	builder: Builder | null;
	checks: CheckItem[];
	counts: Record<CheckStatus, number>;
	notTested: string[];
	requests: number;
};

export type SiteCheckOutcome =
	| { kind: 'ok'; result: SiteCheckResult }
	| { kind: 'blocked'; status: number }
	| { kind: 'unreachable' };

const SLICES: Record<Slice, { groups: string[]; notTested: string[] }> = {
	launch: {
		groups: ['Loading', 'Search engines', 'Link previews', 'Page basics', 'Security'],
		notTested: [
			'Whether buttons, menus and links respond when clicked',
			'Whether forms submit and the message actually arrives',
			'How the layout looks and behaves on a phone screen',
			'JavaScript errors while the page is running',
			'Checkout, sign-up, login and other multi-step journeys',
			'Any page other than the one you entered',
		],
	},
	builder: {
		groups: ['Built with', 'Search engines', 'Link previews', 'Security'],
		notTested: [
			'Whether the published app behaves like the preview did',
			'Whether buttons and forms respond, and emails arrive',
			'How the layout looks on a phone screen',
			'Whether your database rules stop one user reading another’s data',
			'Payments, sign-up and login',
		],
	},
	index: {
		groups: ['Loading', 'Search engines'],
		notTested: [
			'Whether Google has actually indexed the page (only Search Console can say)',
			'What Google sees after it runs the page’s JavaScript',
			'Whether the content is good enough to rank',
		],
	},
	ai: {
		groups: ['AI crawlers', 'Search engines'],
		notTested: [
			'What a real AI crawler receives: firewalls recognise bots by their network address, which cannot be imitated from outside',
			'Whether AI assistants actually mention or recommend your site',
			'How the page reads after its JavaScript has run',
		],
	},
};

/** robots.txt product tokens, each from the operator's own documentation. */
const AI_AGENTS: Array<{ token: string; label: string; purpose: 'search' | 'training' }> = [
	{ token: 'OAI-SearchBot', label: 'ChatGPT search (OAI-SearchBot)', purpose: 'search' },
	{ token: 'PerplexityBot', label: 'Perplexity (PerplexityBot)', purpose: 'search' },
	{ token: 'Googlebot', label: 'Google Search and AI Overviews (Googlebot)', purpose: 'search' },
	{ token: 'Bingbot', label: 'Bing and Copilot (Bingbot)', purpose: 'search' },
	{ token: 'GPTBot', label: 'OpenAI model training (GPTBot)', purpose: 'training' },
	{ token: 'ClaudeBot', label: 'Anthropic model training (ClaudeBot)', purpose: 'training' },
	{ token: 'Google-Extended', label: 'Gemini model training (Google-Extended)', purpose: 'training' },
	{ token: 'CCBot', label: 'Common Crawl (CCBot)', purpose: 'training' },
];

const looksLikeHtml = (body: string) => /<!doctype html|<html[\s>]/i.test(body.slice(0, 2000));
const fetched = (r: FetchResult | null): r is Extract<FetchResult, { ok: true }> => Boolean(r && r.ok);

function sameAddress(a: string, b: string): boolean {
	try {
		const x = new URL(a);
		const y = new URL(b);
		const strip = (u: URL) => `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`;
		return strip(x) === strip(y);
	} catch {
		return false;
	}
}

function resolve(ref: string, base: string): string | null {
	try {
		return new URL(ref, base).toString();
	} catch {
		return null;
	}
}

export async function runSiteCheck(inputUrl: string, slice: Slice): Promise<SiteCheckOutcome> {
	let requests = 1;
	const home = await safeFetch(inputUrl);
	if (!home.ok) return { kind: 'unreachable' };
	// Blocked is a result, not a failure, and not an invitation to try again
	// dressed as something else.
	if ([401, 403, 429, 503].includes(home.status)) return { kind: 'blocked', status: home.status };

	const finalUrl = home.finalUrl;
	const final = new URL(finalUrl);
	const origin = final.origin;
	const facts = parsePage(home.body);
	const builder = detectBuilder(final.hostname, facts);
	const want = (...slices: Slice[]) => slices.includes(slice);

	// Stage 1: robots.txt, because it names the sitemap.
	requests += 1;
	const robotsRes = await safeFetch(`${origin}/robots.txt`, { maxBytes: 200 * 1024, accept: 'text/plain,*/*' });
	const robotsIsReal = fetched(robotsRes) && robotsRes.status === 200 && !looksLikeHtml(robotsRes.body);
	const robots: Robots | null = robotsIsReal ? parseRobots(robotsRes.body) : null;

	// Stage 2: everything else at once.
	const sitemapUrl = robots?.sitemaps[0] ?? `${origin}/sitemap.xml`;
	const ogImageUrl = facts.ogImage ? resolve(facts.ogImage, finalUrl) : null;
	const iconUrl = resolve(facts.iconHref ?? '/favicon.ico', finalUrl);
	const bundleUrls = want('builder', 'launch')
		? facts.scriptSrcs
				.map((src) => resolve(src, finalUrl))
				.filter((u): u is string => Boolean(u) && new URL(u as string).origin === origin)
				.slice(0, want('builder') ? 2 : 1)
		: [];

	const job = <T,>(on: boolean, run: () => Promise<T>): Promise<T | null> => {
		if (!on) return Promise.resolve(null);
		requests += 1;
		return run();
	};

	const [sitemapRes, notFoundRes, httpRes, ogRes, iconRes, llmsRes, ...bundleRes] = await Promise.all([
		job(want('launch', 'index'), () => safeFetch(sitemapUrl, { maxBytes: 300 * 1024, accept: 'application/xml,text/xml,*/*' })),
		job(want('launch', 'index', 'builder'), () =>
			safeFetch(`${origin}/qalaunch-check-${randomBytes(4).toString('hex')}`, { maxBytes: 2048 }),
		),
		job(want('launch') && final.protocol === 'https:', () =>
			safeFetch(`http://${final.host}${final.pathname}`, { maxBytes: 1 }),
		),
		job(want('launch', 'builder') && Boolean(ogImageUrl), () => safeFetch(ogImageUrl as string, { maxBytes: 1, accept: 'image/*,*/*' })),
		job(want('launch', 'builder') && Boolean(iconUrl), () => safeFetch(iconUrl as string, { maxBytes: 1, accept: 'image/*,*/*' })),
		job(want('ai'), () => safeFetch(`${origin}/llms.txt`, { maxBytes: 4096, accept: 'text/plain,*/*' })),
		...bundleUrls.map((u) => job(true, () => safeFetch(u, { maxBytes: 2 * 1024 * 1024, accept: '*/*' }))),
	]);

	const checks: CheckItem[] = [];
	const add = (item: CheckItem) => checks.push(item);

	const robotsMeta = facts.robotsMeta?.toLowerCase() ?? '';
	const xRobots = home.headers['x-robots-tag']?.toLowerCase() ?? '';
	const noindex = /\b(noindex|none)\b/.test(robotsMeta) || /\b(noindex|none)\b/.test(xRobots);
	const thin = facts.textLength < 200 && (facts.hasEmptyMount || facts.scriptSrcs.length > 0);

	/* ── Loading ─────────────────────────────────────────────────────────── */
	if (want('launch', 'index')) {
		add(
			home.status === 200
				? { id: 'status', group: 'Loading', status: 'pass', title: 'The page loads', detail: `The server answered HTTP 200 for ${finalUrl}.` }
				: {
						id: 'status',
						group: 'Loading',
						status: 'fail',
						title: `The page answers HTTP ${home.status}`,
						detail: 'Anything other than 200 tells browsers and search engines the page is missing or broken.',
						fix: 'Open the address in a private window. If it shows an error there too, the problem is on the server or in the hosting settings.',
				  },
		);

		const redirects = home.chain.length - 1;
		if (redirects >= 2) {
			add({
				id: 'redirects',
				group: 'Loading',
				status: 'warn',
				title: `${redirects} redirects before the page loads`,
				detail: `The request went ${home.chain.map((h) => h.url).join(' → ')}. Each hop adds delay for every visitor.`,
				fix: 'Point links and your domain settings straight at the final address so there is one redirect at most.',
			});
		} else {
			add({
				id: 'redirects',
				group: 'Loading',
				status: 'pass',
				title: redirects === 0 ? 'No redirects' : 'One redirect',
				detail: redirects === 0 ? 'The address you entered is the final address.' : `It redirects once, to ${finalUrl}.`,
			});
		}
	}

	if (want('launch')) {
		if (final.protocol !== 'https:') {
			add({
				id: 'https',
				group: 'Loading',
				status: 'fail',
				title: 'The site is not served over HTTPS',
				detail: 'Browsers mark it "Not secure", and forms on it send what visitors type in the clear.',
				fix: 'Turn on the free SSL certificate in your hosting or builder settings and redirect HTTP to HTTPS.',
			});
		} else if (fetched(httpRes)) {
			const upgraded = httpRes.finalUrl.startsWith('https://');
			add(
				upgraded
					? { id: 'https', group: 'Loading', status: 'pass', title: 'HTTPS is on, and HTTP redirects to it', detail: 'Someone typing the address without https:// still lands on the secure version.' }
					: {
							id: 'https',
							group: 'Loading',
							status: 'warn',
							title: 'The HTTP version does not redirect to HTTPS',
							detail: `http://${final.host} answered without sending visitors to the secure address.`,
							fix: 'Enable "force HTTPS" (or an HTTP to HTTPS redirect) in your hosting settings.',
					  },
			);
		} else {
			add({ id: 'https', group: 'Loading', status: 'pass', title: 'The site is served over HTTPS', detail: 'The plain http:// address did not answer, so there is no insecure copy to land on.' });
		}
	}

	/* ── Built with ──────────────────────────────────────────────────────── */
	if (want('builder')) {
		add(
			builder
				? { id: 'builder', group: 'Built with', status: 'info', title: `Looks like ${builder.name}`, detail: `The page ${builder.signal}.` }
				: {
						id: 'builder',
						group: 'Built with',
						status: 'info',
						title: 'No builder fingerprint found',
						detail: 'Nothing in the page names the tool that made it. That is normal on a custom domain with edited tags, and the checks below apply either way.',
				  },
		);

		const defaults = builderDefaults(facts);
		add(
			defaults.length > 0
				? {
						id: 'defaults',
						group: 'Built with',
						status: 'fail',
						title: 'Template defaults are still in place',
						detail: `On this page ${defaults.join('; ')}. These show up in Google results and when the link is shared.`,
						fix: 'Ask your builder to set the page title, meta description and social image for your own product, then publish again.',
				  }
				: { id: 'defaults', group: 'Built with', status: 'pass', title: 'No template defaults left behind', detail: 'The title, description and social tags are not the ones builders ship with.' },
		);

		if (/\.(lovable\.app|bolt\.host|base44\.app|replit\.app|repl\.co|v0\.app|vercel\.app|netlify\.app)$/i.test(final.hostname)) {
			add({
				id: 'subdomain',
				group: 'Built with',
				status: 'warn',
				title: 'Still on the builder’s own address',
				detail: `${final.hostname} is a shared platform address. It works, but visitors and search engines treat your own domain as more trustworthy.`,
				fix: 'Connect a custom domain in the builder’s publish settings (usually a paid plan), then test the site again on that domain.',
			});
		}
	}

	/* ── Search engines ──────────────────────────────────────────────────── */
	if (want('launch', 'index', 'builder', 'ai')) {
		add(
			noindex
				? {
						id: 'noindex',
						group: 'Search engines',
						status: 'fail',
						title: 'The page asks search engines not to index it',
						detail: /\b(noindex|none)\b/.test(robotsMeta)
							? `It carries a robots meta tag: "${facts.robotsMeta}".`
							: `The server sends the header X-Robots-Tag: ${home.headers['x-robots-tag']}.`,
						fix: 'Remove the noindex setting. It is often a "discourage search engines" or "staging" switch left on from before launch.',
				  }
				: { id: 'noindex', group: 'Search engines', status: 'pass', title: 'No noindex instruction', detail: 'Neither the page nor the server response tells search engines to keep it out.' },
		);
	}

	if (want('launch', 'index', 'builder')) {
		const path = final.pathname || '/';
		if (!fetched(robotsRes) || robotsRes.status === 404) {
			add({ id: 'robots', group: 'Search engines', status: 'info', title: 'No robots.txt file', detail: 'Without one, crawlers assume the whole site may be crawled. That is fine for most small sites.' });
		} else if (!robots) {
			add({
				id: 'robots',
				group: 'Search engines',
				status: 'warn',
				title: 'robots.txt does not return a real robots file',
				detail: looksLikeHtml(robotsRes.body)
					? 'The address /robots.txt returns a web page, which usually means the app answers every unknown address with its own HTML.'
					: `The address /robots.txt answered HTTP ${robotsRes.status}.`,
				fix: 'Add a plain-text robots.txt to the site’s public folder. Two lines are enough: "User-agent: *" and "Allow: /".',
			});
		} else {
			const verdict = robotsVerdict(robots, 'Googlebot', path);
			add(
				verdict.allowed
					? { id: 'robots', group: 'Search engines', status: 'pass', title: 'robots.txt lets Google crawl this page', detail: verdict.rule ? `The rule that applies is "${verdict.rule}".` : 'No rule in it blocks this address.' }
					: {
							id: 'robots',
							group: 'Search engines',
							status: 'fail',
							title: 'robots.txt blocks Google from this page',
							detail: `The rule "${verdict.rule}" applies to Googlebot${verdict.decidedBy === 'wildcard' ? ' through the group for all crawlers' : ''}.`,
							fix: 'Remove that Disallow line, or narrow it to the folders you really want hidden.',
					  },
			);
		}
	}

	if (want('launch', 'index')) {
		if (!facts.canonical) {
			add({
				id: 'canonical',
				group: 'Search engines',
				status: 'warn',
				title: 'No canonical tag',
				detail: 'Without it, Google decides by itself which version of the address (www or not, with or without a trailing slash or tracking parameters) is the real one.',
				fix: 'Add <link rel="canonical"> pointing at the address you want in search results.',
			});
		} else {
			const target = resolve(facts.canonical, finalUrl) ?? facts.canonical;
			add(
				sameAddress(target, finalUrl)
					? { id: 'canonical', group: 'Search engines', status: 'pass', title: 'The canonical tag points at this page', detail: `It says ${target}.` }
					: {
							id: 'canonical',
							group: 'Search engines',
							status: 'fail',
							title: 'The canonical tag points somewhere else',
							detail: `This page tells Google the real version lives at ${target}, so Google may index that address and drop this one.`,
							fix: 'Make the canonical match this page’s own address unless it genuinely is a copy of the other one.',
					  },
			);
		}

		if (!fetched(sitemapRes) || sitemapRes.status !== 200) {
			add({
				id: 'sitemap',
				group: 'Search engines',
				status: 'warn',
				title: 'No sitemap found',
				detail: `${sitemapUrl} did not return a sitemap. Google can still find pages through links, only more slowly.`,
				fix: 'Publish a sitemap.xml and submit it in Google Search Console.',
			});
		} else if (!/<(urlset|sitemapindex)[\s>]/i.test(sitemapRes.body)) {
			add({
				id: 'sitemap',
				group: 'Search engines',
				status: 'warn',
				title: 'The sitemap address does not return a sitemap',
				detail: `${sitemapUrl} answered, but with ${looksLikeHtml(sitemapRes.body) ? 'a web page' : 'something that is not sitemap XML'}.`,
				fix: 'Generate a real sitemap.xml file. Many builders need to be asked for one explicitly.',
			});
		} else {
			const locs = (sitemapRes.body.match(/<loc>/gi) ?? []).length;
			add({
				id: 'sitemap',
				group: 'Search engines',
				status: 'pass',
				title: 'Sitemap found',
				detail: `${sitemapUrl} lists ${sitemapRes.truncated ? 'at least ' : ''}${locs} ${/<sitemapindex[\s>]/i.test(sitemapRes.body) ? `sitemap file${locs === 1 ? '' : 's'}` : `address${locs === 1 ? '' : 'es'}`}${robots?.sitemaps.length ? ', and robots.txt points to it' : ''}.`,
			});
		}
	}

	if (want('launch', 'index', 'builder')) {
		if (!facts.title) {
			add({ id: 'title', group: 'Search engines', status: 'fail', title: 'The page has no title', detail: 'The title is the blue link in Google and the text on the browser tab.', fix: 'Set a title that says what the site is and who it is for.' });
		} else if (facts.title.length > 65) {
			add({ id: 'title', group: 'Search engines', status: 'warn', title: `The title is ${facts.title.length} characters long`, detail: `“${facts.title}”. Google usually cuts titles off after about 60 characters.`, fix: 'Shorten it so the important words come first.' });
		} else {
			add({ id: 'title', group: 'Search engines', status: 'pass', title: 'The page has a title', detail: `“${facts.title}” (${facts.title.length} characters).` });
		}

		if (!facts.metaDescription) {
			add({ id: 'description', group: 'Search engines', status: 'warn', title: 'No meta description', detail: 'Google will pick its own snippet from the page, which is rarely the sentence you would choose.', fix: 'Add one or two sentences, about 150 characters, saying what a visitor gets.' });
		} else {
			add({
				id: 'description',
				group: 'Search engines',
				status: facts.metaDescription.length > 170 ? 'warn' : 'pass',
				title: facts.metaDescription.length > 170 ? `The meta description is ${facts.metaDescription.length} characters long` : 'The page has a meta description',
				detail: facts.metaDescription.length > 170 ? 'Google usually shows about 155 characters, so the end will be cut off.' : `${facts.metaDescription.length} characters.`,
			});
		}
	}

	if (want('launch', 'index', 'builder', 'ai')) {
		add(
			thin
				? {
						id: 'rendering',
						group: slice === 'ai' ? 'AI crawlers' : 'Search engines',
						status: 'warn',
						title: 'Without JavaScript, the page is almost empty',
						detail: `A plain request received ${facts.textLength} characters of readable text. The content is added by JavaScript in the browser. Google does run JavaScript, so it can usually still read the page, later and less reliably. Link-preview bots do not, and AI crawlers such as GPTBot and ClaudeBot have been observed not to either.`,
						fix: 'Ask your builder or developer for server-side rendering or pre-rendering of the public pages, then run this check again.',
				  }
				: {
						id: 'rendering',
						group: slice === 'ai' ? 'AI crawlers' : 'Search engines',
						status: 'pass',
						title: 'The content is in the page itself',
						detail: `A plain request received ${facts.textLength.toLocaleString('en-US')} characters of readable text, so a crawler that does not run JavaScript still has something to read.`,
				  },
		);
	}

	if (want('launch', 'index', 'builder') && fetched(notFoundRes)) {
		if (notFoundRes.status === 200) {
			add({
				id: 'soft404',
				group: 'Search engines',
				status: 'warn',
				title: 'A made-up address returns 200 instead of 404',
				detail: 'We asked for a page that cannot exist and the server said it was fine. Search engines then cannot tell real pages from broken links, and may index error pages.',
				fix: 'Configure the host to answer unknown addresses with a real 404 status. In single-page apps this usually needs a hosting rule, not just a "not found" screen.',
			});
		} else if (notFoundRes.status === 404 || notFoundRes.status === 410) {
			add({ id: 'soft404', group: 'Search engines', status: 'pass', title: 'Missing pages return 404', detail: 'A made-up address was correctly reported as not found.' });
		}
	}

	/* ── AI crawlers ─────────────────────────────────────────────────────── */
	if (want('ai')) {
		const path = final.pathname || '/';
		for (const agent of AI_AGENTS) {
			const verdict = robots ? robotsVerdict(robots, agent.token, path) : { allowed: true, decidedBy: 'none' as const, rule: null };
			if (verdict.allowed) {
				add({
					id: `ai-${agent.token}`,
					group: 'AI crawlers',
					status: 'pass',
					title: `Allowed: ${agent.label}`,
					detail: !robots ? 'There is no robots.txt, so nothing forbids it.' : verdict.decidedBy === 'named' ? `robots.txt names it and allows this page${verdict.rule ? ` (“${verdict.rule}”)` : ''}.` : 'robots.txt has no rule against it.',
				});
			} else {
				add({
					id: `ai-${agent.token}`,
					group: 'AI crawlers',
					status: agent.purpose === 'search' ? 'fail' : 'warn',
					title: `Blocked: ${agent.label}`,
					detail:
						`robots.txt says “${verdict.rule}” ${verdict.decidedBy === 'named' ? 'in a group naming this crawler' : 'for all crawlers, and nothing names this one separately'}. ` +
						(agent.purpose === 'search' ? 'Pages it cannot crawl cannot be cited in its answers.' : 'That keeps your content out of model training, which may be exactly what you want. It does not affect search answers.'),
					fix: agent.purpose === 'search' ? `Add a group "User-agent: ${agent.token}" with "Allow: /" above the blocking rule.` : undefined,
				});
			}
		}

		if (/\bnosnippet\b|max-snippet:\s*0\b/.test(`${robotsMeta} ${xRobots}`)) {
			add({
				id: 'nosnippet',
				group: 'AI crawlers',
				status: 'warn',
				title: 'The page forbids snippets',
				detail: 'A nosnippet or max-snippet:0 instruction is set. Google documents that this also keeps the content out of AI Overviews.',
				fix: 'Remove it unless you set it on purpose.',
			});
		}

		if (home.headers['cf-ray'] || /cloudflare/i.test(home.headers['server'] ?? '')) {
			add({
				id: 'cloudflare',
				group: 'AI crawlers',
				status: 'info',
				title: 'The site is behind Cloudflare',
				detail: 'Cloudflare can stop AI crawlers at the network edge whatever robots.txt says, and has offered that as a default for new sites since July 2025. This cannot be seen from outside.',
				fix: 'In the Cloudflare dashboard open Security, then Bots, and look at the AI crawler setting.',
			});
		}

		const hasLlms = fetched(llmsRes) && llmsRes.status === 200 && !looksLikeHtml(llmsRes.body) && llmsRes.body.trim().length > 0;
		add({
			id: 'llms',
			group: 'AI crawlers',
			status: 'info',
			title: hasLlms ? 'An llms.txt file is present' : 'No llms.txt file',
			detail: 'llms.txt is an optional summary file for AI tools. Its absence blocks nothing, and none of the checks above depend on it.',
		});
	}

	/* ── Link previews ───────────────────────────────────────────────────── */
	if (want('launch', 'builder')) {
		const missing = [!facts.ogTitle && 'og:title', !facts.ogDescription && 'og:description', !facts.ogImage && 'og:image'].filter(Boolean) as string[];
		if (missing.length === 3) {
			add({ id: 'og', group: 'Link previews', status: 'warn', title: 'No link preview tags', detail: 'When someone shares the link on WhatsApp, LinkedIn, Slack or iMessage it will show as a bare address with no image or summary.', fix: 'Add og:title, og:description and og:image tags to the page head.' });
		} else if (missing.length > 0) {
			add({ id: 'og', group: 'Link previews', status: 'warn', title: `Link preview is missing ${missing.join(' and ')}`, detail: 'Shared links will show an incomplete preview card.', fix: `Add the missing tag${missing.length > 1 ? 's' : ''} to the page head.` });
		} else {
			add({ id: 'og', group: 'Link previews', status: 'pass', title: 'Link preview tags are set', detail: `Shared links will show “${facts.ogTitle}”.` });
		}

		if (facts.ogImage) {
			const absolute = /^https?:\/\//i.test(facts.ogImage);
			const loads = fetched(ogRes) && ogRes.status === 200 && /^image\//i.test(ogRes.headers['content-type'] ?? '');
			if (!loads) {
				add({ id: 'og-image', group: 'Link previews', status: 'fail', title: 'The preview image does not load', detail: `${ogImageUrl ?? facts.ogImage} did not return an image${fetched(ogRes) ? ` (HTTP ${ogRes.status})` : ''}.`, fix: 'Upload the image again and point og:image at its full address.' });
			} else if (!absolute) {
				add({ id: 'og-image', group: 'Link previews', status: 'warn', title: 'The preview image uses a relative address', detail: `og:image is “${facts.ogImage}”. Several platforms only accept a full address starting with https://.`, fix: 'Use the complete address, including https:// and your domain.' });
			} else {
				add({ id: 'og-image', group: 'Link previews', status: 'pass', title: 'The preview image loads', detail: 'The og:image address returns an image.' });
			}
		}

		const iconOk = fetched(iconRes) && iconRes.status === 200 && !/^text\/html/i.test(iconRes.headers['content-type'] ?? '');
		add(
			iconOk
				? { id: 'favicon', group: 'Link previews', status: 'pass', title: 'The favicon loads', detail: facts.iconHref ? 'The icon named in the page returns a file.' : '/favicon.ico returns a file.' }
				: { id: 'favicon', group: 'Link previews', status: 'warn', title: 'No working favicon', detail: 'Browser tabs, bookmarks and Google’s mobile results will show a blank or default icon.', fix: 'Add a favicon (a square PNG or .ico) and link it in the page head.' },
		);
	}

	/* ── Page basics ─────────────────────────────────────────────────────── */
	if (want('launch')) {
		add(
			facts.viewport && /width\s*=\s*device-width/i.test(facts.viewport)
				? { id: 'viewport', group: 'Page basics', status: 'pass', title: 'Mobile viewport tag is set', detail: 'Phones are told to lay the page out at their own width. Whether the layout then actually fits needs a real browser.' }
				: { id: 'viewport', group: 'Page basics', status: 'fail', title: 'No mobile viewport tag', detail: 'Without it, phones render the desktop layout and shrink it until the text is unreadable.', fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> to the page head.' },
		);

		add(
			facts.lang
				? { id: 'lang', group: 'Page basics', status: 'pass', title: `Page language is declared (${facts.lang})`, detail: 'Screen readers and translators use it to pick the right voice and language.' }
				: { id: 'lang', group: 'Page basics', status: 'warn', title: 'Page language is not declared', detail: 'The <html> tag has no lang attribute, so screen readers have to guess the language.', fix: 'Add lang="en" (or your language) to the <html> tag.' },
		);

		if (!thin) {
			if (facts.h1Count === 0) {
				add({ id: 'h1', group: 'Page basics', status: 'warn', title: 'No main heading', detail: 'The page has no <h1>. It is the first thing both readers and search engines use to tell what the page is about.', fix: 'Make the main headline an <h1>.' });
			} else {
				add({ id: 'h1', group: 'Page basics', status: 'pass', title: facts.h1Count === 1 ? 'One main heading' : `${facts.h1Count} main headings`, detail: facts.h1Count === 1 ? 'The page has a single <h1>.' : 'More than one <h1> is allowed, though one clear headline is easier to follow.' });
			}

			if (facts.imgCount > 0) {
				add(
					facts.imgMissingAlt > 0
						? { id: 'alt', group: 'Page basics', status: 'warn', title: `${facts.imgMissingAlt} of ${facts.imgCount} images have no alt text`, detail: 'Screen-reader users hear nothing, or a file name, for those images.', fix: 'Describe each meaningful image in its alt attribute; give purely decorative ones alt="".' }
						: { id: 'alt', group: 'Page basics', status: 'pass', title: 'Every image has an alt attribute', detail: `${facts.imgCount} image${facts.imgCount === 1 ? '' : 's'} checked in the page source.` },
				);
			}

			add(
				facts.placeholders.length > 0
					? { id: 'placeholder', group: 'Page basics', status: 'fail', title: 'Placeholder content is still on the page', detail: `Found ${facts.placeholders.join(', ')}.`, fix: 'Replace it with real content before launch.' }
					: { id: 'placeholder', group: 'Page basics', status: 'pass', title: 'No placeholder text found', detail: 'No "Lorem ipsum", "Your Company" or example contact details in the page text.' },
			);
		}

		add(
			facts.insecureResources.length > 0
				? { id: 'mixed', group: 'Page basics', status: 'fail', title: 'The page loads files over insecure HTTP', detail: `For example ${facts.insecureResources[0]}. Browsers block or warn about these on an HTTPS page.`, fix: 'Change those addresses to https://.' }
				: { id: 'mixed', group: 'Page basics', status: 'pass', title: 'No insecure files referenced', detail: 'Scripts, styles, images and frames in the page source all use HTTPS or relative addresses.' },
		);

		add({
			id: 'analytics',
			group: 'Page basics',
			status: 'info',
			title: facts.analytics.length > 0 ? `Analytics found: ${facts.analytics.join(', ')}` : 'No analytics tag found in the page source',
			detail: facts.analytics.length > 0 ? 'The tag is present. Whether it records visits correctly is something only the analytics account can confirm.' : 'If you have not added analytics you will launch without knowing who visits. A tag added later by JavaScript would not be visible to this check.',
		});
	}

	/* ── Security ────────────────────────────────────────────────────────── */
	if (want('launch', 'builder')) {
		const bundles = bundleRes.filter(fetched);
		const hits: SecretHit[] = [
			...findSecrets(home.body, 'the page source'),
			...bundles.flatMap((b) => findSecrets(b.body, new URL(b.finalUrl).pathname)),
		];
		const where = `the page source${bundles.length > 0 ? ` and ${bundles.length} script file${bundles.length === 1 ? '' : 's'}` : ''}`;
		add(
			hits.length > 0
				? {
						id: 'secrets',
						group: 'Security',
						status: 'fail',
						title: 'A secret key is visible to every visitor',
						detail: `Found ${hits.map((h) => `${h.kind} in ${h.where}`).join('; ')}. Anyone can read it with "View source". The value is not shown here.`,
						fix: 'Revoke that key now and create a new one. Then move it to the server (an environment variable or edge function) so it never ships to the browser.',
				  }
				: { id: 'secrets', group: 'Security', status: 'pass', title: 'No secret keys found in public files', detail: `We read ${where} for the common secret formats (Stripe, OpenAI, Anthropic, AWS, GitHub, SendGrid, Supabase service role, private keys). Files we did not read are not covered.` },
		);

		if (want('builder')) {
			const usesSupabase = [home.body, ...bundles.map((b) => b.body)].some((t) => t.includes('.supabase.co'));
			if (usesSupabase) {
				add({
					id: 'supabase',
					group: 'Security',
					status: 'info',
					title: 'The app talks to Supabase from the browser',
					detail: 'That is normal, and the public "anon" key is meant to be visible. What protects your data is row-level security on each table. This check does not query your database, so it cannot tell you whether those rules are in place.',
					fix: 'In Supabase open Authentication, then Policies, and confirm every table shows RLS enabled with a policy.',
				});
			}
		}

		if (want('launch')) {
			const sent = [
				['strict-transport-security', 'HSTS'],
				['content-security-policy', 'Content-Security-Policy'],
				['x-content-type-options', 'X-Content-Type-Options'],
				['x-frame-options', 'X-Frame-Options'],
			].filter(([key]) => home.headers[key]);
			add({
				id: 'headers',
				group: 'Security',
				status: sent.length === 0 ? 'warn' : 'info',
				title: `${sent.length} of 4 common security headers are sent`,
				detail: sent.length > 0 ? `Sent: ${sent.map(([, label]) => label).join(', ')}.` : 'None of HSTS, Content-Security-Policy, X-Content-Type-Options or X-Frame-Options is present.',
				fix: sent.length === 0 ? 'Most hosts let you add these in a headers file or settings page. Start with HSTS and X-Content-Type-Options.' : undefined,
			});
		}
	}

	const order = SLICES[slice].groups;
	// Within a group, lead with the crawler verdicts: they are the answer to the
	// question the AI page asks, and the rendering note is the follow-up.
	const rank = (c: CheckItem) => order.indexOf(c.group) * 10 + (c.id === 'rendering' && slice === 'ai' ? 1 : 0);
	checks.sort((a, b) => rank(a) - rank(b));

	const counts: Record<CheckStatus, number> = { pass: 0, warn: 0, fail: 0, info: 0 };
	for (const c of checks) counts[c.status] += 1;

	return {
		kind: 'ok',
		result: {
			slice,
			url: inputUrl,
			finalUrl,
			host: final.hostname,
			builder,
			checks,
			counts,
			notTested: SLICES[slice].notTested,
			requests,
		},
	};
}

export type { PageFacts };
