import type { StoreSettings } from "@/lib/store-settings";

export type OrderItem = {
  slug: string;
  name: string;
  size: string;
  color: string;
  qty: number;
  priceCents: number;
  image: string;
};

export type AdminProduct = {
  id: number;
  slug: string;
  name: string;
  tagline: string | null;
  description: string;
  priceCents: number;
  compareAtCents: number | null;
  category: string;
  collection: string;
  colors: string[];
  sizes: string[];
  images: string[];
  rating: string;
  reviewCount: number;
  badge: string | null;
  featured: boolean;
  stock: number;
  views: number;
  createdAt: string;
};

export type AdminOrder = {
  id: number;
  orderNumber: string;
  email: string;
  fullName: string;
  addressLine: string;
  city: string;
  zip: string;
  country: string;
  shippingMethod: string;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  discountCents: number;
  promoCode: string | null;
  totalCents: number;
  status: string;
  items: OrderItem[];
  createdAt: string;
};

export type AdminReview = {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  author: string;
  rating: number;
  title: string;
  body: string;
  verified: boolean;
  helpful: number;
  createdAt: string;
};

export type AdminPromo = {
  id: number;
  code: string;
  type: string;
  value: number;
  minSubtotalCents: number;
  active: boolean;
  uses: number;
  maxUses: number | null;
  createdAt: string;
};

export type AdminSubscriber = { id: number; email: string; source: string; createdAt: string };
export type AdminWish = { id: number; visitorId: string; productSlug: string; createdAt: string };
export type AdminMedia = { id: number; filename: string; mimeType: string; sizeBytes: number; url: string; createdAt: string };
export type AdminStoreSettings = StoreSettings;

export const CRM_SEGMENTS = ["VIP", "Repeat", "New", "Influencer", "At Risk", "Lead", "Regular"] as const;

export type AdminCrmTask = {
  id: number;
  customerEmail: string;
  title: string;
  dueDate: string;
  priority: string;
  done: boolean;
  createdAt: string;
};

export type AdminCustomer = {
  crmId?: number;
  email: string;
  name: string;
  phone: string;
  instagram: string;
  segment: string;
  tags: string[];
  notes: string;
  orders: number;
  totalCents: number;
  aovCents: number;
  lastOrderAt: string;
  city: string;
  country: string;
  subscribed: boolean;
  openTasks: number;
};

export const ERP_PO_STATUSES = ["draft", "ordered", "in_transit", "received", "cancelled"] as const;
export const ERP_SUPPLIER_STATUSES = ["active", "on_hold", "archived"] as const;
export const ERP_MOVEMENT_TYPES = ["restock_po", "manual_adjustment", "warehouse_transfer", "damaged", "cycle_count"] as const;
export const ERP_EXPENSE_CATEGORIES = ["COGS", "Shipping", "Marketing", "Operations", "Payroll", "Software"] as const;

export type AdminErpSupplier = {
  id: number;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  location: string;
  specialty: string;
  leadTimeDays: number;
  paymentTerms: string;
  rating: number;
  status: string;
  notes: string;
  createdAt: string;
};

export type AdminErpWarehouse = {
  id: number;
  code: string;
  name: string;
  city: string;
  address: string;
  manager: string;
  capacityUnits: number;
  active: boolean;
  createdAt: string;
};

export type ErpPoItem = {
  productId: number;
  slug: string;
  name: string;
  qty: number;
  unitCostCents: number;
};

export type AdminErpPurchaseOrder = {
  id: number;
  poNumber: string;
  supplierId: number | null;
  supplierName: string;
  warehouseCode: string;
  status: string;
  expectedDate: string;
  totalCents: number;
  notes: string;
  items: ErpPoItem[];
  receivedAt: string | null;
  createdAt: string;
};

export type AdminErpStockMovement = {
  id: number;
  productId: number | null;
  productSlug: string;
  productName: string;
  type: string;
  delta: number;
  balanceAfter: number;
  reference: string;
  warehouseCode: string;
  note: string;
  createdAt: string;
};

export type AdminErpExpense = {
  id: number;
  title: string;
  category: string;
  vendor: string;
  amountCents: number;
  reference: string;
  expenseDate: string;
  status: string;
  notes: string;
  createdAt: string;
};

export type AdminB2bEnquiry = {
  id: number; enquiryNumber: string; type: string; company: string; contactName: string; email: string; phone: string; gstin: string;
  country: string; city: string; state: string; productType: string; fabric: string; quantity: number; sizesBreakup: string; printing: string;
  customerSupplies: string; targetPriceCents: number | null; deadline: string; notes: string; status: string;
  quotedUnitCents: number | null; quotedTotalCents: number | null; createdAt: string; updatedAt: string;
};
export type AdminBulkOrder = {
  id: number; bulkNumber: string; enquiryId: number | null; company: string; contactName: string; email: string; phone: string; gstin: string;
  billingAddress: string; shippingAddress: string; state: string;
  items: Array<{ productId: number; slug: string; name: string; qty: number; unitCents: number; sizes?: string }>;
  subtotalCents: number; discountPct: number; discountCents: number; gstCents: number; freightCents: number; totalCents: number;
  advancePct: number; advancePaidCents: number; balancePaidCents: number; paymentTerms: string; status: string; expectedDate: string;
  invoiceNumber: string; notes: string; createdAt: string; updatedAt: string;
};
export type AdminJobWork = {
  id: number; jobNumber: string; enquiryId: number | null; clientCompany: string; contactName: string; email: string; phone: string; gstin: string;
  service: string; garment: string; quantity: number; ratePerPieceCents: number; materialSource: string; materialReceived: boolean; materialNotes: string;
  gstCents: number; totalCents: number; advancePaidCents: number; stage: string; assignedTo: string; startDate: string; dueDate: string;
  producedQty: number; rejectedQty: number; notes: string; createdAt: string; updatedAt: string;
};
export type AdminProductionLog = { id: number; refType: string; refId: number; refNumber: string; fromStage: string | null; toStage: string; qty: number; note: string; actor: string; createdAt: string };

export type AdminCaseStudy = {
  id: number; slug: string; client: string; industry: string; service: string; quantity: number; year: string;
  headline: string; summary: string; metricLabel: string; metricValue: string; quote: string; quoteAuthor: string;
  image: string; tags: string[]; featured: boolean; published: boolean; createdAt: string;
};
export type CompanyUnit = { name: string; city: string; capacity: string; services: string };
export type CompanyCert = { name: string; detail: string };
export type CompanyMilestone = { year: string; title: string; detail: string };
export type CompanyPerson = { name: string; role: string; bio: string; image: string };
export type CompanyStat = { value: string; label: string };
export type AdminCompanyProfile = {
  legalName: string; brandName: string; tagline: string; founded: string; hq: string; gstin: string; cin: string;
  email: string; phone: string; whatsapp: string; story: string; mission: string; vision: string;
  stats: CompanyStat[]; units: CompanyUnit[]; certifications: CompanyCert[]; milestones: CompanyMilestone[];
  team: CompanyPerson[]; sustainability: string; clientsIntro: string;
};

export type AdminErpSummary = {
  totalUnitsInStock: number;
  inventoryRetailCents: number;
  inventoryCostCents: number;
  potentialMarginCents: number;
  openPoCount: number;
  openPoSpendCents: number;
  incomingUnits: number;
  totalExpensesCents: number;
  cogsExpensesCents: number;
  opexExpensesCents: number;
  netProfitCents: number;
  netMarginPct: string;
};

export type AdminActivity = {
  type: "order" | "review" | "subscriber";
  id: number;
  label: string;
  detail: string;
  at: string;
};

export type AdminStats = {
  revenueCents: number;
  orderCount: number;
  productCount: number;
  reviewCount: number;
  subscriberCount: number;
  totalViews: number;
  avgRating: string;
  lowStockCount: number;
  outOfStockCount: number;
  aovCents: number;
  wishlistCount: number;
  promoCount: number;
  activePromoCount: number;
  customerCount: number;
  unitsSold: number;
  mediaCount: number;
};

export type AdminData = {
  stats: AdminStats;
  products: AdminProduct[];
  orders: AdminOrder[];
  reviews: AdminReview[];
  subscribers: AdminSubscriber[];
  promos: AdminPromo[];
  wishlist: AdminWish[];
  wishStats: { slug: string; count: number }[];
  customers: AdminCustomer[];
  crmTasks: AdminCrmTask[];
  erpSuppliers: AdminErpSupplier[];
  erpWarehouses: AdminErpWarehouse[];
  erpPurchaseOrders: AdminErpPurchaseOrder[];
  erpStockMovements: AdminErpStockMovement[];
  erpExpenses: AdminErpExpense[];
  erpSummary: AdminErpSummary;
  b2bEnquiries: AdminB2bEnquiry[];
  bulkOrders: AdminBulkOrder[];
  jobWorkOrders: AdminJobWork[];
  productionLogs: AdminProductionLog[];
  caseStudies: AdminCaseStudy[];
  companyProfile: AdminCompanyProfile;
  media: AdminMedia[];
  settings: AdminStoreSettings;
  byStatus: Record<string, number>;
  last7: { date: string; label: string; revenue: number; count: number }[];
  activity: AdminActivity[];
  categories: string[];
  collections: string[];
  generatedAt: string;
};

export const ORDER_STATUSES = ["confirmed", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"] as const;
export const PROMO_TYPES = ["percent", "fixed", "freeship"] as const;
export const DEFAULT_CATEGORIES = ["Oversized", "Graphic", "Baby Tees", "Long Sleeve", "Cropped", "Vintage"];
export const DEFAULT_COLLECTIONS = ["New Drops", "Bestsellers", "Y2K Revival", "Essentials"];
export const ALL_COLORS = ["Washed Black", "Ecru", "White", "Washed Grey", "Sage", "Baby Pink", "Baby Blue", "Black"];
export const ALL_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];
export const DEFAULT_PRODUCT_IMAGE =
  "https://images.pexels.com/photos/3399996/pexels-photo-3399996.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=900&h=1200";

export const STATUS_STYLES: Record<string, string> = {
  awaiting_payment: "bg-yellow-100 text-yellow-900",
  confirmed: "bg-sky-100 text-sky-800",
  packed: "bg-amber-100 text-amber-800",
  shipped: "bg-violet-100 text-violet-800",
  out_for_delivery: "bg-orange-100 text-orange-800",
  delivered: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-700",
};

export function statusLabel(s: string) {
  return s.replace(/_/g, " ");
}
