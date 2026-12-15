import { db } from "@/db";
import { products, promoCodes } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { gte, eq } from "drizzle-orm";
import BundleBuilderClient from "./BundleBuilderClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Mix & Match 3-Tee Pack — GEAR & WEAR",
  description: "Build a pack of three tees in your preferred sizes and colours.",
};

export default async function BundlesPage() {
  await ensureSeeded();
  const [inStock, [promo]] = await Promise.all([
    db.select().from(products).where(gte(products.stock, 1)),
    db.select().from(promoCodes).where(eq(promoCodes.code, "BUNDLE15")).limit(1),
  ]);
  const offer = promo?.active && promo.type === "percent" && promo.value > 0 && promo.value <= 100 &&
    (!promo.maxUses || promo.uses < promo.maxUses)
    ? { code: promo.code, percent: promo.value, minimumCents: promo.minSubtotalCents } : null;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="max-w-2xl mb-10">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#d1322f] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white">
          {offer ? `★ ${offer.percent}% off eligible orders` : "Mix your favourites"}
        </span>
        <h1 className="mt-4 font-display text-4xl font-bold leading-[0.94] tracking-tight sm:text-6xl">
          Mix &amp; match your <span className="font-serif font-normal italic">3-tee pack</span>
        </h1>
        <p className="mt-4 text-black/60">
          Pick three tees in your preferred fits, colours and sizes. {offer && "The current offer is applied to eligible bags."}
        </p>
      </div>

      <BundleBuilderClient products={inStock} offer={offer} />
    </div>
  );
}
