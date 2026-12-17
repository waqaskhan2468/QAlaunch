"use client"

import { motion } from "motion/react"

import { fadeUp, stagger } from "@/components/motion/primitives"
import { formatPackagePrice } from "@/components/pricing/pricing-plans"

const steps = [
  {
    n: 1,
    title: "Enter Your Website URL",
    description:
      'Paste your URL above and click "Test My Website". We check the site loads and can be tested before you are asked for anything. No account, no setup.',
  },
  {
    n: 2,
    title: "Choose How Much to Test",
    description:
      `Pick your homepage, up to 5 pages or up to 10. One-time payment from ${formatPackagePrice('basic')}, no subscription. Testing starts the moment payment completes.`,
  },
  {
    n: 3,
    title: "Get Your Report",
    description:
      `In about 5 minutes you get every issue with where it is, how to fix it, and screenshot evidence wherever the scanner could pinpoint it — as a PDF and a web link. Full refund if it can't be delivered.`,
  },
]

/**
 * Dark "3-step" section. The connector line draws in on scroll, then each
 * numbered step pops in with a spring and tilts on hover.
 */
export function HowItWorks() {
  return (
    <section className="bg-slate-deep px-5 py-20 md:px-12 md:py-24">
      <div className="mx-auto max-w-6xl">
        <motion.h2
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="mb-14 text-center font-heading text-[clamp(1.75rem,3.6vw,2.5rem)] font-black leading-tight tracking-[-0.02em] text-white text-balance"
        >
          From URL to expert audit report in 3 steps
        </motion.h2>

        <motion.div
          className="relative grid gap-12 md:grid-cols-3 md:gap-0"
          variants={stagger(0.2, 0.2)}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
        >
          {/* Connector line — a simple straight rule that draws in on scroll */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute left-[16.7%] right-[16.7%] top-[32px] hidden h-px origin-left bg-white/20 md:block"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ delay: 0.3, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />

          {steps.map((step) => (
            <motion.div
              key={step.n}
              variants={fadeUp}
              className="group relative px-4 text-center"
            >
              <motion.div
                whileHover={{ y: -6, scale: 1.06 }}
                transition={{ type: "spring", stiffness: 300, damping: 18 }}
                className="relative z-10 mb-5 inline-block bg-slate-deep px-3 font-heading text-6xl font-black leading-none tracking-[-0.02em] text-accent-bright"
              >
                {step.n}
              </motion.div>
              <h3 className="mb-2 font-heading text-lg font-extrabold text-white">
                {step.title}
              </h3>
              <p className="mx-auto max-w-xs text-sm leading-relaxed text-white/55">
                {step.description}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
