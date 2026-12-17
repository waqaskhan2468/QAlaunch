/**
 * robots.txt, read the way crawlers read it (RFC 9309).
 *
 * Two rules matter and both are easy to get wrong:
 *  - A crawler obeys the group naming it and ignores `*` entirely when such a
 *    group exists. "User-agent: GPTBot / Disallow: /" blocks GPTBot even if
 *    the `*` group allows everything, and the reverse is equally true.
 *  - Inside a group the LONGEST matching path wins, and Allow beats Disallow
 *    on a tie. "Disallow: /" plus "Allow: /$" leaves the homepage open.
 */

type Rule = { allow: boolean; path: string };
type Group = { agents: string[]; rules: Rule[] };

export type Robots = { groups: Group[]; sitemaps: string[] };

export function parseRobots(text: string): Robots {
	const groups: Group[] = [];
	const sitemaps: string[] = [];
	let current: Group | null = null;
	let lastWasAgent = false;

	for (const rawLine of text.split(/\r?\n/)) {
		const line = rawLine.replace(/#.*$/, '').trim();
		if (!line) continue;
		const idx = line.indexOf(':');
		if (idx === -1) continue;
		const field = line.slice(0, idx).trim().toLowerCase();
		const value = line.slice(idx + 1).trim();

		if (field === 'sitemap') {
			if (value) sitemaps.push(value);
			continue;
		}
		if (field === 'user-agent') {
			// Consecutive user-agent lines share one group.
			if (!current || !lastWasAgent) {
				current = { agents: [], rules: [] };
				groups.push(current);
			}
			current.agents.push(value.toLowerCase());
			lastWasAgent = true;
			continue;
		}
		if ((field === 'allow' || field === 'disallow') && current) {
			// An empty Disallow means "nothing is disallowed".
			if (value) current.rules.push({ allow: field === 'allow', path: value });
			lastWasAgent = false;
			continue;
		}
		lastWasAgent = false;
	}
	return { groups, sitemaps };
}

function pathMatches(pattern: string, path: string): boolean {
	// Matched by hand, never by building a regular expression. The pattern comes
	// from a robots.txt we do not control: "/*a*a*a*a*a*a*a*a$" turned into a
	// regex takes minutes against a long path, and one such file could pin a
	// server for the whole request. This walk is linear.
	const anchored = pattern.endsWith('$');
	const parts = (anchored ? pattern.slice(0, -1) : pattern).split('*');

	if (!path.startsWith(parts[0])) return false;
	let pos = parts[0].length;
	if (parts.length === 1) return anchored ? pos === path.length : true;

	for (let i = 1; i < parts.length; i += 1) {
		const part = parts[i];
		if (i === parts.length - 1 && anchored) {
			return path.length - part.length >= pos && path.endsWith(part);
		}
		const at = path.indexOf(part, pos);
		if (at < 0) return false;
		pos = at + part.length;
	}
	return true;
}

export type RobotsVerdict = {
	allowed: boolean;
	/** Which group decided: the crawler's own name, "*", or none at all. */
	decidedBy: 'named' | 'wildcard' | 'none';
	/** The rule line that decided, for showing the visitor. */
	rule: string | null;
};

/**
 * Whether `agent` may fetch `path`. `agent` is the product token a crawler
 * announces ("GPTBot"), matched case-insensitively against group names.
 */
export function robotsVerdict(robots: Robots, agent: string, path = '/'): RobotsVerdict {
	const token = agent.toLowerCase();
	const named = robots.groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)));
	const wildcard = robots.groups.filter((g) => g.agents.includes('*'));
	const chosen = named.length > 0 ? named : wildcard;
	const decidedBy: RobotsVerdict['decidedBy'] =
		named.length > 0 ? 'named' : wildcard.length > 0 ? 'wildcard' : 'none';

	let best: Rule | null = null;
	for (const group of chosen) {
		for (const rule of group.rules) {
			if (!pathMatches(rule.path, path)) continue;
			if (
				!best ||
				rule.path.length > best.path.length ||
				(rule.path.length === best.path.length && rule.allow && !best.allow)
			) {
				best = rule;
			}
		}
	}

	if (!best) return { allowed: true, decidedBy, rule: null };
	return {
		allowed: best.allow,
		decidedBy,
		rule: `${best.allow ? 'Allow' : 'Disallow'}: ${best.path}`,
	};
}
