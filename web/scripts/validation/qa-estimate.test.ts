import { describe, expect, it } from 'vitest';

import {
	estimate,
	formatRange,
	type Coverage,
	type Engagement,
	type ProjectKind,
	type ProjectSize,
} from '@/lib/qa-pricing/estimate';

/**
 * These tests exist for one reason: a calculator that quotes a number the
 * operator will not honour produces leads that arrive disappointed, and that
 * is worse than no lead. The operator's stated rates are:
 *
 *   marketing website, one-time        around $300
 *   web app, one user role             $700 – $900
 *   web app, multiple roles            $900 – $1,500
 *   embedded QA engineer               $2,000 – $4,000 per month
 *
 * Every assertion below pins the model to those, so a future edit to the
 * multipliers cannot silently drift outside what he actually charges.
 */

const KINDS: ProjectKind[] = ['website', 'webapp_single', 'webapp_multi', 'other'];
const SIZES: ProjectSize[] = ['small', 'medium', 'large'];
const ENGAGEMENTS: Engagement[] = ['one_time', 'embedded'];
const COVERAGES: Coverage[] = ['manual', 'manual_automation'];

function every(fn: (i: {
	kind: ProjectKind;
	size: ProjectSize;
	engagement: Engagement;
	coverage: Coverage;
}) => void) {
	for (const kind of KINDS)
		for (const size of SIZES)
			for (const engagement of ENGAGEMENTS)
				for (const coverage of COVERAGES)
					fn({ kind, size, engagement, coverage });
}

describe('the quote never leaves the rates the operator gave', () => {
	it('keeps a marketing website near $300', () => {
		const e = estimate({
			kind: 'website',
			size: 'small',
			engagement: 'one_time',
			coverage: 'manual',
		});
		expect(e.total).not.toBeNull();
		expect(e.total!.low).toBeGreaterThanOrEqual(250);
		expect(e.total!.high).toBeLessThanOrEqual(400);
	});

	it('quotes a single-role web app at $700-$900', () => {
		const e = estimate({
			kind: 'webapp_single',
			size: 'medium',
			engagement: 'one_time',
			coverage: 'manual',
		});
		expect(e.total).toEqual({ low: 700, high: 900 });
	});

	it('quotes a multi-role web app at $900-$1,500', () => {
		const e = estimate({
			kind: 'webapp_multi',
			size: 'medium',
			engagement: 'one_time',
			coverage: 'manual',
		});
		expect(e.total).toEqual({ low: 900, high: 1500 });
	});

	it('never quotes an embedded engineer outside $2,000-$4,000 a month', () => {
		every(({ kind, size, coverage }) => {
			const e = estimate({ kind, size, engagement: 'embedded', coverage });
			expect(e.unit).toBe('month');
			expect(e.total).not.toBeNull();
			expect(e.total!.low).toBeGreaterThanOrEqual(2000);
			expect(e.total!.high).toBeLessThanOrEqual(4000);
		});
	});

	it('never produces a one-time project quote above $4,000', () => {
		// A figure beyond this should be a conversation, not a dropdown.
		every(({ kind, size, coverage }) => {
			const e = estimate({ kind, size, engagement: 'one_time', coverage });
			if (e.total) expect(e.total.high).toBeLessThanOrEqual(4000);
		});
	});
});

describe('the model stays coherent', () => {
	it('never returns an inverted or negative range', () => {
		every((input) => {
			const e = estimate(input);
			if (!e.total) return;
			expect(e.total.low).toBeGreaterThan(0);
			expect(e.total.high).toBeGreaterThanOrEqual(e.total.low);
			for (const line of e.lines) {
				expect(line.range.low).toBeGreaterThan(0);
				expect(line.range.high).toBeGreaterThanOrEqual(line.range.low);
			}
		});
	});

	it('charges more for a bigger scope, never less', () => {
		for (const kind of ['website', 'webapp_single', 'webapp_multi'] as ProjectKind[]) {
			for (const coverage of COVERAGES) {
				const small = estimate({ kind, size: 'small', engagement: 'one_time', coverage });
				const large = estimate({ kind, size: 'large', engagement: 'one_time', coverage });
				expect(large.total!.high).toBeGreaterThan(small.total!.high);
			}
		}
	});

	it('charges more when automation is included', () => {
		for (const kind of ['website', 'webapp_single', 'webapp_multi'] as ProjectKind[]) {
			for (const size of SIZES) {
				const manual = estimate({ kind, size, engagement: 'one_time', coverage: 'manual' });
				const auto = estimate({
					kind,
					size,
					engagement: 'one_time',
					coverage: 'manual_automation',
				});
				expect(auto.total!.low).toBeGreaterThan(manual.total!.low);
				expect(auto.lines).toHaveLength(2);
			}
		}
	});

	it('refuses to invent a number for a project shape we have not priced', () => {
		for (const size of SIZES) {
			const e = estimate({ kind: 'other', size, engagement: 'one_time', coverage: 'manual' });
			expect(e.total).toBeNull();
			expect(e.lines).toHaveLength(0);
		}
	});

	it('every outcome explains itself', () => {
		every((input) => {
			expect(estimate(input).rationale.length).toBeGreaterThan(40);
		});
	});
});

describe('it says when NOT to hire a human', () => {
	it('points a small brochure site at the cheaper automated scan', () => {
		const e = estimate({
			kind: 'website',
			size: 'small',
			engagement: 'one_time',
			coverage: 'manual',
		});
		expect(e.scanIsReasonable).toBe(true);
	});

	it('never suggests a scan is enough for a multi-role application', () => {
		for (const size of SIZES) {
			for (const coverage of COVERAGES) {
				expect(
					estimate({ kind: 'webapp_multi', size, engagement: 'one_time', coverage })
						.scanIsReasonable,
				).toBe(false);
			}
		}
	});

	it('never suggests a scan replaces an embedded engineer', () => {
		every(({ kind, size, coverage }) => {
			expect(estimate({ kind, size, engagement: 'embedded', coverage }).scanIsReasonable).toBe(
				false,
			);
		});
	});
});

describe('formatRange', () => {
	it('renders a band with a thousands separator', () => {
		expect(formatRange({ low: 900, high: 1500 })).toBe('$900–$1,500');
	});

	it('collapses a band whose ends match', () => {
		expect(formatRange({ low: 300, high: 300 })).toBe('$300');
	});
});
