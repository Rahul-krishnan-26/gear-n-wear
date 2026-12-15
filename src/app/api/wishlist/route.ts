import { db } from "@/db";
import { wishlistItems, products } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { enforceRateLimit } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeeded();
  const visitorId = new URL(req.url).searchParams.get("visitorId") ?? "";
  if (!visitorId) return Response.json({ items: [] });
  const rows = await db.select().from(wishlistItems).where(eq(wishlistItems.visitorId, visitorId));
  const slugs = rows.map((r) => r.productSlug);
  if (!slugs.length) return Response.json({ items: [] });
  const all = await db.select().from(products);
  const items = all.filter((p) => slugs.includes(p.slug));
  return Response.json({ items });
}

export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "wishlist", 60, 60_000);
  if (limited) return limited;
  try {
    const { visitorId, slug } = await req.json();
    if (!visitorId || !slug) return Response.json({ error: "Missing fields" }, { status: 400 });
    const existing = await db.select().from(wishlistItems).where(and(eq(wishlistItems.visitorId, visitorId), eq(wishlistItems.productSlug, slug))).limit(1);
    if (existing[0]) return Response.json({ ok: true, already: true });
    await db.insert(wishlistItems).values({ visitorId, productSlug: slug });
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { visitorId, slug } = await req.json();
    if (!visitorId || !slug) return Response.json({ error: "Missing fields" }, { status: 400 });
    await db.delete(wishlistItems).where(and(eq(wishlistItems.visitorId, visitorId), eq(wishlistItems.productSlug, slug)));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Failed" }, { status: 500 });
  }
}
