"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { AdminCaseStudy, AdminCompanyProfile, AdminData, AdminMedia } from "./types";
import { EmptyState, Field, FormError, Modal, fmtDate, inputCls, labelCls, selectCls } from "./ui";

type MutateFn = (method: "POST" | "PATCH" | "DELETE", payload: Record<string, unknown>, success: string) => Promise<boolean>;
type AskDeleteFn = (title: string, message: string, payload: Record<string, unknown>, success: string, confirmLabel?: string) => void;
type ToastFn = (kind: "success" | "error" | "info", msg: string) => void;

const INDUSTRIES = ["D2C Brand", "D2C Retail", "Education / Fest", "Corporate", "Café / Retail", "Automotive / Community", "Music / Events", "Sports", "Government", "Other"];
const SERVICES = ["Full Package (CMT)", "Cut & Sew", "Screen Printing", "Puff Print", "Embroidery", "Garment Dye", "Private Label", "Corporate Merch", "Kits & Packaging"];

const card = "rounded-2xl border border-black/10 bg-white";
const btnDark = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#1a1414] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50";
const btnGhost = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-bold transition hover:border-black disabled:opacity-50";
const btnSm = "whitespace-nowrap rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-bold transition hover:border-black hover:bg-black hover:text-white";
const btnSmDark = "whitespace-nowrap rounded-lg bg-[#1a1414] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-black/80";
const btnSmDanger = "whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-600 hover:text-white";
const th = "p-3 font-bold";
const td = "p-3 align-middle";
const theadCls = "bg-[#faf7f5] text-left text-[11px] uppercase tracking-[0.12em] text-black/45";

export default function AdminCompany({
  data, busy, onMutate, onAskDelete, onExportCsv, onToast,
}: {
  data: AdminData; busy: boolean;
  onMutate: MutateFn; onAskDelete: AskDeleteFn;
  onExportCsv: (f: string, rows: (string | number)[][]) => void;
  onToast: ToastFn;
}) {
  const [view, setView] = useState<"portfolio" | "profile">("portfolio");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [caseModal, setCaseModal] = useState<{ cs?: AdminCaseStudy } | null>(null);
  const [profileDirty, setProfileDirty] = useState(false);
  const [profile, setProfile] = useState<AdminCompanyProfile>(data.companyProfile);

  const cases = data.caseStudies ?? [];
  const s = q.trim().toLowerCase();
  const rows = useMemo(
    () => cases.filter((c) => (filter === "all" || (filter === "featured" ? c.featured : filter === "draft" ? !c.published : c.industry === filter || c.service === filter)) && (!s || `${c.client} ${c.headline} ${c.summary} ${c.tags.join(" ")}`.toLowerCase().includes(s))),
    [cases, filter, s]
  );
  const industries = useMemo(() => Array.from(new Set(cases.map((c) => c.industry))), [cases]);
  const services = useMemo(() => Array.from(new Set(cases.map((c) => c.service))), [cases]);
  const totalPieces = cases.reduce((a, c) => a + c.quantity, 0);

  const set = (patch: Partial<AdminCompanyProfile>) => { setProfile((p) => ({ ...p, ...patch })); setProfileDirty(true); };

  const listHelpers = {
    setList: <K extends "stats" | "units" | "certifications" | "milestones" | "team">(key: K, value: AdminCompanyProfile[K]) => set({ [key]: value } as Partial<AdminCompanyProfile>),
    add: <K extends "stats" | "units" | "certifications" | "milestones" | "team">(key: K, item: AdminCompanyProfile[K][number]) => set({ [key]: [...profile[key], item] } as Partial<AdminCompanyProfile>),
    update: <K extends "stats" | "units" | "certifications" | "milestones" | "team">(key: K, i: number, patch: Partial<AdminCompanyProfile[K][number]>) =>
      set({ [key]: profile[key].map((x, idx) => (idx === i ? { ...x, ...patch } : x)) } as Partial<AdminCompanyProfile>),
    remove: <K extends "stats" | "units" | "certifications" | "milestones" | "team">(key: K, i: number) =>
      set({ [key]: profile[key].filter((_, idx) => idx !== i) } as Partial<AdminCompanyProfile>),
  };

  const saveProfile = async () => {
    const ok = await onMutate("PATCH", { type: "companyProfile", ...profile }, "Company profile saved — live on /about ✓");
    if (ok) setProfileDirty(false);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl bg-[#1a1414] p-4 text-white">
          <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">Portfolio projects</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#fd3c39]">{cases.length}</p>
          <p className="text-xs text-white/60">{cases.filter((c) => c.featured).length} featured · {cases.filter((c) => !c.published).length} drafts</p>
        </div>
        <div className={`${card} p-4`}><p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Pieces delivered</p><p className="mt-1.5 font-display text-2xl font-bold">{totalPieces.toLocaleString("en-IN")}</p><p className="text-xs text-black/50">shown on /about</p></div>
        <div className={`${card} p-4`}><p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Manufacturing units</p><p className="mt-1.5 font-display text-2xl font-bold">{profile.units.length}</p><p className="text-xs text-black/50">{profile.certifications.length} certifications</p></div>
        <div className={`${card} p-4`}><p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Company</p><p className="mt-1.5 truncate font-display text-lg font-bold">{profile.brandName}</p><p className="truncate text-xs text-black/50">{profile.legalName}</p></div>
      </div>

      <div className={`${card} flex flex-wrap items-center justify-between gap-2 p-3`}>
        <div className="flex flex-wrap gap-1.5">
          {([["portfolio", `Portfolio (${cases.length})`], ["profile", "Company profile"]] as const).map(([id, l]) => (
            <button key={id} type="button" onClick={() => setView(id)} className={`rounded-full px-4 py-2 text-xs font-bold transition ${view === id ? "bg-[#1a1414] text-white" : "bg-[#faf7f5] text-black/75 hover:bg-black/10"}`}>{l}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <a href="/about" target="_blank" rel="noreferrer" className={btnGhost}>View /about ↗</a>
          {view === "portfolio" ? (
            <button type="button" onClick={() => setCaseModal({})} className={btnDark}>+ Case study</button>
          ) : (
            <button type="button" disabled={busy || !profileDirty} onClick={saveProfile} className={btnDark}>{busy ? "Saving…" : profileDirty ? "Save profile ●" : "Saved ✓"}</button>
          )}
        </div>
      </div>

      {/* ---------------- PORTFOLIO ---------------- */}
      {view === "portfolio" && (
        <>
          <div className={`${card} flex flex-wrap items-center gap-2 p-3`}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, headline, tag…" className={`${inputCls} min-w-[220px] flex-1`} />
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className={selectCls} aria-label="Filter portfolio">
              <option value="all">All projects</option>
              <option value="featured">★ Featured</option>
              <option value="draft">Drafts (hidden)</option>
              {industries.map((i) => <option key={i} value={i}>Industry · {i}</option>)}
              {services.map((sv) => <option key={sv} value={sv}>Service · {sv}</option>)}
            </select>
            <button type="button" className={btnGhost} onClick={() => onExportCsv("portfolio.csv", [["client", "industry", "service", "qty", "year", "headline", "metric", "featured", "published", "tags"], ...rows.map((c) => [c.client, c.industry, c.service, c.quantity, c.year, c.headline, `${c.metricLabel}: ${c.metricValue}`, c.featured ? "yes" : "no", c.published ? "yes" : "no", c.tags.join("|")])])}>Export CSV</button>
          </div>

          {rows.length === 0 ? (
            <div className={card}><EmptyState icon="🧵" title={cases.length === 0 ? "No portfolio projects yet" : "No projects match"} text={cases.length === 0 ? "Add client work — it appears on the public /about page instantly." : "Try another search or filter."} action={<button type="button" className={btnDark} onClick={() => setCaseModal({})}>+ Case study</button>} /></div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((c) => (
                <div key={c.id} data-case-id={c.id} className={`${card} flex flex-col overflow-hidden ${c.published ? "" : "opacity-70"}`}>
                  <div className="relative aspect-[16/9] bg-[#f1ece9]">
                    {c.image ? <img src={c.image} alt={c.headline} className="h-full w-full object-cover" loading="lazy" /> : <div className="grid h-full place-items-center text-3xl">🧵</div>}
                    {c.featured && <span className="absolute left-2 top-2 rounded-full bg-[#d1322f] px-2.5 py-1 text-[10px] font-bold uppercase text-white">★ Featured</span>}
                    {!c.published && <span className="absolute right-2 top-2 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-bold uppercase text-white">Draft</span>}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-black/45">{c.client} · {c.year}</p>
                    <h3 className="mt-1 line-clamp-2 font-display text-base font-bold">{c.headline}</h3>
                    <p className="mt-1.5 line-clamp-2 text-xs text-black/55">{c.summary}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded-full bg-black/[0.06] px-2.5 py-1 font-bold">{c.industry}</span>
                      <span className="rounded-full bg-black/[0.06] px-2.5 py-1 font-bold">{c.service}</span>
                      <span className="rounded-full bg-black/[0.06] px-2.5 py-1 font-bold">{c.quantity.toLocaleString("en-IN")} pcs</span>
                    </div>
                    {c.metricValue && <p className="mt-2 text-xs font-semibold text-emerald-700">{c.metricLabel}: {c.metricValue}</p>}
                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-black/5 pt-3">
                      <button type="button" disabled={busy} onClick={() => onMutate("PATCH", { type: "caseStudy", id: c.id, featured: !c.featured }, c.featured ? "Removed from featured" : "Featured on /about ★")} className={btnSm}>{c.featured ? "Unfeature" : "★ Feature"}</button>
                      <button type="button" disabled={busy} onClick={() => onMutate("PATCH", { type: "caseStudy", id: c.id, published: !c.published }, c.published ? "Hidden from /about" : "Published to /about")} className={btnSm}>{c.published ? "Unpublish" : "Publish"}</button>
                      <button type="button" onClick={() => setCaseModal({ cs: c })} className={btnSmDark}>Edit</button>
                      <button type="button" onClick={() => onAskDelete("Delete case study?", `“${c.headline}” for ${c.client} will be removed from the portfolio.`, { type: "caseStudy", id: c.id }, "Case study deleted")} className={btnSmDanger}>Delete</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ---------------- COMPANY PROFILE ---------------- */}
      {view === "profile" && (
        <div className="space-y-5">
          {profileDirty && (
            <div className="sticky top-[104px] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#1a1414] px-4 py-3 text-white animate-pop">
              <span className="text-sm font-bold">Unsaved changes to the company profile</span>
              <span className="flex gap-2">
                <button type="button" onClick={() => { setProfile(data.companyProfile); setProfileDirty(false); }} className="rounded-full border border-white/25 px-4 py-2 text-xs font-bold hover:bg-white/10">Discard</button>
                <button type="button" disabled={busy} onClick={saveProfile} className="rounded-full bg-[#d1322f] px-5 py-2 text-xs font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save & publish"}</button>
              </span>
            </div>
          )}

          <ProfileBasics profile={profile} set={set} />
          <NarrativeFields profile={profile} set={set} />
          <ListEditor
            title="Headline stats"
            hint="Four KPI cards shown in the /about hero"
            items={profile.stats}
            fields={[{ key: "value", label: "Value", placeholder: "2.4L+" }, { key: "label", label: "Label", placeholder: "pieces / month" }]}
            blank={{ value: "", label: "" }}
            onAdd={() => listHelpers.add("stats", { value: "", label: "" })}
            onUpdate={(i, patch) => listHelpers.update("stats", i, patch)}
            onRemove={(i) => listHelpers.remove("stats", i)}
          />
          <ListEditor
            title="Manufacturing units & warehouses"
            hint="Capability tab on /about"
            items={profile.units}
            fields={[{ key: "name", label: "Unit name", placeholder: "Tiruppur Knit & Dye Unit" }, { key: "city", label: "City", placeholder: "Tiruppur, Tamil Nadu" }, { key: "capacity", label: "Capacity", placeholder: "1.6 lakh pcs / month" }, { key: "services", label: "Services", placeholder: "Knitting, dyeing, cut & sew" }]}
            blank={{ name: "", city: "", capacity: "", services: "" }}
            onAdd={() => listHelpers.add("units", { name: "", city: "", capacity: "", services: "" })}
            onUpdate={(i, patch) => listHelpers.update("units", i, patch)}
            onRemove={(i) => listHelpers.remove("units", i)}
          />
          <ListEditor
            title="Certifications & compliance"
            hint="Shown as trust badges"
            items={profile.certifications}
            fields={[{ key: "name", label: "Certification", placeholder: "OEKO-TEX® Standard 100" }, { key: "detail", label: "Detail", placeholder: "Dyes tested for harmful substances" }]}
            blank={{ name: "", detail: "" }}
            onAdd={() => listHelpers.add("certifications", { name: "", detail: "" })}
            onUpdate={(i, patch) => listHelpers.update("certifications", i, patch)}
            onRemove={(i) => listHelpers.remove("certifications", i)}
          />
          <ListEditor
            title="Company timeline"
            hint="Milestones, oldest first"
            items={profile.milestones}
            fields={[{ key: "year", label: "Year", placeholder: "2026" }, { key: "title", label: "Title", placeholder: "Bengaluru 3PL live" }, { key: "detail", label: "Detail", placeholder: "South India next-day delivery" }]}
            blank={{ year: String(new Date().getFullYear()), title: "", detail: "" }}
            onAdd={() => listHelpers.add("milestones", { year: String(new Date().getFullYear()), title: "", detail: "" })}
            onUpdate={(i, patch) => listHelpers.update("milestones", i, patch)}
            onRemove={(i) => listHelpers.remove("milestones", i)}
          />
          <TeamEditor profile={profile} media={data.media ?? []} onAdd={() => listHelpers.add("team", { name: "", role: "", bio: "", image: "" })} onUpdate={(i, patch) => listHelpers.update("team", i, patch)} onRemove={(i) => listHelpers.remove("team", i)} onToast={onToast} />

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => { setProfile(data.companyProfile); setProfileDirty(false); }} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">Discard changes</button>
            <button type="button" disabled={busy || !profileDirty} onClick={saveProfile} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save & publish to /about"}</button>
          </div>
        </div>
      )}

      {caseModal && (
        <CaseStudyModal
          initial={caseModal.cs}
          media={data.media ?? []}
          busy={busy}
          onClose={() => setCaseModal(null)}
          onSave={async (payload) => {
            const ok = caseModal.cs
              ? await onMutate("PATCH", { type: "caseStudy", id: caseModal.cs.id, ...payload }, "Case study updated ✓")
              : await onMutate("POST", { type: "caseStudy", ...payload }, "Case study added to portfolio ✓");
            if (ok) setCaseModal(null);
            return ok;
          }}
        />
      )}
    </div>
  );
}

function ProfileBasics({ profile, set }: { profile: AdminCompanyProfile; set: (p: Partial<AdminCompanyProfile>) => void }) {
  return (
    <div className={`${card} p-5`}>
      <h3 className="font-display text-lg font-bold">Company basics</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Brand name"><input className={inputCls} value={profile.brandName} onChange={(e) => set({ brandName: e.target.value })} /></Field>
        <Field label="Legal entity"><input className={inputCls} value={profile.legalName} onChange={(e) => set({ legalName: e.target.value })} /></Field>
        <Field label="Founded"><input className={inputCls} value={profile.founded} onChange={(e) => set({ founded: e.target.value })} /></Field>
        <Field label="Tagline" className="sm:col-span-2"><input className={inputCls} value={profile.tagline} onChange={(e) => set({ tagline: e.target.value })} /></Field>
        <Field label="Registered office / HQ"><input className={inputCls} value={profile.hq} onChange={(e) => set({ hq: e.target.value })} /></Field>
        <Field label="GSTIN"><input className={`${inputCls} font-mono`} value={profile.gstin} onChange={(e) => set({ gstin: e.target.value.toUpperCase() })} /></Field>
        <Field label="CIN"><input className={`${inputCls} font-mono`} value={profile.cin} onChange={(e) => set({ cin: e.target.value.toUpperCase() })} /></Field>
        <Field label="Email"><input className={inputCls} value={profile.email} onChange={(e) => set({ email: e.target.value })} /></Field>
        <Field label="Phone"><input className={inputCls} value={profile.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
        <Field label="WhatsApp"><input className={inputCls} value={profile.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} /></Field>
      </div>
    </div>
  );
}

function NarrativeFields({ profile, set }: { profile: AdminCompanyProfile; set: (p: Partial<AdminCompanyProfile>) => void }) {
  return (
    <div className={`${card} p-5`}>
      <h3 className="font-display text-lg font-bold">Story, mission &amp; responsibility</h3>
      <div className="mt-4 grid gap-4">
        <Field label="Our story" hint="Separate paragraphs with a blank line — rendered as story copy on /about">
          <textarea rows={6} className={`${inputCls} resize-y`} value={profile.story} onChange={(e) => set({ story: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mission"><textarea rows={3} className={`${inputCls} resize-y`} value={profile.mission} onChange={(e) => set({ mission: e.target.value })} /></Field>
          <Field label="Vision"><textarea rows={3} className={`${inputCls} resize-y`} value={profile.vision} onChange={(e) => set({ vision: e.target.value })} /></Field>
        </div>
        <Field label="Sustainability & responsibility"><textarea rows={4} className={`${inputCls} resize-y`} value={profile.sustainability} onChange={(e) => set({ sustainability: e.target.value })} /></Field>
        <Field label="Portfolio intro line"><input className={inputCls} value={profile.clientsIntro} onChange={(e) => set({ clientsIntro: e.target.value })} /></Field>
      </div>
    </div>
  );
}

function ListEditor<T extends Record<string, string>>({
  title, hint, items, fields, blank, onAdd, onUpdate, onRemove,
}: {
  title: string; hint: string; items: T[]; fields: { key: keyof T & string; label: string; placeholder?: string }[];
  blank: T; onAdd: () => void; onUpdate: (i: number, patch: Partial<T>) => void; onRemove: (i: number) => void;
}) {
  return (
    <div className={`${card} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-display text-lg font-bold">{title}</h3><p className="text-xs text-black/50">{hint}</p></div>
        <button type="button" onClick={onAdd} className={btnDark}>+ Add</button>
      </div>
      <div className="mt-4 space-y-3">
        {items.length === 0 && <p className="rounded-xl border border-dashed border-black/20 px-4 py-6 text-center text-sm text-black/45">Nothing added yet.</p>}
        {items.map((item, i) => (
          <div key={i} className="grid gap-3 rounded-2xl border border-black/10 bg-[#faf7f5] p-3 sm:grid-cols-2 lg:grid-cols-4">
            {fields.map((f) => (
              <div key={f.key}>
                <span className={labelCls}>{f.label}</span>
                <input className={`${inputCls} mt-1.5`} value={item[f.key]} placeholder={f.placeholder} onChange={(e) => onUpdate(i, { [f.key]: e.target.value } as Partial<T>)} />
              </div>
            ))}
            <div className="flex items-end justify-end">
              <button type="button" onClick={() => onRemove(i)} className={btnSmDanger}>Remove</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TeamEditor({
  profile, media, onAdd, onUpdate, onRemove, onToast,
}: {
  profile: AdminCompanyProfile; media: AdminMedia[];
  onAdd: () => void; onUpdate: (i: number, patch: Partial<AdminCompanyProfile["team"][number]>) => void; onRemove: (i: number) => void;
  onToast: ToastFn;
}) {
  const fileRef = (i: number) => `team-photo-${i}`;
  const upload = async (i: number, file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("files", file);
    try {
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok || !j.files?.length) { onToast("error", j.error || "Upload failed"); return; }
      onUpdate(i, { image: j.files[0].url });
      onToast("success", "Photo uploaded ✓");
    } catch {
      onToast("error", "Network error while uploading");
    }
  };

  return (
    <div className={`${card} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-display text-lg font-bold">Team</h3><p className="text-xs text-black/50">Upload a headshot or paste an image URL</p></div>
        <button type="button" onClick={onAdd} className={btnDark}>+ Add person</button>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {profile.team.length === 0 && <p className="rounded-xl border border-dashed border-black/20 px-4 py-6 text-center text-sm text-black/45 md:col-span-2">No team members added yet.</p>}
        {profile.team.map((p, i) => (
          <div key={i} className="flex gap-3 rounded-2xl border border-black/10 bg-[#faf7f5] p-3">
            <div className="shrink-0">
              <div className="h-20 w-20 overflow-hidden rounded-xl border border-black/10 bg-white">
                {p.image ? <img src={p.image} alt={p.name || "Team member"} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-2xl">👤</div>}
              </div>
              <label htmlFor={fileRef(i)} className="mt-2 block cursor-pointer rounded-lg border border-black/15 bg-white px-2 py-1.5 text-center text-[11px] font-bold hover:border-black">Upload</label>
              <input id={fileRef(i)} type="file" accept="image/*" className="sr-only" onChange={(e) => upload(i, e.target.files?.[0])} />
            </div>
            <div className="grid flex-1 gap-2">
              <input className={inputCls} value={p.name} placeholder="Name" onChange={(e) => onUpdate(i, { name: e.target.value })} />
              <input className={inputCls} value={p.role} placeholder="Role" onChange={(e) => onUpdate(i, { role: e.target.value })} />
              <textarea rows={2} className={`${inputCls} resize-y`} value={p.bio} placeholder="Short bio" onChange={(e) => onUpdate(i, { bio: e.target.value })} />
              <div className="flex gap-2">
                <input className={`${inputCls} font-mono text-xs`} value={p.image} placeholder="…or paste image URL" onChange={(e) => onUpdate(i, { image: e.target.value })} />
                <button type="button" onClick={() => onRemove(i)} className={btnSmDanger}>✕</button>
              </div>
              {media.length > 0 && (
                <select className={selectCls} value="" onChange={(e) => e.target.value && onUpdate(i, { image: e.target.value })}>
                  <option value="">Or pick from media library…</option>
                  {media.slice(0, 20).map((m) => <option key={m.id} value={m.url}>{m.filename}</option>)}
                </select>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CaseStudyModal({ initial, media, busy, onSave, onClose }: { initial?: AdminCaseStudy; media: AdminMedia[]; busy: boolean; onSave: (p: Record<string, unknown>) => Promise<boolean>; onClose: () => void }) {
  const [f, setF] = useState({
    client: initial?.client ?? "", industry: initial?.industry ?? INDUSTRIES[0], service: initial?.service ?? SERVICES[0],
    quantity: String(initial?.quantity ?? 1000), year: initial?.year ?? String(new Date().getFullYear()),
    headline: initial?.headline ?? "", summary: initial?.summary ?? "", metricLabel: initial?.metricLabel ?? "", metricValue: initial?.metricValue ?? "",
    quote: initial?.quote ?? "", quoteAuthor: initial?.quoteAuthor ?? "", image: initial?.image ?? "", tags: (initial?.tags ?? []).join(", "),
    featured: initial?.featured ?? false, published: initial?.published ?? true,
  });
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData(); fd.append("files", file);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await r.json();
      if (r.ok && j.files?.[0]?.url) set("image", j.files[0].url);
      else setError(j.error || "Image upload failed");
    } catch { setError("Network error while uploading image"); }
    finally { setUploading(false); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!f.client.trim()) return setError("Client / brand name is required.");
    if (!f.headline.trim()) return setError("Headline is required.");
    const qty = parseInt(f.quantity, 10);
    if (!Number.isFinite(qty) || qty < 0) return setError("Pieces delivered must be a number.");
    await onSave({ ...f, quantity: qty, tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean) });
  };

  return (
    <Modal title={initial ? `Edit ${initial.client}` : "New portfolio case study"} subtitle="Publishes to the public /about portfolio" onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Client / brand *" className="lg:col-span-2"><input className={inputCls} value={f.client} onChange={(e) => set("client", e.target.value)} placeholder="Nykaa Fashion (private label)" /></Field>
          <Field label="Year"><input className={inputCls} value={f.year} onChange={(e) => set("year", e.target.value)} placeholder="2026" /></Field>
          <Field label="Industry"><select className={inputCls} value={f.industry} onChange={(e) => set("industry", e.target.value)}>{Array.from(new Set([...INDUSTRIES, f.industry])).map((i) => <option key={i}>{i}</option>)}</select></Field>
          <Field label="Service"><select className={inputCls} value={f.service} onChange={(e) => set("service", e.target.value)}>{Array.from(new Set([...SERVICES, f.service])).map((sv) => <option key={sv}>{sv}</option>)}</select></Field>
          <Field label="Pieces delivered"><input type="number" min={0} className={inputCls} value={f.quantity} onChange={(e) => set("quantity", e.target.value)} /></Field>
          <Field label="Headline *" className="sm:col-span-2 lg:col-span-3"><input className={inputCls} value={f.headline} onChange={(e) => set("headline", e.target.value)} placeholder="An 8,500-piece oversized drop in 18 days" /></Field>
          <Field label="Summary" className="sm:col-span-2 lg:col-span-3"><textarea rows={4} className={`${inputCls} resize-y`} value={f.summary} onChange={(e) => set("summary", e.target.value)} placeholder="What we made, how, and what made it hard…" /></Field>
          <Field label="Result metric label"><input className={inputCls} value={f.metricLabel} onChange={(e) => set("metricLabel", e.target.value)} placeholder="On-time dispatch" /></Field>
          <Field label="Result metric value"><input className={inputCls} value={f.metricValue} onChange={(e) => set("metricValue", e.target.value)} placeholder="18 days" /></Field>
          <Field label="Tags" hint="Comma separated"><input className={inputCls} value={f.tags} onChange={(e) => set("tags", e.target.value)} placeholder="CMT, Puff print" /></Field>
          <Field label="Client quote" className="sm:col-span-2"><textarea rows={2} className={`${inputCls} resize-y`} value={f.quote} onChange={(e) => set("quote", e.target.value)} /></Field>
          <Field label="Quote author"><input className={inputCls} value={f.quoteAuthor} onChange={(e) => set("quoteAuthor", e.target.value)} placeholder="Category Buyer, Nykaa Fashion" /></Field>
        </div>

        <Field label="Cover image">
          <div className="flex flex-wrap items-start gap-3">
            <div className="h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-black/10 bg-[#f1ece9]">
              {f.image ? <img src={f.image} alt="Cover preview" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-2xl">🖼</div>}
            </div>
            <div className="min-w-[220px] flex-1 space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#1a1414] px-4 py-2.5 text-xs font-bold text-white">
                {uploading ? "Uploading…" : "📸 Upload image"}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
              </label>
              <input className={`${inputCls} font-mono text-xs`} value={f.image} onChange={(e) => set("image", e.target.value)} placeholder="…or paste an image URL" />
              {media.length > 0 && (
                <select className={selectCls} value="" onChange={(e) => e.target.value && set("image", e.target.value)}>
                  <option value="">Or pick from media library…</option>
                  {media.slice(0, 20).map((m) => <option key={m.id} value={m.url}>{m.filename} · {fmtDate(m.createdAt)}</option>)}
                </select>
              )}
            </div>
          </div>
        </Field>

        <div className="flex flex-wrap gap-4">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold"><input type="checkbox" checked={f.featured} onChange={(e) => set("featured", e.target.checked)} className="h-4 w-4 accent-black" />★ Feature at top of portfolio</label>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold"><input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} className="h-4 w-4 accent-black" />Published (visible on /about)</label>
        </div>

        <div className="sticky bottom-0 -mx-6 mt-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">Cancel</button>
          <button type="submit" disabled={busy || uploading} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white disabled:opacity-50">{busy || uploading ? "Saving…" : initial ? "Save case study" : "Add to portfolio"}</button>
        </div>
      </form>
    </Modal>
  );
}
