import { db } from "@/db";
import { products, reviews } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { enforceRateLimit } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug");
  const sort = url.searchParams.get("sort") ?? "newest";
  const minRating = url.searchParams.get("minRating") ? parseInt(url.searchParams.get("minRating")!) : null;

  if (!slug) return Response.json({ error: "slug required" }, { status: 400 });
  await ensureSeeded();
  const rows = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
  if (!rows[0]) return Response.json({ error: "Product not found" }, { status: 404 });

  let list = await db.select().from(reviews).where(eq(reviews.productId, rows[0].id));
  if (minRating) list = list.filter((r) => r.rating >= minRating);
  if (sort === "helpful") list.sort((a, b) => b.helpful - a.helpful);
  else if (sort === "highest") list.sort((a, b) => b.rating - a.rating);
  else if (sort === "lowest") list.sort((a, b) => a.rating - b.rating);
  else list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  return Response.json(list);
}

export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "review", 6, 60_000);
  if (limited) return limited;
  try {
    const body = await req.json();
    const { productSlug, author, rating, title, body: reviewBody } = body;
    if (typeof productSlug !== "string" || !productSlug || typeof author !== "string" || !author.trim() ||
      typeof title !== "string" || !title.trim() || typeof reviewBody !== "string" || !reviewBody.trim() ||
      !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return Response.json({ error: "Enter a name, title, review, and rating from 1 to 5." }, { status: 400 });
    }
    await ensureSeeded();
    const created = await db.transaction(async (tx) => {
      const [product] = await tx.select().from(products).where(eq(products.slug, productSlug)).for("update").limit(1);
      if (!product) return null;
      const [review] = await tx.insert(reviews).values({
        productId: product.id, author: author.trim().slice(0, 80), rating,
        title: title.trim().slice(0, 160), body: reviewBody.trim().slice(0, 2000), verified: false,
      }).returning();
      const [aggregate] = await tx.select({ count: sql<number>`count(*)::int`, average: sql<string>`coalesce(round(avg(${reviews.rating}), 2), 0)` })
        .from(reviews).where(eq(reviews.productId, product.id));
      await tx.update(products).set({ rating: aggregate.average, reviewCount: aggregate.count }).where(eq(products.id, product.id));
      return review;
    });
    if (!created) return Response.json({ error: "Product not found" }, { status: 404 });
    return Response.json(created, { status: 201 });
  } catch (e) {
    console.error("Review error:", e);
    return Response.json({ error: "Failed to post review" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const limited = enforceRateLimit(req, "review-vote", 30, 60_000);
  if (limited) return limited;
  try {
    const { id } = await req.json();
    if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "Invalid review id" }, { status: 400 });
    await ensureSeeded();
    const [updated] = await db.update(reviews).set({ helpful: sql`${reviews.helpful} + 1` }).where(eq(reviews.id, Number(id))).returning();
    return updated ? Response.json(updated) : Response.json({ error: "Review not found" }, { status: 404 });
  } catch {
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}
