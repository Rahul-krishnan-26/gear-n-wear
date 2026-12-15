import { db } from "@/db";
import {
  products,
  orders,
  reviews,
  subscribers,
  promoCodes,
  wishlistItems,
  uploadedImages,
  crmCustomers,
  crmTasks,
  erpSuppliers,
  erpWarehouses,
  erpPurchaseOrders,
  erpStockMovements,
  erpExpenses,
  bulkEnquiries,
  bulkOrders,
  jobWorkOrders,
  productionLogs,
  caseStudies,
} from "@/db/schema";
import { desc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { getStoreSettings } from "@/lib/store-settings";
import { getCompanyProfile } from "@/lib/company-profile";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_COLLECTIONS,
  type AdminCustomer,
  type AdminData,
  type OrderItem,
} from "@/components/admin/types";

/**
 * Loads everything the super admin needs in one go and returns plain JSON
 * (dates become ISO strings) so it can be passed straight to client components.
 */
export async function getAdminData(): Promise<AdminData> {
  await ensureSeeded();

  const [
    allProducts,
    allOrders,
    allReviews,
    allSubs,
    allPromos,
    allWishlist,
    allMedia,
    allCrm,
    allTasks,
    allSuppliers,
    allWarehouses,
    allPos,
    allMovements,
    allExpenses,
    allEnq,
    allBulk,
    allJobs,
    allProdLogs,
    allCases,
    settings,
    companyProfile,
  ] = await Promise.all([
    db.select().from(products).orderBy(desc(products.id)),
    db.select().from(orders).orderBy(desc(orders.createdAt)),
    db.select().from(reviews).orderBy(desc(reviews.createdAt)),
    db.select().from(subscribers).orderBy(desc(subscribers.createdAt)),
    db.select().from(promoCodes).orderBy(desc(promoCodes.id)),
    db.select().from(wishlistItems).orderBy(desc(wishlistItems.createdAt)),
    db
      .select({
        id: uploadedImages.id,
        filename: uploadedImages.filename,
        mimeType: uploadedImages.mimeType,
        sizeBytes: uploadedImages.sizeBytes,
        createdAt: uploadedImages.createdAt,
      })
      .from(uploadedImages)
      .orderBy(desc(uploadedImages.id)),
    db.select().from(crmCustomers).orderBy(desc(crmCustomers.updatedAt)),
    db.select().from(crmTasks).orderBy(desc(crmTasks.id)),
    db.select().from(erpSuppliers).orderBy(desc(erpSuppliers.id)),
    db.select().from(erpWarehouses).orderBy(desc(erpWarehouses.id)),
    db.select().from(erpPurchaseOrders).orderBy(desc(erpPurchaseOrders.id)),
    db.select().from(erpStockMovements).orderBy(desc(erpStockMovements.id)),
    db.select().from(erpExpenses).orderBy(desc(erpExpenses.id)),
    db.select().from(bulkEnquiries).orderBy(desc(bulkEnquiries.id)),
    db.select().from(bulkOrders).orderBy(desc(bulkOrders.id)),
    db.select().from(jobWorkOrders).orderBy(desc(jobWorkOrders.id)),
    db.select().from(productionLogs).orderBy(desc(productionLogs.id)).limit(200),
    db.select().from(caseStudies).orderBy(desc(caseStudies.featured), desc(caseStudies.id)),
    getStoreSettings(),
    getCompanyProfile(),
  ]);

  const itemsOf = (o: { items: unknown }) => (Array.isArray(o.items) ? (o.items as OrderItem[]) : []);
  const paidOrders = allOrders.filter((o) => !["cancelled", "awaiting_payment"].includes(o.status));
  const revenue = paidOrders.reduce((s, o) => s + o.totalCents, 0);
  const unitsSold = paidOrders.reduce((s, o) => s + itemsOf(o).reduce((a, i) => a + (Number(i.qty) || 0), 0), 0);
  const avgRating = allReviews.length ? allReviews.reduce((s, r) => s + r.rating, 0) / allReviews.length : 0;

  const byStatus: Record<string, number> = {};
  for (const o of allOrders) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;

  const now = new Date();
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (6 - i)));
    const key = d.toISOString().slice(0, 10);
    const day = paidOrders.filter((o) => o.createdAt.toISOString().slice(0, 10) === key);
    return {
      date: key,
      label: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
      revenue: day.reduce((s, o) => s + o.totalCents, 0),
      count: day.length,
    };
  });

  const wishCounts = new Map<string, number>();
  for (const w of allWishlist) wishCounts.set(w.productSlug, (wishCounts.get(w.productSlug) ?? 0) + 1);
  const wishStats = [...wishCounts.entries()].map(([slug, count]) => ({ slug, count })).sort((a, b) => b.count - a.count);

  const productById = new Map(allProducts.map((p) => [p.id, p]));
  const enrichedReviews = allReviews.map((r) => ({
    ...r,
    productName: productById.get(r.productId)?.name ?? "Deleted product",
    productSlug: productById.get(r.productId)?.slug ?? "",
  }));

  // Unified CRM customers: merge order history + manual CRM profiles + newsletter leads
  const subEmails = new Set(allSubs.map((s) => s.email.toLowerCase()));
  const crmByEmail = new Map(allCrm.map((c) => [c.email.toLowerCase(), c]));
  const openTasksByEmail = new Map<string, number>();
  for (const t of allTasks) {
    if (!t.done) {
      const k = t.customerEmail.toLowerCase();
      openTasksByEmail.set(k, (openTasksByEmail.get(k) ?? 0) + 1);
    }
  }

  const customers = new Map<string, AdminCustomer>();
  for (const o of allOrders) {
    const key = o.email.toLowerCase();
    const existing = customers.get(key);
    const paid = o.status === "cancelled" ? 0 : o.totalCents;
    if (existing) {
      existing.orders += 1;
      existing.totalCents += paid;
      existing.aovCents = existing.orders > 0 ? Math.round(existing.totalCents / existing.orders) : 0;
    } else {
      const crm = crmByEmail.get(key);
      customers.set(key, {
        crmId: crm?.id,
        email: o.email,
        name: crm?.fullName || o.fullName,
        phone: crm?.phone ?? "",
        instagram: crm?.instagram ?? "",
        segment: crm?.segment || (paid >= 10000 ? "VIP" : "New"),
        tags: Array.isArray(crm?.tags) ? crm.tags : [],
        notes: crm?.notes ?? "",
        orders: 1,
        totalCents: paid,
        aovCents: paid,
        lastOrderAt: o.createdAt.toISOString(),
        city: o.city || "",
        country: o.country || "",
        subscribed: subEmails.has(key),
        openTasks: openTasksByEmail.get(key) ?? 0,
      });
    }
  }

  // Upgrade auto-computed segments when no explicit CRM override exists
  for (const [key, cust] of customers) {
    const crm = crmByEmail.get(key);
    if (!crm?.segment) {
      if (cust.totalCents >= 12000 || cust.orders >= 3) cust.segment = "VIP";
      else if (cust.orders >= 2) cust.segment = "Repeat";
    }
  }

  // Include CRM profiles that don't have orders yet (leads / influencers / manually added contacts)
  for (const crm of allCrm) {
    const key = crm.email.toLowerCase();
    if (!customers.has(key)) {
      customers.set(key, {
        crmId: crm.id,
        email: crm.email,
        name: crm.fullName || crm.email.split("@")[0],
        phone: crm.phone,
        instagram: crm.instagram,
        segment: crm.segment || "Lead",
        tags: Array.isArray(crm.tags) ? crm.tags : [],
        notes: crm.notes,
        orders: 0,
        totalCents: 0,
        aovCents: 0,
        lastOrderAt: crm.updatedAt.toISOString(),
        city: "",
        country: "",
        subscribed: subEmails.has(key),
        openTasks: openTasksByEmail.get(key) ?? 0,
      });
    }
  }

  const activity = [
    ...allOrders.slice(0, 12).map((o) => ({
      type: "order" as const,
      id: o.id,
      label: `${o.orderNumber} — ${o.fullName}`,
      detail: `$${(o.totalCents / 100).toFixed(2)} · ${o.status.replace(/_/g, " ")}`,
      at: o.createdAt.toISOString(),
    })),
    ...allReviews.slice(0, 12).map((r) => ({
      type: "review" as const,
      id: r.id,
      label: `${r.author} reviewed ${productById.get(r.productId)?.name ?? "a product"}`,
      detail: `${r.rating}★ — ${r.title}`,
      at: r.createdAt.toISOString(),
    })),
    ...allSubs.slice(0, 12).map((s) => ({
      type: "subscriber" as const,
      id: s.id,
      label: s.email,
      detail: `joined via ${s.source}`,
      at: s.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 15);

  const categories = [...new Set([...DEFAULT_CATEGORIES, ...allProducts.map((p) => p.category)])];
  const collections = [...new Set([...DEFAULT_COLLECTIONS, ...allProducts.map((p) => p.collection)])];

  // ERP summary calculations (38% benchmark COGS ratio when no explicit PO cost is set)
  const totalUnitsInStock = allProducts.reduce((s, p) => s + Math.max(0, p.stock), 0);
  const inventoryRetailCents = allProducts.reduce((s, p) => s + Math.max(0, p.stock) * p.priceCents, 0);
  const inventoryCostCents = Math.round(inventoryRetailCents * 0.38);
  const openPos = allPos.filter((po) => po.status === "draft" || po.status === "ordered" || po.status === "in_transit");
  const openPoSpendCents = openPos.reduce((s, po) => s + po.totalCents, 0);
  const incomingUnits = openPos.reduce(
    (s, po) => s + (Array.isArray(po.items) ? po.items : []).reduce((a, it) => a + (Number(it.qty) || 0), 0),
    0
  );
  // Billed value comes from fulfilled orders, not duplicate or synthetic expense entries.
  const b2bRevenueCents = allBulk.filter((o) => ["dispatched", "delivered"].includes(o.status)).reduce((s, o) => s + o.totalCents, 0)
    + allJobs.filter((o) => o.stage === "completed").reduce((s, o) => s + o.totalCents, 0);
  const totalExpensesCents = allExpenses.filter((e) => e.amountCents > 0).reduce((s, e) => s + e.amountCents, 0);
  const cogsExpensesCents = allExpenses.filter((e) => e.category === "COGS" && e.amountCents > 0).reduce((s, e) => s + e.amountCents, 0);
  const opexExpensesCents = totalExpensesCents - cogsExpensesCents;
  const grossRevenueCents = revenue + b2bRevenueCents;
  const netProfitCents = grossRevenueCents - totalExpensesCents;
  const netMarginPct = grossRevenueCents > 0 ? ((netProfitCents / grossRevenueCents) * 100).toFixed(1) : "0.0";

  const raw = {
    stats: {
      revenueCents: revenue,
      orderCount: allOrders.length,
      productCount: allProducts.length,
      reviewCount: allReviews.length,
      subscriberCount: allSubs.length,
      totalViews: allProducts.reduce((s, p) => s + p.views, 0),
      avgRating: avgRating.toFixed(2),
      lowStockCount: allProducts.filter((p) => p.stock > 0 && p.stock < 20).length,
      outOfStockCount: allProducts.filter((p) => p.stock <= 0).length,
      aovCents: paidOrders.length ? Math.round(revenue / paidOrders.length) : 0,
      wishlistCount: allWishlist.length,
      promoCount: allPromos.length,
      activePromoCount: allPromos.filter((p) => p.active).length,
      customerCount: customers.size,
      unitsSold,
      mediaCount: allMedia.length,
    },
    products: allProducts,
    orders: allOrders,
    reviews: enrichedReviews,
    subscribers: allSubs,
    promos: allPromos,
    wishlist: allWishlist,
    wishStats,
    customers: [...customers.values()],
    crmTasks: allTasks,
    erpSuppliers: allSuppliers,
    erpWarehouses: allWarehouses,
    erpPurchaseOrders: allPos,
    erpStockMovements: allMovements,
    erpExpenses: allExpenses,
    b2bEnquiries: allEnq,
    bulkOrders: allBulk,
    jobWorkOrders: allJobs,
    productionLogs: allProdLogs,
    caseStudies: allCases,
    companyProfile,
    erpSummary: {
      totalUnitsInStock,
      inventoryRetailCents,
      inventoryCostCents,
      potentialMarginCents: inventoryRetailCents - inventoryCostCents,
      openPoCount: openPos.length,
      openPoSpendCents,
      incomingUnits,
      totalExpensesCents,
      cogsExpensesCents,
      opexExpensesCents,
      netProfitCents,
      netMarginPct,
    },
    media: allMedia.map((m) => ({ ...m, url: `/api/images/${m.id}` })),
    settings,
    byStatus,
    last7,
    activity,
    categories,
    collections,
    generatedAt: now.toISOString(),
  };

  return JSON.parse(JSON.stringify(raw)) as AdminData;
}
