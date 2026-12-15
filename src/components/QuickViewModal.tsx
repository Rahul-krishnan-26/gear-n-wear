"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { COLOR_HEX, formatPrice } from "@/lib/utils";
import type { ProductCardData } from "./ProductCard";

export default function QuickViewModal({
  product,
  initialColor,
  onClose,
}: {
  product: ProductCardData | null;
  initialColor?: string;
  onClose: () => void;
}) {
  const { addItem, openCart } = useCart();
  const { toggle, isWished } = useWishlist();
  const [imgIdx, setImgIdx] = useState(0);
  const [color, setColor] = useState(initialColor ?? product?.colors[0] ?? "Washed Black");
  const [size, setSize] = useState("M");

  useEffect(() => {
    if (!product) return;
    setImgIdx(0);
    setColor(initialColor ?? product.colors[0] ?? "Washed Black");
    const sizes = product.sizes && product.sizes.length > 0 ? product.sizes : ["XS", "S", "M", "L", "XL"];
    setSize(sizes.includes("M") ? "M" : sizes[0]);
  }, [product, initialColor]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [product, onClose]);

  if (!product) return null;

  const sizes = product.sizes && product.sizes.length > 0 ? product.sizes : ["XS", "S", "M", "L", "XL"];
  const wished = isWished(product.slug);
  const outOfStock = product.stock !== undefined && product.stock <= 0;

  const handleAdd = () => {
    if (outOfStock) return;
    addItem(
      {
        slug: product.slug,
        name: product.name,
        priceCents: product.priceCents,
        image: product.images[imgIdx] ?? product.images[0],
        size,
        color,
      },
      1
    );
    onClose();
    openCart();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view: ${product.name}`}
    >
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-fade" onClick={onClose} />
      <div className="relative grid max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-[28px] bg-[#faf7f5] shadow-2xl animate-pop sm:grid-cols-2 sm:rounded-[28px]">
        {/* Gallery */}
        <div className="relative bg-[#f1ece9] p-4 sm:p-5">
          <div className="relative aspect-[3/4] overflow-hidden rounded-2xl">
            <img src={product.images[imgIdx] ?? product.images[0]} alt={product.name} className="h-full w-full object-cover" />
            {product.badge && (
              <span className="absolute left-3 top-3 rounded-full bg-[#d1322f] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
                {product.badge}
              </span>
            )}
          </div>
          {product.images.length > 1 && (
            <div className="mt-3 flex gap-2">
              {product.images.slice(0, 4).map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setImgIdx(i)}
                  className={`h-14 w-12 overflow-hidden rounded-xl border-2 transition ${
                    imgIdx === i ? "border-black" : "border-transparent opacity-65 hover:opacity-100"
                  }`}
                >
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex flex-col justify-between p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-black/45">
                  {product.collection} · {product.category}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold leading-tight">{product.name}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick view"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-black/15 text-sm transition hover:bg-black hover:text-white"
              >
                ✕
              </button>
            </div>

            {product.tagline && <p className="mt-1 font-serif text-lg italic text-black/60">{product.tagline}</p>}

            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="font-display text-2xl font-bold">{formatPrice(product.priceCents)}</span>
              {product.compareAtCents && (
                <span className="text-sm text-black/40 line-through">{formatPrice(product.compareAtCents)}</span>
              )}
              <span className="ml-auto text-xs font-semibold text-black/50">
                ★ {Number(product.rating).toFixed(1)} ({product.reviewCount.toLocaleString()})
              </span>
            </div>

            {/* Color */}
            <div className="mt-5">
              <p className="text-xs font-bold uppercase tracking-wider text-black/50">
                Color — <span className="text-black">{color}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    title={c}
                    aria-label={c}
                    className={`h-8 w-8 rounded-full border-2 transition ${
                      color === c ? "scale-110 border-black" : "border-black/15 hover:border-black/40"
                    }`}
                    style={{ background: COLOR_HEX[c] ?? "#ccc" }}
                  />
                ))}
              </div>
            </div>

            {/* Size */}
            <div className="mt-5">
              <p className="text-xs font-bold uppercase tracking-wider text-black/50">
                Size — <span className="text-black">{size}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(s)}
                    className={`min-w-[44px] rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                      size === s ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/15 bg-white hover:border-black"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAdd}
                disabled={outOfStock}
                className="flex-1 rounded-full bg-[#1a1414] py-3.5 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-40"
              >
                {outOfStock ? "Sold Out" : `Add to Bag — ${formatPrice(product.priceCents)}`}
              </button>
              <button
                type="button"
                onClick={() => toggle(product.slug)}
                aria-label="Toggle wishlist"
                className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border transition ${
                  wished ? "border-[#fd3c39] bg-[#fd3c39] text-white" : "border-black/15 bg-white hover:border-black"
                }`}
              >
                ♥
              </button>
            </div>
            <Link
              href={`/product/${product.slug}`}
              onClick={onClose}
              className="block w-full rounded-full border border-black/15 bg-white py-2.5 text-center text-xs font-bold uppercase tracking-wide transition hover:border-black"
            >
              View full details & reviews →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
