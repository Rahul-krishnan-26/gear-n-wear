"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { COLOR_HEX, formatPrice } from "@/lib/utils";
import type { ProductCardData } from "@/components/ProductCard";

type Look = {
  id: string;
  title: string;
  vibe: string;
  location: string;
  modelNote: string;
  photo: string;
  hotspot: { x: number; y: number };
  productSlug: string;
};

const LOOKS: Look[] = [
  {
    id: "look-1",
    title: "Bandra Sea-Link Main Character",
    vibe: "Boxy Oversized · Washed Black",
    location: "Bandra West, Mumbai",
    modelNote: "5'9\" wearing Size L for extra drape",
    photo: "https://images.pexels.com/photos/19273260/pexels-photo-19273260.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
    hotspot: { x: 52, y: 48 },
    productSlug: "main-character-oversized-tee",
  },
  {
    id: "look-2",
    title: "Delhi Metro Concrete",
    vibe: "240gsm Heavyweight · Structured",
    location: "Hauz Khas, Delhi",
    modelNote: "6'0\" wearing Size L",
    photo: "https://images.pexels.com/photos/3399996/pexels-photo-3399996.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
    hotspot: { x: 48, y: 45 },
    productSlug: "no-thoughts-heavyweight-tee",
  },
  {
    id: "look-3",
    title: "Y2K Soft Launch",
    vibe: "Snatched Baby Tee · Baby Pink",
    location: "Anjuna, Goa",
    modelNote: "5'6\" wearing Size S",
    photo: "https://images.pexels.com/photos/9558584/pexels-photo-9558584.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
    hotspot: { x: 50, y: 42 },
    productSlug: "soft-launch-baby-tee",
  },
  {
    id: "look-4",
    title: "After Hours Offline",
    vibe: "Puff Print Graphic · Street",
    location: "Indiranagar, Bengaluru",
    modelNote: "5'11\" wearing Size M",
    photo: "https://images.pexels.com/photos/20442642/pexels-photo-20442642.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
    hotspot: { x: 54, y: 50 },
    productSlug: "offline-mode-graphic-tee",
  },
  {
    id: "look-5",
    title: "Underpass Layering",
    vibe: "Heavyweight Jersey · Long Sleeve",
    location: "Park Street, Kolkata",
    modelNote: "5'8\" wearing Size M",
    photo: "https://images.pexels.com/photos/5899061/pexels-photo-5899061.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
    hotspot: { x: 42, y: 46 },
    productSlug: "delulu-long-sleeve",
  },
  {
    id: "look-6",
    title: "Skyline Vintage Fade",
    vibe: "Sun-Faded Enzyme Wash",
    location: "Koregaon Park, Pune",
    modelNote: "5'7\" wearing Size M",
    photo: "https://images.pexels.com/photos/16314579/pexels-photo-16314579.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200",
    hotspot: { x: 50, y: 44 },
    productSlug: "retrograde-vintage-wash-tee",
  },
];

export default function LookbookClient({ products }: { products: ProductCardData[] }) {
  const { addItem, openCart } = useCart();
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
      {LOOKS.map((look) => {
        const prod = bySlug.get(look.productSlug) ?? products[0];
        if (!prod) return null;
        const sizes = prod.sizes && prod.sizes.length ? prod.sizes : ["XS", "S", "M", "L", "XL"];
        const chosenSize = selectedSizes[look.id] ?? (sizes.includes("M") ? "M" : sizes[0]);
        const outOfStock = prod.stock !== undefined && prod.stock <= 0;

        return (
          <article key={look.id} className="group flex flex-col overflow-hidden rounded-[32px] border border-black/10 bg-white">
            {/* Editorial photo with hotspot */}
            <div className="relative aspect-[3/4] overflow-hidden bg-[#f1ece9]">
              <img
                src={look.photo}
                alt={look.title}
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/15" />

              {/* Top location tag */}
              <div className="absolute left-4 right-4 top-4 flex items-center justify-between">
                <span className="rounded-full bg-black/70 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur">
                  📍 {look.location}
                </span>
                <span className="rounded-full bg-[#d1322f] px-3 py-1 text-[11px] font-bold text-white">
                  {formatPrice(prod.priceCents)}
                </span>
              </div>

              {/* Pulsing hotspot */}
              <Link
                href={`/product/${prod.slug}`}
                style={{ left: `${look.hotspot.x}%`, top: `${look.hotspot.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                aria-label={`Inspect ${prod.name}`}
              >
                <span className="relative flex h-8 w-8 items-center justify-center">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#d1322f] text-white opacity-75" />
                  <span className="relative inline-flex h-4 w-4 rounded-full border-2 border-black bg-[#d1322f] text-white shadow-lg" />
                </span>
              </Link>

              {/* Bottom title overlay */}
              <div className="absolute bottom-4 left-4 right-4 text-white">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#fd3c39]">{look.vibe}</p>
                <h2 className="mt-1 font-display text-2xl font-bold">{look.title}</h2>
                <p className="mt-0.5 text-xs text-white/75">{look.modelNote}</p>
              </div>
            </div>

            {/* Shop the Fit footer */}
            <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/product/${prod.slug}`} className="font-bold text-sm hover:underline">
                    {prod.name}
                  </Link>
                  <div className="flex gap-1">
                    {prod.colors.slice(0, 3).map((c) => (
                      <span
                        key={c}
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ background: COLOR_HEX[c] ?? "#ccc" }}
                        title={c}
                      />
                    ))}
                  </div>
                </div>

                {/* Quick size picker */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSizes((prev) => ({ ...prev, [look.id]: s }))}
                      className={`rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                        chosenSize === s ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/15 bg-[#faf7f5] hover:border-black"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    if (outOfStock) return;
                    addItem(
                      {
                        slug: prod.slug,
                        name: prod.name,
                        priceCents: prod.priceCents,
                        image: prod.images[0],
                        size: chosenSize,
                        color: prod.colors[0] ?? "Washed Black",
                      },
                      1
                    );
                    openCart();
                  }}
                  className="flex-1 rounded-full bg-[#1a1414] py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-black/85 disabled:opacity-40"
                >
                  {outOfStock ? "Sold Out" : `Add Fit (${chosenSize}) — ${formatPrice(prod.priceCents)}`}
                </button>
                <Link
                  href={`/product/${prod.slug}`}
                  className="rounded-full border border-black/15 px-4 py-3 text-xs font-bold transition hover:border-black"
                >
                  Details
                </Link>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
