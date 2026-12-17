/**
 * Whether the free preview scan can still be started.
 *
 * Off by default since 2026-12-17. Every free scan opens a cloud browser and
 * runs an AI review, roughly $0.30–0.40 each. At about ten a day from search
 * that was ~$100 a month, and the funnel for the same period read: 59 people
 * saw the upgrade section after a real result, 2 clicked a plan, 0 paid. The
 * free scan was the product's only cost and none of its revenue.
 *
 * The site now checks a URL is testable, shows the plans, and starts the scan
 * only after payment. The pipeline for free scans is left intact — finished
 * free results still render, and setting FREE_SCAN_ENABLED=true brings the
 * old flow back at the API without a deploy of new code.
 */
export function freeScansEnabled(): boolean {
	return process.env.FREE_SCAN_ENABLED === 'true';
}

export const FREE_SCAN_DISABLED_MESSAGE =
	'Free previews are no longer available. Choose a plan to have your site tested — testing starts as soon as payment completes.';
