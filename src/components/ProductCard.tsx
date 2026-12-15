"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { formatPrice, COLOR_HEX } from "@/lib/utils";
import QuickViewModal from "./QuickViewModal";

export type ProductCardData = {
  id: number;
  slug: string;
  name: string;
  tagline: string | null;
  priceCents: number;
  compareAtCents: number | null;
  category: string;
  collection: string;
  colors: string[];
  sizes?: string[];
  images: string[];
  rating: string;
  reviewCount: number;
  badge: string | null;
  stock?: number;
  views?: number;
};

function Stars({ rating }: { rating: string }) {
  const r = parseFloat(rating);
  return (
    <span className="flex items-center gap-0.5" aria-label={`${r} stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width="12" height="12" viewBox="0 0 24 24" fill={i <= Math.round(r) ? "#1a1414" : "none"} stroke="#1a1414" strokeWidth="1.5">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      ))}
    </span>
  );
}

export default function ProductCard({ product }: { product: ProductCardData }) {
  const { addItem, openCart } = useCart();
  const { toggle, isWished } = useWishlist();
  const [selectedColor, setSelectedColor] = useState(product.colors[0] ?? "Washed Black");
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  const quickSize = product.sizes?.includes("M") ? "M" : product.sizes?.[0] ?? "M";
  const wished = isWished(product.slug);
  const outOfStock = product.stock !== undefined && product.stock <= 0;
  const lowStock = product.stock !== undefined && product.stock > 0 && product.stock < 20;
  const discount = product.compareAtCents
    ? Math.round(((product.compareAtCents - product.priceCents) / product.compareAtCents) * 100)
    : 0;

  const quickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (outOfStock) return;
    addItem(
      {
        slug: product.slug,
        name: product.name,
        priceCents: product.priceCents,
        image: product.images[0],
        size: quickSize,
        color: selectedColor,
      },
      1
    );
    openCart();
  };

  const toggleWish = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggle(product.slug);
  };

  const openQuickView = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickViewOpen(true);
  };

  return (
    <>
      <article className="group">
        <div className="relative rounded-[24px] overflow-hidden bg-[#f1ece9] aspect-[3/4] img-zoom">
          <Link href={`/product/${product.slug}`} className="block h-full" aria-label={product.name}>
          <img src={product.images[0]} alt={product.name} className={`w-full h-full object-cover ${outOfStock ? "grayscale opacity-60" : ""}`} loading="lazy" />
          </Link>
          {product.badge && !outOfStock && (
            <span className="absolute top-3 left-3 bg-[#d1322f] text-white text-[11px] font-bold uppercase tracking-wide px-3 py-1.5 rounded-full">{product.badge}</span>
          )}
          {outOfStock && (
            <span className="absolute top-3 left-3 bg-[#1a1414] text-white text-[11px] font-bold uppercase tracking-wide px-3 py-1.5 rounded-full">Sold out</span>
          )}
          {discount > 0 && !outOfStock && (
            <span className="absolute top-3 right-24 bg-[#fd3c39] text-white text-[11px] font-bold px-2.5 py-1.5 rounded-full">-{discount}%</span>
          )}
          <button
            type="button"
            onClick={openQuickView}
            aria-label={`Quick view ${product.name}`}
            title="Quick view"
            className="absolute top-3 right-14 w-9 h-9 rounded-full grid place-items-center bg-white/90 text-black backdrop-blur transition hover:bg-white max-lg:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button
            type="button"
            onClick={toggleWish}
            aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} aria-pressed={wished}
            className={`absolute top-3 right-3 w-9 h-9 rounded-full grid place-items-center backdrop-blur transition ${wished ? "bg-[#fd3c39] text-white" : "bg-white/90 text-black hover:bg-white"}`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill={wished ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
          </button>
          {!outOfStock && (
            <button
              type="button"
              onClick={quickAdd}
              className="absolute bottom-3 left-3 right-3 bg-white/95 backdrop-blur text-black text-sm font-semibold py-3 rounded-full opacity-0 translate-y-2 transition-all duration-300 max-lg:opacity-100 max-lg:translate-y-0 group-hover:opacity-100 group-hover:translate-y-0 hover:bg-[#1a1414] hover:text-white"
            >
              Quick Add — Size {quickSize}
            </button>
          )}
          {product.images[1] && !outOfStock && (
            <img src={product.images[1]} alt="" className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" loading="lazy" />
          )}
        </div>

        <div className="pt-4 px-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold text-[15px] leading-tight truncate underline-offset-2"><Link className="hover:underline" href={`/product/${product.slug}`}>{product.name}</Link></h3>
              <p className="text-xs text-black/50 mt-0.5 truncate">{product.tagline}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-bold text-[15px]">{formatPrice(product.priceCents)}</p>
              {product.compareAtCents && <p className="text-xs text-black/40 line-through">{formatPrice(product.compareAtCents)}</p>}
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {product.reviewCount > 0 ? <><Stars rating={product.rating} /><span className="text-xs text-black/50">({product.reviewCount.toLocaleString()})</span></> : <span className="text-xs text-black/50">No reviews yet</span>}
            </div>
            <div className="flex gap-1">
              {product.colors.slice(0, 4).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setSelectedColor(c);
                  }}
                  className={`w-4 h-4 rounded-full border transition ${
                    selectedColor === c ? "border-black scale-115 ring-1 ring-black/30" : "border-black/15"
                  }`}
                  style={{ background: COLOR_HEX[c] ?? "#ccc" }}
                  title={c}
                  aria-label={`Select color ${c}`} aria-pressed={selectedColor === c}
                />
              ))}
            </div>
          </div>
          {lowStock && <p className="mt-1.5 text-[11px] font-semibold text-[#fd3c39]">Only {product.stock} left</p>}
        </div>
      </article>

      <QuickViewModal
        product={quickViewOpen ? product : null}
        initialColor={selectedColor}
        onClose={() => setQuickViewOpen(false)}
      />
    </>
  );
}
