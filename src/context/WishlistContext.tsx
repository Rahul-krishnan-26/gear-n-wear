"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Ctx = {
  slugs: string[];
  toggle: (slug: string) => void;
  isWished: (slug: string) => boolean;
  count: number;
};

const WishlistContext = createContext<Ctx | null>(null);
const KEY = "gnw-wishlist-v1";
const VISITOR_KEY = "gnw-visitor-id";

let memoryVisitorId: string | null = null;

// Storage can throw (private mode, blocked third-party storage in embedded previews).
// Never let that crash the app — fall back to an in-memory id.
function getVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    if (!memoryVisitorId) memoryVisitorId = Math.random().toString(36).slice(2) + Date.now().toString(36);
    return memoryVisitorId;
  }
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [slugs, setSlugs] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setSlugs(JSON.parse(raw));
    } catch {}
    // Sync from DB
    const vid = getVisitorId();
    fetch(`/api/wishlist?visitorId=${encodeURIComponent(vid)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.items?.length) {
          const dbSlugs = d.items.map((p: any) => p.slug);
          setSlugs((prev) => [...new Set([...prev, ...dbSlugs])]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(slugs)); } catch {}
  }, [slugs]);

  const toggle = (slug: string) => {
    const vid = getVisitorId();
    if (slugs.includes(slug)) {
      setSlugs((s) => s.filter((x) => x !== slug));
      fetch("/api/wishlist", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ visitorId: vid, slug }) }).catch(() => {});
    } else {
      setSlugs((s) => [...s, slug]);
      fetch("/api/wishlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ visitorId: vid, slug }) }).catch(() => {});
    }
  };

  return (
    <WishlistContext.Provider value={{ slugs, toggle, isWished: (s) => slugs.includes(s), count: slugs.length }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be within provider");
  return ctx;
}
