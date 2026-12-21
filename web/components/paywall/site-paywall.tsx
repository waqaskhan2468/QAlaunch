'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Check, CircleCheck, FileText, X } from 'lucide-react'

import { captureAttribution } from '@/lib/analytics/attribution'
import { trackOpenAiEvent } from '@/lib/analytics/openai'
import { trackRedditEvent } from '@/lib/analytics/reddit'
import { AskQaForm } from '@/components/paywall/ask-qa-form'
import { plans, type CheckoutPackageSlug } from '@/components/pricing/pricing-plans'
import { isValidPublicWebsiteUrl } from '@/lib/validation/url'
import { cn } from '@/lib/utils'

/**
 * URL in, plans out. The whole pre-payment path in one hook.
 *
 * Until 2026-12-17 every scan box on the site started a free preview scan.
 * Each cost about $0.30–0.40 in cloud browser and AI time, roughly ten a day
 * arrived from search, and the funnel for that period read: 59 saw the
 * upgrade section after a real result, 2 clicked a plan, 0 paid.
 *
 * Now a submit runs a free reachability check (/api/scan/check — one plain
 * fetch, no browser, no AI) and opens the plan picker with the address
 * carried through. The scan starts only after payment.
 *
 * WHY THE POPUP SHOWS NO "FREE FINDINGS": the cheap things a single fetch can
 * report — meta description length, missing alt text — are what every free
 * SEO checker shows. Putting those in front of the price would tell the
 * visitor the paid report is more of the same, when the product is a real
 * browser session reviewed for usability, UI, functionality and mobile. So
 * the popup says what the test is, links a real sample, and stops.
 *
 * WHAT IT MUST NEVER SAY: anything about issues on the visitor's site. No
 * scan has run. The only claim made about their site is the one the check
 * actually established — it loads.
 */

export type CheckedSite = {
	url: string
	host: string
	isWebApp: boolean
}

type CheckResponse =
	| { ok: true; url: string; host: string; isWebApp: boolean }
	| { ok: false; code?: string; message?: string }

const GENERIC_ERROR = 'Could not check that address. Please try again.'

export function useSitePaywall() {
	const [isChecking, setIsChecking] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [site, setSite] = useState<CheckedSite | null>(null)

	const start = useCallback(
		async (rawInput: string) => {
			const raw = rawInput.trim()
			if (!raw || isChecking) return
			if (!isValidPublicWebsiteUrl(raw)) {
				setError('Please enter a valid public website URL.')
				return
			}
			const value = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`

			setIsChecking(true)
			setError(null)
			try {
				const attribution = captureAttribution()
				const res = await fetch('/api/scan/check', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						url: value,
						attribution: {
							utmSource: attribution.utmSource,
							referrerHost: attribution.referrerHost,
							landingPath: attribution.landingPath,
						},
					}),
				})
				const payload = (await res.json().catch(() => null)) as CheckResponse | null

				if (!payload || payload.ok !== true) {
					setError((payload && payload.ok === false && payload.message) || GENERIC_ERROR)
					return
				}

				// Someone gave us their site and got as far as the price. That is
				// the lead event now that there is no free scan to count.
				trackRedditEvent('Lead')
				trackOpenAiEvent('lead_created')
				setSite({ url: payload.url, host: payload.host, isWebApp: payload.isWebApp })
			} catch {
				setError(GENERIC_ERROR)
			} finally {
				setIsChecking(false)
			}
		},
		[isChecking],
	)

	const dialog = site ? <PlanPickerDialog site={site} onClose={() => setSite(null)} /> : null

	return { start, isChecking, error, dialog }
}

function checkoutHref(slug: CheckoutPackageSlug, site: CheckedSite): string {
	// `ack=1`: the visitor was already told, in this popup, that only public
	// pages are tested. The checkout reads it and does not ask a second time.
	return `/checkout?package=${slug}&url=${encodeURIComponent(site.url)}${site.isWebApp ? '&ack=1' : ''}`
}

function recordPlanClick(slug: CheckoutPackageSlug, site: CheckedSite) {
	try {
		void fetch('/api/scan/check', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ url: site.url, package: slug }),
			keepalive: true,
		}).catch(() => {})
	} catch {
		/* best-effort */
	}
}

const WHAT_IS_TESTED = [
	'Usability — can a first-time visitor find and do the main thing',
	'UI and layout — overlaps, cut-off text, broken spacing',
	'Functionality — buttons, links, menus and forms actually clicked',
	'Mobile — the same page again at phone width',
	'Performance and SEO — speed scores and search basics',
]

export function PlanPickerDialog({
	site,
	onClose,
}: {
	site: CheckedSite
	onClose: () => void
}) {
	const panelRef = useRef<HTMLDivElement | null>(null)

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose()
		}
		document.addEventListener('keydown', onKey)
		const previousOverflow = document.body.style.overflow
		document.body.style.overflow = 'hidden'
		panelRef.current?.focus()
		return () => {
			document.removeEventListener('keydown', onKey)
			document.body.style.overflow = previousOverflow
		}
	}, [onClose])

	const options = plans.filter(
		(p): p is typeof p & { checkoutPackage: CheckoutPackageSlug } => p.checkoutPackage != null,
	)

	// Portalled to <body>: several scan boxes sit inside animated (transformed)
	// ancestors, and a transform makes `position: fixed` relative to that
	// ancestor instead of the viewport.
	return createPortal(
		<div
			className='fixed inset-0 z-[100] flex items-end justify-center bg-[#09111f]/70 p-0 backdrop-blur-sm sm:items-center sm:p-5'
			onMouseDown={(e) => {
				if (e.target === e.currentTarget) onClose()
			}}>
			<div
				ref={panelRef}
				role='dialog'
				aria-modal='true'
				aria-labelledby='plan-picker-title'
				tabIndex={-1}
				// max-h-full, NOT a vh value. On a phone `vh` is measured with the
				// browser's bars hidden, so 94vh is taller than what is actually
				// visible while they show. The sheet is bottom-anchored, so the extra
				// went off the top: the heading sat behind the address bar and could
				// not be scrolled back. 100% of the fixed overlay is the visible area.
				className='relative flex max-h-full w-full max-w-3xl flex-col bg-white text-left shadow-2xl outline-none'>
				{/* Outside the scrolling area, so it is always reachable. */}
				<button
					type='button'
					onClick={onClose}
					aria-label='Close'
					className='absolute right-3 top-3 z-10 inline-flex size-9 items-center justify-center bg-surface-soft/90 text-muted-ink hover:bg-white hover:text-ink'>
					<X className='size-5' aria-hidden='true' />
				</button>

				<div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
				<div className='border-b border-border-soft bg-surface-soft px-5 py-4 pr-14 sm:px-7 sm:py-5'>
					<p className='flex items-center gap-2 text-[13px] font-bold text-accent-emerald'>
						<CircleCheck className='size-4 shrink-0' aria-hidden='true' />
						<span>
							<span className='font-mono'>{site.host}</span> loads and is ready to test
						</span>
					</p>
					<h2
						id='plan-picker-title'
						className='font-heading mt-2 text-[22px] font-black leading-tight tracking-[-0.02em] text-ink sm:text-[26px]'>
						Choose how much of your site to test
					</h2>
					<p className='mt-2 text-[13.5px] leading-relaxed text-body sm:text-[14.5px]'>
						Not an SEO score. We open your site in a real Chrome browser, at desktop and
						phone size, and use it like a visitor. An AI review designed by a senior QA
						engineer turns that into a report your developer can act on.
					</p>
				</div>

				<div className='px-5 py-5 sm:px-7'>
					{site.isWebApp && (
						<div className='mb-5 border border-warn/40 bg-warn-pale px-4 py-3 text-[13.5px] leading-relaxed text-ink'>
							<strong>This looks like an app with user accounts.</strong> The automated
							test covers the pages a visitor can reach before signing in — nothing
							behind the login. If the signed-in journeys are what you need tested,{' '}
							<Link href='/qa-testing-cost' className='font-bold text-brand underline underline-offset-2'>
								our QA engineers do that by hand
							</Link>
							.
						</div>
					)}

					{/* Proof before price. A real finding from the public sample report
					    (scan 086415bc…), cropped from its phone screenshot: the button
					    covers the start of "Combination Pliers". Chosen because nothing
					    that only reads page source could catch it. Labelled as another
					    site, so it cannot be read as a claim about the visitor's. */}
					<figure className='mb-6 overflow-hidden border border-border-soft bg-surface-soft sm:flex sm:items-stretch'>
						<Image
							src='/sample-finding-hidden-title.webp'
							alt='Phone screenshot of a shop: a round red button covers the first letters of the product name Combination Pliers'
							width={560}
							height={240}
							unoptimized
							className='h-auto w-full object-cover sm:w-[250px] sm:shrink-0'
						/>
						<figcaption className='px-4 py-3 text-[13.5px] leading-snug text-body'>
							<span className='text-[11.5px] font-bold uppercase tracking-wider text-muted-ink'>
								Real example, from a demo shop
							</span>
							<strong className='mt-1 block text-[14.5px] text-ink'>
								On a phone, a button covers the product name
							</strong>
							<span className='mt-1 block'>
								On a laptop the same name shows in full. Our test caught this by opening
								the page at phone size.{' '}
								<Link
									href='/sample-report'
									target='_blank'
									className='font-bold text-brand underline underline-offset-2'>
									See the full report
								</Link>
							</span>
						</figcaption>
					</figure>

					<div className='grid gap-3 sm:grid-cols-3'>
						{options.map((p) => (
							<Link
								key={p.checkoutPackage}
								href={checkoutHref(p.checkoutPackage, site)}
								onClick={() => recordPlanClick(p.checkoutPackage, site)}
								className={cn(
									'group relative flex flex-col border-2 p-4 transition',
									p.popular
										? 'border-brand bg-brand-pale/40'
										: 'border-border-soft bg-white hover:border-brand',
								)}>
								{p.popular && (
									<span className='absolute -top-2.5 left-3 bg-brand px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white'>
										Recommended
									</span>
								)}
								<span className='text-[13px] font-bold uppercase tracking-wider text-muted-ink'>
									{p.tier}
								</span>
								<span className='font-heading mt-1 text-[30px] font-black leading-none text-ink'>
									{p.priceSymbol}
									{p.price}
								</span>
								<span className='mt-2 flex-1 text-[13.5px] leading-snug text-body'>
									{p.pages}
								</span>
								<span
									className={cn(
										'mt-4 inline-flex h-10 items-center justify-center gap-1.5 px-3 text-[13.5px] font-extrabold',
										p.popular
											? 'bg-brand text-white group-hover:bg-brand-mid'
											: 'bg-slate-deep text-white group-hover:bg-brand',
									)}>
									{p.cta.label}
									<ArrowRight className='size-3.5' aria-hidden='true' />
								</span>
							</Link>
						))}
					</div>

					<p className='mt-3 text-[12.5px] leading-relaxed text-muted-ink'>
						One-time payment, no subscription. Testing starts the moment payment
						completes, and the PDF report is emailed in about 5 minutes. Full refund if
						it can&rsquo;t be delivered.
					</p>

					<AskQaForm url={site.url} host={site.host} />

					<div className='mt-5 border-t border-border-soft pt-5'>
						<h3 className='text-[13px] font-bold uppercase tracking-wider text-muted-ink'>
							What every report covers
						</h3>
						<ul className='mt-3 grid gap-2 sm:grid-cols-2'>
							{WHAT_IS_TESTED.map((line) => (
								<li key={line} className='flex items-start gap-2 text-[13.5px] leading-snug text-body'>
									<Check
										className='mt-0.5 size-3.5 shrink-0 text-accent-emerald'
										strokeWidth={3}
										aria-hidden='true'
									/>
									{line}
								</li>
							))}
						</ul>
						<p className='mt-3 text-[13.5px] leading-relaxed text-body'>
							Each issue says where it is, why it matters and how to fix it, with a
							screenshot wherever the test could pinpoint it.
						</p>

						<div className='mt-4 flex flex-wrap items-center gap-x-5 gap-y-2'>
							<Link
								href='/sample-report'
								target='_blank'
								className='inline-flex items-center gap-1.5 text-[13.5px] font-bold text-brand underline underline-offset-2'>
								<FileText className='size-4' aria-hidden='true' />
								See a sample report
							</Link>
							<Link
								href='/qa-testing-cost'
								className='text-[13.5px] font-semibold text-body underline underline-offset-2 hover:text-brand'>
								More than 10 pages, or want a human tester?
							</Link>
						</div>
					</div>
				</div>
				</div>
			</div>
		</div>,
		document.body,
	)
}
