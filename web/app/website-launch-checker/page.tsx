import type { Metadata } from 'next'
import { formatPackagePrice } from '@/components/pricing/pricing-plans'

import { CheckerPage } from '@/components/site-check/checker-page'
import { SITE_URL } from '@/lib/seo/structured-data'

/**
 * Website launch checker.
 *
 * Why this page: people about to launch search for a checklist, and page one
 * for those searches is articles (Semrush, Shopify, Webflow) that hand over
 * forty items to tick by hand. Autocomplete on 17 Dec 2026 also returned
 * "website launch checker" and "website launch test": people want the list
 * run for them. Only one general URL scanner was found doing that.
 *
 * It is also the strongest buying moment this site can reach. The visitor has
 * a site, a date and a doubt, and the result ends at exactly the things a
 * fetch cannot confirm and a browser test can.
 */

const LAST_REVIEWED = '2026-12-17'

export const metadata: Metadata = {
	alternates: { canonical: '/website-launch-checker' },
	title: 'Website Launch Checker: Pre-Launch Test From Your URL',
	description:
		'Free pre-launch website check. Enter your address and get the launch checklist run for you: noindex left on, broken link previews, missing 404s, exposed keys.',
	openGraph: {
		title: 'Website Launch Checker — the pre-launch checklist, run for you',
		description: 'Enter your address. About twenty launch checks run in seconds, free, with a fix for each one that fails.',
		url: `${SITE_URL}/website-launch-checker`,
	},
}

export default function Page() {
	return (
		<CheckerPage
			path='/website-launch-checker'
			slice='launch'
			appName='Website Launch Checker'
			appDescription='Runs a pre-launch checklist against a website address: indexing settings, redirects, HTTPS, link previews, favicon, 404 handling, placeholder content and exposed keys.'
			eyebrow='Free tool · no signup'
			h1='Website launch checker'
			intro='Enter your address before you announce it. This runs the part of a launch checklist that a machine can verify, about twenty checks in a few seconds, and gives you the fix for each one that fails. It then tells you plainly which launch checks still need a real browser or a person.'
			buttonLabel='Check my site'
			sections={[
				{
					heading: 'What it checks',
					paragraphs: [
						'These are the mistakes that survive to launch day because nothing looks wrong when you open the site yourself. Each one is read from what your server sends back, so a result is a fact about your site, not a score.',
					],
					bullets: [
						{ term: 'A noindex left on', text: 'Builders and staging setups add a "do not index" instruction, and it is the most common reason a launched site never appears on Google. We read both the page tag and the server header.' },
						{ term: 'robots.txt blocking everything', text: 'A single "Disallow: /" from development keeps every search engine out. We read your robots.txt the way crawlers do and say which rule applies.' },
						{ term: 'HTTPS and redirects', text: 'Whether the plain http:// address sends visitors to the secure one, and how many hops it takes to reach the page.' },
						{ term: 'Missing pages that answer "200 OK"', text: 'We request an address that cannot exist. If your server says it is fine, search engines cannot tell real pages from broken links.' },
						{ term: 'Title, description and canonical', text: 'Present, a sensible length, and the canonical pointing at this page instead of a staging or builder address.' },
						{ term: 'Link previews', text: 'The tags WhatsApp, LinkedIn, Slack and iMessage read, and whether the preview image actually loads.' },
						{ term: 'Favicon, viewport and language', text: 'The small tags whose absence makes a site look unfinished on a phone or a browser tab.' },
						{ term: 'Placeholder content', text: '"Lorem ipsum", "Your Company" and example contact details still in the page text.' },
						{ term: 'Secret keys in public files', text: 'Live payment and API keys in the page source or the main script file. We report the kind of key, never its value.' },
					],
				},
				{
					heading: 'What a launch checklist cannot be automated for',
					paragraphs: [
						'Everything above is visible in the files your server sends. The failures that cost you customers on launch day are not. A contact form can look perfect and deliver nothing. A "Buy" button can sit under a cookie banner on a phone. A menu can open on your laptop and do nothing in Safari. None of that appears in page source, which is why every result from this tool ends with a list of what it did not test.',
						`Those checks need a browser that actually loads the page, clicks, types and watches what happens. That is what our paid report does, on desktop and at phone size, from ${formatPackagePrice('basic')}. For the last layer, whether the email arrives, a real payment completes, or one customer can see another’s data, you need a person, and we do that too.`,
					],
				},
				{
					heading: 'How to use it before a launch',
					paragraphs: [
						'Run it on the final address, not the preview link: several of these problems only exist on the published domain. Fix what fails, publish again, and re-run until the problems are gone. Then check the page on your own phone, send yourself a message through your own form, and place one real order if you sell anything. If you would like the full list to tick through, the website QA checklist linked below covers the manual half.',
					],
				},
			]}
			faqs={[
				{
					q: 'How do I test a website before launch?',
					a: 'In three layers. First check what machines see: indexing settings, redirects, link previews and missing-page handling, which is what this tool does from your address. Then check what a visitor sees by using the site in a real browser on a desktop and a phone, clicking every button and submitting every form. Finally confirm what only a person can: that the form email arrives, a real payment goes through, and the confirmation reaches the customer.',
				},
				{
					q: 'What is the most common launch mistake?',
					a: 'Leaving search engines blocked. A noindex tag or a "Disallow: /" in robots.txt is added during development so the unfinished site stays out of Google, and nobody removes it. The site launches, looks perfect, and never appears in search. It is the first thing this checker reads.',
				},
				{
					q: 'Does this replace a website launch checklist?',
					a: 'It replaces the half of one that can be verified from outside, and it is faster and less error-prone than ticking those items by hand. It does not replace the half that needs someone to use the site: forms, checkout, mobile layout, content proofreading and analytics goals.',
				},
				{
					q: 'Will it work on a site built with Lovable, Bolt, Webflow, WordPress or Shopify?',
					a: 'Yes. It reads standard web responses, so the platform does not matter. For sites made with AI builders there is a separate checker that also looks for template defaults and exposed keys.',
				},
				{
					q: 'Is it really free, and what do you do with my address?',
					a: 'It is free with no signup. We request your homepage and a few related files such as robots.txt and the sitemap, the same requests a search engine makes, and show you the result. We record that a check ran so we can count usage. Nothing is submitted to your site and nothing behind a login is touched.',
				},
			]}
			related={[
				{ href: '/website-qa-checklist', label: 'Website QA checklist: the manual half, with a download' },
				{ href: '/ai-app-checker', label: 'Checker for sites built with Lovable, Bolt, v0, Base44 or Replit' },
				{ href: '/google-index-checker', label: 'Can Google index this page?' },
				{ href: '/sample-report', label: 'See a sample of the paid real-browser report' },
			]}
			lastReviewed={LAST_REVIEWED}
		/>
	)
}
