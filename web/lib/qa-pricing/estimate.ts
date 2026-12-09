/**
 * QA engagement cost model.
 *
 * Built for /qa-testing-cost-calculator, which exists because Search Console
 * showed the single largest untapped opportunity on this domain:
 *
 *   qa testing pricing   1,046 impressions   position 5.3   0 clicks
 *   qa testing cost        620 impressions   position 5.5   0 clicks
 *   ...18 such queries    1,760 impressions                 0 clicks
 *
 * Thirteen percent of all impressions, ranking on page one, converting
 * nothing — because the page serving them (/compare/hiring-a-qa-tester)
 * argues against hiring and shows no price at all. Someone who types "qa
 * testing cost" wants a number. This page gives them one.
 *
 * EVERY FIGURE BELOW IS THE OPERATOR'S OWN QUOTED RANGE, not a market
 * estimate, with two exceptions marked ASSUMPTION. Change them here and the
 * page and its tests follow — prices live nowhere else.
 *
 * The model deliberately returns a RANGE, never a single number. That is how
 * these are actually quoted ("depending on the company, project, size, their
 * budget"), and a precise-looking figure the operator then has to walk back
 * on a call is worse than an honest band.
 */

export type ProjectKind =
	| 'website'
	| 'webapp_single'
	| 'webapp_multi'
	| 'other';

export type ProjectSize = 'small' | 'medium' | 'large';
export type Engagement = 'one_time' | 'embedded';
export type Coverage = 'manual' | 'manual_automation';

export interface Range {
	low: number;
	high: number;
}

export interface EstimateInput {
	kind: ProjectKind;
	size: ProjectSize;
	engagement: Engagement;
	coverage: Coverage;
}

export interface EstimateLine {
	label: string;
	range: Range;
	/** Shown under the line, explaining what the money buys. */
	detail: string;
}

export interface Estimate {
	/** Null when we will not quote from a form — `other`, and anything unpriced. */
	total: Range | null;
	lines: EstimateLine[];
	/** 'month' for embedded, 'project' for one-time. */
	unit: 'month' | 'project';
	/**
	 * True when a paid automated scan is a genuinely sensible alternative to a
	 * human engagement at this scope. Small brochure sites mostly are; a
	 * multi-role application never is, and saying so costs one small sale and
	 * buys the credibility to charge for the large one.
	 */
	scanIsReasonable: boolean;
	/** Why we are saying what we are saying, in the visitor's language. */
	rationale: string;
}

/* ------------------------------------------------------------------ *
 * The numbers.                                                        *
 * ------------------------------------------------------------------ */

/** One-time project, manual coverage, at `medium` size. Operator's own rates. */
const ONE_TIME_BASE: Record<ProjectKind, Range | null> = {
	website: { low: 300, high: 450 },
	webapp_single: { low: 700, high: 900 },
	webapp_multi: { low: 900, high: 1500 },
	other: null,
};

/**
 * Scope multiplier. Kept gentle on purpose: the bands above already encode
 * most of the variation, and a multiplier that pushes a quote far outside
 * what the operator says he charges produces leads that arrive disappointed.
 */
const SIZE_FACTOR: Record<ProjectSize, number> = {
	small: 0.85,
	medium: 1,
	large: 1.3,
};

/**
 * ASSUMPTION — not confirmed by the operator.
 *
 * Automation setup is genuine additional work (framework, CI wiring, the
 * first suites) and is quoted on top of manual coverage rather than folded
 * into it, so the visitor can see what they are paying for. These bands are
 * an estimate sized to sit alongside the manual rates above; confirm or
 * replace them before this page is promoted.
 */
const AUTOMATION_ADDON: Record<ProjectSize, Range> = {
	small: { low: 400, high: 700 },
	medium: { low: 700, high: 1200 },
	large: { low: 1200, high: 2000 },
};

/** Dedicated embedded QA engineer, per month. Operator's own rates ($2k–$4k). */
const EMBEDDED_MONTHLY: Record<ProjectSize, Range> = {
	small: { low: 2000, high: 2600 },
	medium: { low: 2400, high: 3200 },
	large: { low: 3000, high: 4000 },
};

/**
 * ASSUMPTION — not confirmed by the operator.
 *
 * An embedded engineer who also builds and maintains automation costs more
 * than one running manual cycles. Applied to the monthly band above, and
 * capped so the result never leaves the operator's stated $2k–$4k envelope.
 */
const EMBEDDED_AUTOMATION_FACTOR = 1.15;

/** Hard ceiling on any monthly quote — the top of the operator's stated range. */
const EMBEDDED_CEILING = 4000;

/* ------------------------------------------------------------------ *
 * The model.                                                          *
 * ------------------------------------------------------------------ */

/** Round to the nearest $50 — a quote reading $1,243 implies precision we lack. */
function round50(n: number): number {
	return Math.round(n / 50) * 50;
}

function scale(r: Range, factor: number): Range {
	return { low: round50(r.low * factor), high: round50(r.high * factor) };
}

function add(a: Range, b: Range): Range {
	return { low: a.low + b.low, high: a.high + b.high };
}

function capAt(r: Range, ceiling: number): Range {
	return { low: Math.min(r.low, ceiling), high: Math.min(r.high, ceiling) };
}

export function estimate(input: EstimateInput): Estimate {
	const { kind, size, engagement, coverage } = input;

	if (engagement === 'embedded') {
		const base = EMBEDDED_MONTHLY[size];
		const monthly =
			coverage === 'manual_automation'
				? capAt(scale(base, EMBEDDED_AUTOMATION_FACTOR), EMBEDDED_CEILING)
				: base;

		return {
			total: monthly,
			unit: 'month',
			scanIsReasonable: false,
			lines: [
				{
					label:
						coverage === 'manual_automation'
							? 'Embedded QA engineer, manual and automation'
							: 'Embedded QA engineer',
					range: monthly,
					detail:
						coverage === 'manual_automation'
							? 'A dedicated engineer working inside your team: test planning, release cycles, and building out the automation suite alongside them.'
							: 'A dedicated engineer working inside your team — test planning, regression cycles, release sign-off, bug triage and reporting.',
				},
			],
			rationale:
				'An embedded engineer makes sense once releases are frequent enough that testing is continuous rather than a one-off event. Part-time arrangements cost less; we work that out on the call.',
		};
	}

	const base = ONE_TIME_BASE[kind];
	if (!base) {
		return {
			total: null,
			unit: 'project',
			scanIsReasonable: false,
			lines: [],
			rationale:
				'We have not put a number on this shape of project, because a figure invented from a dropdown is worse than no figure at all. Tell us what you are building and you will get a real one.',
		};
	}

	const manual = scale(base, SIZE_FACTOR[size]);
	const lines: EstimateLine[] = [
		{
			label: 'Manual QA, end to end',
			range: manual,
			detail:
				'Written test cases across every screen and user flow, executed by a human on real browsers and devices, with a documented bug report you can hand straight to your developers.',
		},
	];

	let total = manual;
	if (coverage === 'manual_automation') {
		const addon = AUTOMATION_ADDON[size];
		lines.push({
			label: 'Automation setup',
			range: addon,
			detail:
				'A test framework wired into your pipeline plus the first automated suites, so your core flows are re-checked on every release instead of only once.',
		});
		total = add(total, addon);
	}

	// Being honest about when the automated scan is enough is what earns the
	// right to quote four figures when it is not. A small brochure site with no
	// login genuinely is served by the scan.
	const scanIsReasonable = kind === 'website' && size === 'small';

	return {
		total,
		unit: 'project',
		lines,
		scanIsReasonable,
		rationale: scanIsReasonable
			? 'For a site this size an automated scan finds most of what matters, for a fraction of the cost. Hire a human when there are logins, payments or multi-step flows a crawler cannot exercise.'
			: 'A human tests what a crawler cannot reach: signed-in journeys, payments, permissions between user roles, and the places where two features interact badly.',
	};
}

/** "$900" or "$900–$1,500". Used by the page and the enquiry email alike. */
export function formatRange(r: Range): string {
	const f = (n: number) => '$' + n.toLocaleString('en-US');
	return r.low === r.high ? f(r.low) : f(r.low) + '–' + f(r.high);
}
