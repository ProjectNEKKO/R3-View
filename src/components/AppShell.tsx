"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { CockpitBackground } from "@/components/CockpitBackground";

const navItems = [
  { href: "/", label: "Overview" },
  { href: "/flashcards", label: "Flashcards" },
  { href: "/drills/subnetting", label: "Subnetting" },
  { href: "/drills/cheat-sheet", label: "Cheat Sheet" },
  { href: "/labs", label: "Lab Runbook" },
  { href: "/quiz", label: "Quick 10" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();

  return (
    <div className="relative min-h-screen flex flex-col text-[var(--foreground)]">
      <CockpitBackground />

      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--surface)]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-6 px-4 sm:px-6">
          <Link
            href="/"
            className="py-3.5 text-sm font-semibold tracking-tight text-[var(--foreground)]"
          >
            Cert Command Center
          </Link>

          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
            {navItems.map(({ href, label }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative px-2.5 py-3.5 text-xs font-medium transition-colors ${
                    active
                      ? "text-[var(--foreground)]"
                      : "text-[var(--muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <span>{label}</span>
                  {active && (
                    <motion.span
                      layoutId="nav-underline"
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 34 }
                      }
                      className="absolute inset-x-2 -bottom-px h-0.5 bg-[var(--foreground)]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        {children}
      </main>
    </div>
  );
}
