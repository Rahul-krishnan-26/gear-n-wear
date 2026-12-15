import { db } from "@/db";
import { uploadedImages } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return new Response("Not found", { status: 404 });
  }

  await ensureSeeded();
  const [row] = await db
    .select({
      mimeType: uploadedImages.mimeType,
      dataBase64: uploadedImages.dataBase64,
    })
    .from(uploadedImages)
    .where(eq(uploadedImages.id, numericId))
    .limit(1);

  if (!row) {
    return new Response("Not found", { status: 404 });
  }

  const buf = Buffer.from(row.dataBase64, "base64");
  return new Response(buf, {
    status: 200,
    headers: {
      "Content-Type": row.mimeType,
      "Content-Length": String(buf.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
