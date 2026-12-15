"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DEFAULT_NAVIGATION } from "@/lib/navigation";
import { useEffect, useState } from "react";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import type { StoreSettings } from "@/lib/store-settings";
import SearchOverlay from "./SearchOverlay";

export default function Header({ settings }: { settings?: StoreSettings }) {
  const pathname = usePathname();
  const links = settings?.navigation ?? DEFAULT_NAVIGATION;
  const { count, openCart } = useCart();
  const { count: wishCount } = useWishlist();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen && !searchOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen, searchOpen]);

  const announcement =
    settings?.announcementText || "Explore GEAR N WEAR · Retail, wholesale and job work";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-black/10 bg-[#faf7f5]/90 backdrop-blur-xl">
        <div className="bg-[#1a1414] px-4 py-2 text-center text-[11px] font-medium uppercase tracking-[0.14em] text-[#faf7f5] sm:text-xs">
          {announcement}
        </div>

        {settings?.flashBannerActive && settings.flashBannerText && (
          <Link
            href="/bundles"
            className="block bg-[#d1322f] px-4 py-1.5 text-center text-[11px] font-bold uppercase tracking-[0.12em] text-white transition hover:bg-[#b91c1c]"
          >
            ⚡ {settings.flashBannerText} →
          </Link>
        )}

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid h-16 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:h-[72px]">
            <div className="flex min-w-0 items-center">
              <button onClick={() => setMobileOpen(!mobileOpen)} className="-ml-2 p-2 lg:hidden" aria-controls="store-mobile-navigation" aria-label="Menu" aria-expanded={mobileOpen}>
                <div className="w-6 space-y-1.5">
                  <span className={`block h-[2px] bg-black transition-transform ${mobileOpen ? "translate-y-2 rotate-45" : ""}`} />
                  <span className={`block h-[2px] bg-black transition-opacity ${mobileOpen ? "opacity-0" : ""}`} />
                  <span className={`block h-[2px] bg-black transition-transform ${mobileOpen ? "-translate-y-2 -rotate-45" : ""}`} />
                </div>
              </button>

            </div>

            <Link href="/" className="flex items-center justify-center" onClick={() => setMobileOpen(false)} aria-label="GEAR n WEAR — Everyday Essential">
              <img src="/logo.png" alt="GEAR n WEAR — Everyday Essential" className="h-11 w-auto max-w-[115px] object-contain sm:h-12 sm:max-w-none" />
            </Link>

            <div className="flex items-center justify-end gap-0.5 sm:gap-2">
              <button
                onClick={() => { setMobileOpen(false); setSearchOpen(true); }}
                className="flex items-center gap-2 rounded-full px-2.5 py-2 text-[13px] font-medium uppercase tracking-wide transition hover:bg-black/5"
                aria-label="Search"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
                <span className="hidden xl:inline">Search</span>
              </button>
              <Link
                href="/admin"
                className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-black/15 px-3.5 py-2 text-[12px] font-bold uppercase tracking-wide transition hover:border-black hover:bg-black hover:text-white lg:inline-flex"
              >
                <span aria-hidden>★</span>Admin
              </Link>
              <Link href="/wishlist" onClick={() => setMobileOpen(false)} className="relative rounded-full p-2.5 transition hover:bg-black/5" aria-label="Wishlist">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
                {wishCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-[#fd3c39] text-[10px] font-bold text-white">{wishCount}</span>
                )}
              </Link>
              <button
                onClick={() => { setMobileOpen(false); openCart(); }}
                className="relative flex items-center gap-2 rounded-full bg-[#1a1414] px-2.5 py-2.5 text-[13px] font-semibold uppercase tracking-wide text-white transition hover:bg-black/85 active:scale-95 sm:px-5"
                aria-label="Open bag"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 7h15l-1.5 9h-12z"/><path d="M6 7L5 3H2"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/></svg>
                <span className="hidden sm:inline">Bag</span>
                {count > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border-2 border-[#faf7f5] bg-[#d1322f] text-[11px] font-bold text-white">{count}</span>
                )}
              </button>
            </div>
          </div>
        </div>

        {links.length > 0 && (
          <nav className="hidden flex-wrap justify-center gap-x-7 gap-y-2 border-t border-black/10 px-6 py-3 text-sm font-semibold lg:flex" aria-label="Main">
            {links.map((link, index) => (
              <Link key={index} href={link.href} aria-current={pathname === link.href ? "page" : undefined}
                className="link-underline aria-[current=page]:text-[#b91c1c]">{link.label}</Link>
            ))}
          </nav>
        )}
        {mobileOpen && (
          <nav id="store-mobile-navigation" className="animate-fade max-h-[60dvh] space-y-1 overflow-y-auto border-t border-black/10 bg-[#faf7f5] px-4 py-4 lg:hidden" aria-label="Mobile">
            {links.map((l, index) => (
              <Link key={index} href={l.href} aria-current={pathname === l.href ? "page" : undefined} onClick={() => setMobileOpen(false)} className="block rounded-xl px-3 py-3 font-display text-lg font-semibold hover:bg-black/5">
                {l.label}
              </Link>
            ))}
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="mt-2 flex items-center justify-between rounded-xl bg-[#1a1414] px-4 py-3.5 font-display text-lg font-semibold text-white"
            >
              ★ Super Admin <span className="text-sm text-[#fd3c39]">Manage store →</span>
            </Link>
          </nav>
        )}
      </header>
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
