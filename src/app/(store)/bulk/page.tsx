import BulkEnquiryClient from "./BulkEnquiryClient";
import { BULK_TIERS, BULK_MOQ, JOB_WORK_MOQ, JOB_WORK_SERVICES } from "@/lib/b2b-service";
import { formatPrice } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Bulk Orders & Job Work — GEAR & WEAR Manufacturing",
  description: "Wholesale tees from 25 pcs, custom merch for brands & colleges, and job work: cut & sew, screen/puff printing, embroidery, garment dye in Tiruppur & Mumbai.",
};

export default function BulkPage() {
  const services = Object.entries(JOB_WORK_SERVICES).map(([name, s]) => ({ name, rateCents: s.rateCents, desc: s.desc }));
  return (
    <div>
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-8">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#d1322f] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white">🏭 B2B · Wholesale · Manufacturing</span>
        <h1 className="mt-4 font-display text-4xl sm:text-6xl font-bold leading-[0.94] tracking-tight max-w-3xl">
          Bulk orders &amp; <span className="font-serif font-normal italic">job work</span> for brands, colleges &amp; corporates
        </h1>
        <p className="mt-4 max-w-2xl text-black/60">
          Our own units in Tiruppur (knitting, dyeing, cut &amp; sew) and Mumbai (printing, embroidery, finishing) take wholesale orders from {BULK_MOQ} pcs and job work from {JOB_WORK_MOQ} pcs. GST invoice, PAN-India dispatch, 10–21 day lead times.
        </p>
        <div className="mt-6 flex flex-wrap gap-6 text-sm">
          {[["2.4L+", "pieces / month capacity"], ["240gsm", "heavyweight signature"], ["10–21 days", "typical lead time"], ["GST + e-way", "compliant B2B billing"]].map(([v, l]) => (
            <div key={l}><p className="font-display text-2xl font-bold">{v}</p><p className="text-xs uppercase tracking-wide text-black/50">{l}</p></div>
          ))}
        </div>
      </section>

      {/* Tier pricing + services */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-[28px] bg-[#1a1414] text-white p-7 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-widest text-[#fd3c39]">Wholesale slabs — off retail</p>
          <h2 className="mt-2 font-display text-3xl font-bold">Blank &amp; branded tees in bulk</h2>
          <div className="mt-6 divide-y divide-white/10">
            {BULK_TIERS.map((t) => (
              <div key={t.min} className="flex items-center justify-between py-3">
                <span className="font-semibold">{t.label}</span>
                <span className="font-display text-2xl font-bold text-[#fd3c39]">{t.discountPct}% off</span>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs text-white/50">Example: Main Character Tee retail ₹1,299 → ₹805 at 100 pcs, ₹623 at 500 pcs (+5% GST). Custom neck labels, hangtags &amp; your logo print available.</p>
        </div>
        <div className="rounded-[28px] border border-black/10 bg-white p-7 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-widest text-black/45">Job work rate card — per piece</p>
          <h2 className="mt-2 font-display text-3xl font-bold">Manufacturing on your fabric or ours</h2>
          <div className="mt-6 divide-y divide-black/5">
            {services.map((s) => (
              <div key={s.name} className="flex items-center justify-between gap-4 py-3">
                <div><p className="font-semibold">{s.name}</p><p className="text-xs text-black/50">{s.desc}</p></div>
                <span className="shrink-0 font-display text-xl font-bold">{formatPrice(s.rateCents)}<span className="text-xs font-normal text-black/40">/pc</span></span>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs text-black/45">Rates exclude 5% GST (SAC 9988 textile job work). Sampling in 5–7 days; approved sample locks rate &amp; spec.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-20">
        <BulkEnquiryClient />
      </section>
    </div>
  );
}
