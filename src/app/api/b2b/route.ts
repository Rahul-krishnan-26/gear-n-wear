import { ensureSeeded } from "@/lib/seed";
import { enforceRateLimit, fail, json, readJson, isEmail, isIndianMobile } from "@/lib/http";
import { BULK_TIERS, BULK_MOQ, JOB_WORK_MOQ, JOB_WORK_SERVICES, bulkDiscountPct, createEnquiry, priceJobWork } from "@/lib/b2b-service";

export const dynamic = "force-dynamic";

/** GET /api/b2b?qty=120&service=Screen%20Printing → live indicative pricing for the /bulk page */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const qty = Math.max(0, parseInt(url.searchParams.get("qty") ?? "0", 10) || 0);
  const service = url.searchParams.get("service") ?? "";
  return json({
    moq: { bulk: BULK_MOQ, jobwork: JOB_WORK_MOQ },
    tiers: BULK_TIERS,
    bulkDiscountPct: bulkDiscountPct(qty),
    services: Object.entries(JOB_WORK_SERVICES).map(([name, s]) => ({ name, rateCents: s.rateCents, desc: s.desc })),
    jobWork: service && Object.hasOwn(JOB_WORK_SERVICES, service) ? priceJobWork(service, qty) : null,
  });
}

/** POST /api/b2b — public bulk / job-work enquiry form */
export async function POST(req: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(req, "b2b", 6, 60_000);
  if (limited) return limited;
  const b = await readJson<Record<string, unknown>>(req);
  if (!b) return fail("Invalid request body");

  if (b.type !== undefined && b.type !== "bulk" && b.type !== "jobwork") return fail("Choose bulk or job work.");
  const type = b.type === "jobwork" ? "jobwork" : "bulk";
  const company = String(b.company ?? "").trim();
  const contactName = String(b.contactName ?? "").trim();
  const email = String(b.email ?? "").trim();
  const rawCountry = String(b.country ?? "India").trim();
  const country = rawCountry.toLowerCase() === "india" ? "India" : rawCountry;
  const isDomestic = country === "India";
  const rawPhone = String(b.phone ?? "").trim();
  const phone = isDomestic ? rawPhone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "") : rawPhone.replace(/[^+\d]/g, "");
  const quantity = Number(b.quantity);
  const targetPriceCents = b.targetPrice == null || b.targetPrice === "" ? null : Math.round(Number(b.targetPrice) * 100);
  const gstin = String(b.gstin ?? "").trim().toUpperCase();

  if ((targetPriceCents !== null && (!Number.isSafeInteger(targetPriceCents) || targetPriceCents < 0 || targetPriceCents > 2_147_483_647))) return fail("Enter a valid target price.");
  if (!company || company.length > 160) return fail("Company / brand name is required");
  if (!contactName || contactName.length > 120) return fail("Contact name is required");
  if (!isEmail(email) || email.length > 160) return fail("Enter a valid work email");
  if (!country || country.length > 80) return fail("Enter the destination country.");
  if (isDomestic ? !isIndianMobile(phone) : !/^\+[1-9]\d{6,14}$/.test(phone)) return fail(isDomestic ? "Enter a valid 10-digit Indian mobile number" : "Enter the phone number including its country code.");
  if (!isDomestic && !String(b.city ?? "").trim()) return fail("Enter the destination city.");
  const moq = type === "jobwork" ? JOB_WORK_MOQ : BULK_MOQ;
  if (!Number.isSafeInteger(quantity) || quantity > 100_000) return fail("Enter a whole-number quantity up to 100,000 pieces.");
  if (quantity < moq) return fail(`Minimum order quantity for ${type === "jobwork" ? "job work" : "bulk"} is ${moq} pieces`);
  if (isDomestic && gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return fail("GSTIN format looks invalid (e.g. 27AABCG1234F1Z5)");

  const { row, estimate } = await createEnquiry({
    type, company, contactName, email, phone, gstin: isDomestic ? gstin : "", country,
    city: String(b.city ?? "").trim().slice(0, 100), state: String(b.state ?? "").trim().slice(0, 80),
    productType: String(b.productType ?? "Oversized Tee").trim().slice(0, 120), fabric: String(b.fabric ?? "240gsm Combed Cotton").trim().slice(0, 120),
    quantity, sizesBreakup: String(b.sizesBreakup ?? "").trim().slice(0, 200), printing: String(b.printing ?? "Screen Print").trim().slice(0, 120),
    customerSupplies: String(b.customerSupplies ?? "").trim().slice(0, 200),
    targetPriceCents,
    deadline: String(b.deadline ?? "").trim().slice(0, 40), notes: String(b.notes ?? "").trim().slice(0, 3000),
  });
  return json({ ok: true, enquiryNumber: row.enquiryNumber, estimate }, 201);
}
