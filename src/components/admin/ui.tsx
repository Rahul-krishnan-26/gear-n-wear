"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { STATUS_STYLES, statusLabel } from "./types";

const fieldBase =
  "rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm outline-none transition placeholder:text-black/30 focus:border-black focus:ring-2 focus:ring-black/5 disabled:bg-black/[0.03] disabled:text-black/50";
/** Full-width text inputs, textareas and form selects. */
export const inputCls = `w-full ${fieldBase}`;
/** Compact selects for toolbars — deliberately NOT full width so filters sit in one row. */
export const selectCls = `w-auto max-w-full cursor-pointer font-medium ${fieldBase}`;
export const labelCls = "text-[11px] font-bold uppercase tracking-[0.12em] text-black/50";

/** Formats paise as Indian Rupees using the lakh/crore digit grouping. */
export function money(paise: number | null | undefined) {
  const n = typeof paise === "number" && Number.isFinite(paise) ? paise : 0;
  return `₹${(n / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Converts paise to a plain rupee string for form inputs ("1299.00"). */
export function toDollars(paise: number | null | undefined) {
  return typeof paise === "number" && Number.isFinite(paise) ? (paise / 100).toFixed(2) : "";
}

/** Parses a rupee input ("₹1,299.50") into paise. */
export function toCents(v: string | number) {
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

export function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export function fmtTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} IST`;
}

export function Field({ label, htmlFor, hint, className = "", children }: { label: string; htmlFor?: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      {htmlFor ? <label className={labelCls} htmlFor={htmlFor}>{label}</label> : <span className={labelCls}>{label}</span>}
      <div className="mt-1.5">{children}</div>
      {hint && <p className="mt-1 text-xs text-black/40">{hint}</p>}
    </div>
  );
}

export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
      <span aria-hidden>⚠️</span>
      <span>{message}</span>
    </div>
  );
}

export function FormActions({ busy, submitLabel, onCancel }: { busy: boolean; submitLabel: string; onCancel: () => void }) {
  // Sticks to the bottom of the dialog's scroll area. The scroll area has no bottom
  // padding, so nothing can peek out underneath this bar.
  return (
    <div className="sticky bottom-0 z-10 -mx-6 mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4">
      <button type="button" onClick={onCancel} disabled={busy} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold transition hover:border-black disabled:opacity-50">
        Cancel
      </button>
      <button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-60">
        {busy ? "Saving…" : submitLabel}
      </button>
    </div>
  );
}

// ---- Dialog bookkeeping shared by every open dialog ----
// A lock COUNTER (instead of each dialog saving/restoring the previous value)
// guarantees the page unlocks when the LAST dialog closes, whatever order
// dialogs close in. The stack makes Escape close only the topmost dialog.
let scrollLocks = 0;
let dialogSeq = 0;
const dialogStack: number[] = [];

function lockScroll() {
  scrollLocks += 1;
  if (scrollLocks === 1) document.body.style.overflow = "hidden";
}
function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) document.body.style.overflow = "";
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  size = "md",
  layer = "base",
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  layer?: "base" | "top";
}) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const id = ++dialogSeq;
    dialogStack.push(id);
    lockScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dialogStack[dialogStack.length - 1] === id) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = dialogStack.indexOf(id);
      if (i !== -1) dialogStack.splice(i, 1);
      unlockScroll();
    };
  }, []);

  const width = size === "sm" ? "sm:max-w-md" : size === "lg" ? "sm:max-w-4xl" : "sm:max-w-2xl";
  return (
    <div className={`fixed inset-0 ${layer === "top" ? "z-[95]" : "z-[80]"} flex items-end justify-center sm:items-center sm:p-4`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-fade" onClick={() => closeRef.current()} />
      <div className={`relative flex max-h-[94vh] w-full ${width} flex-col overflow-hidden rounded-t-[24px] bg-[#faf7f5] shadow-2xl animate-pop sm:rounded-[24px]`}>
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-black/10 px-6 pb-4 pt-6">
          <div className="min-w-0">
            <h3 className="font-display text-xl font-bold">{title}</h3>
            {subtitle && <p className="mt-0.5 truncate text-sm text-black/50">{subtitle}</p>}
          </div>
          <button type="button" onClick={() => closeRef.current()} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-black/15 text-sm transition hover:bg-black hover:text-white">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Delete",
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal title={title} onClose={() => (busy ? undefined : onCancel())} size="sm" layer="top">
      <div className="pb-6 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-50 text-2xl">🗑️</div>
        <p className="mt-4 break-words text-sm text-black/70">{message}</p>
        <p className="mt-2 text-xs font-semibold text-red-600">This can&apos;t be undone.</p>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="flex-1 rounded-full border border-black/15 bg-white py-3 text-sm font-bold disabled:opacity-50">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className="flex-1 rounded-full bg-red-600 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60">
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export type Toast = { id: number; kind: "success" | "error" | "info"; message: string };

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  // Bottom-right so notifications never cover the Refresh / New buttons in the top bar.
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,380px)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === "error" ? "alert" : "status"}
          className={`pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 shadow-xl animate-pop ${
            t.kind === "error" ? "bg-red-600 text-white" : t.kind === "success" ? "bg-[#d1322f] text-white" : "bg-[#1a1414] text-white"
          }`}
        >
          <span className="mt-0.5" aria-hidden>
            {t.kind === "error" ? "⚠️" : t.kind === "success" ? "✓" : "ℹ"}
          </span>
          <p className="flex-1 text-sm font-semibold">{t.message}</p>
          <button type="button" onClick={() => onDismiss(t.id)} className="opacity-60 transition hover:opacity-100" aria-label="Dismiss">
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${STATUS_STYLES[status] ?? "bg-black/5 text-black/60"}`}>
      {statusLabel(status)}
    </span>
  );
}

export function Stars({ value, className = "text-sm" }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className={`${className} whitespace-nowrap tracking-tight`} aria-label={`${value} out of 5 stars`}>
      <span className="text-[#1a1414]">{"★".repeat(v)}</span>
      <span className="text-black/15">{"★".repeat(5 - v)}</span>
    </span>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-16 text-center">
      <p className="text-4xl">{icon}</p>
      <p className="mt-3 font-display text-lg font-bold">{title}</p>
      {text && <p className="mt-1 text-sm text-black/50">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StatCard({ label, value, sub, accent, onClick }: { label: string; value: string; sub?: string; accent?: boolean; onClick?: () => void }) {
  const cls = `rounded-2xl border p-4 text-left transition ${accent ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/10 bg-white"} ${
    onClick ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-lg" : ""
  }`;
  const inner = (
    <>
      <p className={`text-[10px] font-bold uppercase tracking-[0.16em] ${accent ? "text-white/50" : "text-black/40"}`}>{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold">{value}</p>
      {sub && <p className={`mt-0.5 text-xs ${accent ? "text-white/60" : "text-black/50"}`}>{sub}</p>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
