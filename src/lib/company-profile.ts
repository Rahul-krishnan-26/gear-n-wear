import { db } from "@/db";
import { appMeta } from "@/db/schema";
import { ensureSeeded } from "./seed";
import { sql } from "drizzle-orm";

/**
 * Company profile for the public /about page. Stored as one JSON blob in `app_meta`
 * (key `company_profile`) so it is fully editable from Admin → Company without
 * schema changes, and falls back to the defaults below if anything is missing.
 */
export type CompanyUnit = { name: string; city: string; capacity: string; services: string };
export type CompanyCert = { name: string; detail: string };
export type CompanyMilestone = { year: string; title: string; detail: string };
export type CompanyPerson = { name: string; role: string; bio: string; image: string };
export type CompanyStat = { value: string; label: string };

export type CompanyProfile = {
  legalName: string;
  brandName: string;
  tagline: string;
  founded: string;
  hq: string;
  gstin: string;
  cin: string;
  email: string;
  phone: string;
  whatsapp: string;
  story: string;
  mission: string;
  vision: string;
  stats: CompanyStat[];
  units: CompanyUnit[];
  certifications: CompanyCert[];
  milestones: CompanyMilestone[];
  team: CompanyPerson[];
  sustainability: string;
  clientsIntro: string;
};

const DEMO_COMPANY_PROFILE: CompanyProfile = {
  legalName: "Gear & Wear Apparel Pvt. Ltd.",
  brandName: "GEAR & WEAR",
  tagline: "Heavyweight tees, made in India — from our own mills to your wardrobe.",
  founded: "2024",
  hq: "Lower Parel, Mumbai, Maharashtra",
  gstin: "27AABCG1234F1Z5",
  cin: "U18109MH2024PTC412345",
  email: "hello@gearandwear.in",
  phone: "+91 98200 00000",
  whatsapp: "+91 98200 00001",
  story:
    "Gear & Wear started in a 400 sq ft studio in Lower Parel with one belief: Indian streetwear deserved heavyweight tees that actually felt heavyweight. We were tired of ₹399 tees that went transparent after three washes, and tired of importing blanks at triple the price.\n\nSo we went to the source. We partnered with a family-run knit mill in Tiruppur — India's knitwear capital — to develop our signature 240gsm combed cotton, then built a print house in Mumbai to finish it. Today we make every tee we sell, and we make tees for other brands too.",
  mission:
    "To build India's most trusted heavyweight tee factory — premium quality at honest prices, with the craftsmanship kept in-house.",
  vision:
    "Make 'Made in India' streetwear a global standard, and prove that a small Indian manufacturer can out-execute fast fashion on quality, speed and ethics.",
  stats: [
    { value: "2.4L+", label: "pieces / month capacity" },
    { value: "240gsm", label: "signature heavyweight cotton" },
    { value: "120+", label: "brands & institutions served" },
    { value: "48 hrs", label: "dispatch from Mumbai" },
  ],
  units: [
    { name: "Tiruppur Knit & Dye Unit", city: "Tiruppur, Tamil Nadu", capacity: "1.6 lakh pcs / month", services: "Knitting, bio-wash, garment dyeing, cut & sew, stitching" },
    { name: "Mumbai Print & Finish House", city: "Lower Parel, Mumbai", capacity: "80k pcs / month", services: "Screen, puff, DTF & discharge print, embroidery, QC, packing, dispatch" },
    { name: "Mumbai HQ & Fulfilment", city: "Todi Mills, Lower Parel", capacity: "12,000 units storage", services: "D2C fulfilment, Delhivery / BlueDart integration, returns processing" },
    { name: "Bengaluru South India 3PL", city: "Bommasandra, Bengaluru", capacity: "8,000 units storage", services: "South India next-day delivery, bulk & wholesale dispatch" },
  ],
  certifications: [
    { name: "GST registered", detail: "GSTIN 27AABCG1234F1Z5 · e-invoice & e-way bill compliant" },
    { name: "OEKO-TEX® Standard 100", detail: "Dyes and finishes tested for harmful substances" },
    { name: "GOTS-ready organic line", detail: "Organic cotton programme with certified yarn sourcing" },
    { name: "Sedex / SMETA audit", detail: "Tiruppur unit audited for ethical labour practices" },
    { name: "MSME registered", detail: "Udyam registration — government-recognised manufacturer" },
    { name: "ISO 9001:2015 (in progress)", detail: "Quality management system certification underway" },
  ],
  milestones: [
    { year: "2024", title: "Founded in Lower Parel", detail: "Started with 3 SKUs of heavyweight tees, sold through Instagram DMs and a single-page site." },
    { year: "2024", title: "Tiruppur mill partnership", detail: "Developed our signature 240gsm combed cotton with a family-run knit & dye unit." },
    { year: "2025", title: "Mumbai print house opens", detail: "Brought screen, puff and DTF printing in-house — 48-hour sample turnaround." },
    { year: "2025", title: "B2B & job work desk launched", detail: "Started manufacturing for other brands, colleges and corporates from 25 pcs." },
    { year: "2026", title: "Bengaluru 3PL live", detail: "South India next-day delivery and wholesale dispatch from Bommasandra." },
    { year: "2026", title: "120+ brands served", detail: "Crossed 2.4 lakh pieces monthly capacity across D2C, wholesale and job work." },
  ],
  team: [
    { name: "Rohan Mehta", role: "Founder & CEO", bio: "Ex-apparel merchandiser. Obsessed with fabric weight and fit consistency.", image: "https://images.pexels.com/photos/2379004/pexels-photo-2379004.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=400&h=400" },
    { name: "Priya Nair", role: "Head of Production", bio: "Runs the Bengaluru 3PL and production planning across both units.", image: "https://images.pexels.com/photos/1239291/pexels-photo-1239291.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=400&h=400" },
    { name: "Senthil Kumar", role: "Unit Head — Tiruppur", bio: "25 years in knitwear. Owns yarn sourcing, dyeing and stitching quality.", image: "https://images.pexels.com/photos/2182970/pexels-photo-2182970.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=400&h=400" },
    { name: "Neha Deshmukh", role: "Creative Director", bio: "Leads drops, lookbooks and the print studio in Lower Parel.", image: "https://images.pexels.com/photos/1130626/pexels-photo-1130626.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=400&h=400" },
  ],
  sustainability:
    "Our Tiruppur unit runs a closed-loop effluent treatment plant, so dye water is recycled rather than discharged. We use OEKO-TEX certified dyes, FSC-certified compostable mailers instead of plastic polybags, and ship carbon-neutral through Delhivery's green network. Off-cuts from cutting are upcycled into tote bags and scrunchies — under 3% fabric wastage per batch.",
  clientsIntro:
    "From D2C streetwear labels to IIT fests, cafés and corporate merch — here's a sample of what we've manufactured.",
};

const KEY = "company_profile";
const defaultProfile = (): CompanyProfile => process.env.STORE_DEMO_DATA === "1" ? DEMO_COMPANY_PROFILE : {
  legalName: "", brandName: "GEAR N WEAR", tagline: "T-shirts, wholesale and garment job work.",
  founded: "", hq: "", gstin: "", cin: "", email: "", phone: "", whatsapp: "",
  story: "", mission: "", vision: "", stats: [], units: [], certifications: [], milestones: [], team: [],
  sustainability: "", clientsIntro: "",
};

function merge(base: CompanyProfile, raw: Partial<CompanyProfile>): CompanyProfile {
  return {
    ...base,
    ...raw,
    stats: Array.isArray(raw.stats) ? raw.stats : base.stats,
    units: Array.isArray(raw.units) ? raw.units : base.units,
    certifications: Array.isArray(raw.certifications) ? raw.certifications : base.certifications,
    milestones: Array.isArray(raw.milestones) ? raw.milestones : base.milestones,
    team: Array.isArray(raw.team) ? raw.team : base.team,
  };
}

export async function getCompanyProfile(): Promise<CompanyProfile> {
  try {
    await ensureSeeded();
    const rows = await db.select().from(appMeta).where(sql`${appMeta.key} = ${KEY}`);
    const value = rows[0]?.value;
    if (!value) return { ...defaultProfile() };
    return merge(defaultProfile(), JSON.parse(value) as Partial<CompanyProfile>);
  } catch {
    return { ...defaultProfile() };
  }
}

export async function saveCompanyProfile(patch: Partial<CompanyProfile>): Promise<CompanyProfile> {
  await ensureSeeded();
  const current = await getCompanyProfile();
  const next = merge(current, patch);
  await db.execute(
    sql`INSERT INTO "app_meta" ("key", "value", "updated_at") VALUES (${KEY}, ${JSON.stringify(next)}, now()) ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now()`
  );
  return next;
}
