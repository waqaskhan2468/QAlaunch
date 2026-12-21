'use client'

import { useState } from 'react'
import { Check, MessageCircle } from 'lucide-react'

/**
 * The second way out of the plan popup: tell a person what is wrong.
 *
 * Added 2026-12-21. In the first four days of the paywall about 39 people
 * started a form that leads here and one reached checkout. Everyone else left
 * without a trace, because "pay now" and "close" were the only two choices.
 * One manual project is worth more than a dozen $19 reports, so a visitor who
 * has a real problem but will not buy a report from a popup is still a lead.
 *
 * It says the reply carries a price. Without that the form reads as an offer
 * of help for nothing, and the inbox fills with people who expect it.
 *
 * Posts to /api/audit-enquiry, which already has the rate limit, honeypot and
 * escaping. `source` only changes the wording of the alert.
 */
export function AskQaForm({ url, host }: { url: string; host: string }) {
	const [open, setOpen] = useState(false)
	const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
	const [error, setError] = useState<string | null>(null)

	async function submit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault()
		if (status === 'sending') return
		const form = new FormData(e.currentTarget)
		const field = (name: string) => String(form.get(name) ?? '').trim()

		setStatus('sending')
		setError(null)
		try {
			const res = await fetch('/api/audit-enquiry', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: field('name'),
					email: field('email'),
					concern: field('concern'),
					company: String(form.get('company') ?? ''),
					websiteUrl: url.slice(0, 300),
					source: 'plan_popup',
				}),
			})
			const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null
			if (!res.ok || !data?.ok) {
				setStatus('idle')
				setError(data?.message ?? 'Something went wrong. Please try again.')
				return
			}
			setStatus('sent')
		} catch {
			setStatus('idle')
			setError('Could not reach the server. Please try again.')
		}
	}

	if (status === 'sent') {
		return (
			<div role='status' className='mt-4 flex items-start gap-3 border-2 border-accent-emerald/40 bg-accent-pale p-4'>
				<Check className='mt-0.5 size-5 shrink-0 text-accent-emerald' aria-hidden='true' />
				<p className='text-[14px] leading-relaxed text-ink'>
					<strong>Sent.</strong> A QA engineer will read it and reply to you by email about{' '}
					<span className='font-mono text-[13px]'>{host}</span>.
				</p>
			</div>
		)
	}

	if (!open) {
		return (
			<button
				type='button'
				onClick={() => setOpen(true)}
				className='mt-4 flex w-full items-center gap-3 border-2 border-border-soft bg-white p-4 text-left transition hover:border-brand'>
				<MessageCircle className='size-5 shrink-0 text-brand' aria-hidden='true' />
				<span className='text-[14px] leading-snug text-body'>
					<strong className='block text-[15px] text-ink'>
						Not ready to pay? Tell us what&rsquo;s wrong with your site
					</strong>
					A QA engineer replies with what they would test and what it would cost.
				</span>
			</button>
		)
	}

	return (
		<form onSubmit={submit} className='relative mt-4 border-2 border-brand bg-white p-4'>
			{/* Honeypot: off-screen, out of tab order, hidden from assistive tech. */}
			<div aria-hidden='true' className='absolute left-[-9999px] top-0 h-0 w-0 overflow-hidden'>
				<label htmlFor='ask-company'>Company (leave this empty)</label>
				<input id='ask-company' name='company' type='text' tabIndex={-1} autoComplete='off' defaultValue='' />
			</div>

			<label htmlFor='ask-concern' className='block text-[15px] font-bold text-ink'>
				What&rsquo;s wrong with your site, or what worries you?
			</label>
			<textarea
				id='ask-concern'
				name='concern'
				required
				autoFocus
				rows={3}
				maxLength={2000}
				placeholder='For example: people say the contact form does not work on their phone'
				className={`${inputClass} mt-2 py-2.5`}
			/>

			<div className='mt-3 grid gap-3 sm:grid-cols-2'>
				<div>
					<label htmlFor='ask-name' className='mb-1 block text-[13px] font-bold text-ink'>Your name</label>
					<input id='ask-name' name='name' type='text' required maxLength={120} autoComplete='name' className={`${inputClass} h-11`} />
				</div>
				<div>
					<label htmlFor='ask-email' className='mb-1 block text-[13px] font-bold text-ink'>Email</label>
					<input id='ask-email' name='email' type='email' required maxLength={160} autoComplete='email' className={`${inputClass} h-11`} />
				</div>
			</div>

			<button
				type='submit'
				disabled={status === 'sending'}
				className='mt-4 inline-flex h-11 w-full items-center justify-center bg-slate-deep px-6 text-[14.5px] font-extrabold text-white transition hover:bg-brand disabled:opacity-60 sm:w-auto'>
				{status === 'sending' ? 'Sending…' : 'Send to a QA engineer'}
			</button>

			{error && (
				<p role='alert' className='mt-3 text-[13.5px] font-semibold text-danger'>
					{error}
				</p>
			)}
			<p className='mt-2.5 text-[12.5px] leading-relaxed text-muted-ink'>
				We use this to reply to you about {host} and nothing else.
			</p>
		</form>
	)
}

// 16px: iOS Safari zooms the page when a smaller field takes focus.
const inputClass =
	'w-full border-2 border-border-soft bg-white px-3 text-[16px] text-ink outline-none transition-colors placeholder:text-muted-ink focus:border-brand'
