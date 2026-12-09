import { NextResponse } from 'next/server';
import { Resend } from 'resend';

import { escapeHtml, headerSafe } from '@/lib/api/email-safety';
import { AppError, asyncHandler } from '@/lib/api/error';
import { assertFormSubmitAllowed } from '@/lib/api/form-rate-limit';
import { getClientIp } from '@/lib/api/scan-start-rate-limit';
import { getServiceSupabase } from '@/lib/db/supabase';
import { qaEnquirySchema } from '@/types/zod';

export const runtime = 'nodejs';

/** Same inbox as every other form on this site. */
const QA_RECIPIENT = 'contact@getqalaunch.com';

function row(label: string, value: string | undefined | null): string {
	const display = value && value.trim() ? escapeHtml(value) : '—';
	return `<tr>
		<td style="padding:6px 12px;font-size:13px;font-weight:600;color:#3B536B;white-space:nowrap;vertical-align:top;">${label}</td>
		<td style="padding:6px 12px;font-size:13px;color:#18293A;">${display}</td>
	</tr>`;
}

/**
 * POST /api/qa-enquiry
 *
 * A lead from the QA cost calculator — the most valuable thing this site can
 * produce. One embedded engagement is worth more than every $19 report sold
 * in a year, so this alert is built to be acted on within the hour: the quote
 * they were shown is in the subject line, and every answer they gave the
 * calculator is in the body, so the reply can open with their actual project.
 *
 * Shares the rate limiter, honeypot and header escaping of the other forms,
 * because it draws on the same Resend quota and the same internet.
 */
export const POST = asyncHandler(async (req: Request) => {
	await assertFormSubmitAllowed(getServiceSupabase(), req, 'qa-enquiry');

	let body: unknown;
	try {
		body = await req.json();
	} catch {
		throw new AppError(400, 'invalid_request', 'Invalid request body.');
	}

	const parsed = qaEnquirySchema.safeParse(body);
	if (!parsed.success) {
		throw new AppError(
			400,
			'invalid_request',
			'Please check the form and try again.',
			parsed.error.flatten(),
		);
	}

	// Honeypot: answer 200 so a bot cannot tell a discard from a delivery.
	if (parsed.data.company && parsed.data.company.trim()) {
		console.log(
			JSON.stringify({
				ts: new Date().toISOString(),
				event: 'qa_enquiry_honeypot',
				ip: getClientIp(req),
			}),
		);
		return NextResponse.json({ ok: true });
	}

	const {
		name,
		email,
		websiteUrl,
		note,
		estimateKind,
		estimateSize,
		estimateEngagement,
		estimateCoverage,
		estimateQuoted,
	} = parsed.data;

	if (!process.env.RESEND_API_KEY || !process.env.FROM_EMAIL) {
		console.error('[qa-enquiry] RESEND_API_KEY or FROM_EMAIL not set');
		throw new AppError(
			500,
			'email_not_configured',
			`We could not send that right now. Please email ${QA_RECIPIENT} directly.`,
		);
	}

	const resend = new Resend(process.env.RESEND_API_KEY);

	const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;background:#F4F8FC;font-family:'Segoe UI',Arial,Helvetica,sans-serif;">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #DDE6F0;border-radius:12px;overflow:hidden;">
		<tr><td style="padding:18px 24px;background:#0F7B4F;font-size:16px;font-weight:700;color:#FFFFFF;">QA engagement enquiry${estimateQuoted ? ` — ${escapeHtml(estimateQuoted)}` : ''}</td></tr>
		<tr><td style="padding:20px 12px;">
			<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
				${row('Name', name)}
				${row('Email', email)}
				${row('Website', websiteUrl)}
			</table>

			<div style="margin:16px 12px 0;padding-top:16px;border-top:1px solid #DDE6F0;font-size:13px;font-weight:600;color:#3B536B;">About the project</div>
			<div style="margin:6px 12px 0;font-size:13px;line-height:21px;color:#18293A;white-space:pre-wrap;">${note ? escapeHtml(note) : '— (not filled in)'}</div>

			<div style="margin:18px 12px 0;padding-top:16px;border-top:1px solid #DDE6F0;font-size:13px;font-weight:600;color:#3B536B;">What they selected in the calculator</div>
			<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:4px;">
				${row('Project type', estimateKind)}
				${row('Size', estimateSize)}
				${row('Engagement', estimateEngagement)}
				${row('Coverage', estimateCoverage)}
				${row('Quote they saw', estimateQuoted)}
			</table>
			<div style="margin:10px 12px 0;font-size:12px;line-height:18px;color:#6B7C8F;">
				They saw that range before sending this, so the figure is not a surprise
				to them. Open with it rather than around it.
			</div>

			<div style="margin:18px 12px 0;padding-top:14px;border-top:1px solid #DDE6F0;font-size:12px;color:#6B7C8F;">Reply to this email to answer them directly.</div>
		</td></tr>
	</table>
</body></html>`;

	const text = [
		`QA engagement enquiry${estimateQuoted ? ` — ${estimateQuoted}` : ''}`,
		'',
		`Name: ${name}`,
		`Email: ${email}`,
		`Website: ${websiteUrl || '—'}`,
		'',
		'About the project:',
		note || '— (not filled in)',
		'',
		'What they selected in the calculator:',
		`  Project type: ${estimateKind || '—'}`,
		`  Size: ${estimateSize || '—'}`,
		`  Engagement: ${estimateEngagement || '—'}`,
		`  Coverage: ${estimateCoverage || '—'}`,
		`  Quote they saw: ${estimateQuoted || '—'}`,
		'',
		'They saw that range before sending this. Open with it rather than around it.',
		'',
		'Reply to this email to answer them directly.',
	].join('\n');

	const { error } = await resend.emails.send({
		from: `QAlaunch QA Enquiry <${process.env.FROM_EMAIL}>`,
		to: QA_RECIPIENT,
		replyTo: email,
		subject: headerSafe(
			`QA enquiry${estimateQuoted ? ` (${estimateQuoted})` : ''} — ${websiteUrl || name}`,
		),
		html,
		text,
	});

	if (error) {
		console.error('[qa-enquiry] resend send failed', error);
		throw new AppError(
			502,
			'send_failed',
			`We could not send that right now. Please email ${QA_RECIPIENT} directly.`,
		);
	}

	console.log(
		JSON.stringify({
			ts: new Date().toISOString(),
			event: 'qa_enquiry_received',
			kind: estimateKind ?? null,
			engagement: estimateEngagement ?? null,
			quoted: estimateQuoted ?? null,
		}),
	);

	return NextResponse.json({ ok: true });
});
