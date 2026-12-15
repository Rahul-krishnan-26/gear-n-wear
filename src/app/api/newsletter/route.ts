import { db } from "@/db";
import { subscribers } from "@/db/schema";
import { adminAllowed } from "@/lib/admin-auth";
import { enforceRateLimit, fail, isEmail, json, readJson } from "@/lib/http";
import { enqueueNotification } from "@/lib/notifications";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "newsletter", 8, 60_000);
  if (limited) return limited;
  const body = await readJson(req);
  if (!body || !isEmail(body.email) || String(body.email).trim().length > 160) return fail("Valid email required");
  const email = String(body.email).toLowerCase().trim();
  const source = typeof body.source === "string" ? body.source.trim().slice(0, 80) : "site";
  try {
    await ensureSeeded();
    const isNew = await db.transaction(async (tx) => {
      const [row] = await tx.insert(subscribers).values({ email, source }).onConflictDoNothing().returning({ id: subscribers.id });
      if (row && !source.startsWith("waitlist")) await enqueueNotification({ channel: "email", recipient: email, template: "welcome" }, tx);
      return Boolean(row);
    });
    return json({ ok: true, message: "You’re on the Gear N Wear list." }, isNew ? 201 : 200);
  } catch {
    return fail("Failed to subscribe", 500);
  }
}

export async function GET() {
  if (!(await adminAllowed())) return fail("Unauthorized", 401);
  await ensureSeeded();
  const rows = await db.select().from(subscribers);
  return json({ count: rows.length, subscribers: rows });
}
