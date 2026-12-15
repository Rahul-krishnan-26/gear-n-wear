"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type CartItem = {
  key: string;
  slug: string;
  name: string;
  priceCents: number;
  image: string;
  size: string;
  color: string;
  qty: number;
};

export type AppliedPromo = {
  code: string;
  type: string;
  value: number;
  discountCents: number;
  freeShipping: boolean;
  label: string;
};

type CartContextValue = {
  items: CartItem[];
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: Omit<CartItem, "key" | "qty">, qty?: number) => void;
  removeItem: (key: string) => void;
  updateQty: (key: string, qty: number) => void;
  clear: () => void;
  subtotalCents: number;
  count: number;
  toast: string | null;
  promo: AppliedPromo | null;
  applyPromo: (code: string, estimate?: { subtotalCents: number; count: number }) => Promise<{ ok: boolean; error?: string }>;
  removePromo: () => void;
  discountCents: number;
};

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "gnw-cart-v1";
const PROMO_KEY = "gnw-promo-v1";

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [promo, setPromo] = useState<AppliedPromo | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
      const praw = localStorage.getItem(PROMO_KEY);
      if (praw) setPromo(JSON.parse(praw));
    } catch {}
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch {}
  }, [items, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (promo) localStorage.setItem(PROMO_KEY, JSON.stringify(promo));
      else localStorage.removeItem(PROMO_KEY);
    } catch {}
  }, [promo, hydrated]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const addItem = (item: Omit<CartItem, "key" | "qty">, qty = 1) => {
    const key = `${item.slug}-${item.size}-${item.color}`;
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) return prev.map((i) => (i.key === key ? { ...i, qty: Math.min(i.qty + qty, 10) } : i));
      return [...prev, { ...item, key, qty }];
    });
    setToast(`${item.name} added to bag`);
  };

  const removeItem = (key: string) => setItems((prev) => prev.filter((i) => i.key !== key));
  const updateQty = (key: string, qty: number) => {
    if (qty <= 0) return removeItem(key);
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, qty: Math.min(qty, 10) } : i)));
  };
  const clear = () => { setItems([]); setPromo(null); };

  const subtotalCents = useMemo(() => items.reduce((s, i) => s + i.priceCents * i.qty, 0), [items]);
  const count = useMemo(() => items.reduce((s, i) => s + i.qty, 0), [items]);

  // Re-validate promo when subtotal changes
  useEffect(() => {
    if (!promo || !hydrated) return;
    const controller = new AbortController();
    const validatedCode = promo.code;
    fetch(`/api/promo?code=${encodeURIComponent(validatedCode)}&subtotal=${subtotalCents}&count=${count}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((d) => {
        setPromo((current) => current?.code === validatedCode ? d.valid ? d : null : current);
      })
      .catch(() => {});
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotalCents, count, hydrated]);

  const applyPromo = async (code: string, estimate?: { subtotalCents: number; count: number }) => {
    try {
      const res = await fetch(`/api/promo?code=${encodeURIComponent(code.trim().toUpperCase())}&subtotal=${estimate?.subtotalCents ?? subtotalCents}&count=${estimate?.count ?? count}`);
      const data = await res.json();
      if (res.ok && data.valid) {
        setPromo(data);
        return { ok: true };
      }
      return { ok: false, error: data.error ?? "Invalid code" };
    } catch {
      return { ok: false, error: "Could not check the promo. Try again." };
    }
  };

  const discountCents = promo ? promo.discountCents : 0;

  const value: CartContextValue = {
    items, isOpen,
    openCart: () => setIsOpen(true),
    closeCart: () => setIsOpen(false),
    addItem, removeItem, updateQty, clear,
    subtotalCents, count, toast,
    promo, applyPromo, removePromo: () => setPromo(null),
    discountCents,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
