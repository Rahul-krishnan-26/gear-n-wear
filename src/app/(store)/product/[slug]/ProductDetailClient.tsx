"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import SizeGuideModal from "@/components/SizeGuideModal";
import { formatPrice, COLOR_HEX } from "@/lib/utils";

type ProductData = {
  id: number;
  slug: string;
  name: string;
  tagline: string | null;
  description: string;
  priceCents: number;
  compareAtCents: number | null;
  category: string;
  collection: string;
  colors: string[];
  sizes: string[];
  images: string[];
  rating: string;
  reviewCount: number;
  badge: string | null;
  stock: number;
  views?: number;
};

type ReviewData = {
  id: number;
  author: string;
  rating: number;
  title: string;
  body: string;
  verified: boolean;
  helpful: number;
  createdAt: string;
};

function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" fill={i <= rating ? "#1a1414" : "none"} stroke="#1a1414" strokeWidth="1.5">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      ))}
    </span>
  );
}

export default function ProductDetailClient({ product, reviews, freeShippingCents }: { product: ProductData; reviews: ReviewData[]; freeShippingCents: number }) {
  const router = useRouter();
  const freeShippingLabel = freeShippingCents ? `Free standard shipping from ${formatPrice(freeShippingCents)}` : "Free standard shipping";
  const { addItem, openCart } = useCart();
  const { toggle, isWished } = useWishlist();
  const wished = isWished(product.slug);
  const outOfStock = product.stock <= 0;

  // Recently viewed tracking
  useEffect(() => {
    try {
      const raw = localStorage.getItem("gnw-recently-viewed");
      const list = raw ? JSON.parse(raw) : [];
      const next = [product.slug, ...list.filter((s: string) => s !== product.slug)].slice(0, 8);
      localStorage.setItem("gnw-recently-viewed", JSON.stringify(next));
    } catch {}
  }, [product.slug]);

  const [reviewSort, setReviewSort] = useState<"newest" | "helpful" | "highest" | "lowest">("newest");
  const [sizeGuide, setSizeGuide] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<number | null>(null);
  const [voted, setVoted] = useState<Set<number>>(new Set());
  const [activeImg, setActiveImg] = useState(0);
  const [selectedColor, setSelectedColor] = useState(product.colors[0] ?? "Washed Black");
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [sizeError, setSizeError] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>("details");
  const [reviewForm, setReviewForm] = useState({ author: "", rating: 5, title: "", body: "" });
  const [localReviews, setLocalReviews] = useState<ReviewData[]>(reviews);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const discount = product.compareAtCents
    ? Math.round(((product.compareAtCents - product.priceCents) / product.compareAtCents) * 100)
    : 0;

  const avgRating = useMemo(() => {
    if (localReviews.length === 0) return 0;
    return localReviews.reduce((s, r) => s + r.rating, 0) / localReviews.length;
  }, [localReviews]);

  const ratingBreakdown = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    localReviews.forEach((r) => { counts[r.rating - 1]++; });
    return counts;
  }, [localReviews]);

  const displayedReviews = useMemo(() => {
    let list = [...localReviews];
    if (reviewFilter) list = list.filter((r) => r.rating === reviewFilter);
    if (reviewSort === "helpful") list.sort((a, b) => b.helpful - a.helpful);
    else if (reviewSort === "highest") list.sort((a, b) => b.rating - a.rating);
    else if (reviewSort === "lowest") list.sort((a, b) => a.rating - b.rating);
    else list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  }, [localReviews, reviewSort, reviewFilter]);

  const voteHelpful = async (id: number) => {
    if (voted.has(id)) return;
    setVoted(new Set(voted).add(id));
    setLocalReviews((prev) => prev.map((r) => (r.id === id ? { ...r, helpful: r.helpful + 1 } : r)));
    fetch("/api/reviews", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
  };

  const handleAdd = (buyNow = false) => {
    if (!selectedSize) {
      setSizeError(true);
      return;
    }
    addItem(
      {
        slug: product.slug,
        name: product.name,
        priceCents: product.priceCents,
        image: product.images[activeImg] ?? product.images[0],
        size: selectedSize,
        color: selectedColor,
      },
      qty
    );
    if (buyNow) router.push("/checkout");
    else openCart();
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewForm.author.trim() || !reviewForm.title.trim() || !reviewForm.body.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productSlug: product.slug, ...reviewForm }),
      });
      if (res.ok) {
        const created = await res.json();
        setLocalReviews((prev) => [{ ...created, createdAt: new Date().toISOString() }, ...prev]);
        setReviewForm({ author: "", rating: 5, title: "", body: "" });
        setSubmitted(true);
        setTimeout(() => setSubmitted(false), 3000);
      }
    } catch {}
    setSubmitting(false);
  };

  const sections = [
    {
      id: "details",
      title: "Details & fit",
      content: (
        <p className="whitespace-pre-line text-sm leading-relaxed text-black/70">{product.description || "See available sizes and colours above."}</p>
      ),
    },
    {
      id: "shipping",
      title: "Shipping & returns",
      content: (
        <p className="text-sm text-black/70 leading-relaxed">
          {freeShippingLabel} in India. You’ll see the delivery options at checkout. For return or exchange questions, contact the store before sending an item back.
        </p>
      ),
    },
    {
      id: "care",
      title: "Care instructions",
      content: (
        <p className="text-sm text-black/70 leading-relaxed">
          Machine wash cold, inside out. Tumble dry low or hang dry for longest life. Do not bleach. The garment-dyed fade will soften beautifully over time.
        </p>
      ),
    },
  ];

  return (
    <div>
      <div className="grid lg:grid-cols-2 gap-8 lg:gap-14">
        {/* Gallery */}
        <div>
          <div className="relative rounded-[28px] overflow-hidden bg-[#f1ece9] aspect-[3/4]">
            <img
              key={activeImg}
              src={product.images[activeImg]}
              alt={product.name}
              className="w-full h-full object-cover animate-fade"
            />
            {product.badge && (
              <span className="absolute top-4 left-4 bg-[#d1322f] text-white text-xs font-bold uppercase tracking-wide px-3.5 py-2 rounded-full">
                {product.badge}
              </span>
            )}
            {discount > 0 && (
              <span className="absolute top-4 right-16 bg-[#fd3c39] text-white text-xs font-bold px-3 py-2 rounded-full">
                Save {discount}%
              </span>
            )}
            <button
              onClick={() => toggle(product.slug)}
              aria-label="Wishlist"
              className={`absolute top-4 right-4 w-10 h-10 rounded-full grid place-items-center backdrop-blur transition ${wished ? "bg-[#fd3c39] text-white" : "bg-white/90 text-black hover:bg-white"}`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill={wished ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
            </button>
            {outOfStock && (
              <span className="absolute bottom-16 left-1/2 -translate-x-1/2 bg-[#1a1414] text-white text-xs font-bold px-4 py-2 rounded-full">Sold out</span>
            )}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
              {product.images.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setActiveImg(i)}
                  className={`h-2 rounded-full transition-all ${i === activeImg ? "w-8 bg-white" : "w-2 bg-white/50"}`}
                  aria-label={`View image ${i + 1}`}
                />
              ))}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-3">
            {product.images.map((src, i) => (
              <button
                key={i}
                onClick={() => setActiveImg(i)}
                className={`rounded-2xl overflow-hidden aspect-square bg-[#f1ece9] border-2 transition ${i === activeImg ? "border-black" : "border-transparent opacity-70 hover:opacity-100"}`}
              >
                <img src={src} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        {/* Info */}
        <div className="lg:sticky lg:top-32 lg:self-start">
          <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-widest text-black/40">
            <span>{product.collection}</span>
            <span className="w-1 h-1 rounded-full bg-black/30" />
            <span>{product.category}</span>
          </div>

          <h1 className="mt-3 font-display font-bold text-4xl sm:text-5xl tracking-tight leading-[0.95]">
            {product.name}
          </h1>
          {product.tagline && (
            <p className="mt-3 font-serif italic text-xl text-black/60">{product.tagline}</p>
          )}

          <div className="mt-4 flex items-center gap-3">
            {localReviews.length > 0 && <><Stars rating={Math.round(avgRating)} /><span className="text-sm font-semibold">{avgRating.toFixed(1)}</span></>}
            <a href="#reviews" className="text-sm text-black/50 underline underline-offset-2 hover:text-black">
              {localReviews.length ? `${localReviews.length.toLocaleString()} reviews` : "No reviews yet"}
            </a>
          </div>

          <div className="mt-5 flex items-baseline gap-3">
            <span className="font-display font-bold text-3xl">{formatPrice(product.priceCents)}</span>
            {product.compareAtCents && (
              <>
                <span className="text-lg text-black/40 line-through">{formatPrice(product.compareAtCents)}</span>
                <span className="bg-[#fd3c39] text-white text-xs font-bold px-2.5 py-1 rounded-full">-{discount}%</span>
              </>
            )}
          </div>

          <p className="mt-5 text-black/60 leading-relaxed">{product.description}</p>

          {/* Color */}
          <div className="mt-7">
            <p className="text-sm font-semibold">Color — <span className="font-normal text-black/60">{selectedColor}</span></p>
            <div className="mt-3 flex gap-2.5">
              {product.colors.map((c) => (
                <button
                  key={c}
                  onClick={() => setSelectedColor(c)}
                  className={`w-10 h-10 rounded-full border-2 transition ${selectedColor === c ? "border-black scale-110" : "border-black/15 hover:border-black/40"}`}
                  style={{ background: COLOR_HEX[c] ?? "#ccc" }}
                  title={c}
                  aria-label={c}
                />
              ))}
            </div>
          </div>

          {/* Size */}
          <div className="mt-6">
            <div className="flex justify-between items-center">
              <p className="text-sm font-semibold">Size {selectedSize && <span className="font-normal text-black/60">— {selectedSize}</span>}</p>
              <button type="button" onClick={() => setSizeGuide(true)} className="text-xs text-black/50 underline underline-offset-2 hover:text-black">Size guide</button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {product.sizes.map((s) => (
                <button
                  key={s}
                  onClick={() => { setSelectedSize(s); setSizeError(false); }}
                  className={`min-w-[52px] h-12 px-4 rounded-full text-sm font-semibold border transition ${selectedSize === s ? "bg-[#1a1414] text-white border-[#1a1414]" : "bg-white border-black/15 hover:border-black"}`}
                >
                  {s}
                </button>
              ))}
            </div>
            {sizeError && <p className="mt-2 text-sm text-red-600 font-medium">Please select a size</p>}
            {outOfStock ? (
              <WaitlistForm slug={product.slug} name={product.name} />
            ) : product.stock < 50 ? (
              <p className="mt-3 text-sm font-medium flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#fd3c39] animate-pulse" />
                Only {product.stock} left in stock — selling fast
              </p>
            ) : (
              <p className="mt-3 text-sm text-green-700 font-medium flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-600" /> In stock ({product.stock} available)
              </p>
            )}
          </div>

          {/* Qty + Add */}
          <div className="mt-7 flex gap-3">
            <div className="flex items-center border border-black/15 rounded-full bg-white">
              <button onClick={() => setQty(Math.max(1, qty - 1))} className="w-11 h-12 grid place-items-center text-lg hover:bg-black/5 rounded-full">−</button>
              <span className="w-8 text-center font-bold">{qty}</span>
              <button onClick={() => setQty(Math.min(10, qty + 1))} className="w-11 h-12 grid place-items-center text-lg hover:bg-black/5 rounded-full">+</button>
            </div>
            <button
              onClick={() => handleAdd()}
              disabled={outOfStock}
              className="flex-1 bg-[#1a1414] text-white rounded-full font-bold text-sm tracking-wide hover:bg-black/85 transition active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {outOfStock ? "Sold Out" : `Add to Bag — ${formatPrice(product.priceCents * qty)}`}
            </button>
            <button
              onClick={() => toggle(product.slug)}
              aria-label="Wishlist"
              className={`w-12 h-12 rounded-full border grid place-items-center shrink-0 transition ${wished ? "bg-[#fd3c39] text-white border-[#fd3c39]" : "border-black/15 hover:border-black"}`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill={wished ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
            </button>
          </div>

          <button
            onClick={() => handleAdd(true)}
            disabled={outOfStock}
            className="mt-3 w-full bg-[#d1322f] text-white rounded-full font-bold text-sm tracking-wide py-4 hover:bg-[#b91c1c] transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Buy It Now
          </button>

          {/* Perks */}
          <div className="mt-7 grid grid-cols-3 gap-3 text-center">
            {[
              { icon: "🚚", label: freeShippingLabel },
              { icon: "📦", label: "India delivery" },
              { icon: "💵", label: "COD available" },
            ].map((p) => (
              <div key={p.label} className="bg-white border border-black/10 rounded-2xl py-4 px-2">
                <p className="text-xl">{p.icon}</p>
                <p className="text-xs font-semibold mt-1">{p.label}</p>
              </div>
            ))}
          </div>

          {/* Accordions */}
          <div className="mt-7 divide-y divide-black/10 border-y border-black/10">
            {sections.map((s) => (
              <div key={s.id}>
                <button onClick={() => setOpenSection(openSection === s.id ? null : s.id)} className="w-full flex justify-between items-center py-4 font-semibold text-sm">
                  {s.title}
                  <span className="text-lg">{openSection === s.id ? "−" : "+"}</span>
                </button>
                {openSection === s.id && <div className="pb-5 animate-fade">{s.content}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* REVIEWS */}
      <section id="reviews" className="mt-20 sm:mt-28">
        <div className="grid lg:grid-cols-[320px_1fr] gap-10">
          {/* Summary */}
          <div className="lg:sticky lg:top-32 lg:self-start">
            <h2 className="font-display font-bold text-3xl tracking-tight">Reviews</h2>
            <div className="mt-5 bg-white border border-black/10 rounded-[24px] p-6">
              <p className="font-display font-bold text-5xl">{avgRating.toFixed(1)}</p>
              <div className="mt-2"><Stars rating={Math.round(avgRating)} size={16} /></div>
              <p className="mt-2 text-sm text-black/50">{localReviews.length} verified reviews</p>
              <div className="mt-5 space-y-2">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = ratingBreakdown[star - 1];
                  const pct = localReviews.length ? Math.round((count / localReviews.length) * 100) : 0;
                  return (
                    <div key={star} className="flex items-center gap-3 text-xs">
                      <span className="w-6 font-semibold">{star}★</span>
                      <div className="flex-1 h-2 bg-black/10 rounded-full overflow-hidden">
                        <div className="h-full bg-[#1a1414] rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-8 text-black/50">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Write review */}
            <form onSubmit={submitReview} className="mt-5 bg-white border border-black/10 rounded-[24px] p-6 space-y-3">
              <p className="font-bold text-sm">Write a review</p>
              <input
                value={reviewForm.author}
                onChange={(e) => setReviewForm({ ...reviewForm, author: e.target.value })}
                placeholder="Your name"
                className="w-full border border-black/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-black"
                required
              />
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <button key={i} type="button" onClick={() => setReviewForm({ ...reviewForm, rating: i })} className="p-1">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill={i <= reviewForm.rating ? "#1a1414" : "none"} stroke="#1a1414" strokeWidth="1.5">
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  </button>
                ))}
              </div>
              <input
                value={reviewForm.title}
                onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                placeholder="Review title"
                className="w-full border border-black/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-black"
                required
              />
              <textarea
                value={reviewForm.body}
                onChange={(e) => setReviewForm({ ...reviewForm, body: e.target.value })}
                placeholder="How's the fit, quality, vibe?"
                rows={3}
                className="w-full border border-black/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-black resize-none"
                required
              />
              <button disabled={submitting} className="w-full bg-[#1a1414] text-white py-3 rounded-full text-sm font-bold disabled:opacity-50 hover:bg-black/85 transition">
                {submitting ? "Posting..." : submitted ? "Posted! ✓" : "Post review"}
              </button>
            </form>
          </div>

          {/* Review list */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 bg-white border border-black/10 rounded-2xl p-4">
              <span className="text-xs font-bold uppercase tracking-widest text-black/40">Sort</span>
              <select value={reviewSort} onChange={(e) => setReviewSort(e.target.value as any)} className="text-sm font-semibold outline-none bg-transparent cursor-pointer">
                <option value="newest">Newest</option>
                <option value="helpful">Most helpful</option>
                <option value="highest">Highest rated</option>
                <option value="lowest">Lowest rated</option>
              </select>
              <span className="text-xs font-bold uppercase tracking-widest text-black/40 ml-2">Filter</span>
              <div className="flex gap-1.5">
                {[null, 5, 4, 3, 2, 1].map((v) => (
                  <button key={String(v)} onClick={() => setReviewFilter(v)} className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${reviewFilter === v ? "bg-[#1a1414] text-white border-[#1a1414]" : "border-black/10 hover:border-black"}`}>
                    {v ? `${v}★` : "All"}
                  </button>
                ))}
              </div>
              <span className="ml-auto text-xs text-black/40">{displayedReviews.length} shown</span>
            </div>
            {displayedReviews.length === 0 ? (
              <div className="bg-white border border-black/10 rounded-[24px] p-10 text-center text-black/50">
                No reviews match. Try a different filter.
              </div>
            ) : (
              displayedReviews.map((r) => (
                <article key={r.id} className="bg-white border border-black/10 rounded-[24px] p-6 sm:p-7">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#d1322f] text-white grid place-items-center font-bold text-sm">
                        {r.author.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-bold text-sm flex items-center gap-2">
                          {r.author}
                          {r.verified && <span className="text-[10px] bg-[#d1322f] text-white px-2 py-0.5 rounded-full font-bold uppercase tracking-wide">Verified</span>}
                        </p>
                        <p className="text-xs text-black/40">{new Date(r.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>
                      </div>
                    </div>
                    <Stars rating={r.rating} />
                  </div>
                  <h3 className="mt-4 font-bold">{r.title}</h3>
                  <p className="mt-1.5 text-sm text-black/60 leading-relaxed">{r.body}</p>
                  <button
                    onClick={() => voteHelpful(r.id)}
                    disabled={voted.has(r.id)}
                    className={`mt-4 text-xs font-semibold px-4 py-2 rounded-full border transition ${voted.has(r.id) ? "bg-[#d1322f] text-white border-[#d1322f]" : "border-black/15 hover:border-black"}`}
                  >
                    👍 Helpful ({r.helpful}){voted.has(r.id) ? " ✓" : ""}
                  </button>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      <SizeGuideModal open={sizeGuide} onClose={() => setSizeGuide(false)} />
    </div>
  );
}

/** Restock notification for sold-out products — signs the shopper up with the
 *  newsletter API using a `waitlist:` source, so demand shows up in the admin. */
function WaitlistForm({ slug, name }: { slug: string; name: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setState("error");
      setMsg("Enter a valid email address.");
      return;
    }
    setState("busy");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), source: `waitlist:${slug}` }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setState("done");
        setMsg(data.already ? "You're already on the list — we'll email you when it's back." : "You're on the list — we'll email you when it's back.");
      } else {
        setState("error");
        setMsg(data.error ?? "Something went wrong — please try again.");
      }
    } catch {
      setState("error");
      setMsg("Network error — please try again.");
    }
  };

  if (state === "done") {
    return (
      <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
        ✓ {msg}
        <span className="mt-0.5 block text-xs font-normal text-emerald-700/80">Restock alerts for “{name}” only.</span>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-3">
      <p className="text-sm font-bold text-red-600">Sold out — join the restock list</p>
      <div className="mt-2 flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (state === "error") setState("idle");
          }}
          placeholder="you@email.com"
          aria-label="Email for restock alert"
          className="min-w-0 flex-1 rounded-full border border-black/10 bg-white px-4 py-3 text-sm outline-none transition focus:border-black"
        />
        <button
          type="submit"
          disabled={state === "busy"}
          className="shrink-0 rounded-full bg-[#1a1414] px-5 py-3 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50"
        >
          {state === "busy" ? "Joining…" : "Notify me"}
        </button>
      </div>
      {state === "error" && <p className="mt-1.5 text-xs font-semibold text-red-600">{msg}</p>}
    </form>
  );
}
