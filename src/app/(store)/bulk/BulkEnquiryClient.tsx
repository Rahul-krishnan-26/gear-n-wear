"use client";

import { useEffect, useState, type FormEvent } from "react";
import { INDIAN_STATES, formatPrice } from "@/lib/utils";

type Pricing = { bulkDiscountPct: number; jobWork: { ratePerPieceCents: number; totalCents: number } | null; services: Array<{ name: string }>; moq: { bulk: number; jobwork: number } };

const inputCls = "w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm outline-none transition focus:border-black";
const labelCls = "text-[11px] font-bold uppercase tracking-[0.12em] text-black/50";

export default function BulkEnquiryClient() {
  const [type, setType] = useState<"bulk" | "jobwork">("bulk");
  const [f, setF] = useState({ company: "", contactName: "", email: "", phone: "", gstin: "", country: "India", city: "", state: "Maharashtra", productType: "Oversized Tee", fabric: "240gsm Combed Cotton", quantity: "100", sizesBreakup: "S 20 · M 40 · L 30 · XL 10", printing: "Screen Print", customerSupplies: "", targetPrice: "", deadline: "", notes: "" });
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const domestic = f.country.trim().toLowerCase() === "india";
  const [done, setDone] = useState<{ enquiryNumber: string; estimate: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    const qty = parseInt(f.quantity, 10) || 0;
    const svc = type === "jobwork" ? f.printing : "";
    const t = setTimeout(() => {
      fetch(`/api/b2b?qty=${qty}&service=${encodeURIComponent(svc)}`).then((r) => r.json()).then(setPricing).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [f.quantity, f.printing, type]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await fetch("/api/b2b", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, state: domestic ? f.state : "", type }) });
      const j = await r.json();
      if (!r.ok) setError(j.error || "Something went wrong");
      else setDone(j);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="mx-auto max-w-2xl rounded-[28px] border border-black/10 bg-white p-10 text-center">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[#d1322f] text-white text-3xl">✓</div>
        <h2 className="mt-6 font-display text-3xl font-bold">Enquiry received — {done.enquiryNumber}</h2>
        <p className="mt-3 text-black/60">{done.estimate}</p>
        <p className="mt-2 text-sm text-black/50">Our B2B desk will call you within one working day with a formal quote and sample timeline. A copy has been emailed to you.</p>
        <button onClick={() => { setDone(null); setF((p) => ({ ...p, notes: "" })); }} className="mt-8 rounded-full bg-[#1a1414] px-8 py-3.5 text-sm font-bold text-white">Send another enquiry</button>
      </div>
    );
  }

  const qty = parseInt(f.quantity, 10) || 0;
  const jobSvcs = pricing?.services?.map((s) => s.name) ?? ["Cut & Sew", "Screen Printing", "Puff Print", "Embroidery", "Garment Dye", "Full Package (CMT)"];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <form onSubmit={submit} className="rounded-[28px] border border-black/10 bg-white p-6 sm:p-8 space-y-5" noValidate>
        <div>
          <h2 className="font-display text-3xl font-bold">Get a quote</h2>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {([["bulk", "Bulk / Wholesale order", "Our designs or blanks, your branding"], ["jobwork", "Job work (manufacturing)", "We stitch / print / dye your order"]] as const).map(([id, l, d]) => (
              <button key={id} type="button" onClick={() => setType(id)} className={`rounded-2xl border-2 p-4 text-left transition ${type === id ? "border-[#1a1414] bg-[#faf7f5]" : "border-black/10 hover:border-black/30"}`}>
                <p className="text-sm font-bold">{l}</p><p className="text-xs text-black/50">{d}</p>
              </button>
            ))}
          </div>
        </div>
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">⚠️ {error}</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="b2b-company" className={labelCls}>Company / Brand *</label><input id="b2b-company" required value={f.company} onChange={set("company")} placeholder="Your business name" className={`${inputCls} mt-1.5`} /></div>
          <div><label htmlFor="b2b-contact" className={labelCls}>Contact person *</label><input id="b2b-contact" required value={f.contactName} onChange={set("contactName")} placeholder="Your name" className={`${inputCls} mt-1.5`} /></div>
          <div><label htmlFor="b2b-email" className={labelCls}>Work email *</label><input id="b2b-email" required type="email" value={f.email} onChange={set("email")} placeholder="you@yourbrand.com" className={`${inputCls} mt-1.5`} /></div>
          <div><label htmlFor="b2b-country" className={labelCls}>Destination country *</label><input id="b2b-country" value={f.country} onChange={set("country")} required maxLength={80} className={`${inputCls} mt-1.5`} /></div>
          <div><label htmlFor="b2b-phone" className={labelCls}>Phone *</label><input id="b2b-phone" type="tel" value={f.phone} onChange={set("phone")} required placeholder={domestic ? "10-digit Indian mobile" : "+ country code and number"} className={`${inputCls} mt-1.5`} /></div>
          {domestic && <div><label className={labelCls}>GSTIN (optional)</label><input value={f.gstin} onChange={(e) => setF((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))} placeholder="27AABCG1234F1Z5" className={`${inputCls} mt-1.5 font-mono`} /></div>}
          <div><label htmlFor="b2b-city" className={labelCls}>City</label><input id="b2b-city" value={f.city} onChange={set("city")} required={!domestic} placeholder="Destination city" className={`${inputCls} mt-1.5`} /></div>
          {domestic && <div><label className={labelCls}>State</label><select value={f.state} onChange={set("state")} className={`${inputCls} mt-1.5`}>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select></div>}
          <div><label className={labelCls}>Garment</label><select value={f.productType} onChange={set("productType")} className={`${inputCls} mt-1.5`}>{["Oversized Tee", "Regular Tee", "Baby Tee", "Long Sleeve", "Hoodie", "Polo", "Co-ord Set"].map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><label className={labelCls}>Fabric</label><select value={f.fabric} onChange={set("fabric")} className={`${inputCls} mt-1.5`}>{["240gsm Combed Cotton", "200gsm Bio-wash Cotton", "180gsm Single Jersey", "Organic Cotton (GOTS)", "Client-supplied fabric"].map((s) => <option key={s}>{s}</option>)}</select></div>
          <div><label className={labelCls}>Quantity (pcs) *</label><input type="number" min={type === "jobwork" ? 50 : 25} value={f.quantity} onChange={set("quantity")} className={`${inputCls} mt-1.5`} /></div>
          <div><label className={labelCls}>{type === "jobwork" ? "Service required" : "Printing / branding"}</label>
            <select value={f.printing} onChange={set("printing")} className={`${inputCls} mt-1.5`}>
              {(type === "jobwork" ? jobSvcs : ["None (blanks)", "Screen Print", "Puff Print", "DTF Print", "Embroidery", "Woven label only"]).map((s) => <option key={s}>{s}</option>)}
            </select></div>
          <div className="sm:col-span-2"><label className={labelCls}>Size break-up</label><input value={f.sizesBreakup} onChange={set("sizesBreakup")} className={`${inputCls} mt-1.5`} /></div>
          {type === "jobwork" && <div className="sm:col-span-2"><label className={labelCls}>What will you supply?</label><input value={f.customerSupplies} onChange={set("customerSupplies")} placeholder="e.g. 120 kg 240gsm fabric + artwork files; or 500 blank tees for printing" className={`${inputCls} mt-1.5`} /></div>}
          <div><label className={labelCls}>Target price / pc (₹, optional)</label><input inputMode="decimal" value={f.targetPrice} onChange={set("targetPrice")} placeholder="650" className={`${inputCls} mt-1.5`} /></div>
          <div><label className={labelCls}>Needed by</label><input type="date" value={f.deadline} onChange={set("deadline")} className={`${inputCls} mt-1.5`} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Notes / artwork links</label><textarea rows={3} value={f.notes} onChange={set("notes")} placeholder="Pantone refs, print placement, packaging, Google Drive link…" className={`${inputCls} mt-1.5 resize-y`} /></div>
        </div>
        <button type="submit" disabled={busy} className="w-full rounded-full bg-[#1a1414] py-4 text-sm font-bold text-white hover:bg-black/85 disabled:opacity-50">{busy ? "Sending…" : "Request quote →"}</button>
        <p className="text-xs text-black/40">Minimum {type === "jobwork" ? pricing?.moq.jobwork ?? 50 : pricing?.moq.bulk ?? 25} pcs.</p>
      </form>

      <aside className="lg:sticky lg:top-32 h-fit rounded-[28px] bg-[#faf7f5] border border-black/10 p-6">
        <p className="text-xs font-bold uppercase tracking-widest text-black/45">{domestic ? "Indicative estimate" : "International quote"}</p>
        {!domestic ? <p className="mt-3 text-sm text-black/60">We’ll review your destination, freight and export terms before quoting.</p> : type === "bulk" ? (
          <>
            <p className="mt-3 font-display text-4xl font-bold">{pricing?.bulkDiscountPct ?? 0}%<span className="text-base font-normal text-black/50"> off retail</span></p>
            <p className="mt-1 text-sm text-black/60">for {qty.toLocaleString("en-IN")} pcs</p>
            <div className="mt-4 rounded-2xl bg-white p-4 text-sm space-y-1.5">
              <p className="text-black/60">Final price depends on your selected products and specifications.</p>
              <div className="flex justify-between text-black/55"><span>+ GST</span><span>5% / 18% apparel slab</span></div>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 font-display text-4xl font-bold">{pricing?.jobWork ? formatPrice(pricing.jobWork.ratePerPieceCents) : "—"}<span className="text-base font-normal text-black/50"> /pc</span></p>
            <p className="mt-1 text-sm text-black/60">{f.printing} × {qty.toLocaleString("en-IN")} pcs</p>
            <div className="mt-4 rounded-2xl bg-white p-4 text-sm space-y-1.5">
              <div className="flex justify-between font-bold"><span>Approx. total incl. 5% GST</span><span>{pricing?.jobWork ? formatPrice(pricing.jobWork.totalCents) : "—"}</span></div>
              <div className="flex justify-between text-black/55"><span>Payment</span><span>50% advance</span></div>
            </div>
          </>
        )}
        <ul className="mt-5 space-y-2 text-xs text-black/60">
          <li>✓ Free sample for orders above 250 pcs</li><li>✓ Woven neck label &amp; hangtag customisation</li><li>✓ e-Way bill &amp; GST invoice with every dispatch</li><li>✓ Units in Tiruppur (TN) &amp; Lower Parel (Mumbai)</li>
        </ul>
      </aside>
    </div>
  );
}
