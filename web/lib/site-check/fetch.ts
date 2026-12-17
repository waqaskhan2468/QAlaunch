import { Agent, fetch as undiciFetch } from 'undici';

import { isPrivateUrl, resolvesToPrivateAddress } from '@/lib/utils/url';

/**
 * The only way the free checkers touch someone's site.
 *
 * Plain HTTP requests, nothing else: no headless browser, no AI call. That is
 * the whole cost model of these tools (each use is a handful of requests) and
 * also their honest limit, which every result page states: a fetch shows what
 * a crawler or a link preview receives, not what a visitor sees after the
 * page's JavaScript runs.
 *
 * Redirects are followed by hand so every hop is checked. `redirect: "follow"`
 * would let a public address bounce this server to a private one after the
 * first check passed.
 */

const TIMEOUT_MS = 9_000;
const MAX_REDIRECTS = 5;

/** Same plain browser UA the PHP checker uses; see app/api/php-check. */
const USER_AGENT =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const agent = new Agent({ connectTimeout: TIMEOUT_MS });

export type Hop = { url: string; status: number };

export type FetchResult =
	| {
			ok: true;
			chain: Hop[];
			finalUrl: string;
			status: number;
			headers: Record<string, string>;
			body: string;
			/** True when the body was cut at maxBytes. */
			truncated: boolean;
	  }
	| { ok: false; reason: 'private' | 'unreachable' | 'too_many_redirects'; chain: Hop[] };

async function isSafe(url: string): Promise<boolean> {
	if (!/^https?:\/\//i.test(url)) return false;
	if (isPrivateUrl(url)) return false;
	return !(await resolvesToPrivateAddress(url));
}

export async function safeFetch(
	startUrl: string,
	opts: { maxBytes?: number; method?: 'GET' | 'HEAD'; accept?: string } = {},
): Promise<FetchResult> {
	const maxBytes = opts.maxBytes ?? 512 * 1024;
	const chain: Hop[] = [];
	let current = startUrl;

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

	try {
		for (let i = 0; i <= MAX_REDIRECTS; i += 1) {
			if (!(await isSafe(current))) return { ok: false, reason: 'private', chain };

			const res = await undiciFetch(current, {
				method: opts.method ?? 'GET',
				signal: controller.signal as AbortSignal,
				dispatcher: agent,
				redirect: 'manual',
				headers: {
					'User-Agent': USER_AGENT,
					Accept: opts.accept ?? 'text/html,application/xhtml+xml,*/*;q=0.8',
					'Accept-Language': 'en',
				},
			});

			chain.push({ url: current, status: res.status });

			const location = res.headers.get('location');
			if (res.status >= 300 && res.status < 400 && location) {
				await res.body?.cancel().catch(() => {});
				try {
					current = new URL(location, current).toString();
				} catch {
					return { ok: false, reason: 'unreachable', chain };
				}
				continue;
			}

			const headers: Record<string, string> = {};
			res.headers.forEach((value, key) => {
				headers[key.toLowerCase()] = value;
			});

			let body = '';
			let truncated = false;
			if (res.body && (opts.method ?? 'GET') === 'GET') {
				const reader = res.body.getReader();
				const decoder = new TextDecoder();
				let total = 0;
				for (;;) {
					const { done, value } = await reader.read();
					if (done) break;
					total += value.byteLength;
					body += decoder.decode(value, { stream: true });
					if (total >= maxBytes) {
						truncated = true;
						break;
					}
				}
				await reader.cancel().catch(() => {});
			} else {
				await res.body?.cancel().catch(() => {});
			}

			return { ok: true, chain, finalUrl: current, status: res.status, headers, body, truncated };
		}
		return { ok: false, reason: 'too_many_redirects', chain };
	} catch {
		return { ok: false, reason: 'unreachable', chain };
	} finally {
		clearTimeout(timer);
	}
}
