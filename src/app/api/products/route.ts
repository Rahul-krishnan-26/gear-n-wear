import { db } from "@/db";
import { products } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { eq, and, gte, lte, ilike, or } from "drizzle-orm";
import { adminAllowed } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeeded();
  const url = new URL(req.url);
  const q = url.searchParams;

  const category = q.get("category");
  const collection = q.get("collection");
  const search = q.get("search") ?? q.get("q");
  const sort = q.get("sort") ?? "featured";
  const page = Math.max(1, parseInt(q.get("page") ?? "1"));
  const limit = Math.min(48, Math.max(1, parseInt(q.get("limit") ?? "48")));
  const maxPrice = q.get("maxPrice") ? parseInt(q.get("maxPrice")!) : null;
  const minPrice = q.get("minPrice") ? parseInt(q.get("minPrice")!) : null;
  const colorsParam = q.get("colors");
  const sizesParam = q.get("sizes");
  const inStockOnly = q.get("inStock") === "1";
  const featuredOnly = q.get("featured") === "1";

  const conditions: any[] = [];
  if (category && category !== "All") conditions.push(eq(products.category, category));
  if (collection && collection !== "All") conditions.push(eq(products.collection, collection));
  if (maxPrice) conditions.push(lte(products.priceCents, maxPrice));
  if (minPrice) conditions.push(gte(products.priceCents, minPrice));
  if (inStockOnly) conditions.push(gte(products.stock, 1));
  if (featuredOnly) conditions.push(eq(products.featured, true));
  if (search) {
    const like = `%${search}%`;
    conditions.push(or(ilike(products.name, like), ilike(products.tagline ?? "", like), ilike(products.category, like), ilike(products.collection, like)));
  }

  let rows = await db.select().from(products).where(conditions.length ? and(...conditions) : undefined);

  if (colorsParam) {
    const wanted = colorsParam.split(",").map((s) => s.trim()).filter(Boolean);
    if (wanted.length) rows = rows.filter((r) => (r.colors as string[]).some((c) => wanted.includes(c)));
  }
  if (sizesParam) {
    const wanted = sizesParam.split(",").map((s) => s.trim()).filter(Boolean);
    if (wanted.length) rows = rows.filter((r) => (r.sizes as string[]).some((s) => wanted.includes(s)));
  }

  switch (sort) {
    case "price-asc": rows.sort((a, b) => a.priceCents - b.priceCents); break;
    case "price-desc": rows.sort((a, b) => b.priceCents - a.priceCents); break;
    case "rating": rows.sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating)); break;
    case "name": rows.sort((a, b) => a.name.localeCompare(b.name)); break;
    case "newest": rows.sort((a, b) => b.id - a.id); break;
    case "trending": rows.sort((a, b) => b.views - a.views); break;
    case "stock": rows.sort((a, b) => a.stock - b.stock); break;
    default: rows.sort((a, b) => Number(b.featured) - Number(a.featured) || b.views - a.views);
  }

  const total = rows.length;
  const paged = rows.slice((page - 1) * limit, page * limit);

  if (!q.get("page") && !q.get("limit") && !q.get("sort") && !q.get("search") && !q.get("q")) {
    return Response.json(rows);
  }

  return Response.json({
    data: paged, total, page, limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    facets: { categories: [...new Set(rows.map((r) => r.category))], collections: [...new Set(rows.map((r) => r.collection))] },
  });
}

export async function POST(req: Request) {
  if (!(await adminAllowed())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const slug = (body.slug ?? body.name?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ?? `tee-${Date.now()}`) as string;
    const [created] = await db.insert(products).values({
      slug,
      name: body.name,
      tagline: body.tagline ?? null,
      description: body.description ?? "",
      priceCents: Number(body.priceCents) || 3800,
      compareAtCents: body.compareAtCents ? Number(body.compareAtCents) : null,
      category: body.category ?? "Oversized",
      collection: body.collection ?? "New Drops",
      colors: body.colors ?? ["Washed Black"],
      sizes: body.sizes ?? ["XS", "S", "M", "L", "XL"],
      images: body.images ?? ["https://images.pexels.com/photos/3399996/pexels-photo-3399996.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200"],
      rating: body.rating ? String(body.rating) : "4.8",
      reviewCount: Number(body.reviewCount) || 0,
      badge: body.badge ?? null,
      featured: !!body.featured,
      stock: Number(body.stock) ?? 50,
      views: Number(body.views) || 0,
    }).returning();
    return Response.json(created, { status: 201 });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Failed to create product" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  if (!(await adminAllowed())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id, ...data } = await req.json();
    if (!id) return Response.json({ error: "Missing id" }, { status: 400 });
    const patch: any = {};
    Object.entries(data).forEach(([k, v]) => { if (v !== undefined) patch[k] = v; });
    const [updated] = await db.update(products).set(patch).where(eq(products.id, Number(id))).returning();
    return Response.json(updated);
  } catch {
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!(await adminAllowed())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id } = await req.json();
    if (!id) return Response.json({ error: "Missing id" }, { status: 400 });
    await db.delete(products).where(eq(products.id, Number(id)));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}
