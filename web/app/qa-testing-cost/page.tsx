import type { Metadata } from 'next'
import { formatPackagePrice } from '@/components/pricing/pricing-plans'
import Link from 'next/link'

import { QaCostCalculator } from '@/components/qa-pricing/cost-calculator'
import { SiteFooter } from '@/components/site/site-footer'
import { SiteNav } from '@/components/site/site-nav'
import {
	AUTOMATION_PREMIUM_NOTE,
	MARKET_RATES,
	PER_PAGE_ANCHOR,
	RATE_KIND_LABEL,
	RATES_AS_OF,
} from '@/lib/qa-pricing/market-rates'
import { faqPageSchema, jsonLd, SITE_URL } from '@/lib/seo/structured-data'

/**
 * What QA testing costs.
 *
 * Built against the largest untapped opportunity Search Console shows on this
 * domain. Over three months:
 *
 *   qa testing pricing    1,046 impressions   position 5.3   0 clicks
 *   qa testing cost         620 impressions   position 5.5   0 clicks
 *   ...18 such queries     1,760 impressions                 0 clicks
 *
 * Thirteen percent of all impressions, on page one, converting nothing. Those
 * queries currently land on /compare/hiring-a-qa-tester, which is titled
 * "Hiring a QA Tester: Cost vs Automated Scan" — a title that promises a vendor
 * comparison to someone who typed a question about money. It does carry a rate
 * ($25–75/hr) but buries it below an argument that the reader's intent is
 * probably wrong, and offers no way to talk to a human at all. Zero clicks at
 * position 5 is the expected result of that snippet, not a mystery.
 *
 * Three things decided the shape of this page, all from research into what
 * actually ranks and converts for price queries:
 *
 * 1. NOTHING IS GATED. Of four cost calculators verified as currently ranking,
 *    none requires an email to see the number. A gate means Googlebot never
 *    sees a price, so the page cannot win a price query; and it makes the
 *    searcher bounce back to the SERP, which on a query family this small
 *    (~1,666 impressions a quarter) we cannot afford.
 *
 * 2. THE PROSE RANKS, THE WIDGET CONVERTS. The SERP for "software testing cost
 *    calculator" holds roughly a dozen calculators and several are 404 while
 *    still ranking. Google autocomplete returns nothing at all for that phrase.
 *    What ranks for price queries is attributed numbers in readable HTML — so
 *    the market-rate table below is the load-bearing part of this page, not the
 *    calculator.
 *
 * 3. IT SAYS WHEN NOT TO HIRE US. A small brochure site is genuinely served by
 *    the automated scan, and the calculator says so. That costs an occasional
 *    small sale and is what makes the four-figure quote believable.
 *
 * Deliberately absent: the "a production bug costs 100x more to fix" statistic
 * that most competitors in this niche run on. See REJECTED_STATISTIC in
 * lib/qa-pricing/market-rates.ts for why.
 */

const LAST_REVIEWED = RATES_AS_OF

export const metadata: Metadata = {
	alternates: { canonical: '/qa-testing-cost' },
	// The title exists to win a click from someone who searched for a number,
	// so it contains one. The page it replaces promised a vendor comparison and
	// earned 3 clicks from 1,971 impressions at position 6.
	title: 'QA Testing Cost in 2026: Real Rates, and What We Charge',
	description:
		'What QA testing actually costs, with every figure sourced. Freelance and agency rates, offshore price lists, and a calculator that estimates your project. No email required.',
	openGraph: {
		title: 'QA Testing Cost in 2026 — Real Rates, Honestly Sourced',
		description:
			'Estimate your QA project in four questions. Plus what the market really charges, with a source for every number.',
		url: `${SITE_URL}/qa-testing-cost`,
	},
}

/** Taken from People Also Ask, so the headings match strings people really type. */
const FAQS = [
	{
		q: 'How much does QA testing cost?',
		a: 'It depends far more on what is being tested than on who tests it. A marketing website with no login is a few hundred dollars to test end to end. A web application with several user roles — admin, customer, seller — runs into four figures, because every role multiplies the journeys that have to be checked and the permission boundaries between them have to be probed deliberately. Ongoing cover from an embedded engineer is priced monthly rather than per project, typically $2,000 to $4,000. The calculator on this page gives you a band for your own situation in four questions.',
	},
	{
		q: 'How much does QA testing cost per month?',
		a: 'A dedicated QA engineer working inside your team costs $2,000 to $4,000 a month with us, depending on the size of the product, how often you release, and whether automation is part of the job. Offshore agencies publish lower monthly figures — one lists $1,600 a month for a junior tester at 160 hours — and onshore agencies charge several times more. Part-time arrangements cost proportionally less and are common for teams that release fortnightly rather than daily.',
	},
	{
		q: 'What is the average hourly rate for a QA engineer in 2026?',
		a: 'There is no single average, and anyone quoting one is mixing up four different things. US government data puts the median salary for QA analysts and testers at $104,300 a year, which is about $50 an hour before any employer overhead. UK contract data for the six months to December 2026 shows a median of £400 a day. Offshore agencies publish list prices between $17 and $35 an hour. Experienced freelancers billing Western clients directly charge considerably more than any of those. The table on this page keeps them separate rather than averaging them into a number that describes nobody.',
	},
	{
		q: 'How do you estimate QA testing cost?',
		a: 'Count the journeys, not the pages. The real driver of effort is how many distinct paths a user can take and how many of them involve state — a login, a basket, a payment, a permission. A fifty-page brochure site has fewer journeys than a ten-screen application with three user roles, and costs less to test properly despite being five times the size. Published per-page figures exist (an offshore vendor’s own tiers work out at about $40 a page) but they describe simple sites at the budget end of the market, and they break down the moment there is a login.',
	},
	{
		q: 'Does automation testing cost more than manual testing?',
		a: 'Not per hour, on the cleanest evidence available. UK contract data for late 2026 puts QA engineers and automation testers at the same £400 a day median, which suggests automation has become part of the baseline rather than a premium skill. Salary surveys disagree and show gaps of 50% or more. What is not in dispute is that automation involves extra work up front — a framework, pipeline wiring, and the first suites — so we quote that as a separate line rather than marking up the rate.',
	},
	{
		q: 'Is a cheap automated scan enough instead of hiring someone?',
		a: `For a small brochure site with no login, often yes, and our own scan starts at ${formatPackagePrice('basic')} — we would rather tell you that than take a few hundred dollars for work a crawler can do. It stops being enough the moment a human has to sign in, pay for something, or act as one role and not another. An automated tool cannot hold two sessions open and check that a seller cannot read a customer’s order, and that class of bug is the one that costs real money when it ships.`,
	},
	{
		q: 'Why are QA rates falling?',
		a: 'Every independent dataset we could verify points the same way. UK contract rates for QA engineers are down 11.1% year on year and automation testers down 5.9%, in the six months to December 2026. Published outsourcing rate trends for 2026 show declines across Asia, Europe and Latin America. Most pages in this niche quote rising numbers because a rising market is easier to sell against; the measured figures say otherwise, and an experienced contractor is cheaper this year than last.',
	},
]

function Section({
	id,
	title,
	children,
}: {
	id: string
	title: string
	children: React.ReactNode
}) {
	return (
		<section id={id} className='mt-14 scroll-mt-24'>
			<h2 className='text-[24px] font-bold leading-tight text-ink sm:text-[28px]'>{title}</h2>
			<div className='mt-4 space-y-4 text-[16px] leading-relaxed text-body'>{children}</div>
		</section>
	)
}

export default function QaTestingCostPage() {
	return (
		<>
			<script
				type='application/ld+json'
				dangerouslySetInnerHTML={{ __html: jsonLd(faqPageSchema(FAQS)) }}
			/>

			<SiteNav />

			<main className='mx-auto w-full max-w-5xl px-5 pb-20 pt-10 sm:pt-14'>
				<header>
					<p className='text-[13px] font-bold uppercase tracking-wider text-brand'>
						QA testing cost
					</p>
					<h1 className='mt-2 text-[32px] font-bold leading-[1.15] text-ink sm:text-[42px]'>
						What QA testing actually costs
					</h1>
					<p className='mt-4 max-w-2xl text-[17px] leading-relaxed text-body'>
						Four questions and you get a real band, with no email and no form in the
						way. Below it, what the rest of the market charges — every figure with the
						source it came from, so you can check us.
					</p>
				</header>

				<div className='mt-8'>
					<QaCostCalculator />
				</div>

				<Section id='market' title='What the market charges'>
					<p>
						Published QA rates vary by as much as ten times for the same job title,
						because four different things get quoted as if they were comparable: a
						salary divided by 2,080 hours, an offshore agency&rsquo;s list price, what a
						freelancer bills a Western client directly, and what an agency bills on top
						of its own staff costs. Almost every page on this subject averages them
						together. Here they are kept apart.
					</p>

					<div className='overflow-x-auto rounded-xl border-2 border-border-soft'>
						<table className='w-full min-w-[640px] border-collapse text-left'>
							<thead>
								<tr className='bg-surface-soft'>
									<th className='px-4 py-3 text-[13px] font-bold uppercase tracking-wider text-muted-ink'>
										Market
									</th>
									<th className='px-4 py-3 text-[13px] font-bold uppercase tracking-wider text-muted-ink'>
										Figure
									</th>
									<th className='px-4 py-3 text-[13px] font-bold uppercase tracking-wider text-muted-ink'>
										What kind of number
									</th>
									<th className='px-4 py-3 text-[13px] font-bold uppercase tracking-wider text-muted-ink'>
										Source
									</th>
								</tr>
							</thead>
							<tbody>
								{MARKET_RATES.map((r) => (
									<tr key={r.region} className='border-t border-border-soft align-top'>
										<td className='px-4 py-3 text-[14.5px] font-semibold text-ink'>
											{r.region}
										</td>
										<td className='px-4 py-3 text-[14.5px] text-ink'>
											{r.figure}
											{r.trend && (
												<span className='mt-0.5 block text-[13px] font-semibold text-warn'>
													{r.trend}
												</span>
											)}
										</td>
										<td className='px-4 py-3 text-[13.5px] text-body'>
											{RATE_KIND_LABEL[r.kind]}
										</td>
										<td className='px-4 py-3 text-[13px]'>
											<a
												href={r.sourceUrl}
												target='_blank'
												rel='noopener noreferrer'
												className='font-medium text-brand underline underline-offset-2'>
												{r.source}
											</a>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>

					<p className='text-[14px] text-muted-ink'>
						Read at source on {RATES_AS_OF}. We re-pull these quarterly rather than
						leaving a stale table up with a current year in the title.
					</p>

					<p>
						We publish no figure for Pakistan, Canada, or the cost of a regression cycle,
						because no source we could verify publishes one. A number invented to fill a
						row in a table is worse than an empty row.
					</p>
				</Section>

				<Section id='scope' title='What actually drives the price'>
					<p>
						Count journeys, not pages. The effort in testing is proportional to how many
						distinct paths a person can take through a product and how many of those
						involve state — a login, a basket, a payment, a permission that one role has
						and another does not. A fifty-page brochure site has fewer journeys than a
						ten-screen application with three roles, and costs less to test properly
						despite being five times the size.
					</p>
					<p>
						Per-page figures do exist. One offshore vendor&rsquo;s three published
						website tiers work out at {PER_PAGE_ANCHOR.figure} — $39.90, $39.95 and
						$39.98 across a fourfold range in scope, which is about as clean a linear
						relationship as public pricing ever gets.{' '}
						<a
							href={PER_PAGE_ANCHOR.sourceUrl}
							target='_blank'
							rel='noopener noreferrer'
							className='font-medium text-brand underline underline-offset-2'>
							That is their list price
						</a>
						, at the budget end of the market, and it stops describing anything real the
						moment the site has a login.
					</p>
				</Section>

				<Section id='automation' title={AUTOMATION_PREMIUM_NOTE.headline}>
					<p>{AUTOMATION_PREMIUM_NOTE.body}</p>
					<p>
						<a
							href={AUTOMATION_PREMIUM_NOTE.sourceUrl}
							target='_blank'
							rel='noopener noreferrer'
							className='font-medium text-brand underline underline-offset-2'>
							The contract data this rests on
						</a>{' '}
						covers the six months to 9 December 2026.
					</p>
				</Section>

				<Section id='us' title='What we charge, and who does the work'>
					<p>
						The engineer who answers your email is the engineer who runs the testing.
						There is no account manager in between, which is the one structural advantage
						a small team has over an agency and the reason our quotes sit where they do:
						above the $17-an-hour offshore list prices and well below what an onshore
						agency bills for the same work.
					</p>
					<p>
						We quote a band rather than a single figure, because the honest answer before
						seeing your product is a range. After a twenty-minute call the price is
						fixed, in writing, and it does not move unless you change the scope.
					</p>
					<p>
						If the calculator pointed you at our{' '}
						<Link
							href='/'
							className='font-medium text-brand underline underline-offset-2'>
							automated scan
						</Link>{' '}
						instead, take it at face value. We would rather you spent {formatPackagePrice('basic')} and found
						nothing than $300 on work a crawler could have done.
					</p>
				</Section>

				<Section id='faq' title='Questions people ask about QA pricing'>
					<div className='space-y-5'>
						{FAQS.map((f) => (
							<div key={f.q}>
								<h3 className='text-[17px] font-bold leading-snug text-ink'>{f.q}</h3>
								<p className='mt-1.5 text-[15.5px] leading-relaxed text-body'>{f.a}</p>
							</div>
						))}
					</div>
				</Section>

				<p className='mt-12 border-t border-border-soft pt-5 text-[13.5px] text-muted-ink'>
					Rate data read at source on {LAST_REVIEWED}. Where sources disagree we say so
					rather than picking the one that sells best — see the note on automation above.
					Our own prices are what we will actually invoice, not an anchor to negotiate
					down from.
				</p>
			</main>

			<SiteFooter />
		</>
	)
}
