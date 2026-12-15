import { db } from "@/db";
import { appMeta } from "@/db/schema";
import { ensureSeeded } from "./seed";
import { inArray, sql } from "drizzle-orm";

import { DEFAULT_NAVIGATION, parseNavigation, type NavigationLink } from "./navigation";

export type StoreSettings = {
  navigation: NavigationLink[];
  announcementText: string;
  heroBadge: string;
  heroTitle: string;
  heroAccent: string;
  heroIntro: string;
  freeShippingCents: number;
  flashBannerText: string;
  flashBannerActive: boolean;
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  navigation: DEFAULT_NAVIGATION,
  announcementText: "Explore GEAR N WEAR · Retail, wholesale and job work",
  heroBadge: "GEAR N WEAR collection",
  heroTitle: "TEES THAT",
  heroAccent: "hit different.",
  heroIntro: "Heavyweight cotton. Boxy fits. Graphics that get it. Designed for the chronically online, made to be lived in.",
  freeShippingCents: 199900,
  flashBannerText: "Build a three-tee pack",
  flashBannerActive: false,
};

const KEYS = [
  "store_navigation",
  "store_announcement",
  "store_hero_badge",
  "store_hero_title",
  "store_hero_accent",
  "store_hero_intro",
  "store_free_shipping_cents",
  "store_flash_text",
  "store_flash_active",
] as const;

export async function getStoreSettings(): Promise<StoreSettings> {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(appMeta)
      .where(inArray(appMeta.key, [...KEYS]));
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const shipCents = parseInt(map.get("store_free_shipping_cents") ?? "", 10);
    const navigation = map.get("store_navigation");
    return {
      navigation: navigation ? parseNavigation(JSON.parse(navigation)) ?? DEFAULT_NAVIGATION : DEFAULT_NAVIGATION,
      announcementText: map.get("store_announcement") || DEFAULT_STORE_SETTINGS.announcementText,
      heroBadge: map.get("store_hero_badge") || DEFAULT_STORE_SETTINGS.heroBadge,
      heroTitle: map.get("store_hero_title") ?? DEFAULT_STORE_SETTINGS.heroTitle,
      heroAccent: map.get("store_hero_accent") ?? DEFAULT_STORE_SETTINGS.heroAccent,
      heroIntro: map.get("store_hero_intro") ?? DEFAULT_STORE_SETTINGS.heroIntro,
      freeShippingCents: Number.isFinite(shipCents) && shipCents >= 0 ? shipCents : DEFAULT_STORE_SETTINGS.freeShippingCents,
      flashBannerText: map.get("store_flash_text") ?? DEFAULT_STORE_SETTINGS.flashBannerText,
      flashBannerActive: map.get("store_flash_active") === "1",
    };
  } catch {
    return { ...DEFAULT_STORE_SETTINGS };
  }
}

export async function saveStoreSettings(partial: Partial<StoreSettings>): Promise<StoreSettings> {
  await ensureSeeded();
  const pairs: Array<[string, string]> = [];
  if (partial.navigation !== undefined) {
    pairs.push(["store_navigation", JSON.stringify(partial.navigation)]);
  }
  if (partial.announcementText !== undefined) {
    pairs.push(["store_announcement", partial.announcementText.trim() || DEFAULT_STORE_SETTINGS.announcementText]);
  }
  if (partial.heroBadge !== undefined) {
    pairs.push(["store_hero_badge", partial.heroBadge.trim() || DEFAULT_STORE_SETTINGS.heroBadge]);
  }
  if (partial.heroTitle !== undefined) pairs.push(["store_hero_title", partial.heroTitle.trim()]);
  if (partial.heroAccent !== undefined) pairs.push(["store_hero_accent", partial.heroAccent.trim()]);
  if (partial.heroIntro !== undefined) pairs.push(["store_hero_intro", partial.heroIntro.trim()]);
  if (partial.freeShippingCents !== undefined) {
    const c = Math.max(0, Math.round(Number(partial.freeShippingCents) || 0));
    pairs.push(["store_free_shipping_cents", String(c)]);
  }
  if (partial.flashBannerText !== undefined) {
    pairs.push(["store_flash_text", partial.flashBannerText.trim()]);
  }
  if (partial.flashBannerActive !== undefined) {
    pairs.push(["store_flash_active", partial.flashBannerActive ? "1" : "0"]);
  }

  if (pairs.length) {
    const values = pairs.map(([key, value]) => sql`(${key}, ${value}, now())`);
    await db.execute(sql`INSERT INTO "app_meta" ("key", "value", "updated_at") VALUES ${sql.join(values, sql`, `)} ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = now()`);
  }
  return getStoreSettings();
}
