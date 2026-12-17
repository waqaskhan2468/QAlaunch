import type { Metadata } from 'next'

import { CheckerPage } from '@/components/site-check/checker-page'
import { SITE_URL } from '@/lib/seo/structured-data'

/**
 * AI crawler access checker.
 *
 * Autocomplete (17 Dec 2026) returns "can chatgpt see my website", "ai crawler
 * checker" and "is my website ready for ai". The trigger is real: Cloudflare
 * began offering to block AI bots by default in July 2025, so sites are
 * invisible to assistants without their owners having chosen it.
 *
 * WHAT THIS PAGE REFUSES TO DO: fetch the site while pretending to be GPTBot.
 * Several competing tools do. It proves nothing, because firewalls recognise
 * real crawlers by network address, not by the name a request claims; a
 * spoofed request can be let through where the real bot is blocked, or the
 * reverse. Reporting that as "ChatGPT can see your site" would be inventing a
 * finding. This reads robots.txt, which is what the crawlers themselves obey,
 * and says where the limit of an outside check is.
 *
 * Crawler names are taken from each operator's own documentation (OpenAI,
 * Anthropic, Perplexity, Google), checked 17 Dec 2026.
 */

const LAST_REVIEWED = '2026-12-17'

export const metadata: Metadata = {
	alternates: { canonical: '/ai-crawler-checker' },
	title: 'Can ChatGPT See My Website? Free AI Crawler Checker',
	description:
		'Free check of whether ChatGPT, Perplexity, Claude and Google’s AI can crawl your site: robots.txt rules per crawler, noindex, and content that needs JavaScript.',
	openGraph: {
		title: 'Can ChatGPT see my website? AI crawler access checker',
		description: 'See which AI crawlers your site allows and which it blocks, and whether there is anything for them to read.',
		url: `${SITE_URL}/ai-crawler-checker`,
	},
}

export default function Page() {
	return (
		<CheckerPage
			path='/ai-crawler-checker'
			slice='ai'
			appName='AI Crawler Access Checker'
			appDescription='Checks whether a website allows AI crawlers such as OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot and Googlebot in robots.txt, and whether its content is readable without JavaScript.'
			eyebrow='Free tool · no signup'
			h1='Can ChatGPT see my website?'
			intro='Enter your address to see which AI crawlers your site allows and which it turns away. This reads your robots.txt the way each crawler does, for ChatGPT search, Perplexity, Google’s AI Overviews, Bing and the model-training crawlers, and checks whether there is any text for them to read once they arrive.'
			buttonLabel='Check AI access'
			sections={[
				{
					heading: 'Search crawlers and training crawlers are different things',
					paragraphs: [
						'This is the distinction most sites get wrong. Blocking a training crawler keeps your content out of future models. Blocking a search crawler keeps your site out of the answers people get today. They have different names, and you can allow one and refuse the other.',
					],
					bullets: [
						{ term: 'OAI-SearchBot', text: 'Decides whether your pages can appear in ChatGPT’s search answers. OpenAI documents this as the one to allow if you want to be found there.' },
						{ term: 'GPTBot', text: 'OpenAI’s training crawler. Disallowing it signals that your content should not be used to train its models. It does not remove you from ChatGPT search.' },
						{ term: 'PerplexityBot', text: 'Builds the index Perplexity answers from. Perplexity says it is not used to train foundation models.' },
						{ term: 'ClaudeBot', text: 'Anthropic’s training crawler, which can be blocked by name in robots.txt.' },
						{ term: 'Googlebot and Google-Extended', text: 'Googlebot feeds Google Search, and AI Overviews are built from that same index. Google-Extended is a separate switch that only controls use of your content for Gemini training; turning it off does not affect search.' },
						{ term: 'Bingbot', text: 'Feeds Bing, which Microsoft Copilot draws on.' },
					],
				},
				{
					heading: 'Three ways a site is invisible to AI without anyone deciding it',
					paragraphs: [
						'A rule meant for one thing blocks another. "User-agent: *" with "Disallow: /", left over from development, turns away every crawler that does not have its own group, and most AI crawlers do not.',
						'A firewall blocks them before robots.txt is ever read. Cloudflare has offered blocking of AI crawlers as a default for new sites since July 2025, and some security plugins do the same. Nothing in your own files changes, so you only find out by looking at the firewall’s settings.',
						'There is nothing to read. Apps that draw their content with JavaScript send an almost empty page to anything that does not run scripts. Googlebot does run them; AI crawlers such as GPTBot and ClaudeBot have been observed not to.',
					],
				},
				{
					heading: 'Where an outside check stops',
					paragraphs: [
						'This tool does not request your site while claiming to be GPTBot, although some checkers do. It would not prove anything. Firewalls and CDNs recognise genuine crawlers by the network address the request comes from, so a request that only borrows the name can be waved through where the real crawler is blocked, or blocked where the real one is welcome.',
						'What can be checked honestly is the rulebook the crawlers follow, which is your robots.txt, plus whether the page has readable content. For the firewall layer you need your own dashboard, and the result tells you when your site is behind one. Some fetches made on behalf of a person, such as ChatGPT-User and Perplexity-User, are user-initiated, and their operators say robots.txt rules may not apply to those.',
					],
				},
			]}
			faqs={[
				{
					q: 'How do I let ChatGPT crawl my website?',
					a: 'Make sure robots.txt does not disallow OAI-SearchBot, either by name or through a blanket rule for all crawlers. If you have "User-agent: *" with "Disallow: /", add a separate group "User-agent: OAI-SearchBot" with "Allow: /". Then check that no firewall or CDN setting is blocking AI bots. OpenAI says changes to robots.txt take about a day to be picked up.',
				},
				{
					q: 'If I block GPTBot, will my site disappear from ChatGPT?',
					a: 'No. GPTBot is the training crawler. Appearing in ChatGPT’s search answers is governed by OAI-SearchBot, and OpenAI documents the two as independent settings. You can block one and allow the other.',
				},
				{
					q: 'Do I need an llms.txt file?',
					a: 'It is optional. It is a summary file some AI tools can read, and having one does no harm, but its absence blocks nothing and none of the major crawlers has made it a requirement. Sort out robots.txt, your firewall and readable content first; those decide whether you can be crawled at all.',
				},
				{
					q: 'Does being crawlable mean ChatGPT will recommend my site?',
					a: 'No. Access is the precondition, not the result. Whether an assistant cites you depends on whether your page answers the question better than the others it found. This checker only confirms that nothing is shutting the door.',
				},
				{
					q: 'Everything passes here but AI tools still cannot read my site. Why?',
					a: 'The most likely cause is a block this check cannot see: a firewall or CDN rule that turns away AI crawlers by network address. If the result notes that your site is behind Cloudflare, look at the AI bot setting in its security section. The second cause is content rendered only by JavaScript, which the result reports separately.',
				},
			]}
			related={[
				{ href: '/google-index-checker', label: 'Why is my site not on Google?' },
				{ href: '/ai-app-checker', label: 'Checker for apps built with Lovable, Bolt, v0, Base44 or Replit' },
				{ href: '/website-launch-checker', label: 'Website launch checker' },
			]}
			lastReviewed={LAST_REVIEWED}
		/>
	)
}
