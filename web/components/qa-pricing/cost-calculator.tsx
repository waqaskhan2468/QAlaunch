'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Search } from 'lucide-react'

import { trackOpenAiEvent } from '@/lib/analytics/openai'
import { trackRedditEvent } from '@/lib/analytics/reddit'
import {
	estimate,
	formatRange,
	type Coverage,
	type Engagement,
	type ProjectKind,
	type ProjectSize,
} from '@/lib/qa-pricing/estimate'
import { cn } from '@/lib/utils'
import { formatPackagePrice } from '@/components/pricing/pricing-plans'

type Status = 'idle' | 'sending' | 'sent' | 'error'

/**
 * QA testing cost calculator.
 *
 * Answers the query it ranks for. Search Console shows 1,760 impressions a
 * quarter across "qa testing pricing", "qa testing cost" and their variants,
 * at position 5, with zero clicks — because the page serving them shows no
 * price. Someone typing "qa testing cost" wants a number, so the number is
 * the first thing this page gives them, before any pitch.
 *
 * Four questions, no email gate. Gating the result behind a form would lift
 * captured addresses and sink the rankings that make the page worth having:
 * a visitor who bounces off a form signals to Google that the page did not
 * answer the query. The form comes after the answer, for people who want to
 * talk — which is a much better qualified lead than a harvested address.
 *
 * Buttons rather than dropdowns: a select on mobile is a modal, and four of
 * them is four modals between someone and the number they came for.
 */

const KINDS: { value: ProjectKind; label: string; hint: string }[] = [
	{ value: 'website', label: 'Marketing website', hint: 'Pages, forms, no login' },
	{ value: 'webapp_single', label: 'Web app, one user type', hint: 'Everyone sees the same thing' },
	{
		value: 'webapp_multi',
		label: 'Web app, multiple roles',
		hint: 'Admin, customer, seller…',
	},
	{ value: 'other', label: 'Something else', hint: 'Mobile, API, desktop' },
]

const SIZES: { value: ProjectSize; label: string; hint: string }[] = [
	{ value: 'small', label: 'Small', hint: 'Up to ~10 screens' },
	{ value: 'medium', label: 'Medium', hint: '~10–30 screens' },
	{ value: 'large', label: 'Large', hint: '30+ screens' },
]

const ENGAGEMENTS: { value: Engagement; label: string; hint: string }[] = [
	{ value: 'one_time', label: 'One-time project', hint: 'Test it once, properly' },
	{ value: 'embedded', label: 'Ongoing QA engineer', hint: 'Someone in your team' },
]

const COVERAGES: { value: Coverage; label: string; hint: string }[] = [
	{ value: 'manual', label: 'Manual testing', hint: 'A human runs every flow' },
	{ value: 'manual_automation', label: 'Manual + automation', hint: 'Plus a suite that re-runs' },
]

/** Human-readable labels for the enquiry email, so the alert reads in English. */
function labelOf<T extends string>(
	list: { value: T; label: string }[],
	value: T,
): string {
	return list.find((x) => x.value === value)?.label ?? value
}

function Choice<T extends string>({
	legend,
	options,
	value,
	onChange,
}: {
	legend: string
	options: { value: T; label: string; hint: string }[]
	value: T
	onChange: (v: T) => void
}) {
	return (
		<fieldset className='mt-6 first:mt-0'>
			<legend className='text-[13px] font-bold uppercase tracking-wider text-muted-ink'>
				{legend}
			</legend>
			<div className='mt-3 grid gap-2.5 sm:grid-cols-2'>
				{options.map((o) => {
					const active = o.value === value
					return (
						<button
							key={o.value}
							type='button'
							onClick={() => onChange(o.value)}
							aria-pressed={active}
							className={cn(
								'flex flex-col rounded-xl border-2 p-3.5 text-left transition',
								active
									? 'border-brand bg-brand/5'
									: 'border-border-soft bg-white hover:border-brand/40',
							)}>
							<span
								className={cn(
									'text-[15px] font-bold',
									active ? 'text-brand' : 'text-ink',
								)}>
								{o.label}
							</span>
							<span className='mt-0.5 text-[13px] leading-relaxed text-body'>
								{o.hint}
							</span>
						</button>
					)
				})}
			</div>
		</fieldset>
	)
}

export function QaCostCalculator() {
	const [kind, setKind] = useState<ProjectKind>('webapp_single')
	const [size, setSize] = useState<ProjectSize>('medium')
	const [engagement, setEngagement] = useState<Engagement>('one_time')
	const [coverage, setCoverage] = useState<Coverage>('manual')

	const [open, setOpen] = useState(false)
	const [status, setStatus] = useState<Status>('idle')
	const [error, setError] = useState<string | null>(null)

	const result = useMemo(
		() => estimate({ kind, size, engagement, coverage }),
		[kind, size, engagement, coverage],
	)

	const quoted = result.total
		? `${formatRange(result.total)}${result.unit === 'month' ? ' / month' : ''}`
		: 'Not quoted from the form'

	async function submit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault()
		if (status === 'sending') return

		const form = new FormData(e.currentTarget)
		const payload = {
			name: String(form.get('name') ?? '').trim(),
			email: String(form.get('email') ?? '').trim(),
			websiteUrl: String(form.get('websiteUrl') ?? '').trim() || undefined,
			note: String(form.get('note') ?? '').trim() || undefined,
			estimateKind: labelOf(KINDS, kind),
			estimateSize: engagement === 'embedded' || kind !== 'other' ? labelOf(SIZES, size) : undefined,
			estimateEngagement: labelOf(ENGAGEMENTS, engagement),
			estimateCoverage: labelOf(COVERAGES, coverage),
			estimateQuoted: quoted,
			company: String(form.get('company') ?? ''),
		}

		setStatus('sending')
		setError(null)
		try {
			const res = await fetch('/api/qa-enquiry', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload),
			})
			const data = await res.json().catch(() => ({}))
			if (!res.ok) {
				setError(
					typeof data?.error?.message === 'string'
						? data.error.message
						: 'Something went wrong. Please email contact@getqalaunch.com directly.',
				)
				setStatus('error')
				return
			}
			trackRedditEvent('Lead', { itemCount: 1 })
			trackOpenAiEvent('lead_created')
			setStatus('sent')
		} catch {
			setError('Something went wrong. Please email contact@getqalaunch.com directly.')
			setStatus('error')
		}
	}

	return (
		<div className='grid gap-6 lg:grid-cols-[1fr_minmax(0,420px)] lg:items-start'>
			{/* ---------------- the questions ---------------- */}
			<div className='rounded-2xl border-2 border-border-soft bg-white p-5 sm:p-6'>
				<Choice legend='What needs testing?' options={KINDS} value={kind} onChange={setKind} />

				{kind !== 'other' && (
					<Choice legend='How big is it?' options={SIZES} value={size} onChange={setSize} />
				)}

				<Choice
					legend='What kind of help?'
					options={ENGAGEMENTS}
					value={engagement}
					onChange={setEngagement}
				/>

				<Choice
					legend='Manual, or automation too?'
					options={COVERAGES}
					value={coverage}
					onChange={setCoverage}
				/>
			</div>

			{/* ---------------- the answer ---------------- */}
			<div className='rounded-2xl border-2 border-slate-deep bg-slate-deep p-5 text-white sm:p-6 lg:sticky lg:top-6'>
				<p className='text-[13px] font-bold uppercase tracking-wider text-white/60'>
					{result.unit === 'month' ? 'Estimated monthly cost' : 'Estimated project cost'}
				</p>

				{result.total ? (
					<p className='mt-2 text-[34px] font-bold leading-tight sm:text-[40px]'>
						{formatRange(result.total)}
						{result.unit === 'month' && (
							<span className='text-[18px] font-semibold text-white/70'> / month</span>
						)}
					</p>
				) : (
					<p className='mt-2 text-[22px] font-bold leading-tight'>
						We would rather quote this properly
					</p>
				)}

				{result.lines.length > 0 && (
					<div className='mt-4 space-y-3 border-t border-white/15 pt-4'>
						{result.lines.map((line) => (
							<div key={line.label}>
								<div className='flex items-baseline justify-between gap-3'>
									<span className='text-[14px] font-semibold text-white'>
										{line.label}
									</span>
									<span className='shrink-0 text-[14px] font-bold text-white/90'>
										{formatRange(line.range)}
									</span>
								</div>
								<p className='mt-1 text-[13px] leading-relaxed text-white/60'>
									{line.detail}
								</p>
							</div>
						))}
					</div>
				)}

				<p className='mt-4 border-t border-white/15 pt-4 text-[13.5px] leading-relaxed text-white/70'>
					{result.rationale}
				</p>

				{/* The honest off-ramp. Telling a small site to buy the $19 scan instead
				    costs one small sale and is why the four-figure quote is believable. */}
				{result.scanIsReasonable && (
					<Link
						href='/'
						className='mt-4 flex items-start gap-3 rounded-xl border border-white/20 bg-white/5 p-3.5 transition hover:bg-white/10'>
						<Search className='mt-0.5 size-4 shrink-0 text-white/70' aria-hidden='true' />
						<span>
							<span className='block text-[14px] font-bold text-white'>
								A scan may be all you need here
							</span>
							<span className='mt-0.5 block text-[13px] leading-relaxed text-white/60'>
								Run one first, from {formatPackagePrice('basic')}. If it finds nothing
								worrying, you have saved yourself the project.
							</span>
						</span>
					</Link>
				)}

				{status === 'sent' ? (
					<div className='mt-5 flex items-start gap-3 rounded-xl border border-accent-emerald/50 bg-accent-emerald/15 p-4'>
						<Check className='mt-0.5 size-5 shrink-0 text-accent-emerald' aria-hidden='true' />
						<div>
							<p className='text-[15px] font-bold text-white'>Got it.</p>
							<p className='mt-1 text-[13.5px] leading-relaxed text-white/75'>
								Your estimate came through with the message, so the reply will start
								from your actual project rather than asking you to explain it again.
								You will hear back within one working day.
							</p>
						</div>
					</div>
				) : open ? (
					<form onSubmit={submit} className='mt-5 space-y-3'>
						<label
							aria-hidden='true'
							className='absolute left-[-9999px] top-0 h-0 w-0 overflow-hidden'>
							Company
							<input name='company' tabIndex={-1} autoComplete='off' />
						</label>

						<div className='grid gap-3 sm:grid-cols-2'>
							<input
								name='name'
								required
								maxLength={120}
								placeholder='Your name'
								autoComplete='name'
								className='w-full rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 text-[14.5px] text-white placeholder:text-white/45 focus:border-white/60 focus:outline-none'
							/>
							<input
								name='email'
								type='email'
								required
								maxLength={160}
								placeholder='Email'
								autoComplete='email'
								className='w-full rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 text-[14.5px] text-white placeholder:text-white/45 focus:border-white/60 focus:outline-none'
							/>
						</div>
						<input
							name='websiteUrl'
							maxLength={300}
							placeholder='Website or app URL (optional)'
							className='w-full rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 text-[14.5px] text-white placeholder:text-white/45 focus:border-white/60 focus:outline-none'
						/>
						<textarea
							name='note'
							rows={3}
							maxLength={600}
							placeholder='Anything about the project that would help (optional)'
							className='w-full resize-y rounded-lg border border-white/25 bg-white/10 px-3 py-2.5 text-[14.5px] text-white placeholder:text-white/45 focus:border-white/60 focus:outline-none'
						/>

						{error && (
							<p role='alert' className='text-[13.5px] font-medium text-warn'>
								{error}
							</p>
						)}

						<button
							type='submit'
							disabled={status === 'sending'}
							className='w-full rounded-lg bg-white px-4 py-3 text-[15px] font-bold text-slate-deep transition hover:bg-white/90 disabled:opacity-60'>
							{status === 'sending' ? 'Sending…' : 'Send and book a call'}
						</button>
						<p className='text-center text-[12.5px] leading-relaxed text-white/55'>
							Goes straight to the engineer who would run the project, not a sales inbox.
						</p>
					</form>
				) : (
					<>
						<button
							type='button'
							onClick={() => {
								setOpen(true)
								trackRedditEvent('SignUp')
							}}
							className='mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-[15px] font-bold text-slate-deep transition hover:bg-white/90'>
							Talk about your project
							<ArrowRight className='size-4' aria-hidden='true' />
						</button>
						<p className='mt-3 text-center text-[13px] leading-relaxed text-white/65'>
							Tell us what you are building and we will confirm a fixed price on a
							20-minute call. First projects with a new client carry a discount — ask
							about it on the call.
						</p>
					</>
				)}
			</div>
		</div>
	)
}
