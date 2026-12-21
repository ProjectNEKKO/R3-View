"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";

export interface ConfirmDialogProps {
  open: boolean;
  eyebrow: string;
  title: string;
  description: string;
  detail?: string;
  confirmLabel: string;
  tone?: "danger" | "default";
  isSubmitting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  eyebrow,
  title,
  description,
  detail,
  confirmLabel,
  tone = "default",
  isSubmitting = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const prefersReduced = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    // Default focus to Cancel so pressing Enter accidentally doesn't confirm destructive actions.
    const focusTimer = window.requestAnimationFrame(() => {
      cancelBtnRef.current?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!isSubmitting) onCancel();
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, isSubmitting, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="confirm-dialog-backdrop"
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={() => {
            if (!isSubmitting) onCancel();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--foreground)]/35 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            ref={dialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            aria-describedby="confirm-dialog-desc"
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-muted)]/55 px-5 py-3">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    tone === "danger"
                      ? "bg-[var(--accent-aws)]"
                      : "bg-[var(--foreground)]"
                  }`}
                />
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                  {eyebrow}
                </span>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onCancel}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 px-5 py-4">
              <h2
                id="confirm-dialog-title"
                className="text-base font-semibold tracking-tight text-[var(--foreground)]"
              >
                {title}
              </h2>
              <p
                id="confirm-dialog-desc"
                className="text-sm leading-relaxed text-[var(--muted)]"
              >
                {description}
              </p>
              {detail && (
                <p className="break-words rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 font-mono text-xs text-[var(--foreground)]">
                  {detail}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--surface-muted)]/30 px-5 py-3">
              <button
                ref={cancelBtnRef}
                type="button"
                disabled={isSubmitting}
                onClick={onCancel}
                className="inline-flex min-h-[42px] items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onConfirm}
                className={`inline-flex min-h-[42px] items-center rounded-md px-4 py-2 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-40 ${
                  tone === "danger"
                    ? "bg-[var(--accent-aws)] text-white"
                    : "bg-[var(--foreground)] text-[var(--surface)]"
                }`}
              >
                {isSubmitting ? "Working..." : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
