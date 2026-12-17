import type { Metadata } from 'next'
import Link from 'next/link'

import { QaChecklist } from '@/components/site-check/qa-checklist'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'
import { faqPageSchema, jsonLd, SITE_URL } from '@/lib/seo/structured-data'
import { CHECKLIST, CHECKLIST_TOTAL } from '@/lib/site-check/checklist'

/**
 * Website QA and handover checklist.
 *
 * "Website QA checklist" and "website launch checklist" are won today by
 * articles and by PDFs behind email forms. This one fills in its own
 * automatic items from an address, keeps ticks in the browser, and downloads
 * without asking for anything, which is a reason to link to it and a reason
 * to come back to it during a week of fixes.
 *
 * The whole list is rendered on the server so it is readable, quotable and
 * printable without JavaScript; the client component adds the ticking.
 */

const LAST_REVIEWED = '2026-12-17'

export const metadata: Metadata = {
	alternates: { canonical: '/website-qa-checklist' },
	title: 'Website QA Checklist: Interactive, With Free Download',
	description:
		'A website QA and handover checklist that fills in its automatic checks from your URL. Tick the rest, then download it as a spreadsheet or PDF. No email needed.',
	openGraph: {
		title: 'Website QA checklist that checks itself',
		description: 'Enter your address and the automatic items are ticked for you. Download as a spreadsheet or PDF, no signup.',
		url: `${SITE_URL}/website-qa-checklist`,
	},
}

const faqs = [
	{
		q: 'What should a website QA checklist include?',
		a: 'Eight areas: whether search engines can index the site, whether it loads securely, how it looks when shared, whether the content is finished, whether everything a visitor can do actually works, how it behaves on phones and other browsers, basic accessibility, and handover. The functional section matters most and is the one most lists treat lightly, because it cannot be checked by reading the page.',
	},
	{
		q: 'How is this different from other launch checklists?',
		a: 'It does part of the work. Enter an address and the items a machine can verify are ticked or flagged from your own site, with the fix. It also says honestly which remaining items need a real browser and which need a person with an inbox or a payment card, instead of presenting forty identical tick boxes.',
	},
	{
		q: 'Can I download it?',
		a: 'Yes, without giving an email address. The spreadsheet button saves a .csv file that opens in Excel, Google Sheets and Numbers, including your ticks and anything flagged on your site. The print button gives you a clean copy you can save as a PDF.',
	},
	{
		q: 'Are my ticks saved?',
		a: 'They are saved in your own browser, so the list is still filled in when you come back on the same device. Nothing about your progress is sent to us. Clearing your browser data, or using a different device, starts a fresh list.',
	},
	{
		q: 'I am handing a site over to a client. Which part is for me?',
		a: 'All of it, and the last section in particular: account ownership, renewal dates, logins, a walkthrough of editing, and a written list of known issues and what is out of scope. Download the spreadsheet with your results and send it with the handover; it is a record of what was checked and when.',
	},
]

export default function Page() {
	const listSchema = {
		'@context': 'https://schema.org',
		'@type': 'ItemList',
		name: 'Website QA checklist',
		numberOfItems: CHECKLIST.length,
		itemListElement: CHECKLIST.map((section, i) => ({ '@type': 'ListItem', position: i + 1, name: section.title })),
	}

	return (
		<>
			<script type='application/ld+json' dangerouslySetInnerHTML={{ __html: jsonLd(faqPageSchema(faqs)) }} />
			<script type='application/ld+json' dangerouslySetInnerHTML={{ __html: jsonLd(listSchema) }} />

			<div className='print:hidden'>
				<SiteNav />
			</div>

			<main className='mx-auto max-w-3xl px-5 pb-24 pt-24 md:px-8 md:pt-28 print:pt-0'>
				<p className='font-mono text-[11px] font-bold uppercase tracking-[2.5px] text-brand print:hidden'>
					Free checklist · no email needed
				</p>
				<h1 className='mt-3 font-heading text-[32px] font-black leading-[1.15] tracking-tight text-ink md:text-[42px]'>
					Website QA checklist
				</h1>
				<p className='mt-4 text-[17px] leading-relaxed text-body'>
					{CHECKLIST_TOTAL} checks to run before a website goes live or is handed to a client, written by a QA
					engineer. Enter your address and the ones a machine can verify are filled in from your own site.
					Tick the rest as you go, then download it as a spreadsheet or a PDF.
				</p>

				<div className='mt-7'>
					<QaChecklist />
				</div>

				<section className='mt-14 print:hidden'>
					<h2 className='font-heading text-[26px] font-black tracking-tight text-ink'>How to use this checklist</h2>
					<p className='mt-3 text-[16px] leading-relaxed text-body'>
						Work on the final, published address. Several of these problems only exist on the live domain, and
						a preview link will pass checks the real site fails.
					</p>
					<p className='mt-3 text-[16px] leading-relaxed text-body'>
						Each item carries one of three labels. <strong className='text-ink'>Automatic</strong> items can be
						read from what your server sends, and the box at the top fills them in.{' '}
						<strong className='text-ink'>Needs a real browser</strong> items only show up when the page is
						loaded and used; you can do them by hand, or our{' '}
						<Link href='/sample-report' className='font-semibold text-brand hover:underline'>paid report</Link>{' '}
						does them for you. <strong className='text-ink'>Needs a person</strong> items depend on something
						no tool has: your inbox, your phone, a payment card, or a conversation with the owner.
					</p>
					<p className='mt-3 text-[16px] leading-relaxed text-body'>
						If you only have an hour, do the section on things a visitor can do. A missing meta description
						costs you a little traffic. A contact form that delivers nothing costs you every enquiry, and it
						looks exactly the same as one that works. If you would rather have the whole list worked through
						by a tester,{' '}
						<Link href='/qa-testing-cost' className='font-semibold text-brand hover:underline'>
							see what human QA testing costs
						</Link>
						.
					</p>
				</section>

				<section className='mt-14 print:hidden'>
					<h2 className='font-heading text-[26px] font-black tracking-tight text-ink'>Common questions</h2>
					<div className='mt-5 flex flex-col divide-y divide-border-soft border-y border-border-soft'>
						{faqs.map((f) => (
							<div key={f.q} className='py-5'>
								<h3 className='text-[16.5px] font-bold text-ink'>{f.q}</h3>
								<p className='mt-2 text-[15.5px] leading-relaxed text-body'>{f.a}</p>
							</div>
						))}
					</div>
				</section>

				<section className='mt-12 print:hidden'>
					<h2 className='text-[13px] font-bold uppercase tracking-wider text-muted-ink'>Related</h2>
					<ul className='mt-3 flex flex-col gap-2 text-[15.5px]'>
						<li><Link href='/website-launch-checker' className='font-semibold text-brand hover:underline'>Website launch checker: the automatic checks, with full detail</Link></li>
						<li><Link href='/ai-app-checker' className='font-semibold text-brand hover:underline'>Checker for apps built with Lovable, Bolt, v0, Base44 or Replit</Link></li>
						<li><Link href='/qa-testing-cost' className='font-semibold text-brand hover:underline'>What QA testing costs, with a calculator</Link></li>
					</ul>
				</section>

				<p className='mt-10 text-[13px] text-muted-ink'>
					Last reviewed <time dateTime={LAST_REVIEWED}>{LAST_REVIEWED}</time>. Written and maintained by Waqas
					Ahmad, a QA engineer with nine years&rsquo; experience. getqalaunch.com/website-qa-checklist
				</p>
			</main>

			<div className='print:hidden'>
				<SiteFooter />
			</div>
		</>
	)
}
