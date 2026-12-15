import Link from "next/link";
import { db } from "@/db";
import { products } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { eq, lte, gte, and, ilike, or, type SQL } from "drizzle-orm";
import { formatPrice } from "@/lib/utils";
import { getStoreSettings } from "@/lib/store-settings";
import ProductCard from "@/components/ProductCard";
import ShopFilters from "./ShopFilters";
import SortSelect from "./SortSelect";
import { CATEGORIES, COLLECTIONS } from "@/lib/data";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function str(v: string | string[] | undefined) {
  return typeof v === "string" ? v : undefined;
}

export default async function ShopPage({ searchParams }: Props) {
  const sp = await searchParams;
  await ensureSeeded();

  const category = str(sp.category) ?? "All";
  const collection = str(sp.collection) ?? "All";
  const search = str(sp.search) ?? str(sp.q) ?? "";
  const sort = str(sp.sort) ?? "featured";
  const requestedPage = Math.max(1, parseInt(str(sp.page) ?? "1", 10) || 1);
  const maxPrice = Math.max(0, parseInt(str(sp.maxPrice) ?? "", 10) || 200000);
  const { freeShippingCents } = await getStoreSettings();
  const colorsParam = str(sp.colors) ?? "";
  const sizesParam = str(sp.sizes) ?? "";
  const inStock = str(sp.inStock) === "1";
  const limit = 12;

  const conditions: (SQL | undefined)[] = [];
  if (category !== "All") conditions.push(eq(products.category, category));
  if (collection !== "All") conditions.push(eq(products.collection, collection));
  if (maxPrice < 200000) conditions.push(lte(products.priceCents, maxPrice));
  if (inStock) conditions.push(gte(products.stock, 1));
  if (search) {
    const like = `%${search}%`;
    conditions.push(or(ilike(products.name, like), ilike(products.tagline, like), ilike(products.category, like), ilike(products.collection, like)));
  }

  // Facets come from the live catalog so admin-created categories/collections appear automatically
  const facetRows = await db.select({ category: products.category, collection: products.collection }).from(products);
  const categoryOptions = ["All", ...new Set([...CATEGORIES.filter((c) => c !== "All"), ...facetRows.map((r) => r.category)])];
  const collectionOptions = ["All", ...new Set([...COLLECTIONS.filter((c) => c !== "All"), ...facetRows.map((r) => r.collection)])];

  let rows = await db.select().from(products).where(conditions.length ? and(...conditions) : undefined);

  if (colorsParam) {
    const wanted = colorsParam.split(",").filter(Boolean);
    rows = rows.filter((r) => (r.colors as string[]).some((c) => wanted.includes(c)));
  }
  if (sizesParam) {
    const wanted = sizesParam.split(",").filter(Boolean);
    rows = rows.filter((r) => (r.sizes as string[]).some((s) => wanted.includes(s)));
  }

  switch (sort) {
    case "price-asc": rows.sort((a, b) => a.priceCents - b.priceCents); break;
    case "price-desc": rows.sort((a, b) => b.priceCents - a.priceCents); break;
    case "rating": rows.sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating)); break;
    case "name": rows.sort((a, b) => a.name.localeCompare(b.name)); break;
    case "newest": rows.sort((a, b) => b.id - a.id); break;
    case "trending": rows.sort((a, b) => b.views - a.views); break;
    default: rows.sort((a, b) => Number(b.featured) - Number(a.featured) || b.views - a.views);
  }

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const paged = rows.slice((page - 1) * limit, page * limit);

  const buildHref = (overrides: Record<string, string | null>) => {
    const params = new URLSearchParams();
    const merged: Record<string, string> = {
      category: category !== "All" ? category : "",
      collection: collection !== "All" ? collection : "",
      search: search || "",
      sort: sort !== "featured" ? sort : "",
      maxPrice: maxPrice < 200000 ? String(maxPrice) : "",
      colors: colorsParam,
      sizes: sizesParam,
      inStock: inStock ? "1" : "",
      page: page > 1 ? String(page) : "",
      ...Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== null)),
    };
    Object.entries(merged).forEach(([k, v]) => { if (v) params.set(k, v); });
    const qs = params.toString();
    return qs ? `/shop?${qs}` : "/shop";
  };

  const activeCount =
    (category !== "All" ? 1 : 0) + (collection !== "All" ? 1 : 0) + (search ? 1 : 0) +
    (colorsParam ? colorsParam.split(",").length : 0) + (sizesParam ? sizesParam.split(",").length : 0) +
    (maxPrice < 200000 ? 1 : 0) + (inStock ? 1 : 0);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div>
          <p className="text-xs font-bold tracking-[0.22em] uppercase text-black/40">The full lineup · Live inventory</p>
          <h1 className="mt-2 font-display font-bold text-4xl sm:text-6xl tracking-tight leading-[0.95]">
            {search ? <>Results for <span className="font-serif italic font-normal">"{search}"</span></> : <>Shop all <span className="font-serif italic font-normal">tees</span></>}
          </h1>
          <p className="mt-3 text-black/50 text-sm">{total} styles · Page {page} of {totalPages} · {freeShippingCents === 0 ? "Free standard shipping" : `Free standard shipping from ${formatPrice(freeShippingCents)}`}</p>
        </div>
        <SortSelect value={sort} hiddenParams={{ category, collection, search, maxPrice: String(maxPrice), colors: colorsParam, sizes: sizesParam, ...(inStock ? { inStock: "1" } : {}) }} />
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] gap-10">
        <ShopFilters
          category={category}
          collection={collection}
          search={search}
          maxPrice={maxPrice}
          colorsParam={colorsParam}
          sizesParam={sizesParam}
          inStock={inStock}
          activeCount={activeCount}
          categories={categoryOptions}
          collections={collectionOptions}
        />

        <div>
          {paged.length === 0 ? (
            <div className="text-center py-24 bg-white/60 border border-black/10 rounded-[24px]">
              <p className="text-5xl">🔍</p>
              <p className="mt-4 font-display font-bold text-2xl">No tees match those filters</p>
              <p className="mt-2 text-black/50 text-sm">Try clearing a filter or two.</p>
              <Link href="/shop" className="mt-6 inline-block bg-[#1a1414] text-white px-6 py-3 rounded-full text-sm font-bold">Clear filters</Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
                {paged.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-2 flex-wrap">
                  {page > 1 && <Link href={buildHref({ page: String(page - 1) })} className="px-5 py-3 rounded-full border border-black/15 text-sm font-bold hover:bg-black hover:text-white transition">← Prev</Link>}
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <Link
                      key={i}
                      href={buildHref({ page: String(i + 1) })}
                      className={`w-11 h-11 rounded-full grid place-items-center text-sm font-bold border transition ${page === i + 1 ? "bg-[#1a1414] text-white border-[#1a1414]" : "border-black/15 hover:border-black"}`}
                    >
                      {i + 1}
                    </Link>
                  ))}
                  {page < totalPages && <Link href={buildHref({ page: String(page + 1) })} className="px-5 py-3 rounded-full border border-black/15 text-sm font-bold hover:bg-black hover:text-white transition">Next →</Link>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
