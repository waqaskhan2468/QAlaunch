import type { Metadata } from 'next'
import { formatPackagePrice } from '@/components/pricing/pricing-plans'

import { CheckerPage } from '@/components/site-check/checker-page'
import { SITE_URL } from '@/lib/seo/structured-data'

/**
 * Checker for sites made with AI builders.
 *
 * Search Console already shows this audience arriving: "lovable app testing"
 * and "lovable site audit" get impressions here, and the Base44 pre-launch
 * post had 3,304 impressions in a quarter. Autocomplete (17 Dec 2026) returns
 * "vibe coded website checker", "lovable security scan", "lovable seo
 * problem". The competing tools are small and new.
 *
 * Two lines this page will not cross:
 *  - It reads public files only. It never queries anyone's database to test
 *    access rules; that is probing someone else's system from an anonymous
 *    box, and the page says so instead of implying a security audit.
 *  - "Empty page" is worded as what a non-rendering request receives. Lovable's
 *    own documentation warns that outside scanners report pages as empty when
 *    Google, which runs JavaScript, sees the content.
 */

const LAST_REVIEWED = '2026-12-17'

export const metadata: Metadata = {
	alternates: { canonical: '/ai-app-checker' },
	title: 'AI-Built App Checker: Lovable, Bolt, v0, Base44',
	description:
		'Free check for apps built with AI. Finds template defaults left behind, pages that are empty without JavaScript, exposed secret keys and missing 404s.',
	openGraph: {
		title: 'Check an app built with Lovable, Bolt, v0, Base44 or Replit',
		description: 'What your AI builder left unfinished, read from your published address in seconds. Free, no signup.',
		url: `${SITE_URL}/ai-app-checker`,
	},
}

export default function Page() {
	return (
		<CheckerPage
			path='/ai-app-checker'
			slice='builder'
			appName='AI-Built App Checker'
			appDescription='Checks a published app built with Lovable, Bolt, v0, Base44 or Replit for template defaults, content that only exists after JavaScript runs, exposed secret keys, link preview tags and missing-page handling.'
			eyebrow='Free tool · Lovable · Bolt · v0 · Base44 · Replit'
			h1='Check an app you built with AI'
			intro='Paste the published address of an app made with Lovable, Bolt, v0, Base44, Replit or a similar builder. This reads what the app sends to the outside world and reports what the builder left unfinished: default titles and images, a page that is empty until JavaScript runs, secret keys shipped to the browser, and missing-page handling.'
			buttonLabel='Check my app'
			note='Free, no signup. Use the published address, not the editor or preview link. We read public files only and never query your database.'
			sections={[
				{
					heading: 'What AI builders tend to leave unfinished',
					paragraphs: [
						'These tools are very good at producing a working screen and much less reliable about the parts nobody looks at during a build. The same handful of gaps turns up again and again, and all of them are visible from outside.',
					],
					bullets: [
						{ term: 'Template defaults', text: 'A page title of "Vite + React", a description reading "Lovable Generated Project", or the builder’s own image as your link preview. They show in Google results and every time someone shares your link.' },
						{ term: 'An empty page without JavaScript', text: 'Many generated apps send a nearly blank HTML file and draw the content in the browser. Google runs JavaScript and can usually still read it. Link-preview bots do not, and AI crawlers such as GPTBot have been observed not to. We report how much readable text a plain request receives.' },
						{ term: 'Every address answers "200 OK"', text: 'Single-page apps often return the app shell for any path, including ones that do not exist, so search engines cannot tell a real page from a broken link.' },
						{ term: 'Secret keys in the browser bundle', text: 'A live Stripe secret key, an OpenAI or Anthropic key, or a Supabase service-role key pasted into frontend code is readable by every visitor. We read the page source and the main script files for those formats and report the kind of key, never the value.' },
						{ term: 'Still on the builder’s address', text: 'An app living on a shared platform subdomain works, but it is not the address you want customers and search engines to learn.' },
					],
				},
				{
					heading: 'What this does not check, and why',
					paragraphs: [
						'It does not test your database rules. If your app uses Supabase, the public "anon" key is supposed to be visible; what protects your data is row-level security on each table. The only way to test that from outside is to query your database, and we do not do that to an address typed into a public form. The result tells you where to look in your own dashboard instead.',
						`It does not open your app in a browser either. So it cannot tell you whether the published version behaves like the preview did, whether the sign-up email arrives, or whether a button responds on a phone. Those are the problems builders’ own help pages are full of, and they need a real browser session, which is what our paid report runs from ${formatPackagePrice('basic')}.`,
					],
				},
				{
					heading: 'After you fix something',
					paragraphs: [
						'Publish again and re-run the check on the published address. A change that works in the editor preview has not reached your visitors until it is published, and it is common for a new prompt to fix one thing and quietly undo another. Re-checking takes a few seconds and costs nothing.',
					],
				},
			]}
			faqs={[
				{
					q: 'Is an app built with Lovable or Bolt safe to launch?',
					a: 'It can be, and the tool that built it is not what decides that. The questions are whether any secret key was put in frontend code, whether your database tables have access rules, and whether login actually protects the pages behind it. This checker answers the first from outside. The other two need you, or someone you authorise, to test with real accounts.',
				},
				{
					q: 'Why does this say my page is almost empty when I can see it fine?',
					a: 'Because your browser runs the JavaScript that draws the page, and a plain request does not. The check reports what arrives before any script runs. Google does run scripts, so this does not mean Google sees nothing. It does mean link previews and crawlers that skip JavaScript have little to read, and server-side rendering or pre-rendering fixes that.',
				},
				{
					q: 'Do you check Supabase row-level security?',
					a: 'No. Checking it means sending queries to your database to see what comes back, and we will not do that from an anonymous form for a site we cannot confirm you own. We tell you if a service-role key is exposed, which is the one Supabase finding visible in public files, and point you to the policies screen for the rest.',
				},
				{
					q: 'Does it work on a custom domain?',
					a: 'Yes, and that is the address you should check. The builder fingerprint may not be detected on a custom domain with edited tags, which is fine: every check still runs.',
				},
				{
					q: 'You found a key. What do I do?',
					a: 'Treat it as compromised. Revoke it in the provider’s dashboard and create a new one straight away, because removing it from your code does not un-publish copies already downloaded. Then keep the new key on the server, in an environment variable or an edge function, so it never reaches the browser.',
				},
			]}
			related={[
				{ href: '/for-lovable', label: 'Testing and audit for Lovable apps' },
				{ href: '/for-bolt', label: 'Testing and audit for Bolt apps' },
				{ href: '/for-base44', label: 'Testing and audit for Base44 apps' },
				{ href: '/website-launch-checker', label: 'Website launch checker' },
				{ href: '/ai-crawler-checker', label: 'Can ChatGPT and other AI crawlers read your site?' },
			]}
			lastReviewed={LAST_REVIEWED}
		/>
	)
}
