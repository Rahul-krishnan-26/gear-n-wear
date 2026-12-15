import Link from "next/link";
import { db } from "@/db";
import { caseStudies } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { getCompanyProfile } from "@/lib/company-profile";
import { CapabilityTabs, PortfolioGrid, type CaseStudy } from "./AboutClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "About Us — Our Factory, Portfolio & Team | GEAR & WEAR",
  description:
    "Learn about Gear N Wear apparel, wholesale orders and garment job work.",
};

export default async function AboutPage() {
  await ensureSeeded();
  const [profile, allCases] = await Promise.all([
    getCompanyProfile(),
    db.select().from(caseStudies).where(eq(caseStudies.published, true)).orderBy(desc(caseStudies.featured), desc(caseStudies.id)),
  ]);

  const cases: CaseStudy[] = allCases.map((c) => ({
    id: c.id,
    slug: c.slug,
    client: c.client,
    industry: c.industry,
    service: c.service,
    quantity: c.quantity,
    year: c.year,
    headline: c.headline,
    summary: c.summary,
    metricLabel: c.metricLabel,
    metricValue: c.metricValue,
    quote: c.quote,
    quoteAuthor: c.quoteAuthor,
    image: c.image,
    tags: (c.tags as string[]) ?? [],
    featured: c.featured,
  }));

  const totalPieces = allCases.reduce((s, c) => s + c.quantity, 0);

  return (
    <div className="bg-[#faf7f5]">
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-7xl px-4 pt-12 pb-14 sm:px-6 sm:pt-16 lg:px-8">
          <nav className="flex items-center gap-2 text-xs text-black/45" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-black">Home</Link>
            <span>/</span>
            <span className="font-medium text-black">About</span>
          </nav>

          <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] ring-1 ring-black/10">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#d1322f] text-white" />
                {profile.legalName || profile.brandName}{profile.founded && ` · Est. ${profile.founded}`}
              </span>
              <h1 className="mt-5 font-display text-[44px] font-bold leading-[0.92] tracking-tight sm:text-[68px] lg:text-[80px]">
                We make the tees.
                <br />
                <span className="font-serif font-normal italic">All of them.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base text-black/60 sm:text-lg">{profile.tagline}</p>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-black/55">
                Shop our apparel or talk to us about wholesale and garment job work.{profile.hq ? ` Based in ${profile.hq}.` : ""}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/bulk" className="rounded-full bg-[#1a1414] px-7 py-3.5 text-sm font-bold text-white transition hover:bg-black/85">
                  Work with us — bulk &amp; job work
                </Link>
                <a href="#portfolio" className="rounded-full border border-black/15 bg-white px-7 py-3.5 text-sm font-bold transition hover:border-black">
                  See our portfolio
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="grid grid-cols-2 gap-3">
                {profile.stats.slice(0, 4).map((s) => (
                  <div key={s.label} className="rounded-[24px] border border-black/10 bg-white p-5">
                    <p className="font-display text-2xl font-bold sm:text-3xl">{s.value}</p>
                    <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-black/50">{s.label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-[24px] bg-[#d1322f] text-white p-5">
                <p className="font-display text-lg font-bold leading-snug">{profile.mission}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MARQUEE */}
      <div className="overflow-hidden border-y border-black bg-[#1a1414] py-3.5 text-[#faf7f5]">
        <div className="flex w-max animate-marquee gap-0 whitespace-nowrap">
          {[0, 1].map((n) => (
            <div key={n} className="flex items-center gap-8 pr-8 text-sm font-semibold uppercase tracking-[0.18em]">
              {["Retail apparel", "Wholesale from 25 pcs", "Job work from 50 pcs", "Request a quote"].map((t) => (
                <span key={t} className="flex items-center gap-8">
                  <span>{t}</span>
                  <span className="text-[#fd3c39]">★</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* STORY */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-black/40">Our story</p>
            <h2 className="mt-3 font-display text-4xl font-bold leading-[0.98] tracking-tight sm:text-5xl">
              About <span className="font-serif font-normal italic">{profile.brandName}</span>
            </h2>
            <div className="mt-8 space-y-4">
              <div className="rounded-[24px] border border-black/10 bg-white p-6">
                <p className="text-xs font-bold uppercase tracking-widest text-black/45">Mission</p>
                <p className="mt-2 text-sm leading-relaxed text-black/70">{profile.mission}</p>
              </div>
              <div className="rounded-[24px] border border-black/10 bg-white p-6">
                <p className="text-xs font-bold uppercase tracking-widest text-black/45">Vision</p>
                <p className="mt-2 text-sm leading-relaxed text-black/70">{profile.vision}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-2">
              <img
                src="https://images.pexels.com/photos/12922554/pexels-photo-12922554.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=800&h=1000"
                alt="Heavyweight tee on a model"
                className="h-full w-full rounded-[28px] object-cover"
              />
              <div className="grid gap-3">
                <img
                  src="https://images.pexels.com/photos/5632397/pexels-photo-5632397.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=800&h=500"
                  alt="Folded tees in production"
                  className="w-full rounded-[28px] object-cover"
                />
                <img
                  src="https://images.pexels.com/photos/3184357/pexels-photo-3184357.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=800&h=500"
                  alt="Team at work"
                  className="w-full rounded-[28px] object-cover"
                />
              </div>
            </div>
            <div className="mt-6 space-y-4">
              {profile.story.split("\n\n").map((para, i) => (
                <p key={i} className="text-[15px] leading-relaxed text-black/70">{para}</p>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CAPABILITY: units / certifications / timeline / team */}
      <section className="border-y border-black/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-black/40">Capability</p>
              <h2 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                Our <span className="font-serif font-normal italic">capabilities</span>
              </h2>
            </div>
            <p className="max-w-md text-sm text-black/55">
              Ask us about fabrics, garment production, printing, and order quantities.
            </p>
          </div>
          <CapabilityTabs
            units={profile.units}
            certifications={profile.certifications}
            milestones={profile.milestones}
            team={profile.team}
          />
        </div>
      </section>

      {/* PORTFOLIO */}
      <section id="portfolio" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-black/40">Portfolio</p>
            <h2 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">
              Client <span className="font-serif font-normal italic">work</span>
            </h2>
            <p className="mt-3 max-w-2xl text-sm text-black/55">{profile.clientsIntro}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-4xl font-bold">{totalPieces.toLocaleString("en-IN")}+</p>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-black/45">pieces across {cases.length} projects</p>
          </div>
        </div>

        {cases.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-black/20 bg-white px-6 py-20 text-center">
            <p className="text-4xl">🧵</p>
            <p className="mt-3 font-display text-xl font-bold">Portfolio coming soon</p>
            <Link href="/bulk" className="mt-2 inline-block text-sm font-semibold underline">Ask about similar projects</Link>
          </div>
        ) : (
          <PortfolioGrid cases={cases} />
        )}
      </section>

      {/* SUSTAINABILITY */}
      {profile.sustainability && <section className="border-t border-black/10 bg-[#e5d5d5]/40">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-black/40">Responsibility</p>
            <h2 className="mt-3 font-display text-4xl font-bold leading-[0.98] tracking-tight">
              Made responsibly, <span className="font-serif font-normal italic">not just cheaply</span>
            </h2>
          </div>
          <div className="lg:col-span-8">
            <p className="text-[15px] leading-relaxed text-black/70">{profile.sustainability}</p>
          </div>
        </div>
      </section>}

      {/* CONTACT / COMPLIANCE */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-[28px] bg-[#1a1414] p-8 text-white sm:p-10">
            <h2 className="font-display text-3xl font-bold">Talk to our B2B desk</h2>
            <p className="mt-3 text-sm text-white/60">Send an enquiry about bulk orders, private label or job work.</p>
            <dl className="mt-7 space-y-4 text-sm">
              {[
                ["Email", profile.email, `mailto:${profile.email}`],
                ["Phone", profile.phone, `tel:${profile.phone.replace(/\s/g, "")}`],
                ["WhatsApp", profile.whatsapp, `https://wa.me/${profile.whatsapp.replace(/\D/g, "")}`],
                ["HQ", profile.hq, ""],
              ].filter(([, value]) => Boolean(value)).map(([label, value, href]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-3">
                  <dt className="text-xs font-bold uppercase tracking-widest text-white/40">{label}</dt>
                  <dd className="text-right font-semibold">
                    {href ? (
                      <a href={href} className="underline decoration-white/25 underline-offset-4 hover:text-[#fd3c39]">{value}</a>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <Link href="/bulk" className="mt-7 inline-block rounded-full bg-[#d1322f] px-7 py-3.5 text-sm font-bold text-white transition hover:bg-[#b91c1c]">
              Request a quote →
            </Link>
          </div>

          <div className="rounded-[28px] border border-black/10 bg-white p-8 sm:p-10">
            <h2 className="font-display text-3xl font-bold">Company &amp; compliance</h2>
            <p className="mt-3 text-sm text-black/55">Contact us for business or invoicing details.</p>
            <dl className="mt-7 space-y-3 text-sm">
              {[
                ["Legal entity", profile.legalName],
                ["Brand", profile.brandName],
                ["Founded", profile.founded],
                ["Registered office", profile.hq],
                ["GSTIN", profile.gstin],
                ["CIN", profile.cin],
                ["HSN — tees", "6109"],
                ["SAC — job work", "9988 (5% GST)"],
              ].filter(([, value]) => Boolean(value)).map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 border-b border-black/5 pb-2.5">
                  <dt className="text-xs font-bold uppercase tracking-widest text-black/40">{label}</dt>
                  <dd className="max-w-[60%] text-right font-mono text-[13px] font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/shop" className="rounded-full border border-black/15 px-6 py-3 text-sm font-bold transition hover:border-black">Shop the collection</Link>
              <Link href="/track" className="rounded-full border border-black/15 px-6 py-3 text-sm font-bold transition hover:border-black">Track an order</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
