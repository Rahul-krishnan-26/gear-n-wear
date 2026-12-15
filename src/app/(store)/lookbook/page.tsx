import Link from "next/link";
import { db } from "@/db";
import { products } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import LookbookClient from "./LookbookClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "SS26 Street Style Lookbook — GEAR & WEAR",
  description: "Shop our street-style lookbook. See how our 240gsm heavyweight tees fit in the wild.",
};

export default async function LookbookPage() {
  await ensureSeeded();
  const all = await db.select().from(products);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="flex flex-col justify-between gap-6 mb-10 sm:flex-row sm:items-end">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#f3e8e8] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-black">
            SS26 Editorial
          </span>
          <h1 className="mt-4 font-display text-4xl font-bold leading-[0.94] tracking-tight sm:text-6xl">
            Worn in the <span className="font-serif font-normal italic">wild</span>
          </h1>
          <p className="mt-4 text-black/60">
            Real fits across Mumbai, Delhi, Bengaluru, Goa, and Kolkata. Tap any hotspot or pick your size below to add the exact tee to your bag.
          </p>
        </div>
        <Link
          href="/bundles"
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#1a1414] px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-black/85"
        >
          ★ Build a 3-Pack
        </Link>
      </div>

      <LookbookClient products={all} />
    </div>
  );
}
