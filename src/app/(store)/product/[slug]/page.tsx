import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { products, reviews } from "@/db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import ProductDetailClient from "./ProductDetailClient";
import ProductCard from "@/components/ProductCard";
import Reveal from "@/components/Reveal";
import { getStoreSettings } from "@/lib/store-settings";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await ensureSeeded();
  const rows = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
  const p = rows[0];
  if (!p) return { title: "Not found — GEAR & WEAR" };
  return {
    title: `${p.name} — GEAR & WEAR`,
    description: p.tagline ?? p.description.slice(0, 160),
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await ensureSeeded();

  const rows = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
  const product = rows[0];
  if (!product) notFound();

  // Dynamic view tracking
  await db.update(products).set({ views: sql`${products.views} + 1` }).where(eq(products.id, product.id));

  const { freeShippingCents } = await getStoreSettings();
  const productReviews = await db
    .select()
    .from(reviews)
    .where(eq(reviews.productId, product.id))
    .orderBy(desc(reviews.createdAt));

  const all = await db.select().from(products);
  const relatedFiltered = all
    .filter((p) => p.id !== product.id && (p.category === product.category || p.collection === product.collection))
    .sort((a, b) => b.views - a.views)
    .slice(0, 4);

  const trending = [...all].sort((a, b) => b.views - a.views).filter((p) => p.id !== product.id).slice(0, 4);

  const productData = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    tagline: product.tagline,
    description: product.description,
    priceCents: product.priceCents,
    compareAtCents: product.compareAtCents,
    category: product.category,
    collection: product.collection,
    colors: product.colors as string[],
    sizes: product.sizes as string[],
    images: product.images as string[],
    rating: product.rating,
    reviewCount: product.reviewCount,
    badge: product.badge,
    stock: product.stock,
    views: product.views,
  };

  const reviewsData = productReviews.map((r) => ({
    id: r.id,
    author: r.author,
    rating: r.rating,
    title: r.title,
    body: r.body,
    verified: r.verified,
    helpful: r.helpful,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <nav className="flex items-center gap-2 text-xs text-black/50 mb-6 overflow-x-auto whitespace-nowrap">
        <Link href="/" className="hover:text-black">Home</Link>
        <span>/</span>
        <Link href="/shop" className="hover:text-black">Shop</Link>
        <span>/</span>
        <Link href={`/shop?category=${encodeURIComponent(product.category)}`} className="hover:text-black">{product.category}</Link>
        <span>/</span>
        <span className="text-black font-medium">{product.name}</span>
        <span className="ml-auto hidden sm:inline text-black/40">{product.views.toLocaleString()} views</span>
      </nav>

      <ProductDetailClient product={productData} reviews={reviewsData} freeShippingCents={freeShippingCents} />

      {relatedFiltered.length > 0 && (
        <section className="mt-20 sm:mt-28">
          <Reveal>
            <div className="flex items-end justify-between mb-8">
              <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight">
                You might also <span className="font-serif italic font-normal">like</span>
              </h2>
              <Link href="/shop" className="hidden sm:inline-flex font-semibold text-sm link-underline">View all tees</Link>
            </div>
          </Reveal>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {relatedFiltered.map((p, i) => (
              <Reveal key={p.id} delay={i * 60}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {trending.length > 0 && (
        <section className="mt-16">
          <Reveal>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight mb-8">
              Trending <span className="font-serif italic font-normal">this week</span>
            </h2>
          </Reveal>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {trending.map((p, i) => (
              <Reveal key={p.id} delay={i * 60}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
