"use client";

import { useEffect } from "react";

const ROWS: { size: string; chest: number; length: number; sleeve: number }[] = [
  { size: "S", chest: 40, length: 27.5, sleeve: 8.5 },
  { size: "M", chest: 42, length: 28.5, sleeve: 9 },
  { size: "L", chest: 44, length: 29.5, sleeve: 9.5 },
  { size: "XL", chest: 46, length: 30.5, sleeve: 10 },
  { size: "2XL", chest: 48, length: 31.5, sleeve: 10.5 },
];

const cm = (inches: number) => Math.round(inches * 2.54);

export default function SizeGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[75] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Size guide">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-fade" onClick={onClose} />
      <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] bg-[#faf7f5] shadow-2xl animate-pop sm:rounded-[28px]">
        <div className="flex items-start justify-between gap-4 border-b border-black/10 px-6 pb-4 pt-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-black/40">Heavyweight tee</p>
            <h3 className="font-display text-2xl font-bold">Size guide</h3>
          </div>
          <button onClick={onClose} aria-label="Close size guide" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-black/15 text-sm transition hover:bg-black hover:text-white">
            ✕
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          <div className="rounded-2xl bg-[#d1322f] text-white/50 px-4 py-3 text-sm font-medium">
            <strong>Boxy oversized fit.</strong> True to size for the intended look — size down one for a regular fit.
          </div>

          <table className="mt-5 w-full overflow-hidden rounded-2xl border border-black/10 bg-white text-sm">
            <thead>
              <tr className="bg-[#f1ece9] text-left text-[11px] uppercase tracking-[0.1em] text-black/50">
                <th className="p-3 font-bold">Size</th>
                <th className="p-3 font-bold">Chest</th>
                <th className="p-3 font-bold">Length</th>
                <th className="p-3 font-bold">Sleeve</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {ROWS.map((r) => (
                <tr key={r.size}>
                  <td className="p-3 font-bold">{r.size}</td>
                  <td className="p-3">
                    {r.chest}" <span className="text-black/40">/ {cm(r.chest)}cm</span>
                  </td>
                  <td className="p-3">
                    {r.length}" <span className="text-black/40">/ {cm(r.length)}cm</span>
                  </td>
                  <td className="p-3">
                    {r.sleeve}" <span className="text-black/40">/ {cm(r.sleeve)}cm</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-5 grid gap-3 text-sm">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-black/40">How to measure</p>
            <div className="space-y-2 text-black/70">
              <p>
                <strong className="text-black">Chest</strong> — lay the tee flat, measure pit to pit, then double it.
              </p>
              <p>
                <strong className="text-black">Length</strong> — from the highest point of the shoulder straight down to the hem.
              </p>
              <p>
                <strong className="text-black">Sleeve</strong> — from the shoulder seam to the cuff edge.
              </p>
            </div>
            <p className="rounded-2xl border border-black/10 bg-white px-4 py-3 text-black/60">
              Measurements are taken flat and may vary up to 0.5". Model is 5&apos;9&quot; / 175cm and wears a size M for the oversized look.
            </p>
            <p className="text-xs text-black/40">Still unsure? Email us at hello@gearandwear.com — we answer within a day.</p>
          </div>
        </div>

        <div className="border-t border-black/10 px-6 py-4">
          <button onClick={onClose} className="w-full rounded-full bg-[#1a1414] py-3.5 text-sm font-bold text-white transition hover:bg-black/85">
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
