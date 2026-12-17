"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";

const modules = [
  {
    href: "/flashcards",
    title: "Unified Spaced-Repetition Deck",
    domain: "CCNA · AWS",
    domainColor: "text-[var(--accent-ccna)]",
    description:
      "SM-2 queue combining Cisco IOS and AWS CLF-C02 with typed Command/Service Match.",
    shortcut: "Space / 1–4",
  },
  {
    href: "/drills/subnetting",
    title: "Subnetting Speed Trainer",
    domain: "CCNA Drill",
    domainColor: "text-[var(--accent-drill)]",
    description:
      "Timed IPv4/CIDR solver for Network ID, Broadcast, Usable Range, and Wildcard Mask.",
    shortcut: "Timed",
  },
  {
    href: "/labs",
    title: "Lab Runbook & AWS Hygiene",
    domain: "Packet Tracer · AWS",
    domainColor: "text-[var(--accent-aws)]",
    description:
      "Symptom-to-verification logs with sts caller-identity and teardown checklist.",
    shortcut: "Runbook",
  },
  {
    href: "/drills/cheat-sheet",
    title: "CLI & Reference Cheat Sheet",
    domain: "Reference",
    domainColor: "text-[var(--muted)]",
    description:
      "Searchable IOS show commands, Administrative Distance values, ports, and wireless.",
    shortcut: "Search",
  },
  {
    href: "/quiz",
    title: "Weak-Area Quick 10",
    domain: "Mock Drill",
    domainColor: "text-[var(--accent-aws)]",
    description:
      "Pulls 10 questions strictly from missed Jeremy's IT Lab and Stephane Maarek items.",
    shortcut: "10 Qs",
  },
];

export function DashboardCockpit() {
  const prefersReduced = useReducedMotion();

  return (
    <div className="space-y-10">
      {/* Editorial header */}
      <motion.section
        initial={prefersReduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end"
      >
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Study Workspace
          </h1>
          <p className="max-w-xl text-sm text-[var(--muted)]">
            Cisco CCNA and AWS CLF-C02 preparation—flashcards, timed subnetting,
            lab runbooks, and weak-area drills.
          </p>
        </div>

        <Link
          href="/flashcards"
          className="inline-flex items-center gap-2 self-start rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90 sm:self-auto"
        >
          <span>Open Review Queue</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </motion.section>

      {/* Main workbench split: clean index table + study cadence */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section aria-label="Study modules" className="lg:col-span-8">
          <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
            <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 px-4 py-2.5 text-xs font-medium text-[var(--muted)]">
              Modules
            </div>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {modules.map(({ href, title, domain, domainColor, description, shortcut }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="group flex items-start justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-[var(--surface-muted)]/45"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="text-sm font-medium text-[var(--foreground)] group-hover:underline">
                          {title}
                        </span>
                        <span className={`font-mono text-[11px] font-medium ${domainColor}`}>
                          {domain}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--muted)]">
                        {description}
                      </p>
                    </div>
                    <span className="shrink-0 pt-0.5 font-mono text-[11px] text-[var(--muted)]">
                      {shortcut}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <aside aria-label="Study cadence" className="space-y-4 lg:col-span-4">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
            <h2 className="text-xs font-medium text-[var(--muted)]">
              Weekly Split
            </h2>
            <dl className="mt-3 divide-y divide-[var(--border-subtle)] text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="font-mono text-[var(--accent-ccna)]">Mon – Fri</dt>
                <dd className="font-medium text-[var(--foreground)]">CCNA Labs &amp; Drills</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="font-mono text-[var(--accent-aws)]">Sat – Sun</dt>
                <dd className="font-medium text-[var(--foreground)]">AWS CLF-C02 Blocks</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
