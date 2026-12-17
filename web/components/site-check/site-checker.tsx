'use client'

import { useState } from 'react'
import { AlertTriangle, ArrowRight, Check, Info, Search, X } from 'lucide-react'

import { PlanPickerDialog } from '@/components/paywall/site-paywall'
import { formatPackagePrice } from '@/components/pricing/pricing-plans'
import type { CheckItem, CheckStatus, SiteCheckResult, Slice } from '@/lib/site-check/run'
import { cn } from '@/lib/utils'

/**
 * The form and result list shared by every free checker.
 *
 * These exist because of what the search data showed when the free scan was
 * removed: pages that DO something on the visitor's own address get clicked
 * (10% at position 9), pages that answer a question in prose do not (0 clicks
 * from 1,666 impressions at position 5). A checker is also something an AI
 * answer box cannot hand over.
 *
 * WHY THE RESULT ENDS WITH "WHAT THIS DID NOT TEST": a fetch can only say
 * what a crawler receives. The paid report is a real browser using the site.
 * If this list read like a complete audit it would undercut the report and,
 * worse, tell an owner their site works when nobody clicked anything. So the
 * result names the gap in plain words and offers the browser test for it.
 */

type State =
	| { s: 'idle' }
	| { s: 'checking' }
	| { s: 'blocked'; status: number }
	| { s: 'error'; message: string }
	| { s: 'done'; result: SiteCheckResult }

const STATUS_META: Record<CheckStatus, { label: string; icon: typeof Check; tone: string; chip: string }> = {
	fail: { label: 'Problem', icon: X, tone: 'text-danger', chip: 'bg-danger-pale text-danger' },
	warn: { label: 'Worth fixing', icon: AlertTriangle, tone: 'text-warn', chip: 'bg-warn-pale text-warn' },
	pass: { label: 'OK', icon: Check, tone: 'text-accent-emerald', chip: 'bg-accent-pale text-accent-emerald' },
	info: { label: 'Note', icon: Info, tone: 'text-muted-ink', chip: 'bg-surface-soft text-muted-ink' },
}

export function SiteChecker({
	slice,
	buttonLabel = 'Check this site',
	note,
	onResult,
	resultMode = 'full',
}: {
	slice: Slice
	buttonLabel?: string
	/** One line under the form saying what the check does. */
	note?: string
	onResult?: (result: SiteCheckResult) => void
	/** `summary` shows one line instead of the full list, for pages that display the result themselves. */
	resultMode?: 'full' | 'summary'
}) {
	const [url, setUrl] = useState('')
	const [state, setState] = useState<State>({ s: 'idle' })
	const [picking, setPicking] = useState(false)

	async function run(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault()
		const value = url.trim()
		if (!value || state.s === 'checking') return

		setState({ s: 'checking' })
		try {
			const res = await fetch('/api/site-check', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ url: value, slice }),
			})
			const data = await res.json().catch(() => null)

			if (!res.ok || !data?.ok) {
				setState({ s: 'error', message: data?.message ?? 'Something went wrong. Please try again.' })
				return
			}
			if (data.blocked) {
				setState({ s: 'blocked', status: data.httpStatus })
				return
			}
			const result = data.result as SiteCheckResult
			setState({ s: 'done', result })
			onResult?.(result)
		} catch {
			setState({ s: 'error', message: 'Could not reach the server. Please try again.' })
		}
	}

	return (
		<div className='rounded-2xl border-2 border-slate-deep bg-white p-5 shadow-sm md:p-7'>
			<form onSubmit={run} className='flex flex-col gap-2.5 sm:flex-row'>
				<input
					value={url}
					onChange={(e) => setUrl(e.target.value)}
					placeholder='yourwebsite.com'
					aria-label='Website address to check'
					autoComplete='url'
					inputMode='url'
					autoCapitalize='none'
					className='h-13 w-full min-w-0 shrink-0 rounded-xl border-2 border-border-soft px-4 text-[16px] text-ink outline-none transition-colors placeholder:text-muted-ink focus:border-brand sm:w-auto sm:flex-1 sm:shrink'
				/>
				<button
					type='submit'
					disabled={state.s === 'checking'}
					className='inline-flex h-13 shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-deep px-6 text-[15px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60'>
					<Search className='size-4' aria-hidden='true' />
					{state.s === 'checking' ? 'Checking…' : buttonLabel}
				</button>
			</form>

			<p className='mt-2.5 text-[12.5px] leading-relaxed text-muted-ink'>
				{note ??
					'Free, no signup. We make a handful of ordinary page requests, the same kind a search engine makes, and report what came back.'}
			</p>

			{state.s === 'error' && (
				<p role='alert' className='mt-4 text-[14px] font-semibold text-danger'>
					{state.message}
				</p>
			)}

			{state.s === 'blocked' && (
				<div className='mt-5 flex gap-3 rounded-xl border-2 border-border-soft bg-surface-soft p-4 text-[14px] leading-relaxed'>
					<Info className='mt-0.5 size-4 shrink-0 text-muted-ink' aria-hidden='true' />
					<div>
						<p className='font-bold text-ink'>That site refused the check (HTTP {state.status}).</p>
						<p className='mt-1.5 text-body'>
							Usually a firewall screening automated requests, or a password on the site. We
							do not try to get around that. If it is your site, the same firewall may be
							turning away search engines and link previews too, which is worth a look.
						</p>
					</div>
				</div>
			)}

			{state.s === 'done' && resultMode === 'full' && (
				<Result result={state.result} onUpgrade={() => setPicking(true)} />
			)}

			{state.s === 'done' && resultMode === 'summary' && (
				<p className='mt-4 rounded-xl bg-surface-soft p-3.5 text-[14px] leading-relaxed text-body' aria-live='polite'>
					<strong className='text-ink'>{state.result.host} checked.</strong> {state.result.counts.pass} passed,{' '}
					{state.result.counts.fail + state.result.counts.warn} need attention. The automatic items below are
					filled in.
				</p>
			)}

			{picking && state.s === 'done' && (
				<PlanPickerDialog
					site={{ url: state.result.finalUrl, host: state.result.host, isWebApp: false }}
					onClose={() => setPicking(false)}
				/>
			)}
		</div>
	)
}

function Result({ result, onUpgrade }: { result: SiteCheckResult; onUpgrade: () => void }) {
	const { counts, checks } = result
	const groups = [...new Set(checks.map((c) => c.group))]

	const headline =
		counts.fail > 0
			? `${counts.fail} problem${counts.fail === 1 ? '' : 's'} found`
			: counts.warn > 0
				? `No blocking problems, ${counts.warn} thing${counts.warn === 1 ? '' : 's'} worth fixing`
				: 'Everything this check looks at passed'

	return (
		<div className='mt-6' aria-live='polite'>
			<div className='rounded-xl bg-surface-soft p-4'>
				<p className='font-mono text-[12.5px] text-muted-ink'>{result.host}</p>
				<p className='mt-1 font-heading text-[20px] font-black leading-tight text-ink'>{headline}</p>
				<div className='mt-3 flex flex-wrap gap-2 text-[12.5px] font-bold'>
					<span className={cn('rounded-full px-2.5 py-1', STATUS_META.fail.chip)}>{counts.fail} problems</span>
					<span className={cn('rounded-full px-2.5 py-1', STATUS_META.warn.chip)}>{counts.warn} to fix</span>
					<span className={cn('rounded-full px-2.5 py-1', STATUS_META.pass.chip)}>{counts.pass} passed</span>
				</div>
			</div>

			{groups.map((group) => (
				<section key={group} className='mt-6'>
					<h3 className='text-[12px] font-bold uppercase tracking-wider text-muted-ink'>{group}</h3>
					<ul className='mt-2 flex flex-col divide-y divide-border-soft border-y border-border-soft'>
						{checks.filter((c) => c.group === group).map((c) => (
							<Row key={c.id} item={c} />
						))}
					</ul>
				</section>
			))}

			<section className='mt-7 rounded-xl border-2 border-slate-deep bg-slate-deep p-5 text-white'>
				<h3 className='font-heading text-[19px] font-black leading-tight'>What this check did not test</h3>
				<p className='mt-2 text-[14px] leading-relaxed text-white/75'>
					It read what your server sends. It did not open the site in a browser, so it
					cannot tell you:
				</p>
				<ul className='mt-3 flex flex-col gap-1.5 text-[14px] leading-relaxed text-white/85'>
					{result.notTested.map((line) => (
						<li key={line} className='flex gap-2'>
							<span aria-hidden='true' className='mt-[9px] size-1.5 shrink-0 rounded-full bg-accent-bright' />
							{line}
						</li>
					))}
				</ul>
				<button
					type='button'
					onClick={onUpgrade}
					className='mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-bright px-5 text-[15px] font-extrabold text-white transition hover:bg-accent-emerald sm:w-auto'>
					Test it in a real browser, from {formatPackagePrice('basic')}
					<ArrowRight className='size-4' aria-hidden='true' />
				</button>
				<p className='mt-2.5 text-[12.5px] leading-relaxed text-white/55'>
					One-time payment. A real Chrome session at desktop and phone size, reviewed for
					usability, layout and broken functionality, with a report in about 5 minutes.
				</p>
			</section>
		</div>
	)
}

function Row({ item }: { item: CheckItem }) {
	const meta = STATUS_META[item.status]
	const Icon = meta.icon
	return (
		<li className='flex gap-3 py-3.5'>
			<Icon className={cn('mt-0.5 size-[18px] shrink-0', meta.tone)} strokeWidth={2.5} aria-hidden='true' />
			<div className='min-w-0'>
				<p className='text-[15px] font-bold leading-snug text-ink'>
					<span className='sr-only'>{meta.label}: </span>
					{item.title}
				</p>
				<p className='mt-1 break-words text-[14px] leading-relaxed text-body'>{item.detail}</p>
				{item.fix && (
					<p className='mt-1.5 break-words text-[14px] leading-relaxed text-ink'>
						<span className='font-bold'>Fix: </span>
						{item.fix}
					</p>
				)}
			</div>
		</li>
	)
}
