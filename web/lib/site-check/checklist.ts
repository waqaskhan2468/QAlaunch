/**
 * The website QA and handover checklist.
 *
 * Written from how a site is actually signed off, not copied from the
 * forty-item launch lists that rank today. Three kinds of item, and the page
 * is honest about which is which:
 *
 *   auto    — the launch checker can verify it from the address (`autoFrom`
 *             names the check id in lib/site-check/run.ts)
 *   browser — needs a browser that loads the page and uses it; the paid
 *             report covers these
 *   person  — needs a human with an inbox, a phone or a payment card
 *
 * Ids are stable: they are the localStorage keys for a visitor's ticks, so
 * renaming one silently unticks it for everyone who has started a list.
 */

export type ChecklistKind = 'auto' | 'browser' | 'person';

export type ChecklistItem = {
	id: string;
	text: string;
	how: string;
	kind: ChecklistKind;
	autoFrom?: string;
};

export type ChecklistSection = { id: string; title: string; intro: string; items: ChecklistItem[] };

export const CHECKLIST: ChecklistSection[] = [
	{
		id: 'search',
		title: 'Search engines can find and index it',
		intro: 'The most common reason a finished site gets no visitors is a setting left over from development.',
		items: [
			{ id: 'noindex', kind: 'auto', autoFrom: 'noindex', text: 'No "noindex" instruction is left on', how: 'View source and search for "noindex", and check the response headers for X-Robots-Tag.' },
			{ id: 'robots', kind: 'auto', autoFrom: 'robots', text: 'robots.txt does not block the site', how: 'Open /robots.txt and make sure there is no "Disallow: /" under "User-agent: *".' },
			{ id: 'canonical', kind: 'auto', autoFrom: 'canonical', text: 'The canonical tag points at the live address', how: 'It must not name a staging domain, a builder address or a different page.' },
			{ id: 'sitemap', kind: 'auto', autoFrom: 'sitemap', text: 'A sitemap.xml is published', how: 'Open /sitemap.xml. It should list your pages as XML, not show a web page.' },
			{ id: 'title', kind: 'auto', autoFrom: 'title', text: 'The page has its own title, under about 60 characters', how: 'The title is the blue link in Google and the text on the browser tab.' },
			{ id: 'description', kind: 'auto', autoFrom: 'description', text: 'The page has a meta description', how: 'One or two sentences, around 150 characters, saying what a visitor gets.' },
			{ id: 'soft404', kind: 'auto', autoFrom: 'soft404', text: 'A page that does not exist returns a real 404', how: 'Visit a made-up address. The status code must be 404, not 200 with a "not found" message.' },
			{ id: 'rendering', kind: 'auto', autoFrom: 'rendering', text: 'The main content is in the HTML, not only added by JavaScript', how: 'View source (not Inspect) and look for your headline text.' },
			{ id: 'gsc', kind: 'person', text: 'The site is added to Google Search Console and the sitemap is submitted', how: 'Verify the domain, submit the sitemap, and request indexing for the homepage.' },
			{ id: 'old-urls', kind: 'person', text: 'Addresses from the old site redirect to the new pages', how: 'Only if this replaces an existing site. Test the five most visited old addresses.' },
		],
	},
	{
		id: 'loading',
		title: 'It loads securely',
		intro: 'What a browser decides before a visitor has seen anything.',
		items: [
			{ id: 'status', kind: 'auto', autoFrom: 'status', text: 'The page answers with HTTP 200', how: 'Open it in a private window, logged out.' },
			{ id: 'https', kind: 'auto', autoFrom: 'https', text: 'HTTPS is on and the http:// address redirects to it', how: 'Type the address with http:// and confirm you land on https://.' },
			{ id: 'redirects', kind: 'auto', autoFrom: 'redirects', text: 'There is no chain of redirects before the page loads', how: 'One redirect is fine. www to non-www to a trailing slash is two too many.' },
			{ id: 'mixed', kind: 'auto', autoFrom: 'mixed', text: 'Nothing on the page loads over insecure http://', how: 'Look for a broken padlock or "mixed content" warnings in the browser console.' },
			{ id: 'secrets', kind: 'auto', autoFrom: 'secrets', text: 'No secret API keys are in the page source or script files', how: 'Search the source and main script for sk_live_, sk-, service_role and "PRIVATE KEY".' },
			{ id: 'test-accounts', kind: 'person', text: 'Test accounts, demo data and default passwords are removed', how: 'Check the admin user list and any seeded content.' },
			{ id: 'backup', kind: 'person', text: 'There is a backup, and you know how to restore it', how: 'A backup nobody has restored from is a hope, not a backup.' },
		],
	},
	{
		id: 'sharing',
		title: 'It looks right when shared',
		intro: 'The first impression for anyone who receives the link instead of typing it.',
		items: [
			{ id: 'og', kind: 'auto', autoFrom: 'og', text: 'Link preview tags are set (title, description, image)', how: 'og:title, og:description and og:image in the page head.' },
			{ id: 'og-image', kind: 'auto', autoFrom: 'og-image', text: 'The preview image loads from a full https:// address', how: 'Open the og:image address directly in a browser.' },
			{ id: 'favicon', kind: 'auto', autoFrom: 'favicon', text: 'The favicon loads', how: 'Look at the browser tab. A blank or builder-default icon means it is missing.' },
			{ id: 'share-test', kind: 'person', text: 'A pasted link shows the right preview in WhatsApp or Slack', how: 'Send the link to yourself. Previews are cached, so do this after the final publish.' },
		],
	},
	{
		id: 'content',
		title: 'The content is finished',
		intro: 'Small leftovers that tell a visitor nobody checked.',
		items: [
			{ id: 'placeholder', kind: 'auto', autoFrom: 'placeholder', text: 'No placeholder text is left ("Lorem ipsum", "Your Company")', how: 'Search every page, including the footer and the 404 page.' },
			{ id: 'h1', kind: 'auto', autoFrom: 'h1', text: 'Each page has one clear main heading', how: 'One <h1> that says what the page is.' },
			{ id: 'alt', kind: 'auto', autoFrom: 'alt', text: 'Images have alt text', how: 'Describe meaningful images; give decorative ones an empty alt.' },
			{ id: 'lang', kind: 'auto', autoFrom: 'lang', text: 'The page language is declared', how: 'The <html> tag carries lang="en" or your language.' },
			{ id: 'proofread', kind: 'person', text: 'Prices, phone numbers, addresses and names are correct', how: 'Read them aloud against the source. These are the errors that cost money.' },
			{ id: 'legal', kind: 'person', text: 'Privacy policy, terms and cookie notice are present and linked', how: 'Check the footer links open real pages, not empty templates.' },
			{ id: 'year', kind: 'person', text: 'The copyright year and company details are current', how: 'Footer, about page and legal pages.' },
		],
	},
	{
		id: 'function',
		title: 'Everything a visitor can do actually works',
		intro: 'This is where launches fail. None of it is visible in page source; someone has to use the site.',
		items: [
			{ id: 'links', kind: 'browser', text: 'Every menu item, button and link goes somewhere real', how: 'Click all of them, on every page, including the footer and the logo.' },
			{ id: 'form-submit', kind: 'browser', text: 'Each form submits and shows a clear success message', how: 'Fill it in properly and send it. Watch for a spinner that never ends.' },
			{ id: 'form-errors', kind: 'browser', text: 'Forms show a useful error for empty or wrong input', how: 'Submit it empty, then with a broken email address.' },
			{ id: 'console', kind: 'browser', text: 'There are no JavaScript errors while the page runs', how: 'Open the browser console and reload. Red lines are errors.' },
			{ id: 'form-arrives', kind: 'person', text: 'The form message arrives in the right inbox', how: 'Send a real message and find it. Check spam. A success screen proves nothing.' },
			{ id: 'auth', kind: 'person', text: 'Sign-up, login and password reset work, and the emails arrive', how: 'Create a brand-new account with an address you have never used on the site.' },
			{ id: 'checkout', kind: 'person', text: 'A real order or payment completes, and the confirmation arrives', how: 'Use a real card for a small amount, then refund it. Test mode hides live-mode failures.' },
			{ id: 'access', kind: 'person', text: 'A logged-in user cannot see another user’s data', how: 'With two accounts, try opening one account’s page address while logged in as the other.' },
		],
	},
	{
		id: 'mobile',
		title: 'It works on a phone and in other browsers',
		intro: 'Most visitors arrive on a phone. Most sites are only ever checked on the laptop they were built on.',
		items: [
			{ id: 'viewport', kind: 'auto', autoFrom: 'viewport', text: 'The mobile viewport tag is set', how: 'Without it, phones show a shrunken desktop page.' },
			{ id: 'overflow', kind: 'browser', text: 'Nothing scrolls sideways at phone width', how: 'At 375 pixels wide, swipe left and right. The page should not move.' },
			{ id: 'mobile-menu', kind: 'browser', text: 'The mobile menu opens, closes and its links work', how: 'Tap it open, tap a link, go back, and close it.' },
			{ id: 'tap-targets', kind: 'browser', text: 'Buttons are big enough to tap and not hidden behind a banner', how: 'Look for a cookie bar or chat bubble covering the main button.' },
			{ id: 'real-phone', kind: 'person', text: 'It has been used on a real iPhone and a real Android phone', how: 'Emulators miss Safari’s toolbar behaviour and real touch input.' },
			{ id: 'browsers', kind: 'person', text: 'It has been opened in Safari, Chrome, Firefox and Edge', how: 'Safari is the one that most often behaves differently.' },
		],
	},
	{
		id: 'access',
		title: 'People with disabilities can use it',
		intro: 'The basics, which are also what accessibility complaints are most often about.',
		items: [
			{ id: 'contrast', kind: 'browser', text: 'Text has enough contrast against its background', how: 'Light grey text on white is the usual failure. Aim for a ratio of 4.5 to 1.' },
			{ id: 'labels', kind: 'browser', text: 'Every form field has a label', how: 'Placeholder text alone is not a label; it vanishes when someone types.' },
			{ id: 'keyboard', kind: 'person', text: 'The whole page can be used with the keyboard alone', how: 'Press Tab through the page. You should see where you are and reach everything.' },
		],
	},
	{
		id: 'handover',
		title: 'It is ready to hand over',
		intro: 'For freelancers and agencies delivering to a client, and for owners taking a site from whoever built it.',
		items: [
			{ id: 'analytics', kind: 'person', text: 'Analytics is installed and has recorded a test visit', how: 'Visit the site, then find that visit in the analytics dashboard.' },
			{ id: 'ownership', kind: 'person', text: 'The domain, hosting and builder account are in the owner’s name', how: 'Not the developer’s personal account. Check who receives the renewal emails.' },
			{ id: 'renewals', kind: 'person', text: 'Renewal dates for the domain, hosting and paid plugins are written down', how: 'An expired domain takes the site and the email down together.' },
			{ id: 'logins', kind: 'person', text: 'Every login has been handed over through a password manager', how: 'Admin, hosting, domain registrar, analytics, payment provider, email service.' },
			{ id: 'editing', kind: 'person', text: 'The owner has been shown how to change text and images', how: 'Have them make one edit themselves while you watch.' },
			{ id: 'signoff', kind: 'person', text: 'Known issues are listed, and both sides have agreed what is out of scope', how: 'Write it down. It is what prevents the argument three weeks later.' },
		],
	},
];

export const CHECKLIST_TOTAL = CHECKLIST.reduce((n, s) => n + s.items.length, 0);

const csvCell = (value: string) => `"${value.replace(/"/g, '""')}"`;

/** Rows for the spreadsheet download. `status` is supplied by the page. */
export function checklistCsv(statusFor: (item: ChecklistItem) => string, noteFor: (item: ChecklistItem) => string): string {
	const rows = [['Section', 'Check', 'How to check', 'Verified by', 'Status', 'Notes']];
	const by: Record<ChecklistKind, string> = { auto: 'Automatic check', browser: 'Real browser test', person: 'A person' };
	for (const section of CHECKLIST)
		for (const item of section.items)
			rows.push([section.title, item.text, item.how, by[item.kind], statusFor(item), noteFor(item)]);
	// The BOM makes Excel read the file as UTF-8 instead of mangling apostrophes.
	return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
