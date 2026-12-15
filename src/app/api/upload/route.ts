import { db } from "@/db";
import { uploadedImages } from "@/db/schema";
import { adminAllowed } from "@/lib/admin-auth";
import { ensureSeeded } from "@/lib/seed";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB per image
const MAX_FILES = 10;

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/png": "image/png",
  "image/webp": "image/webp",
  "image/gif": "image/gif",
  "image/avif": "image/avif",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

function resolveMime(file: File): string | null {
  const raw = (file.type || "").toLowerCase().trim();
  if (ALLOWED_MIME[raw]) return ALLOWED_MIME[raw];
  const ext = (file.name || "").split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_MIME[ext] ?? null;
}

export async function GET() {
  if (!(await adminAllowed())) {
    return Response.json({ error: "Log in to the Super Admin first." }, { status: 401 });
  }
  await ensureSeeded();
  const rows = await db
    .select({
      id: uploadedImages.id,
      filename: uploadedImages.filename,
      mimeType: uploadedImages.mimeType,
      sizeBytes: uploadedImages.sizeBytes,
      createdAt: uploadedImages.createdAt,
    })
    .from(uploadedImages)
    .orderBy(desc(uploadedImages.id))
    .limit(40);

  return Response.json({
    files: rows.map((r) => ({ ...r, url: `/api/images/${r.id}` })),
  });
}

export async function POST(req: Request) {
  if (!(await adminAllowed())) {
    return Response.json({ error: "Log in to the Super Admin first." }, { status: 401 });
  }
  await ensureSeeded();

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return Response.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const rawEntries = [...formData.getAll("files"), ...formData.getAll("file")];
  const files = rawEntries.filter((x): x is File => typeof x === "object" && x !== null && "arrayBuffer" in x && x.size > 0);

  if (files.length === 0) {
    return Response.json({ error: "Choose at least one image file to upload" }, { status: 400 });
  }
  if (files.length > MAX_FILES) {
    return Response.json({ error: `Upload up to ${MAX_FILES} images at a time` }, { status: 400 });
  }

  const uploaded: Array<{ id: number; url: string; filename: string; mimeType: string; sizeBytes: number }> = [];

  for (const file of files) {
    const mimeType = resolveMime(file);
    if (!mimeType) {
      return Response.json(
        { error: `"${file.name || "file"}" isn't a supported image (use PNG, JPG, WebP, GIF, or AVIF)` },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return Response.json(
        { error: `"${file.name || "image"}" is too large (max 5 MB per file)` },
        { status: 400 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const cleanName = (file.name || "product-image").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 180) || "image";

    const [row] = await db
      .insert(uploadedImages)
      .values({
        filename: cleanName,
        mimeType,
        sizeBytes: buf.length,
        dataBase64: buf.toString("base64"),
      })
      .returning({
        id: uploadedImages.id,
        filename: uploadedImages.filename,
        mimeType: uploadedImages.mimeType,
        sizeBytes: uploadedImages.sizeBytes,
      });

    uploaded.push({
      id: row.id,
      url: `/api/images/${row.id}`,
      filename: row.filename,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
    });
  }

  return Response.json({ ok: true, files: uploaded }, { status: 201 });
}

export async function DELETE(req: Request) {
  if (!(await adminAllowed())) {
    return Response.json({ error: "Log in to the Super Admin first." }, { status: 401 });
  }
  await ensureSeeded();
  try {
    const body = (await req.json()) as { id?: unknown };
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return Response.json({ error: "Missing image id" }, { status: 400 });
    }
    await db.delete(uploadedImages).where(eq(uploadedImages.id, id));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Failed to delete image" }, { status: 500 });
  }
}
