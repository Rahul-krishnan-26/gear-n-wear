"use client";

import Link from "next/link";
import NewsletterForm from "./NewsletterForm";

export default function Footer({ gstin }: { gstin?: string }) {
  return (
    <footer className="bg-[#1a1414] text-[#faf7f5] mt-0">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <Link href="/" className="inline-block rounded-2xl bg-white px-4 py-2.5 shadow-sm" aria-label="GEAR n WEAR — Everyday Essential">
              <img src="/logo.png" alt="GEAR n WEAR — Everyday Essential" className="h-14 w-auto object-contain" />
            </Link>
            <p className="mt-4 text-white/60 text-sm leading-relaxed max-w-sm">
              T-shirts for retail and wholesale, with bulk enquiries from 25 pieces and garment job work enquiries from 50 pieces.
            </p>
          </div>

          <div className="md:col-span-2">
            <p className="text-xs uppercase tracking-[0.2em] text-white/40 font-semibold">Shop</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/70">
              <li><Link href="/shop" className="hover:text-white">All Tees</Link></li>
              <li><Link href="/bundles" className="hover:text-white">Build a 3-Pack</Link></li>
              <li><Link href="/lookbook" className="hover:text-white">Lookbook</Link></li>
              <li><Link href="/bulk" className="hover:text-white">Bulk Orders &amp; Job Work</Link></li>
              <li><Link href="/about" className="hover:text-white">About Us &amp; Portfolio</Link></li>
              <li><Link href="/shop?collection=New+Drops" className="hover:text-white">New Drops</Link></li>
              <li><Link href="/shop?collection=Bestsellers" className="hover:text-white">Bestsellers</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="text-xs uppercase tracking-[0.2em] text-white/40 font-semibold">Help</p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/70">
              <li><Link href="/track" className="hover:text-white">Track Order</Link></li>
              <li><Link href="/wishlist" className="hover:text-white">Wishlist</Link></li>
              <li><Link href="/shop?inStock=1" className="hover:text-white">In Stock</Link></li>
              <li><Link href="/shop?collection=Y2K+Revival" className="hover:text-white">Y2K Revival</Link></li>
              <li><Link href="/admin" className="hover:text-white">Admin</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="text-xs uppercase tracking-[0.2em] text-white/40 font-semibold">Store updates</p>
            <p className="mt-4 text-sm text-white/60">Sign up for new collections and offers.</p>
            <NewsletterForm variant="dark" source="footer" />
            <p className="mt-3 text-[11px] text-white/40">You’re signing up for Gear N Wear updates.</p>
          </div>
        </div>

        <div className="mt-14 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/40">
          <p>© 2026 GEAR n WEAR. All rights reserved.</p>
          {gstin && <p>GSTIN {gstin}</p>}
        </div>
      </div>

      <div className="overflow-hidden px-4 pb-2">
        <p className="font-display font-bold text-[18vw] leading-[0.8] tracking-tighter text-white/[0.06] text-center select-none whitespace-nowrap">
          GEAR n WEAR
        </p>
      </div>
    </footer>
  );
}
