import type { Metadata } from 'next'

import { CheckerPage } from '@/components/site-check/checker-page'
import { SITE_URL } from '@/lib/seo/structured-data'

/**
 * Indexability checker.
 *
 * The "site not on Google" fix guides already sit at positions 7 to 8 and get
 * read, but they are prose: the reader still has to work out which of the
 * causes applies to them. Autocomplete (17 Dec 2026) shows the question people
 * type: "why is my website not showing up on google", "is my website indexed
 * by google", "noindex checker". This reads the causes off their own page.
 *
 * It cannot say whether Google HAS indexed a page. Only Google knows that,
 * and the page says so and sends people to Search Console for it, instead of
 * calling itself an "index checker" and guessing.
 */

const LAST_REVIEWED = '2026-12-17'

export const metadata: Metadata = {
	alternates: { canonical: '/google-index-checker' },
	title: 'Why Is My Site Not on Google? Free Indexability Check',
	description:
		'Free check of what stops Google indexing a page: noindex tags, robots.txt rules, a canonical pointing elsewhere, redirects, and content that needs JavaScript.',
	openGraph: {
		title: 'Why is my site not on Google? Check what is blocking it',
		description: 'Enter a page address and see every technical reason Google might skip it, with the fix for each.',
		url: `${SITE_URL}/google-index-checker`,
	},
}

export default function Page() {
	return (
		<CheckerPage
			path='/google-index-checker'
			slice='index'
			appName='Google Indexability Checker'
			appDescription='Checks a page for the technical reasons Google would not index it: noindex in a meta tag or header, robots.txt rules, canonical target, redirects, status code, sitemap and JavaScript-only content.'
			eyebrow='Free tool · no signup'
			h1='Why is my site not on Google?'
			intro='Enter the address of the page that is missing from Google. This reads the instructions your site gives search engines and tells you which one, if any, is keeping the page out: a noindex tag, a robots.txt rule, a canonical pointing somewhere else, a redirect, or content that only exists after JavaScript runs.'
			buttonLabel='Check this page'
			sections={[
				{
					heading: 'The technical reasons a page stays out of Google',
					paragraphs: [
						'Google has to be able to reach a page, be allowed to index it, and find something on it. Each item below breaks one of those, and each is visible in what your server sends.',
					],
					bullets: [
						{ term: 'A noindex instruction', text: 'Either a robots meta tag in the page or an X-Robots-Tag header from the server. It is a direct request to stay out of search, usually left on from development.' },
						{ term: 'A robots.txt rule', text: 'A Disallow line that covers the page stops Google crawling it. The page can still appear as a bare address with no description, which is why this is not the way to hide a page.' },
						{ term: 'A canonical pointing elsewhere', text: 'The canonical tag names the address Google should treat as the real one. If it points at a staging domain, a builder address or the homepage, Google indexes that and drops this page.' },
						{ term: 'A redirect or a non-200 answer', text: 'Google indexes the address a redirect ends at, not the one you typed. An error status keeps the page out entirely.' },
						{ term: 'Every address answering "200 OK"', text: 'If a made-up address returns the same success code as a real page, Google sees a site full of empty duplicates and trusts it less.' },
						{ term: 'Content that needs JavaScript', text: 'Google does run JavaScript, but in a second, slower pass. A page that is blank until scripts run gets indexed later and less reliably than one with its text in the HTML.' },
						{ term: 'No sitemap', text: 'Not a blocker on its own. On a new site with few links pointing at it, a sitemap is how Google learns the pages exist at all.' },
					],
				},
				{
					heading: 'What this cannot tell you',
					paragraphs: [
						'It cannot tell you whether Google has indexed the page. Only Google knows that. To find out, search Google for site: followed by your address, or open Google Search Console and use URL Inspection, which shows the date Google last crawled the page and what it decided.',
						'It also cannot see quality decisions. If nothing here is blocking the page and it is still missing after a few weeks, the usual causes are that the site is new, nothing links to it, or Google judged the page too thin or too similar to another one. Those are not technical faults, and no checker can read them from outside.',
					],
				},
				{
					heading: 'If everything passes',
					paragraphs: [
						'Add the site to Google Search Console, submit the sitemap, and request indexing for the page with URL Inspection. Google’s own guidance is that crawling a new page can take anywhere from a few days to a few weeks. Getting one link from a site Google already knows, even your own social profile or a directory listing, speeds that up more than anything on the page does.',
					],
				},
			]}
			faqs={[
				{
					q: 'How do I check if my website is indexed by Google?',
					a: 'Search Google for site:yourdomain.com. If results appear, those pages are indexed. For a single page, Google Search Console’s URL Inspection tool gives the definitive answer, including the last crawl date and any reason the page was excluded. This checker shows something different: whether anything on the page is telling Google to stay away.',
				},
				{
					q: 'How long does Google take to index a new site?',
					a: 'Google says it can take from a few days to a few weeks, and it does not promise to index every page. A site with a submitted sitemap and at least one inbound link is found faster than one with neither.',
				},
				{
					q: 'What is the difference between noindex and robots.txt?',
					a: 'robots.txt controls crawling: whether Google may fetch the page. noindex controls indexing: whether Google may list it. They do not combine the way people expect. If robots.txt blocks a page, Google never fetches it, so it never sees a noindex tag on it, and the address can still show up in results. To keep a page out of Google, allow crawling and use noindex.',
				},
				{
					q: 'My site was built with an AI builder and is not on Google. Why?',
					a: 'Three causes are common. The app may send a nearly empty HTML file and draw everything with JavaScript. It may still be on the builder’s shared address with a canonical pointing there. Or it may answer every address, real or not, with the same page. This check reads all three.',
				},
				{
					q: 'Does a sitemap guarantee my pages get indexed?',
					a: 'No. A sitemap tells Google the pages exist; Google still decides whether each one is worth indexing. It matters most for new sites and for pages that few other pages link to.',
				},
			]}
			related={[
				{ href: '/fix/lovable/site-not-showing-on-google', label: 'Fix guide: Lovable site not showing on Google' },
				{ href: '/fix/bolt/site-not-on-google', label: 'Fix guide: Bolt site not on Google' },
				{ href: '/fix/base44/site-not-on-google', label: 'Fix guide: Base44 app not on Google' },
				{ href: '/ai-crawler-checker', label: 'Can ChatGPT and other AI crawlers read your site?' },
				{ href: '/website-launch-checker', label: 'Website launch checker' },
			]}
			lastReviewed={LAST_REVIEWED}
		/>
	)
}
