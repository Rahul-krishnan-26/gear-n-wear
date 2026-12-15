"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/context/CartContext";
import { formatPrice } from "@/lib/utils";

export default function CartDrawer({ freeShippingThreshold = 7500 }: { freeShippingThreshold?: number }) {
  const { items, isOpen, closeCart, updateQty, removeItem, subtotalCents, count, toast, promo, applyPromo, removePromo, discountCents } = useCart();
  const [code, setCode] = useState("");
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [applying, setApplying] = useState(false);

  if (!isOpen) {
    return (
      <>
        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] bg-[#1a1414] text-white text-sm font-medium px-5 py-3 rounded-full shadow-2xl animate-pop flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-[#d1322f] text-white" />
            {toast}
          </div>
        )}
      </>
    );
  }

  const effectiveSubtotal = subtotalCents - discountCents;
  const remaining = Math.max(0, freeShippingThreshold - effectiveSubtotal);
  const progress = Math.min(100, (effectiveSubtotal / freeShippingThreshold) * 100);
  const freeShip = promo?.freeShipping || effectiveSubtotal >= freeShippingThreshold;

  const handleApply = async () => {
    if (!code.trim()) return;
    setApplying(true);
    setPromoMsg(null);
    const res = await applyPromo(code);
    setPromoMsg(res.ok ? { ok: true, text: `Applied: ${promo?.label ?? "discount"}` } : { ok: false, text: res.error ?? "Invalid code" });
    setApplying(false);
    if (res.ok) setCode("");
  };

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-fade" onClick={closeCart} />
      <aside className="absolute right-0 top-0 h-full w-full max-w-[440px] bg-[#faf7f5] shadow-2xl animate-drawer flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-black/10">
          <h2 className="font-display font-bold text-xl">Your Bag <span className="text-black/40 font-normal">({count})</span></h2>
          <button onClick={closeCart} className="w-9 h-9 rounded-full border border-black/15 grid place-items-center hover:bg-black hover:text-white transition" aria-label="Close cart">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div className="px-6 py-4 bg-[#d1322f]/15 text-[#8b1212] border-b border-black/10">
          {freeShip ? (
            <p className="text-sm font-semibold flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-green-600" /> Free shipping unlocked!</p>
          ) : (
            <p className="text-sm font-medium">You're <strong>{formatPrice(remaining)}</strong> away from free shipping</p>
          )}
          <div className="mt-2 h-1.5 bg-black/10 rounded-full overflow-hidden">
            <div className="h-full bg-[#1a1414] rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {items.length === 0 ? (
            <div className="text-center py-16">
              <div className="w-20 h-20 mx-auto rounded-full bg-black/5 grid place-items-center text-3xl">🛍️</div>
              <p className="mt-5 font-display font-bold text-lg">Your bag is empty</p>
              <p className="mt-1 text-sm text-black/50">Add some heavyweight tees to get started.</p>
              <Link href="/shop" onClick={closeCart} className="mt-6 inline-block bg-[#1a1414] text-white px-6 py-3 rounded-full text-sm font-semibold hover:bg-black/85 transition">Start Shopping</Link>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.key} className="flex gap-4">
                <div className="w-20 h-24 rounded-2xl overflow-hidden bg-[#f1ece9] shrink-0">
                  <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2">
                    <p className="font-semibold text-sm leading-tight">{item.name}</p>
                    <button onClick={() => removeItem(item.key)} className="text-black/40 hover:text-black shrink-0" aria-label="Remove">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>
                    </button>
                  </div>
                  <p className="text-xs text-black/50 mt-1">{item.color} · Size {item.size}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center border border-black/15 rounded-full">
                      <button onClick={() => updateQty(item.key, item.qty - 1)} className="w-8 h-8 grid place-items-center hover:bg-black/5 rounded-full">−</button>
                      <span className="w-6 text-center text-sm font-semibold">{item.qty}</span>
                      <button onClick={() => updateQty(item.key, item.qty + 1)} className="w-8 h-8 grid place-items-center hover:bg-black/5 rounded-full">+</button>
                    </div>
                    <p className="font-semibold text-sm">{formatPrice(item.priceCents * item.qty)}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-black/10 px-6 py-5 space-y-3 bg-white/60">
            {/* Promo */}
            {promo ? (
              <div className="flex items-center justify-between bg-[#d1322f]/10 text-[#1a1414] border border-black/10 rounded-xl px-4 py-3">
                <span className="text-sm font-bold">{promo.code} — {promo.label}</span>
                <button onClick={removePromo} className="text-xs font-semibold underline underline-offset-2">Remove</button>
              </div>
            ) : (
              <div>
                <div className="flex gap-2">
                  <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Promo code" className="flex-1 border border-black/15 rounded-full px-4 py-2.5 text-sm outline-none focus:border-black min-w-0 bg-white" />
                  <button onClick={handleApply} disabled={applying} className="bg-black text-white px-5 py-2.5 rounded-full text-sm font-bold disabled:opacity-50 shrink-0">{applying ? "..." : "Apply"}</button>
                </div>
                {promoMsg && <p className={`text-xs mt-1.5 ${promoMsg.ok ? "text-green-700 font-semibold" : "text-red-600"}`}>{promoMsg.text}</p>}
              </div>
            )}

            <div className="flex justify-between text-sm"><span className="text-black/60">Subtotal</span><span className="font-bold">{formatPrice(subtotalCents)}</span></div>
            {discountCents > 0 && <div className="flex justify-between text-sm text-green-700"><span>Discount</span><span className="font-bold">−{formatPrice(discountCents)}</span></div>}
            <div className="flex justify-between text-sm"><span className="text-black/60">Shipping</span><span className="font-bold">{freeShip ? "Free" : "At checkout"}</span></div>
            <p className="text-xs text-black/40">GST calculated at checkout · COD available.</p>
            <Link href="/checkout" onClick={closeCart} className="block w-full text-center bg-[#1a1414] text-white py-4 rounded-full font-bold text-sm tracking-wide hover:bg-black/85 transition active:scale-[0.98]">
              Checkout — {formatPrice(effectiveSubtotal)}
            </Link>
            <button onClick={closeCart} className="w-full text-center text-sm font-medium py-2 hover:underline">Continue shopping</button>
          </div>
        )}
      </aside>
    </div>
  );
}
