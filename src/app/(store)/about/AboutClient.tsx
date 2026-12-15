"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export type CaseStudy = {
  id: number;
  slug: string;
  client: string;
  industry: string;
  service: string;
  quantity: number;
  year: string;
  headline: string;
  summary: string;
  metricLabel: string;
  metricValue: string;
  quote: string;
  quoteAuthor: string;
  image: string;
  tags: string[];
  featured: boolean;
};

type Section = "units" | "certifications" | "milestones" | "team";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "units", label: "Our units" },
  { id: "certifications", label: "Certifications" },
  { id: "milestones", label: "Timeline" },
  { id: "team", label: "Team" },
];

export function CapabilityTabs({
  units,
  certifications,
  milestones,
  team,
}: {
  units: { name: string; city: string; capacity: string; services: string }[];
  certifications: { name: string; detail: string }[];
  milestones: { year: string; title: string; detail: string }[];
  team: { name: string; role: string; bio: string; image: string }[];
}) {
  const [section, setSection] = useState<Section>("units");
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            aria-pressed={section === s.id}
            className={`rounded-full border px-5 py-2.5 text-sm font-bold transition ${
              section === s.id ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/15 bg-white hover:border-black"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === "units" && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {units.map((u, i) => (
            <div key={u.name} className="rounded-[24px] border border-black/10 bg-white p-6">
              <span className="font-mono text-xs font-bold text-black/35">0{i + 1}</span>
              <h3 className="mt-1 font-display text-xl font-bold">{u.name}</h3>
              <p className="text-sm text-black/55">{u.city}</p>
              <p className="mt-3 inline-block rounded-full bg-[#d1322f] text-white px-3 py-1 text-xs font-bold">{u.capacity}</p>
              <p className="mt-3 text-sm text-black/65">{u.services}</p>
            </div>
          ))}
        </div>
      )}

      {section === "certifications" && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {certifications.map((c) => (
            <div key={c.name} className="rounded-[24px] border border-black/10 bg-white p-5">
              <p className="text-xl">✓</p>
              <h3 className="mt-1.5 font-display text-base font-bold">{c.name}</h3>
              <p className="mt-1 text-sm text-black/60">{c.detail}</p>
            </div>
          ))}
        </div>
      )}

      {section === "milestones" && (
        <ol className="mt-6 space-y-5 border-l-2 border-black/10 pl-6">
          {milestones.map((m, i) => (
            <li key={`${m.year}-${i}`} className="relative">
              <span className="absolute -left-[31px] top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-white bg-[#1a1414] text-[9px] font-bold text-[#fd3c39]">
                {i + 1}
              </span>
              <p className="font-mono text-xs font-bold text-black/45">{m.year}</p>
              <h3 className="font-display text-lg font-bold">{m.title}</h3>
              <p className="mt-0.5 max-w-2xl text-sm text-black/65">{m.detail}</p>
            </li>
          ))}
        </ol>
      )}

      {section === "team" && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {team.map((p) => (
            <div key={p.name} className="rounded-[24px] border border-black/10 bg-white p-5 text-center">
              <img src={p.image} alt={p.name} className="mx-auto h-20 w-20 rounded-full bg-[#f1ece9] object-cover" loading="lazy" />
              <h3 className="mt-3 font-display text-base font-bold">{p.name}</h3>
              <p className="text-xs font-semibold uppercase tracking-wide text-black/45">{p.role}</p>
              <p className="mt-2 text-sm text-black/60">{p.bio}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PortfolioGrid({ cases }: { cases: CaseStudy[] }) {
  const [industry, setIndustry] = useState("all");
  const [service, setService] = useState("all");
  const [q, setQ] = useState("");

  const industries = useMemo(() => Array.from(new Set(cases.map((c) => c.industry))), [cases]);
  const services = useMemo(() => Array.from(new Set(cases.map((c) => c.service))), [cases]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return cases.filter((c) => {
      if (industry !== "all" && c.industry !== industry) return false;
      if (service !== "all" && c.service !== service) return false;
      if (s && !`${c.client} ${c.headline} ${c.summary} ${c.tags.join(" ")}`.toLowerCase().includes(s)) return false;
      return true;
    });
  }, [cases, industry, service, q]);

  const totalPieces = filtered.reduce((a, c) => a + c.quantity, 0);

  return (
    <div>
      <div className="rounded-[24px] border border-black/10 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search clients, work, tags…"
            aria-label="Search portfolio"
            className="min-w-[200px] flex-1 rounded-xl border border-black/10 bg-[#faf7f5] px-4 py-3 text-sm outline-none transition focus:border-black"
          />
          <select value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label="Filter by industry" className="rounded-xl border border-black/10 bg-[#faf7f5] px-4 py-3 text-sm font-medium outline-none">
            <option value="all">All industries</option>
            {industries.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>
          <select value={service} onChange={(e) => setService(e.target.value)} aria-label="Filter by service" className="rounded-xl border border-black/10 bg-[#faf7f5] px-4 py-3 text-sm font-medium outline-none">
            <option value="all">All services</option>
            {services.map((sv) => (
              <option key={sv} value={sv}>{sv}</option>
            ))}
          </select>
          <span className="text-xs font-bold uppercase tracking-wide text-black/45">
            {filtered.length} project{filtered.length === 1 ? "" : "s"} · {totalPieces.toLocaleString("en-IN")} pcs
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 rounded-[24px] border border-dashed border-black/20 bg-white px-6 py-16 text-center">
          <p className="text-3xl">🔍</p>
          <p className="mt-2 font-display text-lg font-bold">No projects match those filters</p>
          <button
            type="button"
            onClick={() => { setIndustry("all"); setService("all"); setQ(""); }}
            className="mt-4 rounded-full bg-[#1a1414] px-6 py-3 text-sm font-bold text-white"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <article key={c.id} className="group flex flex-col overflow-hidden rounded-[24px] border border-black/10 bg-white">
              <div className="relative aspect-[16/10] overflow-hidden bg-[#f1ece9]">
                <img
                  src={c.image}
                  alt={c.headline}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  loading="lazy"
                />
                <span className="absolute left-3 top-3 rounded-full bg-[#1a1414]/85 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white backdrop-blur">
                  {c.industry}
                </span>
                {c.featured && <span className="absolute right-3 top-3 rounded-full bg-[#d1322f] px-2.5 py-1 text-[10px] font-bold uppercase text-white">Featured</span>}
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-black/45">
                  {c.client} · {c.year}
                </p>
                <h3 className="mt-1.5 font-display text-lg font-bold leading-snug">{c.headline}</h3>
                <p className="mt-2 line-clamp-4 text-sm text-black/60">{c.summary}</p>

                {c.metricValue && (
                  <div className="mt-4 flex items-baseline gap-2 rounded-2xl bg-[#faf7f5] px-4 py-3">
                    <span className="font-display text-2xl font-bold">{c.metricValue}</span>
                    <span className="text-xs font-semibold uppercase tracking-wide text-black/50">{c.metricLabel}</span>
                  </div>
                )}

                {c.quote && (
                  <blockquote className="mt-4 border-l-2 border-[#d1322f] pl-3 text-sm italic text-black/70">
                    “{c.quote}”
                    <footer className="mt-1 text-xs font-semibold not-italic text-black/45">— {c.quoteAuthor}</footer>
                  </blockquote>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-black/5 pt-4 text-[11px]">
                  <span className="rounded-full bg-black/[0.06] px-2.5 py-1 font-bold">{c.service}</span>
                  <span className="rounded-full bg-black/[0.06] px-2.5 py-1 font-bold">{c.quantity.toLocaleString("en-IN")} pcs</span>
                  {c.tags.slice(0, 2).map((t) => (
                    <span key={t} className="rounded-full border border-black/10 px-2.5 py-1 text-black/55">#{t}</span>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="mt-8 rounded-[24px] bg-[#1a1414] p-7 text-center text-white sm:p-9">
        <h3 className="font-display text-2xl font-bold sm:text-3xl">Want your brand in this portfolio?</h3>
        <p className="mx-auto mt-2 max-w-xl text-sm text-white/60">
          Bulk orders from 25 pcs, job work from 50 pcs. Free sampling above 250 pcs, GST invoice and pan-India dispatch.
        </p>
        <Link href="/bulk" className="mt-5 inline-block rounded-full bg-[#d1322f] px-8 py-3.5 text-sm font-bold text-white transition hover:bg-[#b91c1c]">
          Request a quote →
        </Link>
      </div>
    </div>
  );
}
