import Link from 'next/link'

import { SiteChecker } from '@/components/site-check/site-checker'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'
import { faqPageSchema, jsonLd, SITE_URL } from '@/lib/seo/structured-data'
import type { Slice } from '@/lib/site-check/run'

/**
 * Layout shared by the free checker pages. Only the frame is shared: every
 * page passes its own heading, explanation, limits and questions, written for
 * the one question that page answers. Google's scaled-content rules demote
 * pages that differ by a keyword, and these must not be that.
 *
 * The explanation is rendered on the server, in the HTML, on purpose. The
 * tool is what earns the click; the prose is what a search engine and an AI
 * assistant can read and quote.
 */

export type CheckerSection = {
	heading: string
	paragraphs?: string[]
	bullets?: Array<{ term: string; text: string }>
}

export type CheckerPageProps = {
	path: string
	slice: Slice
	appName: string
	appDescription: string
	eyebrow: string
	h1: string
	intro: string
	buttonLabel: string
	note?: string
	sections: CheckerSection[]
	faqs: Array<{ q: string; a: string }>
	related: Array<{ href: string; label: string }>
	lastReviewed: string
}

export function CheckerPage(props: CheckerPageProps) {
	const appSchema = {
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: props.appName,
		url: `${SITE_URL}${props.path}`,
		applicationCategory: 'DeveloperApplication',
		operatingSystem: 'Web',
		browserRequirements: 'Requires JavaScript',
		description: props.appDescription,
		offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
		creator: { '@type': 'Organization', name: 'QAlaunch', url: SITE_URL },
		dateModified: props.lastReviewed,
	}

	return (
		<>
			<script type='application/ld+json' dangerouslySetInnerHTML={{ __html: jsonLd(faqPageSchema(props.faqs)) }} />
			<script type='application/ld+json' dangerouslySetInnerHTML={{ __html: jsonLd(appSchema) }} />

			<SiteNav />

			<main className='mx-auto max-w-3xl px-5 pb-24 pt-24 md:px-8 md:pt-28'>
				<p className='font-mono text-[11px] font-bold uppercase tracking-[2.5px] text-brand'>{props.eyebrow}</p>
				<h1 className='mt-3 font-heading text-[32px] font-black leading-[1.15] tracking-tight text-ink md:text-[42px]'>
					{props.h1}
				</h1>
				<p className='mt-4 text-[17px] leading-relaxed text-body'>{props.intro}</p>

				<div className='mt-7'>
					<SiteChecker slice={props.slice} buttonLabel={props.buttonLabel} note={props.note} />
				</div>

				{props.sections.map((section) => (
					<section key={section.heading} className='mt-14'>
						<h2 className='font-heading text-[26px] font-black tracking-tight text-ink'>{section.heading}</h2>
						{section.paragraphs?.map((p) => (
							<p key={p.slice(0, 40)} className='mt-3 text-[16px] leading-relaxed text-body'>
								{p}
							</p>
						))}
						{section.bullets && (
							<ul className='mt-4 flex flex-col gap-2.5 text-[16px] leading-relaxed text-body'>
								{section.bullets.map((b) => (
									<li key={b.term} className='border-l-[3px] border-brand-pale pl-4'>
										<strong className='text-ink'>{b.term}.</strong> {b.text}
									</li>
								))}
							</ul>
						)}
					</section>
				))}

				<section className='mt-14'>
					<h2 className='font-heading text-[26px] font-black tracking-tight text-ink'>Common questions</h2>
					<div className='mt-5 flex flex-col divide-y divide-border-soft border-y border-border-soft'>
						{props.faqs.map((f) => (
							<div key={f.q} className='py-5'>
								<h3 className='text-[16.5px] font-bold text-ink'>{f.q}</h3>
								<p className='mt-2 text-[15.5px] leading-relaxed text-body'>{f.a}</p>
							</div>
						))}
					</div>
				</section>

				<section className='mt-12'>
					<h2 className='text-[13px] font-bold uppercase tracking-wider text-muted-ink'>Related</h2>
					<ul className='mt-3 flex flex-col gap-2 text-[15.5px]'>
						{props.related.map((r) => (
							<li key={r.href}>
								<Link href={r.href} className='font-semibold text-brand hover:underline'>
									{r.label}
								</Link>
							</li>
						))}
					</ul>
				</section>

				<p className='mt-10 text-[13px] text-muted-ink'>
					Last reviewed <time dateTime={props.lastReviewed}>{props.lastReviewed}</time>. Written and
					maintained by Waqas Ahmad, a QA engineer with nine years&rsquo; experience.
				</p>
			</main>

			<SiteFooter />
		</>
	)
}
