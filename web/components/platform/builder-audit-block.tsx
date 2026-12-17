import Link from 'next/link'

import { PACKAGE_PRICE_USD } from '@/components/pricing/pricing-plans'
import { SiteChecker } from '@/components/site-check/site-checker'

/**
 * Price and free-check block for the AI-builder pages.
 *
 * Search Console (Dec 2026) shows these pages ranking between positions 8 and
 * 19 for "<builder> app testing" and "<builder> site audit" and being read
 * without a click-through to checkout. Two things were missing above the FAQ:
 *
 *   - the price. People searching "audit" and "fix" are comparing against a
 *     freelancer's quote, and the page made them hunt for a number.
 *   - something to do for nothing. The free check is the builder slice only,
 *     and its result ends on what a fetch cannot test, so it leads into the
 *     browser audit instead of standing in for it.
 *
 * The hero keeps the paid box. This sits lower, as the second thing.
 */

const TIERS = [
	{ slug: 'basic', name: 'Homepage audit', covers: 'Your landing page, desktop and phone' },
	{ slug: 'standard', name: 'Small app audit', covers: 'Up to 5 pages or screens' },
	{ slug: 'premium', name: 'Whole app audit', covers: 'Up to 10 pages or screens' },
] as const

export function BuilderAuditBlock({ name }: { name: string }) {
	return (
		<>
			<section className='py-16 px-6'>
				<div className='max-w-3xl mx-auto'>
					<h2 className='text-2xl font-bold mb-3'>What a {name} audit costs</h2>
					<p className='text-[#5b6472] mb-8'>
						One payment, no subscription. A real browser opens your published {name} app, uses it at desktop
						and phone size, and you get a report of what is broken with the fix for each issue, by email in
						about 5 minutes.
					</p>
					<div className='grid gap-4 md:grid-cols-3'>
						{TIERS.map((t) => (
							<div key={t.slug} className='border border-[#e3e5ea] p-5'>
								<div className='text-3xl font-extrabold text-[#09111f]'>${PACKAGE_PRICE_USD[t.slug]}</div>
								<div className='font-bold mt-1'>{t.name}</div>
								<div className='text-sm text-[#5b6472] mt-1'>{t.covers}</div>
							</div>
						))}
					</div>
					<p className='text-sm text-[#5b6472] mt-5'>
						<Link href='/sample-report' className='text-[#16a34a] font-semibold hover:underline'>
							See a sample report
						</Link>{' '}
						before you pay. Want it fixed, not just found? A QA engineer can test your whole {name} app by hand,
						including sign-up, payments and user permissions:{' '}
						<Link href='/qa-testing-cost' className='text-[#16a34a] font-semibold hover:underline'>
							see what human testing costs
						</Link>
						.
					</p>
				</div>
			</section>

			<section className='py-16 px-6 bg-[#f5f6f8]'>
				<div className='max-w-3xl mx-auto'>
					<h2 className='text-2xl font-bold mb-3'>Free check: what {name} left unfinished</h2>
					<p className='text-[#5b6472] mb-6'>
						Before the full audit, see what your published app sends to the outside world: template titles and
						images still in place, a page that is empty until JavaScript runs, secret keys in the browser
						bundle, and missing pages that answer as if they exist. It reads public files only and takes a few
						seconds.
					</p>
					<SiteChecker
						slice='builder'
						buttonLabel='Run the free check'
						note='Free, no signup. Use your published address, not the editor or preview link. We never query your database.'
					/>
				</div>
			</section>
		</>
	)
}
