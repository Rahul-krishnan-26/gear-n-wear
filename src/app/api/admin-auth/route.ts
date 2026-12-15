import { clearAdminSession, createAdminSession, passwordMatches, usingDemoPassword } from "@/lib/admin-auth";
import { enforceRateLimit, clientIp } from "@/lib/http";
import { audit } from "@/lib/audit";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "admin-login", 10, 10 * 60_000);
  if (limited) return limited;
  let body: { password?: unknown; action?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    /* fall through to validation below */
  }

  if (body.action === "logout") {
    await clearAdminSession();
    audit({ action: "logout", entity: "session", ip: clientIp(req) });
    return Response.json({ ok: true });
  }

  if (!passwordMatches(body.password)) {
    // Small delay makes brute force unpleasant without locking anyone out of a demo store.
    await new Promise((r) => setTimeout(r, 350));
    return Response.json({ error: "Incorrect password" }, { status: 401 });
  }

  await createAdminSession();
  await ensureSeeded().then(() => audit({ action: "login", entity: "session", ip: clientIp(req) })).catch(() => {});
  return Response.json({ ok: true, demoPassword: usingDemoPassword() });
}
