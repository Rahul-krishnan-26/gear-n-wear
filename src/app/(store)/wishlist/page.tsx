"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWishlist } from "@/context/WishlistContext";
import ProductCard, { type ProductCardData } from "@/components/ProductCard";

export default function WishlistPage() {
  const { slugs, toggle } = useWishlist();
  const [products, setProducts] = useState<ProductCardData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/products")
      .then((r) => r.json())
      .then((data) => {
        const arr = Array.isArray(data) ? data : data.data ?? [];
        setProducts(arr.filter((p: any) => slugs.includes(p.slug)));
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [slugs]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <p className="text-xs font-bold tracking-[0.22em] uppercase text-black/40">Saved for later</p>
      <h1 className="mt-2 font-display font-bold text-4xl sm:text-6xl tracking-tight">
        Your <span className="font-serif italic font-normal">wishlist</span>
      </h1>
      <p className="mt-3 text-black/50 text-sm">{slugs.length} saved · Synced across visits</p>

      {loading ? (
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="animate-pulse"><div className="rounded-[24px] bg-black/5 aspect-[3/4]" /><div className="mt-4 h-4 bg-black/5 rounded w-3/4" /></div>)}
        </div>
      ) : products.length === 0 ? (
        <div className="mt-10 text-center py-24 bg-white/60 border border-black/10 rounded-[24px]">
          <p className="text-5xl">💔</p>
          <p className="mt-4 font-display font-bold text-2xl">Nothing saved yet</p>
          <p className="mt-2 text-black/50 text-sm">Tap the heart on any tee to save it here.</p>
          <Link href="/shop" className="mt-6 inline-block bg-[#1a1414] text-white px-6 py-3 rounded-full text-sm font-bold">Browse tees</Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {products.map((p) => (
            <div key={p.id} className="relative">
              <ProductCard product={p} />
              <button onClick={() => toggle(p.slug)} className="absolute -top-2 -right-2 z-10 bg-[#1a1414] text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-lg">Remove</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
