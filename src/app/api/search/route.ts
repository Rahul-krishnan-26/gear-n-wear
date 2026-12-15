import { db } from "@/db";
import { products } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { ilike, or } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeeded();
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return Response.json({ suggestions: [], products: [] });

  const like = `%${q}%`;
  const rows = await db.select().from(products).where(
    or(ilike(products.name, like), ilike(products.tagline ?? "", like), ilike(products.category, like), ilike(products.collection, like))
  );

  const suggestions = [...new Set(rows.flatMap((r) => [r.name, r.category, r.collection, ...(r.tagline ? [r.tagline] : [])]))]
    .filter((s) => s.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 6);

  return Response.json({
    suggestions,
    products: rows.slice(0, 6).map((r) => ({
      id: r.id, slug: r.slug, name: r.name, priceCents: r.priceCents, image: (r.images as string[])[0], category: r.category, rating: r.rating,
    })),
    total: rows.length,
  });
}
