"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { COLOR_HEX, formatPrice } from "@/lib/utils";
import type { ProductCardData } from "@/components/ProductCard";

type PackSlot = {
  slotId: number;
  product: ProductCardData;
  color: string;
  size: string;
};

let seq = 0;

export default function BundleBuilderClient({ products, offer }: { products: ProductCardData[]; offer: { code: string; percent: number; minimumCents: number } | null }) {
  const { addItem, applyPromo, openCart, subtotalCents, count } = useCart();
  const [pack, setPack] = useState<PackSlot[]>([]);
  const [adding, setAdding] = useState(false);
  const [promoError, setPromoError] = useState("");

  // Track chosen color/size per product card
  const [choices, setChoices] = useState<Record<number, { color: string; size: string }>>(() => {
    const init: Record<number, { color: string; size: string }> = {};
    for (const p of products) {
      const sizes = p.sizes && p.sizes.length ? p.sizes : ["XS", "S", "M", "L", "XL"];
      init[p.id] = {
        color: p.colors[0] ?? "Washed Black",
        size: sizes.includes("M") ? "M" : sizes[0],
      };
    }
    return init;
  });

  const addToPack = (p: ProductCardData) => {
    if (pack.length >= 3 || pack.filter((slot) => slot.product.id === p.id).length >= (p.stock ?? 0)) return;
    setPromoError("");
    const c = choices[p.id] ?? { color: p.colors[0] ?? "Washed Black", size: "M" };
    setPack((prev) => [...prev, { slotId: ++seq, product: p, color: c.color, size: c.size }]);
  };

  const removeSlot = (slotId: number) => {
    setPack((prev) => prev.filter((s) => s.slotId !== slotId));
  };

  const regularCents = pack.reduce((s, item) => s + item.product.priceCents, 0);
  const savingsCents = offer && pack.length === 3 && regularCents >= offer.minimumCents ? Math.round(regularCents * offer.percent / 100) : 0;
  const packCents = regularCents - savingsCents;

  const checkoutPack = async () => {
    if (pack.length !== 3 || adding) return;
    setAdding(true);
    try {
      for (const item of pack) {
        addItem(
          {
            slug: item.product.slug,
            name: item.product.name,
            priceCents: item.product.priceCents,
            image: item.product.images[0],
            size: item.size,
            color: item.color,
          },
          1
        );
      }
      if (offer && subtotalCents + regularCents >= offer.minimumCents) {
        const result = await applyPromo(offer.code, { subtotalCents: subtotalCents + regularCents, count: count + pack.length });
        if (!result.ok) setPromoError(result.error || "The bundle offer is no longer available.");
      }
      setPack([]);
      openCart();
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Sticky 3-Slot Pack Dock */}
      <div className="sticky top-[118px] z-30 rounded-[28px] border-2 border-black bg-[#1a1414] p-5 text-white shadow-2xl sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 grid-cols-3 gap-3">
            {[0, 1, 2].map((idx) => {
              const slot = pack[idx];
              if (!slot) {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-center rounded-2xl border border-dashed border-white/25 bg-white/[0.04] px-3 py-4 text-center"
                  >
                    <div>
                      <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-white/10 text-xs font-bold">
                        {idx + 1}
                      </span>
                      <p className="mt-1.5 text-xs font-semibold text-white/50">Pick tee #{idx + 1}</p>
                    </div>
                  </div>
                );
              }
              return (
                <div key={slot.slotId} className="relative flex items-center gap-3 rounded-2xl bg-white/10 p-2.5">
                  <img
                    src={slot.product.images[0]}
                    alt={slot.product.name}
                    className="h-14 w-11 shrink-0 rounded-xl bg-white/10 object-cover"
                  />
                  <div className="min-w-0 flex-1 pr-5">
                    <p className="truncate text-xs font-bold">{slot.product.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-white/60">
                      {slot.color} · {slot.size}
                    </p>
                    <p className="text-xs font-bold text-[#fd3c39]">{formatPrice(slot.product.priceCents)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSlot(slot.slotId)}
                    aria-label={`Remove ${slot.product.name} from pack`}
                    className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-xs text-white transition hover:bg-red-600"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>

          {/* Summary + CTA */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-white/45">
                {pack.length}/3 selected {savingsCents > 0 && `· ${offer?.percent}% OFF`}
              </p>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-display text-2xl font-bold text-[#fd3c39]">{formatPrice(packCents)}</span>
                {savingsCents > 0 && (
                  <>
                    <span className="text-sm text-white/40 line-through">{formatPrice(regularCents)}</span>
                    <span className="rounded-full bg-[#fd3c39]/20 px-2.5 py-0.5 text-xs font-bold text-[#fd3c39]">
                      Save {formatPrice(savingsCents)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={checkoutPack}
              disabled={pack.length !== 3 || adding}
              className="rounded-full bg-[#d1322f] px-7 py-3.5 text-sm font-bold text-white transition hover:bg-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-35"
            >
              {adding
                ? "Adding pack…"
                : pack.length === 3
                  ? `Add 3-Tee Pack — ${formatPrice(packCents)}`
                  : `Pick ${3 - pack.length} more tee${3 - pack.length === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      </div>

      {promoError && <p role="status" className="text-sm font-semibold text-[#8b1212]">{promoError}</p>}
      {!products.length && <p className="rounded-2xl border border-black/10 p-8 text-center">No tees are available for a pack right now.</p>}
      {/* Product picker grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {products.map((p) => {
          const sizes = p.sizes && p.sizes.length ? p.sizes : ["XS", "S", "M", "L", "XL"];
          const current = choices[p.id] ?? { color: p.colors[0] ?? "Washed Black", size: "M" };
          const countInPack = pack.filter((s) => s.product.id === p.id).length;

          return (
            <div key={p.id} className="flex flex-col justify-between rounded-[28px] border border-black/10 bg-white p-4">
              <div>
                <Link href={`/product/${p.slug}`} className="relative block aspect-[3/4] overflow-hidden rounded-[20px] bg-[#f1ece9] img-zoom">
                  <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
                  {p.badge && (
                    <span className="absolute left-3 top-3 rounded-full bg-[#d1322f] px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                      {p.badge}
                    </span>
                  )}
                  {countInPack > 0 && (
                    <span className="absolute right-3 top-3 rounded-full bg-[#1a1414] px-3 py-1 text-[11px] font-bold text-[#fd3c39]">
                      {countInPack} in pack
                    </span>
                  )}
                </Link>

                <div className="mt-4 flex items-start justify-between gap-2">
                  <Link href={`/product/${p.slug}`} className="min-w-0 font-bold text-base hover:underline">
                    {p.name}
                  </Link>
                  <span className="shrink-0 font-bold">{formatPrice(p.priceCents)}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-black/50">{p.tagline}</p>

                {/* Color dots */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {p.colors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setChoices((prev) => ({ ...prev, [p.id]: { ...current, color: c } }))}
                      title={c}
                      aria-label={`${p.name} color ${c}`}
                      className={`h-6 w-6 rounded-full border-2 transition ${
                        current.color === c ? "scale-110 border-black" : "border-black/15"
                      }`}
                      style={{ background: COLOR_HEX[c] ?? "#ccc" }}
                    />
                  ))}
                  <span className="ml-1 text-[11px] text-black/50">{current.color}</span>
                </div>

                {/* Size pills */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setChoices((prev) => ({ ...prev, [p.id]: { ...current, size: s } }))}
                      className={`rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                        current.size === s ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/15 bg-[#faf7f5] hover:border-black"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => addToPack(p)}
                disabled={pack.length >= 3}
                className="mt-4 w-full rounded-full bg-[#1a1414] py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-black/85 disabled:cursor-not-allowed disabled:opacity-35"
              >
                {pack.length >= 3 ? "Pack Full (3/3)" : `+ Add to Pack (${pack.length}/3)`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
