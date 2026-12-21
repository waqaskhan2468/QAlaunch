import { z } from 'zod';

export const scanPackageSchema = z.enum([
	'free',
	'basic',
	'standard',
	'premium',
	'enterprise',
]);
export const websiteTypeSchema = z.enum([
	'ecommerce',
	'business',
	'saas',
	'blog',
	'portfolio',
	'webapp',
	'landing',
	'freelancer',
	'agency',
	'restaurant',
	'nonprofit',
	'event',
	'directory',
	'unknown',
]);
export const scanStatusSchema = z.enum([
	'pending',
	'crawling',
	'analyzing',
	'done',
	'failed',
]);

// ─── Form field building blocks ───────────────────────────────────────────────
/**
 * A value that will end up on one line of an email — and in some cases inside
 * the Subject header. Headers are newline-delimited, so a CR or LF in one of
 * these can terminate the header early and start another: the classic way a
 * contact form becomes an open relay for someone else's Bcc.
 *
 * Rejected at the boundary here, and scrubbed again by headerSafe() where the
 * value is actually used, so a future field that forgets this rule still
 * cannot break a header.
 *
 * Note what this deliberately does NOT do: it does not reject angle brackets,
 * quotes, braces or SQL-looking text. Those are neutralised by escaping at the
 * point of output, and blocking them here would reject real messages. This
 * product sells website bug reports — "the nav shows a raw <div> on mobile" is
 * a customer describing their actual problem, and a pattern blocklist would
 * throw that away while stopping nothing that escaping does not already stop.
 */
const SINGLE_LINE = /^[^\u0000-\u001F\u007F]*$/;
const singleLine = (max: number, label: string) =>
	z.string().trim().max(max).regex(SINGLE_LINE, `${label} cannot contain line breaks.`);

/**
 * Honeypot. Hidden from people, irresistible to the form-filling bots that
 * arrive after a post does numbers. A real submission always leaves it empty;
 * anything else is discarded without telling the sender why, since a precise
 * error is just feedback for tuning the next attempt.
 */
const honeypot = z.string().max(200).optional();

export const scanStartSchema = z
	.object({
		url: z.string().min(1),
		email: z.string().optional(),
		package: scanPackageSchema,
		/**
		 * Set by the client when the user confirms the "we test public pages
		 * only" interstitial for a web-app/auth homepage. Skips the gate's
		 * confirmation prompt on the second submit. Paid packages only.
		 */
		acknowledgePublicOnly: z.boolean().optional(),
		/**
		 * The free scan a paid order is placed from (`?from=` on /checkout). The
		 * server verifies it is a finished free scan of the same site before
		 * trusting it; its findings are then inherited into the paid report.
		 */
		sourceScanId: z.string().trim().uuid().optional(),
		/**
		 * First-touch attribution captured in the browser. Optional throughout:
		 * direct traffic genuinely has none, and a scan must never fail because
		 * analytics could not be read.
		 */
		attribution: z
			.object({
				utmSource: singleLine(120, 'utm_source').optional(),
				utmMedium: singleLine(120, 'utm_medium').optional(),
				utmCampaign: singleLine(120, 'utm_campaign').optional(),
				referrerHost: singleLine(120, 'Referrer').optional(),
				landingPath: singleLine(120, 'Landing page').optional(),
			})
			.optional(),
	})
	.superRefine((data, ctx) => {
		const emailTrim =
			typeof data.email === 'string' ? data.email.trim() : '';

		if (data.package === 'free') {
			if (emailTrim && !z.string().email().safeParse(emailTrim).success) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					message: 'Enter a valid email address.',
					path: ['email'],
				});
			}
			return;
		}

		if (!emailTrim) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: 'Email is required.',
				path: ['email'],
			});
			return;
		}
		if (!z.string().email().safeParse(emailTrim).success) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: 'Enter a valid email address.',
				path: ['email'],
			});
		}
	});




// ─── Contact form ─────────────────────────────────────────────────────────────
// Shared by the contact form (client-side validation) and the
// POST /api/contact route handler (server-side validation), so the rules can
// never drift between the two. Required fields mirror the form's "*" markers:
// first name, last name, and a valid email. Everything else is optional.
export const contactFormSchema = z.object({
	// firstName and lastName are joined into the Subject line, so both are
	// single-line.
	firstName: singleLine(80, 'First name').min(1, 'First name is required.'),
	lastName: singleLine(80, 'Last name').min(1, 'Last name is required.'),
	email: z
		.string()
		.trim()
		.min(1, 'Email is required.')
		.email('Enter a valid email address.')
		.max(160),
	// Optional context fields. Empty strings are allowed (treated as "not
	// provided"); only a max length is enforced to guard against abuse.
	websiteUrl: singleLine(300, 'Website').optional(),
	pageCount: singleLine(80, 'Page count').optional(),
	websiteType: singleLine(80, 'Website type').optional(),
	message: z.string().trim().max(4000).optional(),
	company: honeypot,
});

/**
 * Enquiry for the done-for-you manual audit offered on the result page.
 *
 * The website is not collected from the visitor — it comes from the scan they
 * are already looking at, so the form only asks for what we cannot infer.
 * WhatsApp is optional: many small-business owners prefer it to email.
 */
export const auditEnquirySchema = z.object({
	name: singleLine(120, 'Name').min(1, 'Name is required.'),
	email: z
		.string()
		.trim()
		.min(1, 'Email is required.')
		.email('Enter a valid email address.')
		.max(160),
	whatsapp: singleLine(40, 'WhatsApp number').optional(),
	/** Filled in by the page from the scan being viewed. Reaches the Subject. */
	websiteUrl: singleLine(300, 'Website').optional(),
	scanId: singleLine(64, 'Scan ID').optional(),
	/** Free-text: what they are most worried about. */
	concern: z.string().trim().max(2000).optional(),
	/** Which form sent it. Not an enum: a stale tab must never reject a real lead. */
	source: singleLine(40, 'Source').optional(),
	company: honeypot,
});

/**
 * "Hire an expert" enquiry from the PHP checker results.
 *
 * A different thing from auditEnquirySchema: that one sells the $299 manual
 * audit off a scan result. This one is someone who has just been told their
 * PHP is out of date and wants a person to deal with it. Different intent,
 * different inbox.
 *
 * Deliberately short. Everything past the third field costs conversions, and
 * the whole point is to start a conversation rather than collect a brief.
 */
export const expertEnquirySchema = z.object({
	name: singleLine(120, 'Name').min(1, 'Name is required.'),
	email: z
		.string()
		.trim()
		.min(1, 'Email is required.')
		.email('Enter a valid email address.')
		.max(160),
	/** Prefilled from the check they just ran, but editable. Reaches the Subject. */
	websiteUrl: singleLine(300, 'Website').min(1, 'Website is required.'),
	/** Optional one-liner, so the reply can be useful rather than "what do you need?". */
	need: singleLine(300, 'Note').optional(),
	/** Carried through from the check, for context in the alert. Never shown to them. */
	detectedPhp: singleLine(40, 'PHP version').optional(),
	detectedHost: singleLine(80, 'Host').optional(),
	company: honeypot,
});

export type ExpertEnquiryData = z.infer<typeof expertEnquirySchema>;

/**
 * Enquiry from the QA cost calculator.
 *
 * The highest-value lead this site can produce. Everything else here sells a
 * one-time report measured in tens of dollars; this one arrives from someone
 * who has just been shown a four-figure quote and pressed on anyway.
 *
 * The four estimate fields are carried from the calculator, not typed, so the
 * reply can open with the quote they already saw instead of asking them to
 * describe their project twice. They are plain strings rather than the shared
 * union types on purpose: a stale enum in a browser tab must not be able to
 * reject a real lead, and nothing downstream branches on their value.
 */
export const qaEnquirySchema = z.object({
	name: singleLine(120, 'Name').min(1, 'Name is required.'),
	email: z
		.string()
		.trim()
		.min(1, 'Email is required.')
		.email('Enter a valid email address.')
		.max(160),
	/** Optional: plenty of real enquiries arrive before anything is deployed. */
	websiteUrl: singleLine(300, 'Website').optional(),
	/** Optional one-liner about the project, so the first reply can be useful. */
	note: singleLine(600, 'Note').optional(),
	/** What they chose in the calculator, and the band they were shown. */
	estimateKind: singleLine(40, 'Project type').optional(),
	estimateSize: singleLine(40, 'Project size').optional(),
	estimateEngagement: singleLine(40, 'Engagement').optional(),
	estimateCoverage: singleLine(40, 'Coverage').optional(),
	estimateQuoted: singleLine(60, 'Quoted range').optional(),
	company: honeypot,
});

export type QaEnquiryData = z.infer<typeof qaEnquirySchema>;

export type ScanPackage = z.infer<typeof scanPackageSchema>;
export type WebsiteType = z.infer<typeof websiteTypeSchema>;
export type ScanStatus = z.infer<typeof scanStatusSchema>;
export type ContactFormData = z.infer<typeof contactFormSchema>;
export type AuditEnquiryData = z.infer<typeof auditEnquirySchema>;

