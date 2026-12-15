import { db } from "@/db";
import { promoCodes } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { adminAllowed } from "@/lib/admin-auth";
import { formatPrice } from "@/lib/utils";
import { enforceRateLimit } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(req, "promo", 40, 60_000);
  if (limited) return limited;
  const params = new URL(req.url).searchParams;
  const code = params.get("code")?.trim().toUpperCase() ?? "";
  const subtotal = Number(params.get("subtotal") ?? "0");
  const count = Number(params.get("count") ?? "0");
  if (!Number.isSafeInteger(subtotal) || subtotal < 0 || !Number.isSafeInteger(count) || count < 0) return Response.json({ valid: false, error: "Invalid bag total" }, { status: 400 });
  if (code === "BUNDLE15" && count < 3) return Response.json({ valid: false, error: "Add at least three tees for the bundle offer." });
  if (!code) return Response.json({ valid: false, error: "Enter a code" });

  const rows = await db.select().from(promoCodes).where(eq(promoCodes.code, code)).limit(1);
  const promo = rows[0];
  if (!promo || !promo.active) return Response.json({ valid: false, error: "Invalid or expired code" });
  if (promo.maxUses && promo.uses >= promo.maxUses) return Response.json({ valid: false, error: "Code limit reached" });
  if (subtotal < promo.minSubtotalCents) return Response.json({ valid: false, error: `Needs a subtotal of at least ${formatPrice(promo.minSubtotalCents)}` });

  let discountCents = 0;
  if (promo.type === "percent") discountCents = Math.round((subtotal * Math.min(100, Math.max(0, promo.value))) / 100);
  else if (promo.type === "fixed") discountCents = Math.min(promo.value, subtotal);
  else if (promo.type === "freeship") discountCents = 0;

  return Response.json({
    valid: true,
    code: promo.code,
    type: promo.type,
    value: promo.value,
    discountCents,
    freeShipping: promo.type === "freeship",
    label: promo.type === "percent" ? `${promo.value}% off` : promo.type === "fixed" ? `${formatPrice(promo.value)} off` : "Free shipping",
  });
}

export async function POST(req: Request) {
  if (!(await adminAllowed())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { code, type, value, minSubtotalCents, maxUses } = await req.json();
    if (!code || !type || value === undefined) return Response.json({ error: "Missing fields" }, { status: 400 });
    const [created] = await db.insert(promoCodes).values({
      code: String(code).toUpperCase(),
      type: String(type),
      value: Number(value),
      minSubtotalCents: Number(minSubtotalCents) || 0,
      maxUses: maxUses ? Number(maxUses) : null,
      active: true,
    }).returning();
    return Response.json(created, { status: 201 });
  } catch {
    return Response.json({ error: "Failed to create promo" }, { status: 500 });
  }
}
