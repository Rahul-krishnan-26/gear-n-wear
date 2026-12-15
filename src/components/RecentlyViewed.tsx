"use client";

import { useEffect, useState } from "react";
import ProductCard, { type ProductCardData } from "./ProductCard";
import Reveal from "./Reveal";

export default function RecentlyViewed() {
  const [items, setItems] = useState<ProductCardData[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("gnw-recently-viewed");
      if (!raw) return;
      const slugs: string[] = JSON.parse(raw);
      if (!slugs.length) return;
      fetch("/api/products")
        .then((r) => r.json())
        .then((data) => {
          const arr = Array.isArray(data) ? data : data.data ?? [];
          const ordered = slugs.map((s) => arr.find((p: any) => p.slug === s)).filter(Boolean);
          setItems(ordered.slice(0, 4));
        })
        .catch(() => {});
    } catch {}
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
      <Reveal>
        <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight mb-8">
          Recently <span className="font-serif italic font-normal">viewed</span>
        </h2>
      </Reveal>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {items.map((p, i) => (
          <Reveal key={p.id} delay={i * 60}>
            <ProductCard product={p} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}
