/**
 * What the QA market actually charges, with a source for every figure.
 *
 * This file is the reason /qa-testing-cost can rank. The calculator converts,
 * but a bare widget on a thin page does not earn position — the SERP for
 * "software testing cost calculator" is full of them and several are 404 while
 * still ranking. What ranks for a price query is a page that prints real,
 * attributed numbers in HTML where Google can read them.
 *
 * RULES FOR EDITING THIS FILE
 *
 * 1. Every figure carries a source URL and the date it was read. No exceptions.
 *    This product has twice been called out publicly for overclaiming; an
 *    unsourced rate table is how that happens a third time.
 * 2. `kind` is not decoration. Published QA "rates" differ by up to 10x for the
 *    same job title because four non-comparable things get mixed together:
 *    salary ÷ 2080, offshore list price, freelance billed rate, and agency bill
 *    rate. Nearly every competitor page conflates them. Labelling which is
 *    which is both the honest thing and the only real differentiator available.
 * 3. If a number cannot be verified at its source, it does not go in. There is
 *    deliberately no Pakistan rate, no Canada rate, and no regression-cycle
 *    multiplier here, because no published figure for them could be found.
 */

export type RateKind =
	| 'salary_derived'
	| 'offshore_list'
	| 'freelance_billed'
	| 'agency_bill';

export const RATE_KIND_LABEL: Record<RateKind, string> = {
	salary_derived: 'Salary ÷ 2,080 hours',
	offshore_list: 'Offshore agency list price',
	freelance_billed: 'Freelance billed rate',
	agency_bill: 'Agency bill rate',
};

export interface MarketRate {
	region: string;
	figure: string;
	kind: RateKind;
	/** Movement over the previous year where the source publishes it. */
	trend?: string;
	source: string;
	sourceUrl: string;
	readOn: string;
}

/** Date the whole table was last pulled. Shown on the page; re-pull quarterly. */
export const RATES_AS_OF = '2026-12-09';

/**
 * Verified at source. US and UK are government or job-ad primary data; the
 * offshore figures are vendors' own published price lists, which is the
 * strongest form of evidence for what a vendor actually charges.
 */
export const MARKET_RATES: MarketRate[] = [
	{
		region: 'United States',
		figure: '$104,300 / year (about $50 an hour)',
		kind: 'salary_derived',
		source: 'US Bureau of Labor Statistics, Occupational Outlook Handbook',
		sourceUrl:
			'https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm',
		readOn: '2026-12-09',
	},
	{
		region: 'United Kingdom (contract)',
		figure: '£400 / day median, £300–£588 range',
		kind: 'freelance_billed',
		trend: 'down 11.1% year on year',
		source: 'ITJobsWatch, QA Engineer, six months to 9 December 2026',
		sourceUrl: 'https://www.itjobswatch.co.uk/contracts/uk/qa%20engineer.do',
		readOn: '2026-12-09',
	},
	{
		region: 'United Kingdom (automation, contract)',
		figure: '£400 / day median',
		kind: 'freelance_billed',
		trend: 'down 5.9% year on year',
		source: 'ITJobsWatch, Automation Tester, six months to 9 December 2026',
		sourceUrl: 'https://www.itjobswatch.co.uk/contracts/uk/automation%20tester.do',
		readOn: '2026-12-09',
	},
	{
		region: 'Offshore agency (published list)',
		figure: '$17–$35 an hour by seniority and service',
		kind: 'offshore_list',
		source: 'QA Mentor, published price list',
		sourceUrl: 'https://www.qamentor.com/packages-prices/economy-package/',
		readOn: '2026-12-09',
	},
	{
		region: 'Offshore agency, fixed website packages',
		figure: '$399 (≤10 pages), $799 (≤20), $1,599 (≤40)',
		kind: 'offshore_list',
		source: 'Testers HUB, published pricing',
		sourceUrl: 'https://testers-hub.com/software-testing-services-pricing/',
		readOn: '2026-12-09',
	},
];

/**
 * The single cleanest scaling figure in the public record: an offshore vendor's
 * own three website tiers work out at $39.90, $39.95 and $39.98 per page across
 * a fourfold range in scope. Useful as an anchor, and honest about which end of
 * the market it describes.
 */
export const PER_PAGE_ANCHOR = {
	figure: 'about $40 a page',
	note: 'Derived from one offshore vendor’s own three published tiers, which work out at $39.90, $39.95 and $39.98 per page across a fourfold range in scope. That is the budget end of the market, not the middle of it.',
	sourceUrl: 'https://testers-hub.com/software-testing-services-pricing/',
};

/**
 * Why there is no "automation costs X% more" multiplier on this page.
 *
 * The sources genuinely disagree, and the cleanest of them says the premium is
 * zero. Saying so is more useful to a buyer than picking whichever number sells
 * best, and it is checkable.
 */
export const AUTOMATION_PREMIUM_NOTE = {
	headline: 'Automation does not reliably cost more per hour',
	body: 'UK contract data puts QA engineers and automation testers at the same £400 a day median, which suggests automation is now priced into the baseline rather than charged as an extra. Salary surveys disagree and show a premium of 50% or more. Where the two part company, we charge for the extra work automation actually involves — building the framework and the first suites — rather than marking up the hourly rate.',
	sourceUrl: 'https://www.itjobswatch.co.uk/contracts/uk/automation%20tester.do',
};

/**
 * Deliberately NOT on this page: "a bug in production costs 100x more to fix".
 *
 * That figure traces to the "IBM Systems Sciences Institute", which turns out to
 * have been an internal training programme rather than a research body, with no
 * underlying data ever published. It reaches us through a 1987 textbook citing
 * project data no more recent than 1981. Most competitor pages in this niche
 * run on it. Any CTO who knows its provenance will discount everything else on
 * a page that repeats it.
 */
export const REJECTED_STATISTIC = {
	claim: 'A bug in production costs 100 times more to fix',
	why: 'It traces to a training course with no published data behind it, by way of a 1987 textbook. The direction is plausible; the multiplier is invented.',
	sourceUrl: 'https://www.theregister.com/2021/07/22/bugs_expense_bs/',
};
