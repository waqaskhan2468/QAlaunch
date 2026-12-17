'use client'

import Link from 'next/link'
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { AlertTriangle, ArrowRight, Check, Download, Printer, RotateCcw } from 'lucide-react'

import { PlanPickerDialog } from '@/components/paywall/site-paywall'
import { formatPackagePrice } from '@/components/pricing/pricing-plans'
import { SiteChecker } from '@/components/site-check/site-checker'
import { CHECKLIST, CHECKLIST_TOTAL, checklistCsv, type ChecklistItem } from '@/lib/site-check/checklist'
import type { CheckItem, SiteCheckResult } from '@/lib/site-check/run'
import { cn } from '@/lib/utils'

/**
 * The checklist a visitor works through and takes away.
 *
 * Three things the ranking checklists do not do, which is the reason to build
 * one at all:
 *   1. It fills in its own automatic items from the visitor's address.
 *   2. It remembers ticks in the browser, so it survives a week of fixes.
 *   3. It downloads without asking for an email address.
 *
 * Ticks live in localStorage only. Nothing about a visitor's progress is sent
 * anywhere.
 */

const STORAGE_KEY = 'qalaunch.qa-checklist.v1'
const listeners = new Set<() => void>()

function subscribe(onChange: () => void) {
	listeners.add(onChange)
	window.addEventListener('storage', onChange)
	return () => {
		listeners.delete(onChange)
		window.removeEventListener('storage', onChange)
	}
}

function readStore(): string {
	try {
		return window.localStorage.getItem(STORAGE_KEY) ?? '[]'
	} catch {
		return '[]'
	}
}

function writeStore(ids: string[]) {
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids))
	} catch {
		// Private mode or storage disabled: ticks last for this visit only.
	}
	listeners.forEach((fn) => fn())
}

const KIND_LABEL = {
	auto: 'Automatic',
	browser: 'Needs a real browser',
	person: 'Needs a person',
} as const

export function QaChecklist() {
	const stored = useSyncExternalStore(subscribe, readStore, () => '[]')
	const ticked = useMemo(() => {
		try {
			const parsed = JSON.parse(stored)
			return new Set<string>(Array.isArray(parsed) ? parsed : [])
		} catch {
			return new Set<string>()
		}
	}, [stored])

	const [result, setResult] = useState<SiteCheckResult | null>(null)
	const [picking, setPicking] = useState(false)

	const auto = useMemo(() => {
		const map = new Map<string, CheckItem>()
		for (const c of result?.checks ?? []) map.set(c.id, c)
		return map
	}, [result])

	const autoFor = useCallback(
		(item: ChecklistItem) => (item.autoFrom ? auto.get(item.autoFrom) : undefined),
		[auto],
	)
	const isDone = useCallback(
		(item: ChecklistItem) => ticked.has(item.id) || autoFor(item)?.status === 'pass',
		[ticked, autoFor],
	)

	function toggle(id: string) {
		const next = new Set(ticked)
		if (next.has(id)) next.delete(id)
		else next.add(id)
		writeStore([...next])
	}

	const done = CHECKLIST.reduce((n, s) => n + s.items.filter(isDone).length, 0)
	const problems = CHECKLIST.flatMap((s) => s.items).filter((i) => {
		const a = autoFor(i)
		return a && (a.status === 'fail' || a.status === 'warn') && !ticked.has(i.id)
	}).length

	function download() {
		const csv = checklistCsv(
			(item) => {
				const a = autoFor(item)
				if (ticked.has(item.id) || a?.status === 'pass') return 'Done'
				if (a?.status === 'fail' || a?.status === 'warn') return 'Needs fixing'
				return 'Not checked'
			},
			(item) => {
				const a = autoFor(item)
				return a && a.status !== 'pass' ? [a.title, a.fix].filter(Boolean).join(' Fix: ') : ''
			},
		)
		const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
		const link = document.createElement('a')
		link.href = url
		link.download = `website-qa-checklist${result ? `-${result.host}` : ''}.csv`
		document.body.appendChild(link)
		link.click()
		link.remove()
		URL.revokeObjectURL(url)
	}

	return (
		<div>
			<div className='print:hidden'>
				<SiteChecker
					slice='launch'
					buttonLabel='Fill in the automatic checks'
					resultMode='summary'
					onResult={setResult}
					note='Optional. Enter your address and the items a machine can verify are ticked or flagged for you. Your ticks are saved in this browser only.'
				/>
			</div>

			<div className='z-10 mt-6 rounded-xl sm:sticky sm:top-[72px] border-2 border-slate-deep bg-white p-4 shadow-sm print:static print:border print:shadow-none'>
				<div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-3'>
					<div className='min-w-0'>
						<p className='font-heading text-[18px] font-black leading-tight text-ink'>
							{done} of {CHECKLIST_TOTAL} done
							{result && <span className='font-mono text-[12.5px] font-normal text-muted-ink'> · {result.host}</span>}
						</p>
						{problems > 0 && (
							<p className='mt-0.5 text-[13px] font-semibold text-danger'>
								{problems} automatic check{problems === 1 ? '' : 's'} need fixing
							</p>
						)}
					</div>
					<div className='flex flex-wrap gap-2 print:hidden'>
						<button type='button' onClick={download} className='inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-deep px-3.5 text-[13.5px] font-bold text-white hover:opacity-90'>
							<Download className='size-4' aria-hidden='true' />
							Spreadsheet (.csv)
						</button>
						<button type='button' onClick={() => window.print()} className='inline-flex h-10 items-center gap-1.5 rounded-lg border-2 border-border-soft px-3.5 text-[13.5px] font-bold text-ink hover:border-slate-deep'>
							<Printer className='size-4' aria-hidden='true' />
							Print or save PDF
						</button>
						{ticked.size > 0 && (
							<button type='button' onClick={() => writeStore([])} className='inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] font-semibold text-muted-ink hover:text-ink'>
								<RotateCcw className='size-3.5' aria-hidden='true' />
								Reset
							</button>
						)}
					</div>
				</div>
				<div className='mt-3 h-1.5 overflow-hidden rounded-full bg-surface-soft print:hidden' aria-hidden='true'>
					<div className='h-full rounded-full bg-accent-bright transition-all' style={{ width: `${(done / CHECKLIST_TOTAL) * 100}%` }} />
				</div>
			</div>

			{CHECKLIST.map((section) => {
				const browserItems = section.items.some((i) => i.kind === 'browser')
				return (
					<section key={section.id} className='mt-10 break-inside-avoid-page'>
						<h2 className='font-heading text-[22px] font-black tracking-tight text-ink'>{section.title}</h2>
						<p className='mt-1.5 text-[15px] leading-relaxed text-body'>{section.intro}</p>

						<ul className='mt-4 flex flex-col divide-y divide-border-soft border-y border-border-soft'>
							{section.items.map((item) => {
								const a = autoFor(item)
								const checked = isDone(item)
								const flagged = !checked && a && (a.status === 'fail' || a.status === 'warn')
								return (
									<li key={item.id} className='py-3.5'>
										<label className='flex cursor-pointer gap-3'>
											<input
												type='checkbox'
												checked={checked}
												onChange={() => toggle(item.id)}
												disabled={a?.status === 'pass' && !ticked.has(item.id)}
												className='peer sr-only'
											/>
											<span
												aria-hidden='true'
												className={cn(
													'mt-0.5 flex size-[22px] shrink-0 items-center justify-center rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring',
													checked ? 'border-accent-emerald bg-accent-emerald text-white' : flagged ? 'border-danger bg-danger-pale text-danger' : 'border-border bg-white',
												)}>
												{checked ? <Check className='size-3.5' strokeWidth={3.5} /> : flagged ? <AlertTriangle className='size-3' strokeWidth={3} /> : null}
											</span>
											<span className='min-w-0'>
												<span className={cn('block text-[15.5px] font-bold leading-snug', checked ? 'text-muted-ink line-through decoration-1' : 'text-ink')}>
													{item.text}
												</span>
												<span className='mt-1 block text-[14px] leading-relaxed text-body'>{item.how}</span>
												{flagged && a && (
													<span className='mt-1.5 block break-words text-[14px] leading-relaxed text-danger'>
														<strong>Found on your site:</strong> {a.title}.{a.fix ? ` ${a.fix}` : ''}
													</span>
												)}
												<span className={cn('mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide', item.kind === 'auto' ? 'bg-accent-pale text-accent-emerald' : item.kind === 'browser' ? 'bg-brand-pale text-brand' : 'bg-surface-soft text-muted-ink')}>
													{a?.status === 'pass' ? 'Checked automatically' : KIND_LABEL[item.kind]}
												</span>
											</span>
										</label>
									</li>
								)
							})}
						</ul>

						{browserItems && (
							<div className='mt-4 rounded-xl bg-slate-deep p-4 text-white print:hidden'>
								<p className='text-[14.5px] leading-relaxed text-white/85'>
									The items marked <strong className='text-white'>needs a real browser</strong> are what our paid
									report does for you: a real Chrome session loads your pages at desktop and phone size, uses them,
									and reports what broke, with screenshots.
								</p>
								{result ? (
									<button type='button' onClick={() => setPicking(true)} className='mt-3 inline-flex h-11 items-center gap-2 rounded-lg bg-accent-bright px-4 text-[14px] font-extrabold text-white hover:bg-accent-emerald'>
										Test {result.host} in a real browser, from {formatPackagePrice('basic')}
										<ArrowRight className='size-4' aria-hidden='true' />
									</button>
								) : (
									<Link href='/#audit-input' className='mt-3 inline-flex h-11 items-center gap-2 rounded-lg bg-accent-bright px-4 text-[14px] font-extrabold text-white hover:bg-accent-emerald'>
										Run the browser test, from {formatPackagePrice('basic')}
										<ArrowRight className='size-4' aria-hidden='true' />
									</Link>
								)}
							</div>
						)}
					</section>
				)
			})}

			{picking && result && (
				<PlanPickerDialog site={{ url: result.finalUrl, host: result.host, isWebApp: false }} onClose={() => setPicking(false)} />
			)}
		</div>
	)
}
