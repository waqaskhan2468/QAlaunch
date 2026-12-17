import * as cheerio from 'cheerio';

/**
 * Everything the checks need from one HTML document, read once.
 *
 * This is the page as a plain fetch receives it: the markup the server sent,
 * before any JavaScript runs. For a server-rendered site that is the whole
 * page. For a client-rendered app it can be an almost empty shell, which is
 * itself one of the findings.
 */
export type PageFacts = {
	title: string | null;
	metaDescription: string | null;
	/** Combined content of <meta name="robots"> and <meta name="googlebot">. */
	robotsMeta: string | null;
	canonical: string | null;
	viewport: string | null;
	lang: string | null;
	h1Count: number;
	ogTitle: string | null;
	ogDescription: string | null;
	ogImage: string | null;
	twitterCard: string | null;
	twitterSite: string | null;
	author: string | null;
	generator: string | null;
	iconHref: string | null;
	/** Characters of visible text in <body>, scripts and styles excluded. */
	textLength: number;
	/** An empty #root / #app / #__next mount point is present. */
	hasEmptyMount: boolean;
	scriptSrcs: string[];
	imgCount: number;
	imgMissingAlt: number;
	/** http:// resources referenced from the page. */
	insecureResources: string[];
	placeholders: string[];
	formCount: number;
	analytics: string[];
	/** Raw markup, for fingerprint and secret searches. */
	html: string;
};

const PLACEHOLDER_PATTERNS: Array<[RegExp, string]> = [
	[/lorem ipsum/i, '"Lorem ipsum" filler text'],
	[/\byour company( name)?\b/i, '"Your Company" placeholder'],
	[/\b(john|jane)@example\.com\b/i, 'an example.com email address'],
	[/\b(123[- .]456[- .]7890|\(555\) ?555[- ]5555)\b/, 'a placeholder phone number'],
	[/\binsert (your )?(text|title|headline) here\b/i, '"insert text here" filler'],
];

const ANALYTICS_PATTERNS: Array<[RegExp, string]> = [
	[/googletagmanager\.com\/gtag\/js|gtag\(/i, 'Google Analytics'],
	[/googletagmanager\.com\/gtm\.js/i, 'Google Tag Manager'],
	[/plausible\.io\/js/i, 'Plausible'],
	[/static\.cloudflareinsights\.com/i, 'Cloudflare Web Analytics'],
	[/connect\.facebook\.net\/[^"']{1,40}\/fbevents\.js/i, 'Meta Pixel'],
	[/cdn\.usefathom\.com/i, 'Fathom'],
	[/posthog/i, 'PostHog'],
	[/clarity\.ms\/tag/i, 'Microsoft Clarity'],
	[/_vercel\/insights/i, 'Vercel Analytics'],
];

function clean(value: string | undefined | null): string | null {
	const trimmed = value?.replace(/\s+/g, ' ').trim();
	return trimmed ? trimmed : null;
}

export function parsePage(html: string): PageFacts {
	const $ = cheerio.load(html);
	const meta = (selector: string) => clean($(selector).first().attr('content'));

	const robotsMeta = [meta('meta[name="robots" i]'), meta('meta[name="googlebot" i]')]
		.filter(Boolean)
		.join(', ');

	const iconHref =
		clean($('link[rel~="icon" i]').first().attr('href')) ??
		clean($('link[rel="shortcut icon" i]').first().attr('href'));

	const scriptSrcs = $('script[src]')
		.map((_, el) => $(el).attr('src') ?? '')
		.get()
		.filter(Boolean);

	const insecure = new Set<string>();
	$('script[src], img[src], iframe[src], link[rel="stylesheet"][href]').each((_, el) => {
		const ref = $(el).attr('src') ?? $(el).attr('href') ?? '';
		if (/^http:\/\//i.test(ref)) insecure.add(ref);
	});

	const imgs = $('img');
	const imgMissingAlt = imgs.filter((_, el) => $(el).attr('alt') === undefined).length;

	const mounts = $('#root, #app, #__next, #__nuxt');
	const hasEmptyMount =
		mounts.length > 0 && mounts.filter((_, el) => $(el).text().trim().length > 0).length === 0;

	// Text a reader would see. Remove what is never displayed first.
	const body = $('body').clone();
	body.find('script, style, noscript, template, svg').remove();
	const text = body.text().replace(/\s+/g, ' ').trim();

	return {
		title: clean($('head > title').first().text()) ?? clean($('title').first().text()),
		metaDescription: meta('meta[name="description" i]'),
		robotsMeta: robotsMeta || null,
		canonical: clean($('link[rel="canonical" i]').first().attr('href')),
		viewport: meta('meta[name="viewport" i]'),
		lang: clean($('html').attr('lang')),
		h1Count: $('h1').length,
		ogTitle: meta('meta[property="og:title" i]'),
		ogDescription: meta('meta[property="og:description" i]'),
		ogImage: meta('meta[property="og:image" i]'),
		twitterCard: meta('meta[name="twitter:card" i]'),
		twitterSite: meta('meta[name="twitter:site" i]'),
		author: meta('meta[name="author" i]'),
		generator: meta('meta[name="generator" i]'),
		iconHref,
		textLength: text.length,
		hasEmptyMount,
		scriptSrcs,
		imgCount: imgs.length,
		imgMissingAlt,
		insecureResources: [...insecure].slice(0, 5),
		placeholders: PLACEHOLDER_PATTERNS.filter(([re]) => re.test(text)).map(([, label]) => label),
		formCount: $('form').length,
		analytics: ANALYTICS_PATTERNS.filter(([re]) => re.test(html)).map(([, label]) => label),
		html,
	};
}

export type Builder = { name: string; signal: string };

/**
 * Which builder a site looks like it came from. Conservative on purpose: only
 * fingerprints a builder publishes itself (its hosting domain, its default
 * tags, its own script). No match means "no fingerprint", never "not built
 * with AI" — a custom domain and edited tags leave nothing to read.
 */
export function detectBuilder(host: string, facts: PageFacts): Builder | null {
	const h = host.toLowerCase();
	const html = facts.html;
	const generator = facts.generator?.toLowerCase() ?? '';

	if (h.endsWith('.lovable.app')) return { name: 'Lovable', signal: 'hosted on lovable.app' };
	if (/cdn\.gpteng\.co/i.test(html)) return { name: 'Lovable', signal: 'loads the Lovable script' };
	if (/lovable\.dev\/opengraph-image/i.test(html) || facts.author?.toLowerCase() === 'lovable')
		return { name: 'Lovable', signal: 'still has Lovable’s default tags' };

	if (h.endsWith('.bolt.host')) return { name: 'Bolt', signal: 'hosted on bolt.host' };
	if (h.endsWith('.base44.app')) return { name: 'Base44', signal: 'hosted on base44.app' };
	if (h.endsWith('.replit.app') || h.endsWith('.repl.co'))
		return { name: 'Replit', signal: 'hosted on a Replit address' };
	if (generator.startsWith('v0.') || h.endsWith('.v0.app'))
		return { name: 'v0', signal: 'has v0’s generator tag' };

	if (generator.includes('wordpress') || /\/wp-content\//i.test(html))
		return { name: 'WordPress', signal: 'loads files from /wp-content/' };
	if (/cdn\.shopify\.com/i.test(html)) return { name: 'Shopify', signal: 'loads Shopify’s CDN' };
	if (generator.includes('webflow')) return { name: 'Webflow', signal: 'has Webflow’s generator tag' };
	if (generator.includes('framer')) return { name: 'Framer', signal: 'has Framer’s generator tag' };
	if (generator.includes('wix')) return { name: 'Wix', signal: 'has Wix’s generator tag' };
	if (generator.includes('squarespace') || /static1\.squarespace\.com/i.test(html))
		return { name: 'Squarespace', signal: 'loads Squarespace assets' };
	return null;
}

/** Default tags a builder ships with and people forget to change. */
export function builderDefaults(facts: PageFacts): string[] {
	const found: string[] = [];
	const title = facts.title?.toLowerCase() ?? '';
	const description = facts.metaDescription?.toLowerCase() ?? '';

	if (['vite + react', 'vite + react + ts', 'vite app', 'react app', 'create next app', 'v0 app'].includes(title))
		found.push(`the page title is still the template default (“${facts.title}”)`);
	if (['lovable generated project', 'created with v0', 'generated by create next app', 'web site created using create-react-app'].includes(description))
		found.push(`the description is still the template default (“${facts.metaDescription}”)`);
	if (facts.ogImage && /lovable\.dev\//i.test(facts.ogImage))
		found.push('the link preview image is Lovable’s default, not yours');
	if (facts.author?.toLowerCase() === 'lovable') found.push('the author tag still says “Lovable”');
	if (facts.twitterSite && /^@?lovable/i.test(facts.twitterSite))
		found.push('the X/Twitter tag still points at Lovable’s account');
	return found;
}

export type SecretHit = { kind: string; where: string };

const SECRET_PATTERNS: Array<[RegExp, string]> = [
	[/\bsk_live_[0-9a-zA-Z]{20,}/, 'a live Stripe secret key'],
	[/\brk_live_[0-9a-zA-Z]{20,}/, 'a live Stripe restricted key'],
	[/\bsk-ant-[0-9A-Za-z_-]{20,}/, 'an Anthropic API key'],
	[/\bsk-proj-[0-9A-Za-z_-]{30,}/, 'an OpenAI API key'],
	[/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key ID'],
	[/\bghp_[0-9A-Za-z]{36}\b/, 'a GitHub personal access token'],
	[/\bSG\.[\w-]{22}\.[\w-]{43}\b/, 'a SendGrid API key'],
	[/-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/, 'a private key'],
];

function decodesToServiceRole(jwt: string): boolean {
	try {
		const payload = jwt.split('.')[1];
		const json = Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
		return /"role"\s*:\s*"service_role"/.test(json);
	} catch {
		return false;
	}
}

/**
 * Secret-shaped strings in text every visitor's browser downloads.
 *
 * Returns the KIND and where it was seen, never the value: the result page is
 * public to whoever typed the address, and repeating a key there would turn a
 * warning into a leak.
 *
 * A Supabase anon key is deliberately not reported. It is public by design;
 * what protects the data behind it is row-level security, which cannot be
 * judged without querying the database, and this tool does not do that.
 */
export function findSecrets(text: string, where: string): SecretHit[] {
	const hits: SecretHit[] = [];
	for (const [re, kind] of SECRET_PATTERNS) if (re.test(text)) hits.push({ kind, where });

	// Bounded lengths on purpose: this runs over script files we do not control,
	// and open-ended runs let a crafted file make the search quadratic.
	const jwts = text.match(/\beyJ[A-Za-z0-9_-]{10,200}\.eyJ[A-Za-z0-9_-]{20,1200}\.[A-Za-z0-9_-]{10,600}/g) ?? [];
	if (jwts.slice(0, 20).some(decodesToServiceRole))
		hits.push({ kind: 'a Supabase service_role key (full database access)', where });
	return hits;
}
