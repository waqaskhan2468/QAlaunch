import type { Metadata } from "next"
import Link from "next/link"

import { SiteNav } from "@/components/site/site-nav"
import { SiteFooter } from "@/components/site/site-footer"
import { TOOLS } from "@/lib/seo-pages/tools"

export const metadata: Metadata = {
	alternates: { canonical: "/tools" },
	title: "Website Testing Tools",
	description:
		"Website testing tools: real-browser checks for forms, buttons and mobile layout, plus free instant checks for launch readiness, Google indexing and AI crawlers.",
}

const FREE_CHECKS = [
	{ href: "/website-launch-checker", name: "Website launch checker", text: "The pre-launch checklist run for you: noindex left on, redirects, link previews, 404 handling, exposed keys." },
	{ href: "/ai-app-checker", name: "AI-built app checker", text: "For Lovable, Bolt, v0, Base44 and Replit apps: template defaults, empty pages without JavaScript, keys in the bundle." },
	{ href: "/google-index-checker", name: "Why is my site not on Google?", text: "Reads the instructions your page gives Google and shows which one is keeping it out." },
	{ href: "/ai-crawler-checker", name: "Can ChatGPT see my website?", text: "Which AI crawlers your robots.txt allows or blocks, and whether there is anything for them to read." },
	{ href: "/website-qa-checklist", name: "Website QA checklist", text: "An interactive checklist that fills in its own automatic items. Download as a spreadsheet or PDF." },
	{ href: "/wordpress-checker", name: "WordPress site checker", text: "WordPress, PHP and plugin versions a site reveals, and whether they are still supported." },
	{ href: "/php-version-checker", name: "PHP version checker", text: "Which PHP version a site runs and when its security support ends." },
]

export default function ToolsIndexPage() {
	return (
		<>
			<SiteNav />
			<main className="bg-white min-h-screen pt-16">
				<div className="max-w-3xl mx-auto px-6 py-14">
					<h1 className="text-3xl md:text-4xl font-extrabold leading-tight tracking-tight mb-4 text-[#09111f]">
						Website testing tools
					</h1>
					<p className="text-[#3b4253] text-lg leading-relaxed mb-10 max-w-2xl">
						Every tool runs the same real-browser scan: your site opened on desktop and phone, clicked through like a
						visitor would. Pick the one that matches what you&apos;re worried about.
					</p>
					<div className="grid gap-4 md:grid-cols-2">
						{TOOLS.map((t) => (
							<Link key={t.slug} href={`/tools/${t.slug}`} className="block border border-[#e3e5ea] p-5 hover:border-[#16a34a]">
								<h2 className="font-bold text-[#09111f] mb-1">{t.h1}</h2>
								<p className="text-sm text-[#5b6472] leading-relaxed">{t.description}</p>
							</Link>
						))}
					</div>
					<h2 className="text-2xl font-bold text-[#09111f] mt-14 mb-2">Free instant checks</h2>
					<p className="text-[#3b4253] leading-relaxed mb-6 max-w-2xl">
						These read what your server sends, in a few seconds, with no signup. They do not open a browser,
						and each one tells you what it could not test.
					</p>
					<div className="grid gap-4 md:grid-cols-2">
						{FREE_CHECKS.map((t) => (
							<Link key={t.href} href={t.href} className="block border border-[#e3e5ea] p-5 hover:border-[#16a34a]">
								<h3 className="font-bold text-[#09111f] mb-1">{t.name}</h3>
								<p className="text-sm text-[#5b6472] leading-relaxed">{t.text}</p>
							</Link>
						))}
					</div>
					<p className="mt-10 text-sm text-[#5b6472]">
						Looking for a specific problem? Browse the{" "}
						<Link href="/fix" className="text-[#16a34a] font-semibold hover:underline">
							fix guides
						</Link>
						.
					</p>
				</div>
			</main>
			<SiteFooter />
		</>
	)
}
