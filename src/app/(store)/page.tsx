import Link from "next/link";
import { db } from "@/db";
import { products } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import ProductCard from "@/components/ProductCard";
import Reveal from "@/components/Reveal";
import NewsletterForm from "@/components/NewsletterForm";
import RecentlyViewed from "@/components/RecentlyViewed";
import { getStoreSettings } from "@/lib/store-settings";
import { formatPrice } from "@/lib/utils";

export const dynamic = "force-dynamic";

async function getProducts() {
  await ensureSeeded();
  const rows = await db.select().from(products);
  return rows;
}

export default async function HomePage() {
  const [all, settings] = await Promise.all([getProducts(), getStoreSettings()]);
  const featured = all.filter((p) => p.featured).slice(0, 8);
  const bestsellers = all.filter((p) => p.collection === "Bestsellers").slice(0, 4);
  const newDrops = all.filter((p) => p.collection === "New Drops").slice(0, 4);
  const trending = [...all].sort((a, b) => b.views - a.views).slice(0, 4);
  const lowStock = all.filter((p) => p.stock > 0 && p.stock < 40).sort((a, b) => a.stock - b.stock).slice(0, 4);
  const heroProduct = featured.find((p) => p.stock > 0) ?? all.find((p) => p.stock > 0);

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden bg-[#faf7f5]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-10">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            {/* Copy */}
            <div className="lg:col-span-6 relative z-10">
              <div className="inline-flex items-center gap-2 bg-white border border-black/10 rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide uppercase">
                <span className="w-2 h-2 rounded-full bg-[#d1322f] text-white animate-pulse" />
                {settings.heroBadge}
              </div>
              <h1 className="mt-6 font-display font-bold leading-[0.92] tracking-tight text-[52px] sm:text-[76px] lg:text-[88px]">
                <span className="[overflow-wrap:anywhere]">{settings.heroTitle}</span>
                {settings.heroAccent && <span className="block font-serif italic font-normal [overflow-wrap:anywhere]">{settings.heroAccent}</span>}
              </h1>
              {settings.heroIntro && (
                <p className="mt-5 max-w-md whitespace-pre-line text-base leading-relaxed text-black/60 sm:text-lg">{settings.heroIntro}</p>
              )}
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/shop" className="bg-[#1a1414] text-white px-8 py-4 rounded-full font-bold text-sm tracking-wide hover:bg-black/85 transition active:scale-95 inline-flex items-center gap-2">
                  Shop All Tees
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                </Link>
                <Link href="/shop?collection=New+Drops" className="bg-white border border-black/15 px-8 py-4 rounded-full font-bold text-sm tracking-wide hover:bg-black hover:text-white transition active:scale-95">
                  New Drops
                </Link>
              </div>

            </div>

            {/* Hero images collage */}
            <div className="lg:col-span-6 relative">
              <div className="grid grid-cols-12 gap-3 sm:gap-4">
                <div className="col-span-7 rounded-[28px] overflow-hidden aspect-[3/4] bg-[#f1ece9] relative">
                  <img
                    src={heroProduct?.images[0] || "https://images.pexels.com/photos/19273260/pexels-photo-19273260.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=800&h=1067"}
                    alt={heroProduct?.name || "T-shirt style inspiration"}
                    className="w-full h-full object-cover"
                  />
                  {heroProduct && <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur rounded-2xl px-3 py-3 flex flex-wrap items-center gap-2">
                    <div>
                      <p className="text-xs font-bold">{heroProduct.name}</p>
                      <p className="text-xs text-black/50">{formatPrice(heroProduct.priceCents)}</p>
                    </div>
                    <Link href={`/product/${heroProduct.slug}`} className="bg-[#1a1414] text-white text-xs font-bold px-4 py-2 rounded-full">Shop</Link>
                  </div>}
                </div>
                <div className="col-span-5 flex flex-col gap-3 sm:gap-4">
                  <div className="rounded-[28px] overflow-hidden aspect-square bg-[#f1ece9]">
                    <img
                      src="https://images.pexels.com/photos/9558584/pexels-photo-9558584.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=600&h=600"
                      alt="Pink baby tee"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="rounded-[28px] overflow-hidden aspect-square bg-[#d1322f] text-white p-5 flex flex-col justify-between">
                    <p className="font-display font-bold text-2xl leading-none">240GSM<br />HEAVYWEIGHT</p>
                    <p className="text-xs font-medium text-black/60">Thick, structured, zero transparency. The tee that lasts.</p>
                    <p className="font-serif italic text-lg">— no thin tees, ever</p>
                  </div>
                </div>
              </div>
              {/* Floating sticker */}
              <div className="absolute -top-2 right-6 sm:right-10 bg-[#1a1414] text-white rounded-full w-24 h-24 sm:w-28 sm:h-28 grid place-items-center text-center animate-spin-slow">
                <div className="animate-[spin_14s_linear_infinite_reverse]">
                  <p className="text-[10px] font-bold tracking-widest uppercase leading-tight">Free shipping<br />{settings.freeShippingCents ? `from ${formatPrice(settings.freeShippingCents)}` : "on standard shipping"} ★</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MARQUEE */}
      <div className="bg-[#1a1414] text-[#faf7f5] py-3.5 overflow-hidden border-y border-black">
        <div className="flex whitespace-nowrap animate-marquee gap-0">
          {[0, 1].map((n) => (
            <div key={n} className="flex items-center gap-8 pr-8 text-sm font-semibold tracking-[0.18em] uppercase">
              {["Shop the collection", "Size and colour options", "Wholesale enquiries", "Garment job work"].map((t) => (
                <span key={t} className="flex items-center gap-8">
                  <span>{t}</span>
                  <span className="text-[#fd3c39]">★</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* FEATURED COLLECTIONS */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <Reveal>
          <div className="flex items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-bold tracking-[0.22em] uppercase text-black/40">Curated for you</p>
              <h2 className="mt-2 font-display font-bold text-4xl sm:text-5xl tracking-tight">
                Shop by <span className="font-serif italic font-normal">collection</span>
              </h2>
            </div>
            <Link href="/shop" className="hidden sm:inline-flex items-center gap-2 font-semibold text-sm link-underline shrink-0">
              View all <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </Link>
          </div>
        </Reveal>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: "New Drops",
              subtitle: "Fresh every Friday",
              href: "/shop?collection=New+Drops",
              img: "https://images.pexels.com/photos/31716926/pexels-photo-31716926.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=600&h=750",
              count: "12 styles",
              bg: "bg-[#fce7e7]",
            },
            {
              title: "Bestsellers",
              subtitle: "The icons",
              href: "/shop?collection=Bestsellers",
              img: "https://images.pexels.com/photos/3399996/pexels-photo-3399996.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=600&h=750",
              count: "8 styles",
              bg: "bg-[#d1322f] text-white",
            },
            {
              title: "Y2K Revival",
              subtitle: "Baby tees & ringers",
              href: "/shop?collection=Y2K+Revival",
              img: "https://images.pexels.com/photos/9558584/pexels-photo-9558584.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=600&h=750",
              count: "6 styles",
              bg: "bg-[#f3e8e8]",
            },
            {
              title: "Essentials",
              subtitle: "Heavyweight basics",
              href: "/shop?collection=Essentials",
              img: "https://images.pexels.com/photos/8532638/pexels-photo-8532638.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=600&h=750",
              count: "10 styles",
              bg: "bg-[#e5d5d5]",
            },
          ].map((c, i) => (
            <Reveal key={c.title} delay={i * 80}>
              <Link href={c.href} className="group block rounded-[28px] overflow-hidden bg-[#f1ece9] relative aspect-[3/4]">
                <img src={c.img} alt={c.title} className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
                  <p className="text-xs font-semibold uppercase tracking-widest text-white/70">{c.count}</p>
                  <h3 className="font-display font-bold text-2xl mt-1">{c.title}</h3>
                  <p className="text-sm text-white/70">{c.subtitle}</p>
                  <span className="mt-3 inline-flex items-center gap-2 bg-white text-black text-xs font-bold px-4 py-2 rounded-full group-hover:bg-[#d1322f] group-hover:text-white transition">
                    Shop now <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* BESTSELLERS GRID */}
      <section className="bg-white border-y border-black/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <Reveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-bold tracking-[0.22em] uppercase text-black/40">Most wanted</p>
                <h2 className="mt-2 font-display font-bold text-4xl sm:text-5xl tracking-tight">
                  Bestsellers <span className="font-serif italic font-normal">right now</span>
                </h2>
              </div>
              <Link href="/shop?collection=Bestsellers" className="inline-flex items-center gap-2 bg-[#1a1414] text-white px-6 py-3 rounded-full text-sm font-bold hover:bg-black/85 transition shrink-0">
                Shop bestsellers
              </Link>
            </div>
          </Reveal>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {featured.slice(0, 8).map((p, i) => (
              <Reveal key={p.id} delay={i * 60}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* EDITORIAL BANNER */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="grid lg:grid-cols-2 gap-6 items-stretch">
          <Reveal className="h-full">
            <div className="rounded-[32px] overflow-hidden relative h-full min-h-[420px] bg-[#1a1414] text-white p-8 sm:p-12 flex flex-col justify-between">
              <img
                src="https://images.pexels.com/photos/5899270/pexels-photo-5899270.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1100"
                alt="Streetwear style inspiration"
                className="absolute inset-0 w-full h-full object-cover opacity-50"
              />
              <div className="relative">
                <span className="bg-[#d1322f] text-white text-xs font-bold px-3 py-1.5 rounded-full uppercase tracking-wide">Community</span>
                <h3 className="mt-6 font-display font-bold text-4xl sm:text-5xl leading-[0.95] tracking-tight">
                  Worn by the<br /><span className="font-serif italic font-normal">internet generation</span>
                </h3>
              </div>
              <div className="relative mt-10">
                <Link href="/lookbook" className="inline-flex rounded-full bg-white px-5 py-3 text-sm font-bold text-black">Explore the lookbook →</Link>
              </div>
            </div>
          </Reveal>

          <div className="flex flex-col gap-6">
            <Reveal delay={100} className="flex-1">
              <div className="rounded-[32px] bg-[#d1322f] text-white p-8 sm:p-10 h-full flex flex-col justify-between min-h-[200px]">
                <div className="flex justify-between items-start">
                  <p className="font-display font-bold text-3xl leading-none">Why heavyweight<br />hits different</p>
                  <span className="text-4xl animate-float">👕</span>
                </div>
                <ul className="mt-6 space-y-3 text-sm font-medium">
                  {["240gsm combed cotton — thick, soft, structured", "Pre-shrunk & garment-dyed for zero surprises", "Ribbed collar that holds its shape wash after wash"].map((t) => (
                    <li key={t} className="flex gap-3"><span className="w-5 h-5 rounded-full bg-white text-[#d1322f] grid place-items-center text-xs shrink-0 mt-0.5">✓</span>{t}</li>
                  ))}
                </ul>
              </div>
            </Reveal>
            <Reveal delay={180} className="flex-1">
              <div className="rounded-[32px] bg-white border border-black/10 p-8 sm:p-10 h-full flex flex-col justify-between min-h-[200px]">
                <p className="font-display text-3xl font-bold">Need tees in bulk?</p>
                <p className="mt-3 text-sm text-black/60">Tell us your quantity, fabric and print requirements for a custom quote.</p>
                <Link href="/bulk" className="mt-5 w-fit rounded-full bg-[#1a1414] px-5 py-3 text-sm font-bold text-white">Request a quote →</Link>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* NEW DROPS STRIP */}
      <section className="bg-[#1a1414] text-white py-16 sm:py-20 overflow-hidden">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex items-end justify-between gap-6 mb-10">
              <h2 className="font-display font-bold text-4xl sm:text-5xl tracking-tight">
                Fresh <span className="font-serif italic font-normal text-[#fd3c39]">drops</span>
              </h2>
              <Link href="/shop?collection=New+Drops" className="hidden sm:inline-flex items-center gap-2 font-semibold text-sm text-white/70 hover:text-white link-underline">
                View all drops
              </Link>
            </div>
          </Reveal>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {newDrops.map((p, i) => (
              <Reveal key={p.id} delay={i * 60}>
                <div className="[&_.text-black]:!text-white [&_.text-black\/50]:!text-white/50 [&_.text-black\/40]:!text-white/40 [&_.bg-\[\#f1ece9\]]:bg-white/10">
                  <ProductCard product={p} />
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* TRENDING + LOW STOCK (dynamic) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid lg:grid-cols-2 gap-12">
          <div>
            <Reveal>
              <div className="flex items-end justify-between mb-8">
                <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight">Trending <span className="font-serif italic font-normal">now</span></h2>
                <Link href="/shop?sort=trending" className="font-semibold text-sm link-underline">See all</Link>
              </div>
            </Reveal>
            <div className="grid grid-cols-2 gap-4 sm:gap-5">
              {trending.map((p, i) => (
                <Reveal key={p.id} delay={i * 60}>
                  <ProductCard product={p} />
                </Reveal>
              ))}
            </div>
          </div>
          <div>
            <Reveal>
              <div className="flex items-end justify-between mb-8">
                <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight">Almost <span className="font-serif italic font-normal">gone</span></h2>
                <Link href="/shop?inStock=1" className="font-semibold text-sm link-underline">Shop in-stock</Link>
              </div>
            </Reveal>
            <div className="grid grid-cols-2 gap-4 sm:gap-5">
              {lowStock.map((p, i) => (
                <Reveal key={p.id} delay={i * 60}>
                  <ProductCard product={p} />
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      <RecentlyViewed />

      {/* 3-PACK BUNDLES + LOOKBOOK SPOTLIGHT */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-8">
        <div className="grid md:grid-cols-2 gap-6">
          <Reveal>
            <Link href="/bundles" className="group block rounded-[32px] bg-[#1a1414] text-white p-8 sm:p-10 h-full transition hover:-translate-y-0.5">
              <span className="inline-block rounded-full bg-[#d1322f] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                Build a 3-tee pack
              </span>
              <h3 className="mt-5 font-display text-3xl sm:text-4xl font-bold leading-[0.95] tracking-tight">
                Build your <span className="font-serif italic font-normal text-[#fd3c39]">3-tee pack</span>
              </h3>
              <p className="mt-3 text-sm text-white/65 max-w-md">
                Mix and match tees in your preferred sizes and colours.
              </p>
              <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-bold text-black transition group-hover:bg-[#d1322f] group-hover:text-white">
                Start building →
              </span>
            </Link>
          </Reveal>
          <Reveal delay={80}>
            <Link href="/lookbook" className="group block rounded-[32px] bg-[#f3e8e8] text-black p-8 sm:p-10 h-full transition hover:-translate-y-0.5">
              <span className="inline-block rounded-full bg-black px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                SS26 Street Style
              </span>
              <h3 className="mt-5 font-display text-3xl sm:text-4xl font-bold leading-[0.95] tracking-tight">
                Shop the <span className="font-serif italic font-normal">lookbook</span>
              </h3>
              <p className="mt-3 text-sm text-black/65 max-w-md">
                Tap any outfit in our street-style gallery to see exact sizes, fit notes, and 1-click add-to-bag.
              </p>
              <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#1a1414] px-6 py-3 text-xs font-bold text-white transition group-hover:bg-black/80">
                Explore fits →
              </span>
            </Link>
          </Reveal>
        </div>
      </section>

      {/* NEWSLETTER CTA */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <Reveal>
          <div className="rounded-[32px] bg-[#fce7e7] px-6 py-14 sm:p-16 text-center relative overflow-hidden">
            <p className="text-xs font-bold tracking-[0.22em] uppercase">Join the drop list</p>
            <h2 className="mt-3 font-display font-bold text-4xl sm:text-6xl tracking-tight leading-[0.95]">
              Get updates on<br /><span className="font-serif italic font-normal">new collections</span>
            </h2>
            <p className="mt-4 text-black/60 max-w-md mx-auto">Sign up for Gear N Wear product news and offers.</p>
            <NewsletterForm variant="light" source="homepage" />
            <p className="mt-4 text-xs text-black/40">No spam. Just drops.</p>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
