"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { AdminB2bEnquiry, AdminBulkOrder, AdminData, AdminJobWork, AdminProductionLog } from "./types";
import { EmptyState, Field, FormError, Modal, fmtDate, inputCls, labelCls, money, selectCls, toCents, toDollars } from "./ui";

type MutateFn = (method: "POST" | "PATCH" | "DELETE", payload: Record<string, unknown>, success: string) => Promise<boolean>;
type AskDeleteFn = (title: string, message: string, payload: Record<string, unknown>, success: string, confirmLabel?: string) => void;

const JOB_STAGES = ["enquiry", "sampling", "approved", "cutting", "stitching", "printing", "finishing", "qc", "packed", "dispatched", "completed"];
const BULK_STATUSES = ["quote", "confirmed", "in_production", "ready", "dispatched", "delivered"];
const SERVICES = ["Cut & Sew", "Screen Printing", "Puff Print", "Embroidery", "Garment Dye", "Full Package (CMT)"];
const ENQ_STATUS: Record<string, string> = { new: "bg-sky-100 text-sky-800", contacted: "bg-amber-100 text-amber-800", quoted: "bg-violet-100 text-violet-800", won: "bg-emerald-100 text-emerald-800", lost: "bg-red-100 text-red-700" };
const card = "rounded-2xl border border-black/10 bg-white";
const btnDark = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#1a1414] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50";
const btnGhost = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-bold transition hover:border-black disabled:opacity-50";
const btnSm = "whitespace-nowrap rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-bold transition hover:border-black hover:bg-black hover:text-white";
const btnSmDark = "whitespace-nowrap rounded-lg bg-[#1a1414] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-black/80";
const btnSmDanger = "whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-600 hover:text-white";
const th = "p-3 font-bold";
const td = "p-3 align-middle";
const theadCls = "bg-[#faf7f5] text-left text-[11px] uppercase tracking-[0.12em] text-black/45";
const lbl = (s: string) => s.replace(/_/g, " ");

export default function AdminB2B({ data, busy, onMutate, onAskDelete, onExportCsv }: { data: AdminData; busy: boolean; onMutate: MutateFn; onAskDelete: AskDeleteFn; onExportCsv: (f: string, rows: (string | number)[][]) => void }) {
  const [view, setView] = useState<"enquiries" | "bulk" | "jobwork" | "board">("enquiries");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [bulkModal, setBulkModal] = useState<{ bo?: AdminBulkOrder } | null>(null);
  const [jobModal, setJobModal] = useState<{ jw?: AdminJobWork } | null>(null);
  const [detail, setDetail] = useState<{ kind: "bulk"; bo: AdminBulkOrder } | { kind: "jobwork"; jw: AdminJobWork } | null>(null);
  const [conversion, setConversion] = useState<{ enquiryId: number; slug: string; qty: number } | null>(null);
  const [quoteModal, setQuoteModal] = useState<AdminB2bEnquiry | null>(null);

  const enq = data.b2bEnquiries ?? [];
  const bulk = data.bulkOrders ?? [];
  const jobs = data.jobWorkOrders ?? [];
  const logs = data.productionLogs ?? [];
  const s = q.trim().toLowerCase();

  const enqRows = useMemo(() => enq.filter((e) => (filter === "all" || e.status === filter || e.type === filter) && (!s || `${e.enquiryNumber} ${e.company} ${e.contactName} ${e.email} ${e.productType} ${e.country}`.toLowerCase().includes(s))), [enq, filter, s]);
  const bulkRows = useMemo(() => bulk.filter((b) => (filter === "all" || b.status === filter) && (!s || `${b.bulkNumber} ${b.company} ${b.contactName} ${b.email}`.toLowerCase().includes(s))), [bulk, filter, s]);
  const jobRows = useMemo(() => jobs.filter((j) => (filter === "all" || j.stage === filter || j.service === filter) && (!s || `${j.jobNumber} ${j.clientCompany} ${j.contactName} ${j.service} ${j.garment}`.toLowerCase().includes(s))), [jobs, filter, s]);

  const pipelineCents = bulk.filter((b) => !["delivered", "cancelled"].includes(b.status)).reduce((a, b) => a + b.totalCents, 0) + jobs.filter((j) => !["completed", "cancelled"].includes(j.stage)).reduce((a, j) => a + j.totalCents, 0);
  const receivables = bulk.reduce((a, b) => a + Math.max(0, b.totalCents - b.advancePaidCents - b.balancePaidCents), 0) + jobs.filter((j) => j.stage !== "cancelled").reduce((a, j) => a + Math.max(0, j.totalCents - j.advancePaidCents), 0);
  const wip = jobs.filter((j) => ["cutting", "stitching", "printing", "finishing", "qc"].includes(j.stage)).reduce((a, j) => a + j.quantity, 0);
  const sw = (v: typeof view) => { setView(v); setQ(""); setFilter("all"); };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="rounded-2xl bg-[#1a1414] p-4 text-white"><p className="text-[10px] font-bold uppercase tracking-widest text-white/50">Open B2B pipeline</p><p className="mt-1.5 font-display text-2xl font-bold text-[#fd3c39]">{money(pipelineCents)}</p><p className="text-xs text-white/60">{bulk.length} bulk · {jobs.length} job cards</p></div>
        <div className={`${card} p-4`}><p className="text-[10px] font-bold uppercase tracking-widest text-black/40">New enquiries</p><p className="mt-1.5 font-display text-2xl font-bold">{enq.filter((e) => e.status === "new").length}</p><p className="text-xs text-black/50">{enq.length} total · {enq.filter((e) => e.status === "won").length} won</p></div>
        <div className={`${card} p-4`}><p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Pieces in production</p><p className="mt-1.5 font-display text-2xl font-bold">{wip.toLocaleString("en-IN")}</p><p className="text-xs text-black/50">cutting → QC</p></div>
        <div className={`${card} p-4`}><p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Receivables due</p><p className="mt-1.5 font-display text-2xl font-bold text-orange-600">{money(receivables)}</p><p className="text-xs text-black/50">advance + balance pending</p></div>
        <div className={`${card} p-4`}><p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Job work due this week</p><p className="mt-1.5 font-display text-2xl font-bold">{jobs.filter((j) => j.dueDate && new Date(j.dueDate).getTime() - Date.now() < 7 * 86400000 && !["completed", "cancelled"].includes(j.stage)).length}</p><p className="text-xs text-black/50">by due date</p></div>
      </div>

      <div className={`${card} flex flex-wrap items-center justify-between gap-2 p-3`}>
        <div className="flex flex-wrap gap-1.5">
          {([["enquiries", `Enquiries (${enq.length})`], ["bulk", `Bulk orders (${bulk.length})`], ["jobwork", `Job work (${jobs.length})`], ["board", "Production board"]] as const).map(([id, l]) => (
            <button key={id} type="button" onClick={() => sw(id)} className={`rounded-full px-4 py-2 text-xs font-bold transition ${view === id ? "bg-[#1a1414] text-white" : "bg-[#faf7f5] text-black/75 hover:bg-black/10"}`}>{l}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <a href="/bulk" target="_blank" rel="noreferrer" className={btnGhost}>Public B2B page ↗</a>
          <button type="button" onClick={() => setBulkModal({})} className={btnGhost}>+ Bulk order</button>
          <button type="button" onClick={() => setJobModal({})} className={btnDark}>+ Job card</button>
        </div>
      </div>

      {view !== "board" && (
        <div className={`${card} flex flex-wrap items-center gap-2 p-3`}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company, contact, number…" className={`${inputCls} min-w-[220px] flex-1`} />
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className={selectCls} aria-label="Filter">
            <option value="all">All</option>
            {view === "enquiries" && <><option value="bulk">Type · bulk</option><option value="jobwork">Type · job work</option>{["new", "contacted", "quoted", "won", "lost"].map((x) => <option key={x} value={x}>Status · {x}</option>)}</>}
            {view === "bulk" && BULK_STATUSES.map((x) => <option key={x} value={x}>{lbl(x)}</option>)}
            {view === "jobwork" && <>{JOB_STAGES.map((x) => <option key={x} value={x}>Stage · {lbl(x)}</option>)}{SERVICES.map((x) => <option key={x} value={x}>Service · {x}</option>)}</>}
          </select>
          <button type="button" className={btnGhost} onClick={() => {
            if (view === "enquiries") onExportCsv("b2b-enquiries.csv", [["number", "type", "company", "contact", "email", "phone", "gstin", "country", "qty", "product", "service", "status", "quoted_total", "deadline"], ...enqRows.map((e) => [e.enquiryNumber, e.type, e.company, e.contactName, e.email, e.phone, e.gstin, e.country, e.quantity, e.productType, e.printing, e.status, e.quotedTotalCents ? (e.quotedTotalCents / 100).toFixed(2) : "", e.deadline])]);
            else if (view === "bulk") onExportCsv("bulk-orders.csv", [["number", "company", "qty", "discount_pct", "total", "advance_paid", "balance_paid", "status", "invoice", "expected"], ...bulkRows.map((b) => [b.bulkNumber, b.company, b.items.reduce((a, i) => a + i.qty, 0), b.discountPct, (b.totalCents / 100).toFixed(2), (b.advancePaidCents / 100).toFixed(2), (b.balancePaidCents / 100).toFixed(2), b.status, b.invoiceNumber, b.expectedDate])]);
            else onExportCsv("job-work.csv", [["number", "client", "service", "garment", "qty", "rate", "total", "stage", "produced", "rejected", "due"], ...jobRows.map((j) => [j.jobNumber, j.clientCompany, j.service, j.garment, j.quantity, (j.ratePerPieceCents / 100).toFixed(2), (j.totalCents / 100).toFixed(2), j.stage, j.producedQty, j.rejectedQty, j.dueDate])]);
          }}>Export CSV</button>
        </div>
      )}

      {conversion && (
        <Modal title="Create bulk quote" onClose={() => setConversion(null)}>
          <form className="space-y-4" onSubmit={async (event) => {
            event.preventDefault();
            const { enquiryId, slug, qty } = conversion;
            if (!slug || !Number.isSafeInteger(qty) || qty < 25) return;
            if (await onMutate("POST", { type: "b2bEnquiryToBulk", enquiryId, items: [{ slug, qty }] }, "Bulk quote is ready")) {
              setConversion(null);
              sw("bulk");
            }
          }}>
            <Field label="Catalog product" htmlFor="bulk-convert-product">
              <select id="bulk-convert-product" className={selectCls} required value={conversion.slug} onChange={(event) => setConversion({ ...conversion, slug: event.target.value })}>
                <option value="">Choose product</option>
                {data.products.map((product) => <option key={product.id} value={product.slug}>{product.name}</option>)}
              </select>
            </Field>
            <Field label="Quantity" htmlFor="bulk-convert-qty">
              <input id="bulk-convert-qty" className={inputCls} type="number" min={25} max={100000} required value={conversion.qty || ""} onChange={(event) => setConversion({ ...conversion, qty: Number(event.target.value) })} />
            </Field>
            <button className={btnDark} type="submit" disabled={busy || !conversion.slug}>Create quote</button>
          </form>
        </Modal>
      )}

      {/* ENQUIRIES */}
      {view === "enquiries" && (
        <div className={`${card} overflow-hidden`}>
          {enqRows.length === 0 ? <EmptyState icon="📩" title="No enquiries yet" text="Leads from the public /bulk page land here with an auto-estimate." /> : (
            <div className="overflow-x-auto"><table className="admin-table w-full min-w-[1000px] text-sm">
              <thead className={theadCls}><tr><th className={th}>Enquiry</th><th className={th}>Company</th><th className={th}>Requirement</th><th className={th}>Qty</th><th className={th}>Quote</th><th className={th}>Status</th><th className={`${th} text-right`}>Actions</th></tr></thead>
              <tbody className="divide-y divide-black/5">
                {enqRows.map((e) => (
                  <tr key={e.id} className="hover:bg-[#faf7f5]">
                    <td className={td}><p className="font-mono font-bold">{e.enquiryNumber}</p><p className="text-xs text-black/45">{fmtDate(e.createdAt)} · <span className="uppercase">{e.type}</span></p></td>
                    <td className={td}><p className="font-semibold">{e.company}</p><p className="text-xs text-black/50">{e.contactName} · {e.phone}</p><p className="text-xs text-black/40">{e.email}{e.gstin ? ` · ${e.gstin}` : ""} · {e.country}</p></td>
                    <td className={`${td} text-xs`}><p className="font-semibold">{e.productType} · {e.fabric}</p><p className="text-black/50">{e.printing}{e.customerSupplies ? ` · supplies: ${e.customerSupplies}` : ""}</p>{e.deadline && <p className="text-black/50">Needed by {e.deadline}</p>}</td>
                    <td className={`${td} font-bold`}>{e.quantity.toLocaleString("en-IN")}</td>
                    <td className={`${td} text-xs`}>{e.quotedTotalCents ? <><p className="font-bold">{money(e.quotedTotalCents)}</p><p className="text-black/50">{money(e.quotedUnitCents ?? 0)}/pc</p></> : e.targetPriceCents ? <span className="text-black/50">target {money(e.targetPriceCents)}/pc</span> : "—"}</td>
                    <td className={td}><select value={e.status} disabled={busy} onChange={(ev) => onMutate("PATCH", { type: "b2bEnquiry", id: e.id, status: ev.target.value }, `${e.enquiryNumber} → ${ev.target.value}`)} className={`rounded-full px-2.5 py-1 text-[11px] font-bold outline-none ${ENQ_STATUS[e.status] ?? ""}`}>{["new", "contacted", "quoted", "won", "lost"].map((x) => <option key={x} value={x}>{x}</option>)}</select></td>
                    <td className={td}><div className="flex justify-end gap-1.5">
                      <button type="button" onClick={() => setQuoteModal(e)} className={btnSm}>Quote</button>
                      {e.country !== "India" ? <span className="self-center text-xs text-black/50">Manual export quote</span> : e.type === "jobwork" ? <button type="button" disabled={busy} onClick={() => onMutate("POST", { type: "b2bEnquiryToJobWork", enquiryId: e.id }, "Job card created from enquiry")} className={btnSmDark}>→ Job card</button> : <button type="button" disabled={busy} onClick={() => setConversion({ enquiryId: e.id, slug: "", qty: e.quantity })} className={btnSmDark}>→ Bulk order</button>}
                      <button type="button" onClick={() => onAskDelete("Delete enquiry?", `${e.enquiryNumber} from ${e.company}`, { type: "b2bEnquiry", id: e.id }, "Enquiry deleted")} className={btnSmDanger}>Delete</button>
                    </div></td>
                  </tr>
                ))}
              </tbody></table></div>
          )}
        </div>
      )}

      {/* BULK ORDERS */}
      {view === "bulk" && (
        <div className={`${card} overflow-hidden`}>
          {bulkRows.length === 0 ? <EmptyState icon="📦" title="No bulk orders" action={<button type="button" className={btnDark} onClick={() => setBulkModal({})}>+ Bulk order</button>} /> : (
            <div className="overflow-x-auto"><table className="admin-table w-full min-w-[1040px] text-sm">
              <thead className={theadCls}><tr><th className={th}>Order</th><th className={th}>Buyer</th><th className={th}>Items</th><th className={th}>Value</th><th className={th}>Payments</th><th className={th}>Status</th><th className={`${th} text-right`}>Actions</th></tr></thead>
              <tbody className="divide-y divide-black/5">
                {bulkRows.map((b) => { const qty = b.items.reduce((a, i) => a + i.qty, 0); const due = Math.max(0, b.totalCents - b.advancePaidCents - b.balancePaidCents); return (
                  <tr key={b.id} className="hover:bg-[#faf7f5]">
                    <td className={td}><button type="button" onClick={() => setDetail({ kind: "bulk", bo: b })} className="font-mono font-bold underline-offset-2 hover:underline">{b.bulkNumber}</button><p className="text-xs text-black/45">{fmtDate(b.createdAt)}{b.expectedDate ? ` · ETA ${b.expectedDate}` : ""}</p>{b.invoiceNumber && <p className="text-[11px] font-mono text-black/50">{b.invoiceNumber}</p>}</td>
                    <td className={td}><p className="font-semibold">{b.company}</p><p className="text-xs text-black/50">{b.contactName} · {b.state}</p></td>
                    <td className={`${td} text-xs`}><p className="font-semibold">{qty.toLocaleString("en-IN")} pcs · {b.discountPct}% off</p><p className="max-w-[240px] truncate text-black/50">{b.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</p></td>
                    <td className={`${td} font-bold`}>{money(b.totalCents)}<p className="text-[11px] font-normal text-black/45">incl GST {money(b.gstCents)}</p></td>
                    <td className={`${td} text-xs`}><p>Adv {money(b.advancePaidCents)} · Bal {money(b.balancePaidCents)}</p><p className={due > 0 ? "font-bold text-orange-600" : "font-bold text-emerald-700"}>{due > 0 ? `Due ${money(due)}` : "Fully paid"}</p></td>
                    <td className={td}><select value={b.status} disabled={busy} onChange={(ev) => onMutate("PATCH", { type: "bulkOrderStatus", id: b.id, status: ev.target.value }, `${b.bulkNumber} → ${lbl(ev.target.value)}`)} className="rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-bold capitalize outline-none">{[...BULK_STATUSES, "cancelled"].map((x) => <option key={x} value={x}>{lbl(x)}</option>)}</select></td>
                    <td className={td}><div className="flex justify-end gap-1.5"><button type="button" onClick={() => setDetail({ kind: "bulk", bo: b })} className={btnSm}>View</button><button type="button" onClick={() => setBulkModal({ bo: b })} className={btnSmDark}>Edit</button><button type="button" onClick={() => onAskDelete("Delete bulk order?", b.bulkNumber, { type: "bulkOrder", id: b.id }, "Bulk order deleted")} className={btnSmDanger}>Delete</button></div></td>
                  </tr>); })}
              </tbody></table></div>
          )}
        </div>
      )}

      {/* JOB WORK */}
      {view === "jobwork" && (
        <div className={`${card} overflow-hidden`}>
          {jobRows.length === 0 ? <EmptyState icon="🧵" title="No job work orders" action={<button type="button" className={btnDark} onClick={() => setJobModal({})}>+ Job card</button>} /> : (
            <div className="overflow-x-auto"><table className="admin-table w-full min-w-[1080px] text-sm">
              <thead className={theadCls}><tr><th className={th}>Job card</th><th className={th}>Client</th><th className={th}>Service</th><th className={th}>Qty / Output</th><th className={th}>Value</th><th className={th}>Material</th><th className={th}>Stage</th><th className={`${th} text-right`}>Actions</th></tr></thead>
              <tbody className="divide-y divide-black/5">
                {jobRows.map((j) => { const idx = JOB_STAGES.indexOf(j.stage); const next = idx >= 0 && idx < JOB_STAGES.length - 1 ? JOB_STAGES[idx + 1] : null; const overdue = j.dueDate && new Date(j.dueDate).getTime() < Date.now() && !["completed", "cancelled"].includes(j.stage); return (
                  <tr key={j.id} className="hover:bg-[#faf7f5]">
                    <td className={td}><button type="button" onClick={() => setDetail({ kind: "jobwork", jw: j })} className="font-mono font-bold underline-offset-2 hover:underline">{j.jobNumber}</button><p className={`text-xs ${overdue ? "font-bold text-red-600" : "text-black/45"}`}>{j.dueDate ? `Due ${j.dueDate}${overdue ? " · OVERDUE" : ""}` : fmtDate(j.createdAt)}</p>{j.assignedTo && <p className="text-[11px] text-black/50">👷 {j.assignedTo}</p>}</td>
                    <td className={td}><p className="font-semibold">{j.clientCompany}</p><p className="text-xs text-black/50">{j.contactName} · {j.phone}</p></td>
                    <td className={`${td} text-xs`}><p className="font-semibold">{j.service}</p><p className="text-black/50">{j.garment} · {money(j.ratePerPieceCents)}/pc</p></td>
                    <td className={td}><p className="font-bold">{j.quantity.toLocaleString("en-IN")} pcs</p><p className="text-xs text-black/50">done {j.producedQty} · rej {j.rejectedQty}</p><div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-black/10"><div className="h-full bg-[#1a1414]" style={{ width: `${Math.min(100, (j.producedQty / Math.max(1, j.quantity)) * 100)}%` }} /></div></td>
                    <td className={`${td} font-bold`}>{money(j.totalCents)}<p className="text-[11px] font-normal text-black/45">adv {money(j.advancePaidCents)}</p></td>
                    <td className={`${td} text-xs`}><span className={`rounded-full px-2 py-0.5 font-bold ${j.materialSource === "client" ? (j.materialReceived ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800") : "bg-black/5"}`}>{j.materialSource === "client" ? (j.materialReceived ? "Client · received" : "Client · awaiting") : "Our fabric"}</span>{j.materialSource === "client" && !j.materialReceived && <button type="button" disabled={busy} onClick={() => onMutate("PATCH", { type: "jobWork", id: j.id, materialReceived: true }, "Material marked received")} className={`${btnSm} ml-1`}>Mark in</button>}</td>
                    <td className={td}><span className="rounded-full bg-[#d1322f] text-white px-2.5 py-1 text-[11px] font-bold capitalize">{lbl(j.stage)}</span></td>
                    <td className={td}><div className="flex justify-end gap-1.5">{next && <button type="button" disabled={busy} onClick={() => onMutate("PATCH", { type: "jobWorkStage", id: j.id, stage: next, qty: ["finishing", "qc", "packed", "completed"].includes(next) ? j.quantity - j.rejectedQty : undefined }, `${j.jobNumber} → ${lbl(next)}`)} className="whitespace-nowrap rounded-lg bg-[#d1322f] text-white px-2.5 py-1.5 text-xs font-bold hover:bg-[#b91c1c] disabled:opacity-50">▶ {lbl(next)}</button>}<button type="button" onClick={() => setJobModal({ jw: j })} className={btnSmDark}>Edit</button><button type="button" onClick={() => onAskDelete("Delete job card?", j.jobNumber, { type: "jobWork", id: j.id }, "Job card deleted")} className={btnSmDanger}>Delete</button></div></td>
                  </tr>); })}
              </tbody></table></div>
          )}
        </div>
      )}

      {/* PRODUCTION BOARD (kanban) */}
      {view === "board" && (
        <div className="overflow-x-auto pb-2"><div className="flex min-w-max gap-3">
          {JOB_STAGES.map((st) => { const col = jobs.filter((j) => j.stage === st); return (
            <div key={st} className="w-56 shrink-0 rounded-2xl border border-black/10 bg-[#faf7f5] p-3">
              <div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wide capitalize">{lbl(st)}</p><span className="rounded-full bg-black/10 px-2 text-[11px] font-bold">{col.length}</span></div>
              <div className="mt-2 space-y-2">
                {col.map((j) => { const idx = JOB_STAGES.indexOf(j.stage); const next = idx < JOB_STAGES.length - 1 ? JOB_STAGES[idx + 1] : null; return (
                  <div key={j.id} className="rounded-xl border border-black/10 bg-white p-3 text-xs">
                    <p className="font-mono font-bold">{j.jobNumber}</p><p className="truncate font-semibold">{j.clientCompany}</p><p className="text-black/50">{j.service} · {j.quantity} pcs</p>{j.dueDate && <p className="text-black/45">Due {j.dueDate}</p>}
                    {next && <button type="button" disabled={busy} onClick={() => onMutate("PATCH", { type: "jobWorkStage", id: j.id, stage: next, qty: ["finishing", "qc", "packed", "completed"].includes(next) ? j.quantity - j.rejectedQty : undefined }, `${j.jobNumber} → ${lbl(next)}`)} className="mt-2 w-full rounded-lg bg-[#1a1414] py-1.5 font-bold text-white">▶ {lbl(next)}</button>}
                  </div>); })}
                {col.length === 0 && <p className="py-4 text-center text-[11px] text-black/30">—</p>}
              </div>
            </div>); })}
        </div></div>
      )}

      {quoteModal && <QuoteModal e={quoteModal} busy={busy} onClose={() => setQuoteModal(null)} onSave={async (p) => { const ok = await onMutate("PATCH", { type: "b2bEnquiry", id: quoteModal.id, ...p }, "Quote saved"); if (ok) setQuoteModal(null); return ok; }} />}
      {bulkModal && <BulkOrderModal initial={bulkModal.bo} products={data.products} busy={busy} onClose={() => setBulkModal(null)} onSave={async (p) => { const ok = bulkModal.bo ? await onMutate("PATCH", { type: "bulkOrder", id: bulkModal.bo.id, ...p }, "Bulk order updated") : await onMutate("POST", { type: "bulkOrder", ...p }, "Bulk order created"); if (ok) setBulkModal(null); return ok; }} />}
      {jobModal && <JobWorkModal initial={jobModal.jw} busy={busy} onClose={() => setJobModal(null)} onSave={async (p) => { const ok = jobModal.jw ? await onMutate("PATCH", { type: "jobWork", id: jobModal.jw.id, ...p }, "Job card updated") : await onMutate("POST", { type: "jobWork", ...p }, "Job card created"); if (ok) setJobModal(null); return ok; }} />}
      {detail && <DetailModal detail={detail} logs={logs} onClose={() => setDetail(null)} />}
    </div>
  );
}

function QuoteModal({ e, busy, onSave, onClose }: { e: AdminB2bEnquiry; busy: boolean; onSave: (p: Record<string, unknown>) => Promise<boolean>; onClose: () => void }) {
  const [unit, setUnit] = useState(toDollars(e.quotedUnitCents ?? Math.round(129900 * 0.62)));
  const [notes, setNotes] = useState(e.notes);
  const unitC = toCents(unit) || 0;
  return (
    <Modal title={`Quote ${e.enquiryNumber}`} subtitle={`${e.company} · ${e.quantity} × ${e.productType}`} onClose={onClose} size="sm">
      <form onSubmit={async (ev: FormEvent) => { ev.preventDefault(); await onSave({ quotedUnitCents: unitC, quotedTotalCents: unitC * e.quantity, notes, status: "quoted" }); }} className="space-y-4">
        <Field label="Quoted rate per piece (₹)"><input inputMode="decimal" value={unit} onChange={(x) => setUnit(x.target.value)} className={inputCls} /></Field>
        <div className="rounded-xl bg-white border border-black/10 p-3 text-sm flex justify-between"><span>Total for {e.quantity} pcs</span><strong>{money(unitC * e.quantity)}</strong></div>
        <Field label="Internal notes"><textarea rows={3} value={notes} onChange={(x) => setNotes(x.target.value)} className={`${inputCls} resize-y`} /></Field>
        <div className="sticky bottom-0 -mx-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4"><button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">Cancel</button><button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white">Save quote</button></div>
      </form>
    </Modal>
  );
}

function BulkOrderModal({ initial, products, busy, onSave, onClose }: { initial?: AdminBulkOrder; products: AdminData["products"]; busy: boolean; onSave: (p: Record<string, unknown>) => Promise<boolean>; onClose: () => void }) {
  const [f, setF] = useState({ company: initial?.company ?? "", contactName: initial?.contactName ?? "", email: initial?.email ?? "", phone: initial?.phone ?? "", gstin: initial?.gstin ?? "", state: initial?.state ?? "Maharashtra", billingAddress: initial?.billingAddress ?? "", shippingAddress: initial?.shippingAddress ?? "", expectedDate: initial?.expectedDate ?? "", paymentTerms: initial?.paymentTerms ?? "50% advance, 50% before dispatch", notes: initial?.notes ?? "", advancePaid: toDollars(initial?.advancePaidCents ?? 0), balancePaid: toDollars(initial?.balancePaidCents ?? 0), freight: toDollars(initial?.freightCents ?? 0), discountPct: String(initial?.discountPct ?? "") });
  const [items, setItems] = useState(initial?.items?.length ? initial.items.map((i) => ({ slug: i.slug, qty: String(i.qty), unit: toDollars(i.unitCents), sizes: i.sizes ?? "" })) : [{ slug: products[0]?.slug ?? "", qty: "100", unit: toDollars(products[0]?.priceCents ?? 0), sizes: "" }]);
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const qty = items.reduce((a, i) => a + (parseInt(i.qty, 10) || 0), 0);
  const sub = items.reduce((a, i) => a + (parseInt(i.qty, 10) || 0) * (toCents(i.unit) || 0), 0);
  return (
    <Modal title={initial ? `Edit ${initial.bulkNumber}` : "New bulk / wholesale order"} onClose={onClose} size="lg">
      <form onSubmit={async (e: FormEvent) => { e.preventDefault(); setError(""); if (!f.company || !f.contactName || !/^[^\s@]+@[^\s@]+$/.test(f.email)) return setError("Company, contact and valid email are required."); if (!items.length) return setError("Add at least one item."); await onSave({ ...f, advancePaidCents: toCents(f.advancePaid) || 0, balancePaidCents: toCents(f.balancePaid) || 0, freightCents: toCents(f.freight) || 0, ...(f.discountPct !== "" ? { discountPct: parseInt(f.discountPct, 10) || 0 } : {}), items: items.map((i) => ({ slug: i.slug, qty: parseInt(i.qty, 10) || 1, unitCents: toCents(i.unit) || 0, sizes: i.sizes })) }); }} className="space-y-4">
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Company *"><input value={f.company} onChange={set("company")} className={inputCls} /></Field>
          <Field label="Contact *"><input value={f.contactName} onChange={set("contactName")} className={inputCls} /></Field>
          <Field label="Email *"><input value={f.email} onChange={set("email")} className={inputCls} /></Field>
          <Field label="Phone"><input value={f.phone} onChange={set("phone")} className={inputCls} /></Field>
          <Field label="GSTIN"><input value={f.gstin} onChange={(e) => setF((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))} className={`${inputCls} font-mono`} /></Field>
          <Field label="State (place of supply)"><input value={f.state} onChange={set("state")} className={inputCls} /></Field>
          <Field label="Billing address" className="sm:col-span-2"><input value={f.billingAddress} onChange={set("billingAddress")} className={inputCls} /></Field>
          <Field label="Shipping address" className="sm:col-span-2"><input value={f.shippingAddress} onChange={set("shippingAddress")} className={inputCls} /></Field>
        </div>
        <div>
          <div className="flex items-center justify-between"><span className={labelCls}>Line items</span><button type="button" onClick={() => setItems((p) => [...p, { slug: products[0]?.slug ?? "", qty: "50", unit: toDollars(products[0]?.priceCents ?? 0), sizes: "" }])} className="rounded-full bg-[#1a1414] px-3.5 py-1.5 text-xs font-bold text-white">+ Add</button></div>
          <div className="mt-2 space-y-2">{items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 items-end gap-2 rounded-2xl border border-black/10 bg-white p-3">
              <div className="col-span-12 sm:col-span-5"><span className={labelCls}>Product</span><select value={it.slug} onChange={(e) => { const p = products.find((x) => x.slug === e.target.value); setItems((prev) => prev.map((r, i) => i === idx ? { ...r, slug: e.target.value, unit: toDollars(p?.priceCents ?? 0) } : r)); }} className={`${inputCls} mt-1`}>{products.map((p) => <option key={p.id} value={p.slug}>{p.name} ({money(p.priceCents)})</option>)}</select></div>
              <div className="col-span-3 sm:col-span-2"><span className={labelCls}>Qty</span><input type="number" min={1} value={it.qty} onChange={(e) => setItems((prev) => prev.map((r, i) => i === idx ? { ...r, qty: e.target.value } : r))} className={`${inputCls} mt-1`} /></div>
              <div className="col-span-4 sm:col-span-2"><span className={labelCls}>Retail ₹</span><input inputMode="decimal" value={it.unit} onChange={(e) => setItems((prev) => prev.map((r, i) => i === idx ? { ...r, unit: e.target.value } : r))} className={`${inputCls} mt-1`} /></div>
              <div className="col-span-4 sm:col-span-2"><span className={labelCls}>Sizes</span><input value={it.sizes} onChange={(e) => setItems((prev) => prev.map((r, i) => i === idx ? { ...r, sizes: e.target.value } : r))} placeholder="S20 M40…" className={`${inputCls} mt-1`} /></div>
              <div className="col-span-1 flex justify-end"><button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="grid h-10 w-10 place-items-center rounded-xl border border-red-200 text-red-600">✕</button></div>
            </div>))}</div>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Discount % (blank = auto tier)"><input inputMode="numeric" value={f.discountPct} onChange={set("discountPct")} placeholder="auto" className={inputCls} /></Field>
          <Field label="Freight (₹)"><input inputMode="decimal" value={f.freight} onChange={set("freight")} className={inputCls} /></Field>
          <Field label="Advance paid (₹)"><input inputMode="decimal" value={f.advancePaid} onChange={set("advancePaid")} className={inputCls} /></Field>
          <Field label="Balance paid (₹)"><input inputMode="decimal" value={f.balancePaid} onChange={set("balancePaid")} className={inputCls} /></Field>
          <Field label="Expected dispatch"><input type="date" value={f.expectedDate} onChange={set("expectedDate")} className={inputCls} /></Field>
          <Field label="Payment terms" className="sm:col-span-3"><input value={f.paymentTerms} onChange={set("paymentTerms")} className={inputCls} /></Field>
        </div>
        <div className="rounded-xl border border-black/10 bg-white p-3 text-sm flex flex-wrap justify-between gap-2"><span>{qty.toLocaleString("en-IN")} pcs · retail subtotal {money(sub)}</span><span className="text-black/50">Tier discount, GST &amp; total computed on save</span></div>
        <Field label="Notes"><textarea rows={2} value={f.notes} onChange={set("notes")} className={`${inputCls} resize-y`} /></Field>
        <div className="sticky bottom-0 -mx-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4"><button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">Cancel</button><button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white">{initial ? "Save changes" : "Create bulk order"}</button></div>
      </form>
    </Modal>
  );
}

function JobWorkModal({ initial, busy, onSave, onClose }: { initial?: AdminJobWork; busy: boolean; onSave: (p: Record<string, unknown>) => Promise<boolean>; onClose: () => void }) {
  const [f, setF] = useState({ clientCompany: initial?.clientCompany ?? "", contactName: initial?.contactName ?? "", email: initial?.email ?? "", phone: initial?.phone ?? "", gstin: initial?.gstin ?? "", service: initial?.service ?? "Cut & Sew", garment: initial?.garment ?? "Oversized Tee", quantity: String(initial?.quantity ?? 100), rate: initial ? toDollars(initial.ratePerPieceCents) : "", materialSource: initial?.materialSource ?? "client", materialReceived: initial?.materialReceived ?? false, materialNotes: initial?.materialNotes ?? "", assignedTo: initial?.assignedTo ?? "", dueDate: initial?.dueDate ?? "", advancePaid: toDollars(initial?.advancePaidCents ?? 0), notes: initial?.notes ?? "" });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <Modal title={initial ? `Edit ${initial.jobNumber}` : "New job work card"} subtitle="Manufacturing service on client or our material · 5% GST (SAC 9988)" onClose={onClose} size="lg">
      <form onSubmit={async (e: FormEvent) => { e.preventDefault(); setError(""); if (!f.clientCompany || !f.contactName || !/^[^\s@]+@[^\s@]+$/.test(f.email)) return setError("Client, contact and valid email are required."); await onSave({ ...f, quantity: parseInt(f.quantity, 10) || 1, ...(f.rate ? { ratePerPieceCents: toCents(f.rate) || 0 } : {}), advancePaidCents: toCents(f.advancePaid) || 0 }); }} className="space-y-4">
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client company *"><input value={f.clientCompany} onChange={set("clientCompany")} className={inputCls} /></Field>
          <Field label="Contact *"><input value={f.contactName} onChange={set("contactName")} className={inputCls} /></Field>
          <Field label="Email *"><input value={f.email} onChange={set("email")} className={inputCls} /></Field>
          <Field label="Phone"><input value={f.phone} onChange={set("phone")} className={inputCls} /></Field>
          <Field label="GSTIN"><input value={f.gstin} onChange={(e) => setF((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))} className={`${inputCls} font-mono`} /></Field>
          <Field label="Service"><select value={f.service} onChange={set("service")} className={inputCls}>{SERVICES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Garment"><input value={f.garment} onChange={set("garment")} className={inputCls} /></Field>
          <Field label="Quantity (pcs)"><input type="number" min={1} value={f.quantity} onChange={set("quantity")} className={inputCls} /></Field>
          <Field label="Rate per piece (₹)" hint="Blank = rate card"><input inputMode="decimal" value={f.rate} onChange={set("rate")} placeholder="rate card" className={inputCls} /></Field>
          <Field label="Material"><select value={f.materialSource} onChange={set("materialSource")} className={inputCls}><option value="client">Client-supplied</option><option value="ours">Our fabric / blanks</option></select></Field>
          <Field label="Material details" className="sm:col-span-2"><input value={f.materialNotes} onChange={set("materialNotes")} placeholder="120 kg 240gsm fabric, 3 artwork files, 500 blank tees…" className={inputCls} /></Field>
          <Field label="Assigned to (unit / supervisor)"><input value={f.assignedTo} onChange={set("assignedTo")} placeholder="Tiruppur Unit 2 · Senthil" className={inputCls} /></Field>
          <Field label="Due date"><input type="date" value={f.dueDate} onChange={set("dueDate")} className={inputCls} /></Field>
          <Field label="Advance received (₹)"><input inputMode="decimal" value={f.advancePaid} onChange={set("advancePaid")} className={inputCls} /></Field>
          <label className="flex cursor-pointer items-center gap-3 self-end rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold"><input type="checkbox" checked={f.materialReceived} onChange={(e) => setF((p) => ({ ...p, materialReceived: e.target.checked }))} className="h-4 w-4 accent-black" />Material received at unit</label>
        </div>
        <Field label="Notes / spec"><textarea rows={2} value={f.notes} onChange={set("notes")} className={`${inputCls} resize-y`} /></Field>
        <div className="sticky bottom-0 -mx-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4"><button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">Cancel</button><button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white">{initial ? "Save changes" : "Create job card"}</button></div>
      </form>
    </Modal>
  );
}

function DetailModal({ detail, logs, onClose }: { detail: { kind: "bulk"; bo: AdminBulkOrder } | { kind: "jobwork"; jw: AdminJobWork }; logs: AdminProductionLog[]; onClose: () => void }) {
  const refId = detail.kind === "bulk" ? detail.bo.id : detail.jw.id;
  const trail = logs.filter((l) => l.refType === detail.kind && l.refId === refId);
  const title = detail.kind === "bulk" ? detail.bo.bulkNumber : detail.jw.jobNumber;
  return (
    <Modal title={title} subtitle={detail.kind === "bulk" ? detail.bo.company : detail.jw.clientCompany} onClose={onClose}>
      <div className="space-y-4 pb-6 text-sm">
        {detail.kind === "bulk" ? (
          <div className="rounded-2xl border border-black/10 bg-white p-4 space-y-1.5">
            {detail.bo.items.map((i, k) => <div key={k} className="flex justify-between"><span>{i.name} × {i.qty}{i.sizes ? ` (${i.sizes})` : ""}</span><span>{money(i.unitCents * i.qty)}</span></div>)}
            <div className="border-t border-black/10 pt-2 flex justify-between text-black/60"><span>Discount {detail.bo.discountPct}%</span><span>−{money(detail.bo.discountCents)}</span></div>
            <div className="flex justify-between text-black/60"><span>GST</span><span>{money(detail.bo.gstCents)}</span></div>
            <div className="flex justify-between text-black/60"><span>Freight</span><span>{money(detail.bo.freightCents)}</span></div>
            <div className="flex justify-between font-bold text-base"><span>Total</span><span>{money(detail.bo.totalCents)}</span></div>
            <p className="text-xs text-black/50">{detail.bo.paymentTerms} · GSTIN {detail.bo.gstin || "—"} · {detail.bo.state}{detail.bo.invoiceNumber ? ` · Invoice ${detail.bo.invoiceNumber}` : ""}</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-black/10 bg-white p-4 space-y-1.5">
            <div className="flex justify-between"><span>{detail.jw.service} · {detail.jw.garment}</span><span>{detail.jw.quantity} pcs × {money(detail.jw.ratePerPieceCents)}</span></div>
            <div className="flex justify-between text-black/60"><span>GST 5% (SAC 9988)</span><span>{money(detail.jw.gstCents)}</span></div>
            <div className="flex justify-between font-bold text-base"><span>Total</span><span>{money(detail.jw.totalCents)}</span></div>
            <p className="text-xs text-black/50">Material: {detail.jw.materialSource === "client" ? "client-supplied" : "ours"} {detail.jw.materialReceived ? "(received)" : ""} · {detail.jw.materialNotes || "—"}</p>
            <p className="text-xs text-black/50">Produced {detail.jw.producedQty} · Rejected {detail.jw.rejectedQty} · Assigned {detail.jw.assignedTo || "—"}</p>
          </div>
        )}
        <div><p className={labelCls}>Production log</p>
          <ol className="mt-2 space-y-2 border-l-2 border-black/10 pl-4">{trail.length === 0 && <li className="text-xs text-black/40">No stage changes yet.</li>}{trail.map((l) => <li key={l.id} className="relative"><span className="absolute -left-[23px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-[#1a1414]" /><p className="font-semibold capitalize">{l.fromStage ? `${lbl(l.fromStage)} → ` : ""}{lbl(l.toStage)}{l.qty ? ` · ${l.qty} pcs` : ""}</p><p className="text-xs text-black/45">{fmtDate(l.createdAt)} · {l.actor}{l.note ? ` — ${l.note}` : ""}</p></li>)}</ol>
        </div>
      </div>
    </Modal>
  );
}
