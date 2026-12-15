"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatPrice } from "@/lib/utils";

type Item = { name: string; city: string; product: string; slug: string; image: string; priceCents: number; minutesAgo: number };

const FIRST_DELAY_MS = 6000;
const VISIBLE_MS = 6000;
const GAP_MS = 16000;
const MAX_SHOWN = 4;

function ago(minutes: number) {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)}h ago`;
}

/** Small bottom-left "someone just bought…" card. Only on the storefront —
 *  it lives inside the store layout, so the admin never shows it. */
export default function SocialProof() {
  const [items, setItems] = useState<Item[]>([]);
  const [current, setCurrent] = useState<Item | null>(null);
  const [visible, setVisible] = useState(false);
  const index = useRef(0);
  const shown = useRef(0);

  useEffect(() => {
    fetch("/api/social-proof")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.items)) setItems(d.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (items.length === 0) return;
    let hideTimer = 0;
    let showTimer = 0;

    const cycle = () => {
      if (document.hidden || shown.current >= MAX_SHOWN) {
        showTimer = window.setTimeout(cycle, 12000);
        return;
      }
      const item = items[index.current % items.length];
      index.current += 1;
      shown.current += 1;
      setCurrent(item);
      setVisible(true);
      hideTimer = window.setTimeout(() => setVisible(false), VISIBLE_MS);
      showTimer = window.setTimeout(cycle, VISIBLE_MS + GAP_MS);
    };

    showTimer = window.setTimeout(cycle, FIRST_DELAY_MS);
    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(showTimer);
    };
  }, [items]);

  if (!current || !visible) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 left-4 z-[45] w-[min(88vw,340px)] animate-slide-left motion-reduce:animate-none"
    >
      <Link
        href={`/product/${current.slug}`}
        className="flex items-center gap-3 rounded-2xl border border-black/10 bg-white/95 p-3 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.4)] backdrop-blur transition hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-16px_rgba(0,0,0,0.45)]"
      >
        {current.image ? (
          <img src={current.image} alt="" className="h-14 w-12 shrink-0 rounded-xl bg-[#f1ece9] object-cover" />
        ) : (
          <span className="grid h-14 w-12 shrink-0 place-items-center rounded-xl bg-[#f1ece9] text-lg">👕</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-black/45">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#d1322f] text-white ring-1 ring-black/20" />
            Just purchased
          </span>
          <span className="mt-0.5 block truncate text-sm font-semibold">
            {current.name} in {current.city}
          </span>
          <span className="block truncate text-xs text-black/50">
            {current.product} · {formatPrice(current.priceCents)} · {ago(current.minutesAgo)}
          </span>
        </span>
        <span aria-hidden className="shrink-0 text-black/25">
          →
        </span>
      </Link>
    </div>
  );
}
