"use client"

import { useState } from "react"
import { ArrowRight } from "lucide-react"

import { formatPackagePrice } from "@/components/pricing/pricing-plans"
import { useSitePaywall } from "@/components/paywall/site-paywall"

/**
 * Site-test box for the /fix, /tools, platform and compare pages.
 *
 * Same path as the homepage hero: the address is checked (free, one plain
 * fetch) and the plan picker opens with it carried through. The scan itself
 * starts after payment. See components/paywall/site-paywall.tsx for why the
 * free preview scan this box used to start was switched off.
 */
export function ScanBox({
	heading = "Test your site for this now",
	note,
	tone = "light",
}: {
	heading?: string
	note?: string
	tone?: "light" | "dark"
}) {
	const [url, setUrl] = useState("")
	const paywall = useSitePaywall()
	const isStarting = paywall.isChecking
	const error = paywall.error

	const submit = (e: React.FormEvent) => {
		e.preventDefault()
		void paywall.start(url)
	}

	const dark = tone === "dark"

	return (
		<form
			onSubmit={submit}
			className={dark ? "bg-[#0f1a2e] border border-[#22304a] p-5 md:p-6" : "bg-[#eef6f0] border border-[#d1e9d9] p-5 md:p-6"}>
			<label
				htmlFor="seo-scan-url"
				className={`block font-bold text-lg mb-3 ${dark ? "text-white" : "text-[#09111f]"}`}>
				{heading}
			</label>
			<div className="flex flex-col sm:flex-row gap-2">
				<input
					id="seo-scan-url"
					type="text"
					inputMode="url"
					autoComplete="url"
					placeholder="yourwebsite.com"
					value={url}
					onChange={(e) => setUrl(e.target.value)}
					className="flex-1 min-w-0 border border-[#cfd6e0] bg-white px-4 py-3 text-[15px] text-[#09111f] outline-none focus:border-[#16a34a] focus:ring-2 focus:ring-[#16a34a]/20"
				/>
				<button
					type="submit"
					disabled={isStarting}
					className="inline-flex items-center justify-center gap-2 bg-[#22c55e] text-[#06140d] font-bold px-5 py-3 text-sm hover:bg-[#16a34a] transition-colors disabled:opacity-60 whitespace-nowrap">
					{isStarting ? "Checking…" : "Test my site"}
					{!isStarting && <ArrowRight className="size-4" aria-hidden />}
				</button>
			</div>
			{error ? (
				<p role="alert" className="mt-2 text-sm font-semibold text-[#dc2626]">
					{error}
				</p>
			) : null}
			<p className={`mt-3 text-xs ${dark ? "text-[#8a96ad]" : "text-[#5b6472]"}`}>
				{note ??
					`Opens your site in a real browser at desktop and phone size. One-time payment from ${formatPackagePrice("basic")}, no signup, report in about 5 minutes.`}
			</p>
			{paywall.dialog}
		</form>
	)
}
