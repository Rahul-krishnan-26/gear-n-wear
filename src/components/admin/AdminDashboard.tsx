"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CRM_SEGMENTS,
  ORDER_STATUSES,
  statusLabel,
  type AdminCrmTask,
  type AdminCustomer,
  type AdminData,
  type AdminOrder,
  type AdminProduct,
  type AdminPromo,
  type AdminReview,
  type AdminSubscriber,
} from "./types";
import { ConfirmDialog, EmptyState, Modal, StatCard, Stars, StatusBadge, Toasts, fmtDate, fmtTime, inputCls, money, selectCls, type Toast } from "./ui";
import {
  OrderDetails,
  OrderForm,
  ProductForm,
  PromoForm,
  ReviewForm,
  SubscriberForm,
  orderToForm,
  productToForm,
  promoToForm,
  reviewToForm,
  subscriberToForm,
} from "./forms";
import { MediaLibraryTab, StoreSettingsTab } from "./AdminExtraTabs";
import { CrmCustomerModal, CrmTasksQueue, Customer360Modal, SegmentBadge } from "./AdminCrm";
import AdminErp from "./AdminErp";
import AdminOps from "./AdminOps";
import AdminB2B from "./AdminB2B";
import AdminCompany from "./AdminCompany";

type Tab = "overview" | "products" | "orders" | "customers" | "erp" | "b2b" | "company" | "ops" | "reviews" | "promos" | "subscribers" | "wishlist" | "media" | "settings";
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "◎" },
  { id: "products", label: "Products", icon: "👕" },
  { id: "orders", label: "Orders", icon: "🧾" },
  { id: "customers", label: "Customers", icon: "👥" },
  { id: "erp", label: "ERP", icon: "🏭" },
  { id: "b2b", label: "Bulk & Job Work", icon: "🧵" },
  { id: "company", label: "Company", icon: "🏢" },
  { id: "ops", label: "Operations", icon: "⚙️" },
  { id: "reviews", label: "Reviews", icon: "★" },
  { id: "promos", label: "Promo codes", icon: "🏷" },
  { id: "subscribers", label: "Subscribers", icon: "✉" },
  { id: "wishlist", label: "Wishlist", icon: "♥" },
  { id: "media", label: "Media", icon: "🖼" },
  { id: "settings", label: "Storefront", icon: "⚙" },
];
const isTab = (v: unknown): v is Tab => typeof v === "string" && TABS.some((t) => t.id === v);

type ModalState =
  | { kind: "product"; mode: "create" | "edit" | "duplicate"; product?: AdminProduct; presetImages?: string[] }
  | { kind: "order"; mode: "create" | "edit"; order?: AdminOrder; prefillCustomer?: { email: string; name: string } }
  | { kind: "orderView"; order: AdminOrder }
  | { kind: "review"; mode: "create" | "edit"; review?: AdminReview }
  | { kind: "promo"; mode: "create" | "edit"; promo?: AdminPromo }
  | { kind: "subscriber"; mode: "create" | "edit"; subscriber?: AdminSubscriber }
  | { kind: "crmCustomer"; customer?: AdminCustomer | null }
  | { kind: "customer360"; email: string };

type ConfirmState = { title: string; message: string; confirmLabel?: string; payload: Record<string, unknown>; success: string };
type Method = "POST" | "PATCH" | "DELETE";
type MutateOptions = { quiet?: boolean; noRefresh?: boolean; noBusy?: boolean };
type Opt = { value: string; label: string };

const btnGhost = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-bold transition hover:border-black disabled:opacity-50";
const btnDark = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#1a1414] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50";
const btnSm = "whitespace-nowrap rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-bold transition hover:border-black hover:bg-black hover:text-white";
const btnSmDark = "whitespace-nowrap rounded-lg bg-[#1a1414] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-black/80";
const btnSmDanger = "whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-600 hover:text-white";
const iconBtn = "grid h-7 w-7 place-items-center rounded-lg border border-black/15 bg-white text-sm font-bold transition hover:bg-black hover:text-white disabled:opacity-30";
const th = "p-3 font-bold";
const td = "p-3 align-middle";
const card = "rounded-2xl border border-black/10 bg-white";

function downloadCSV(filename: string, rows: (string | number)[][]) {
  try {
    const body = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch {
    return false;
  }
}

export default function AdminDashboard({ initialData, initialTab, showLogout = false }: { initialData: AdminData; initialTab?: string; showLogout?: boolean }) {
  const [data, setData] = useState<AdminData>(initialData);
  const [tab, setTabState] = useState<Tab>(isTab(initialTab) ? initialTab : "overview");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [bulkStatus, setBulkStatus] = useState("shipped");
  const toastId = useRef(0);

  // ---------- core helpers ----------
  const pushToast = useCallback((kind: Toast["kind"], message: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, kind, message }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 3500);
  }, []);

  const goTab = useCallback((t: Tab, opts?: { query?: string; filter?: string }) => {
    setTabState(t);
    setQuery(opts?.query ?? "");
    setFilter(opts?.filter ?? "all");
    setSort("newest");
    setSelected([]);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", t);
      window.history.replaceState(null, "", url.toString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      /* ignore */
    }
  }, []);

  const refresh = useCallback(
    async (silent = false) => {
      setRefreshing(true);
      try {
        const res = await fetch(`/api/admin?ts=${Date.now()}`, { cache: "no-store" });
        const json = (await res.json()) as AdminData & { error?: string };
        if (!res.ok || json.error) throw new Error(json.error || `HTTP ${res.status}`);
        setData(json);
        if (!silent) pushToast("info", "Data refreshed");
      } catch (e) {
        pushToast("error", `Couldn't refresh data: ${e instanceof Error ? e.message : "unknown error"}`);
      } finally {
        setRefreshing(false);
      }
    },
    [pushToast]
  );

  const mutate = useCallback(
    async (method: Method, payload: Record<string, unknown>, success: string, opts: MutateOptions = {}): Promise<boolean> => {
      if (!opts.noBusy) setBusy(true);
      try {
        const res = await fetch("/api/admin", {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          cache: "no-store",
        });
        let json: { error?: string } = {};
        try {
          json = (await res.json()) as { error?: string };
        } catch {
          /* empty body */
        }
        if (!res.ok || json.error) {
          pushToast("error", json.error || `Request failed (HTTP ${res.status})`);
          return false;
        }
        if (!opts.quiet && success) pushToast("success", success);
        if (!opts.noRefresh) await refresh(true);
        return true;
      } catch {
        pushToast("error", "Network error — couldn't reach the server. Please try again.");
        return false;
      } finally {
        if (!opts.noBusy) setBusy(false);
      }
    },
    [pushToast, refresh]
  );

  const closeModal = useCallback(() => {
    if (!busy) setModal(null);
  }, [busy]);

  const askDelete = (title: string, message: string, payload: Record<string, unknown>, success: string, confirmLabel = "Delete") =>
    setConfirm({ title, message, payload, success, confirmLabel });

  const runConfirm = async () => {
    if (!confirm) return;
    const ok = await mutate("DELETE", confirm.payload, confirm.success);
    setConfirm(null);
    if (ok) {
      setSelected([]);
      if (modal?.kind === "orderView") setModal(null);
    }
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast("success", `${label} copied to clipboard`);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = value;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        pushToast(ok ? "success" : "error", ok ? `${label} copied to clipboard` : "Your browser blocked clipboard access");
      } catch {
        pushToast("error", "Your browser blocked clipboard access");
      }
    }
  };

  const exportCSV = (name: string, rows: (string | number)[][]) => {
    const ok = downloadCSV(name, rows);
    pushToast(ok ? "success" : "error", ok ? `Exported ${rows.length - 1} rows to ${name}` : "Export failed in this browser");
  };

  const toggleSel = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const toggleAll = (ids: number[]) =>
    setSelected((s) => (ids.length > 0 && ids.every((id) => s.includes(id)) ? s.filter((x) => !ids.includes(x)) : Array.from(new Set([...s, ...ids]))));

  // ---------- quick actions ----------
  const adjustStock = async (p: AdminProduct, delta: number) => {
    setData((d) => ({ ...d, products: d.products.map((x) => (x.id === p.id ? { ...x, stock: Math.max(0, x.stock + delta) } : x)) }));
    const ok = await mutate("PATCH", { type: "productStock", id: p.id, delta }, "", { quiet: true, noRefresh: true, noBusy: true });
    if (!ok) refresh(true);
  };
  const toggleFeatured = (p: AdminProduct) =>
    mutate("PATCH", { type: "product", id: p.id, featured: !p.featured }, p.featured ? `“${p.name}” removed from homepage` : `“${p.name}” featured on homepage`);
  const setOrderStatus = (o: AdminOrder, status: string) => {
    if (status === o.status) return;
    setData((d) => ({ ...d, orders: d.orders.map((x) => (x.id === o.id ? { ...x, status } : x)) }));
    mutate("PATCH", { type: "orderStatus", id: o.id, status }, `${o.orderNumber} → ${statusLabel(status)}`);
  };
  const togglePromo = (p: AdminPromo) =>
    mutate("PATCH", { type: "promoToggle", id: p.id, active: !p.active }, `${p.code} ${p.active ? "disabled" : "enabled"}`);
  const toggleVerified = (r: AdminReview) =>
    mutate("PATCH", { type: "review", id: r.id, verified: !r.verified }, r.verified ? "Marked as unverified" : "Marked as verified buyer");

  // ---------- saves ----------
  const saveProduct = async (payload: Record<string, unknown>) => {
    if (!modal || modal.kind !== "product") return false;
    const ok =
      modal.mode === "edit" && modal.product
        ? await mutate("PATCH", { ...payload, type: "product", id: modal.product.id }, "Product updated")
        : await mutate("POST", { ...payload, type: "product" }, modal.mode === "duplicate" ? "Product duplicated" : "Product created — it's live in the shop");
    if (ok) setModal(null);
    return ok;
  };
  const saveOrder = async (payload: Record<string, unknown>) => {
    if (!modal || modal.kind !== "order") return false;
    const ok =
      modal.mode === "edit" && modal.order
        ? await mutate("PATCH", { ...payload, type: "order", id: modal.order.id }, "Order updated")
        : await mutate("POST", { ...payload, type: "order" }, "Order created");
    if (ok) setModal(null);
    return ok;
  };
  const saveReview = async (payload: Record<string, unknown>) => {
    if (!modal || modal.kind !== "review") return false;
    const ok =
      modal.mode === "edit" && modal.review
        ? await mutate("PATCH", { ...payload, type: "review", id: modal.review.id }, "Review updated")
        : await mutate("POST", { ...payload, type: "review" }, "Review published");
    if (ok) setModal(null);
    return ok;
  };
  const savePromo = async (payload: Record<string, unknown>) => {
    if (!modal || modal.kind !== "promo") return false;
    const ok =
      modal.mode === "edit" && modal.promo
        ? await mutate("PATCH", { ...payload, type: "promo", id: modal.promo.id }, "Promo code updated")
        : await mutate("POST", { ...payload, type: "promo" }, "Promo code created");
    if (ok) setModal(null);
    return ok;
  };
  const saveSubscriber = async (payload: Record<string, unknown>) => {
    if (!modal || modal.kind !== "subscriber") return false;
    const ok =
      modal.mode === "edit" && modal.subscriber
        ? await mutate("PATCH", { ...payload, type: "subscriber", id: modal.subscriber.id }, "Subscriber updated")
        : await mutate("POST", { ...payload, type: "subscriber" }, "Subscriber added");
    if (ok) setModal(null);
    return ok;
  };

  // ---------- derived lists ----------
  const q = query.trim().toLowerCase();
  const productBySlug = useMemo(() => new Map(data.products.map((p) => [p.slug, p])), [data.products]);

  const productRows = useMemo(() => {
    let list = data.products.filter((p) => !q || `${p.name} ${p.slug} ${p.category} ${p.collection} ${p.badge ?? ""}`.toLowerCase().includes(q));
    if (filter === "featured") list = list.filter((p) => p.featured);
    else if (filter === "low") list = list.filter((p) => p.stock > 0 && p.stock < 20);
    else if (filter === "out") list = list.filter((p) => p.stock <= 0);
    else if (filter.startsWith("cat:")) list = list.filter((p) => p.category === filter.slice(4));
    const out = [...list];
    if (sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "price-asc") out.sort((a, b) => a.priceCents - b.priceCents);
    else if (sort === "price-desc") out.sort((a, b) => b.priceCents - a.priceCents);
    else if (sort === "stock") out.sort((a, b) => a.stock - b.stock);
    else if (sort === "views") out.sort((a, b) => b.views - a.views);
    else out.sort((a, b) => b.id - a.id);
    return out;
  }, [data.products, q, filter, sort]);

  const orderRows = useMemo(() => {
    let list = data.orders.filter((o) => !q || `${o.orderNumber} ${o.email} ${o.fullName} ${o.city} ${o.promoCode ?? ""}`.toLowerCase().includes(q));
    if (filter !== "all") list = list.filter((o) => o.status === filter);
    const out = [...list];
    if (sort === "total") out.sort((a, b) => b.totalCents - a.totalCents);
    else if (sort === "oldest") out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    else out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return out;
  }, [data.orders, q, filter, sort]);

  const [crmSubView, setCrmSubView] = useState<"directory" | "tasks">("directory");

  const customerRows = useMemo(() => {
    let list = data.customers.filter(
      (c) => !q || `${c.name} ${c.email} ${c.phone} ${c.instagram} ${c.segment} ${c.tags.join(" ")} ${c.notes}`.toLowerCase().includes(q)
    );
    if (filter === "subscribed") list = list.filter((c) => c.subscribed);
    else if (filter === "repeat") list = list.filter((c) => c.orders > 1);
    else if (filter === "tasks") list = list.filter((c) => c.openTasks > 0);
    else if (filter.startsWith("seg:")) list = list.filter((c) => c.segment === filter.slice(4));
    const out = [...list];
    if (sort === "spent") out.sort((a, b) => b.totalCents - a.totalCents);
    else if (sort === "orders") out.sort((a, b) => b.orders - a.orders);
    else if (sort === "name") out.sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
    else out.sort((a, b) => b.lastOrderAt.localeCompare(a.lastOrderAt));
    return out;
  }, [data.customers, q, filter, sort]);

  const reviewRows = useMemo(() => {
    let list = data.reviews.filter((r) => !q || `${r.author} ${r.title} ${r.body} ${r.productName}`.toLowerCase().includes(q));
    if (filter === "unverified") list = list.filter((r) => !r.verified);
    else if (filter !== "all") list = list.filter((r) => r.rating === Number(filter));
    const out = [...list];
    if (sort === "helpful") out.sort((a, b) => b.helpful - a.helpful);
    else if (sort === "lowest") out.sort((a, b) => a.rating - b.rating);
    else out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return out;
  }, [data.reviews, q, filter, sort]);

  const promoRows = useMemo(() => {
    let list = data.promos.filter((p) => !q || p.code.toLowerCase().includes(q));
    if (filter === "active") list = list.filter((p) => p.active);
    else if (filter === "inactive") list = list.filter((p) => !p.active);
    return list;
  }, [data.promos, q, filter]);

  const subRows = useMemo(() => {
    let list = data.subscribers.filter((s) => !q || `${s.email} ${s.source}`.toLowerCase().includes(q));
    if (filter !== "all") list = list.filter((s) => s.source === filter);
    return list;
  }, [data.subscribers, q, filter]);

  const wishRows = useMemo(
    () => data.wishlist.filter((w) => !q || `${w.productSlug} ${productBySlug.get(w.productSlug)?.name ?? ""} ${w.visitorId}`.toLowerCase().includes(q)),
    [data.wishlist, q, productBySlug]
  );

  const counts: Partial<Record<Tab, number>> = {
    products: data.products.length,
    orders: data.orders.length,
    customers: data.customers.length,
    reviews: data.reviews.length,
    promos: data.promos.length,
    subscribers: data.subscribers.length,
    wishlist: data.wishlist.length,
    media: data.media?.length ?? 0,
  };
  const currentTab = TABS.find((t) => t.id === tab) ?? TABS[0];

  const primary: { label: string; onClick: () => void } | null =
    tab === "products" || tab === "overview"
      ? { label: "New product", onClick: () => setModal({ kind: "product", mode: "create" }) }
      : tab === "orders"
        ? { label: "New order", onClick: () => setModal({ kind: "order", mode: "create" }) }
        : tab === "customers"
          ? { label: "New CRM customer", onClick: () => setModal({ kind: "crmCustomer", customer: null }) }
          : tab === "reviews"
          ? { label: "New review", onClick: () => setModal({ kind: "review", mode: "create" }) }
          : tab === "promos"
            ? { label: "New promo", onClick: () => setModal({ kind: "promo", mode: "create" }) }
            : tab === "subscribers"
              ? { label: "Add subscriber", onClick: () => setModal({ kind: "subscriber", mode: "create" }) }
              : null;

  // ---------- shared UI blocks ----------
  const toolbar = (placeholder: string, filters?: Opt[], sorts?: Opt[], right?: ReactNode) => (
    <div className={`${card} flex flex-wrap items-center gap-2 p-3`}>
      <div className="relative min-w-[200px] flex-1">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-black/30">⌕</span>
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected([]);
          }}
          placeholder={placeholder}
          className={`${inputCls} pl-9`}
          aria-label="Search"
        />
      </div>
      {filters && (
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setSelected([]);
          }}
          className={`${selectCls}`}
          aria-label="Filter"
        >
          {filters.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {sorts && (
        <select value={sort} onChange={(e) => setSort(e.target.value)} className={`${selectCls}`} aria-label="Sort">
          {sorts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {right}
    </div>
  );

  const bulkBar = (noun: string, type: string, extra?: ReactNode) =>
    selected.length > 0 ? (
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#1a1414] px-4 py-3 text-sm text-white animate-pop">
        <span className="font-bold">
          {selected.length} {noun} selected
        </span>
        {extra}
        <button
          type="button"
          onClick={() =>
            askDelete(`Delete ${selected.length} ${noun}?`, `You're about to permanently delete ${selected.length} ${noun}.`, { type, ids: selected }, `Deleted ${selected.length} ${noun}`)
          }
          className="ml-auto rounded-full bg-red-600 px-4 py-2 text-xs font-bold hover:bg-red-700"
        >
          Delete selected
        </button>
        <button type="button" onClick={() => setSelected([])} className="rounded-full border border-white/25 px-4 py-2 text-xs font-bold hover:bg-white/10">
          Clear
        </button>
      </div>
    ) : null;

  const checkAll = (ids: number[]) => (
    <input
      type="checkbox"
      aria-label="Select all"
      checked={ids.length > 0 && ids.every((id) => selected.includes(id))}
      onChange={() => toggleAll(ids)}
      className="h-4 w-4 accent-black"
    />
  );
  const checkOne = (id: number) => (
    <input type="checkbox" aria-label="Select row" checked={selected.includes(id)} onChange={() => toggleSel(id)} className="h-4 w-4 accent-black" />
  );
  const rowCls = (id: number) => `transition hover:bg-[#faf7f5] ${selected.includes(id) ? "bg-[#fd3c39]/20" : ""}`;
  const theadCls = "bg-[#faf7f5] text-left text-[11px] uppercase tracking-[0.12em] text-black/45";
  const filtered = q !== "" || filter !== "all";

  // ---------- sections ----------
  const s = data.stats;
  const maxRev = Math.max(1, ...data.last7.map((d) => d.revenue));
  const lowStockList = [...data.products].filter((p) => p.stock < 20).sort((a, b) => a.stock - b.stock).slice(0, 6);

  const renderOverview = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Revenue" value={money(s.revenueCents)} sub={`${s.orderCount} orders (excl. cancelled)`} accent />
        <StatCard label="Avg order value" value={money(s.aovCents)} sub={`${s.unitsSold} units sold`} onClick={() => goTab("orders")} />
        <StatCard label="Products" value={String(s.productCount)} sub={`${s.lowStockCount} low · ${s.outOfStockCount} sold out`} onClick={() => goTab("products")} />
        <StatCard label="Customers" value={String(s.customerCount)} sub={`${s.subscriberCount} newsletter subscribers`} onClick={() => goTab("customers")} />
        <StatCard label="Reviews" value={String(s.reviewCount)} sub={`Average ${s.avgRating}★`} onClick={() => goTab("reviews")} />
        <StatCard label="Product views" value={s.totalViews.toLocaleString("en-US")} sub="all-time page views" />
        <StatCard label="Wishlist saves" value={String(s.wishlistCount)} sub="hearted by shoppers" onClick={() => goTab("wishlist")} />
        <StatCard label="Promo codes" value={String(s.promoCount)} sub={`${s.activePromoCount} active`} onClick={() => goTab("promos")} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className={`${card} p-5 lg:col-span-2`}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">Revenue · last 7 days</h3>
            <span className="text-xs text-black/40">{money(data.last7.reduce((a, d) => a + d.revenue, 0))} total</span>
          </div>
          <div className="mt-6 flex h-48 items-end gap-2 sm:gap-3">
            {data.last7.map((d) => (
              <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <span className="text-[10px] font-bold text-black/60">{d.revenue ? money(d.revenue).replace(".00", "") : ""}</span>
                <div className="relative w-full flex-1 overflow-hidden rounded-t-lg bg-black/[0.05]">
                  <div
                    className="absolute inset-x-0 bottom-0 rounded-t-lg bg-[#1a1414] transition-all"
                    style={{ height: `${d.revenue ? Math.max(4, Math.round((d.revenue / maxRev) * 100)) : 0}%` }}
                  />
                </div>
                <span className="text-xs font-semibold text-black/50">{d.label}</span>
                <span className="text-[10px] text-black/35">{d.count} order{d.count === 1 ? "" : "s"}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={`${card} p-5`}>
          <h3 className="font-display text-lg font-bold">Orders by status</h3>
          <div className="mt-4 space-y-3">
            {ORDER_STATUSES.map((st) => {
              const c = data.byStatus[st] ?? 0;
              return (
                <button key={st} type="button" onClick={() => goTab("orders", { filter: st })} className="block w-full text-left">
                  <div className="flex justify-between text-xs font-semibold capitalize">
                    <span>{statusLabel(st)}</span>
                    <span>{c}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/[0.06]">
                    <div className="h-full rounded-full bg-[#1a1414]" style={{ width: `${(c / Math.max(1, data.orders.length)) * 100}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className={`${card} p-5`}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">Low stock</h3>
            <button type="button" onClick={() => goTab("products", { filter: "low" })} className="text-xs font-bold underline underline-offset-2">
              View all
            </button>
          </div>
          <div className="mt-3 divide-y divide-black/5">
            {lowStockList.length === 0 && <p className="py-6 text-center text-sm text-black/40">Everything is well stocked ✓</p>}
            {lowStockList.map((p) => (
              <div key={p.id} className="flex items-center gap-3 py-2.5">
                <img src={p.images[0]} alt="" className="h-11 w-9 shrink-0 rounded-md bg-[#f1ece9] object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                  <p className={`text-xs font-bold ${p.stock <= 0 ? "text-red-600" : "text-orange-600"}`}>{p.stock <= 0 ? "Sold out" : `${p.stock} left`}</p>
                </div>
                <button type="button" onClick={() => adjustStock(p, 25)} className={btnSm}>
                  +25
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className={`${card} p-5`}>
          <h3 className="font-display text-lg font-bold">Top products</h3>
          <div className="mt-3 divide-y divide-black/5">
            {[...data.products]
              .sort((a, b) => b.views - a.views)
              .slice(0, 6)
              .map((p, i) => (
                <button key={p.id} type="button" onClick={() => setModal({ kind: "product", mode: "edit", product: p })} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className="w-4 text-xs font-bold text-black/30">{i + 1}</span>
                  <img src={p.images[0]} alt="" className="h-11 w-9 shrink-0 rounded-md bg-[#f1ece9] object-cover" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
                  <span className="text-xs font-bold text-black/50">{p.views.toLocaleString("en-US")}</span>
                </button>
              ))}
          </div>
        </div>

        <div className={`${card} p-5`}>
          <h3 className="font-display text-lg font-bold">Recent activity</h3>
          <div className="mt-3 max-h-[340px] space-y-1 overflow-y-auto">
            {data.activity.length === 0 && <p className="py-6 text-center text-sm text-black/40">No activity yet</p>}
            {data.activity.map((a) => (
              <div key={`${a.type}-${a.id}`} className="flex gap-3 rounded-xl p-2 hover:bg-[#faf7f5]">
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs ${
                    a.type === "order" ? "bg-[#d1322f] text-white" : a.type === "review" ? "bg-[#fce7e7]" : "bg-[#f3e8e8]"
                  }`}
                >
                  {a.type === "order" ? "🧾" : a.type === "review" ? "★" : "✉"}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{a.label}</p>
                  <p className="truncate text-xs text-black/45">
                    {a.detail} · {fmtDate(a.at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={`${card} p-5`}>
        <h3 className="font-display text-lg font-bold">Quick create</h3>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: "New product", icon: "👕", onClick: () => setModal({ kind: "product", mode: "create" }) },
            { label: "New order", icon: "🧾", onClick: () => setModal({ kind: "order", mode: "create" }) },
            { label: "New promo code", icon: "🏷", onClick: () => setModal({ kind: "promo", mode: "create" }) },
            { label: "New review", icon: "★", onClick: () => setModal({ kind: "review", mode: "create" }) },
            { label: "Add subscriber", icon: "✉", onClick: () => setModal({ kind: "subscriber", mode: "create" }) },
          ].map((a) => (
            <button key={a.label} type="button" onClick={a.onClick} className="flex items-center gap-3 rounded-xl border border-black/10 bg-[#faf7f5] px-4 py-3.5 text-left text-sm font-bold transition hover:border-black hover:bg-white">
              <span className="text-lg">{a.icon}</span>
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const renderProducts = () => (
    <div className="space-y-4">
      {toolbar(
        "Search products by name, slug, category…",
        [
          { value: "all", label: "All products" },
          { value: "featured", label: "★ Featured" },
          { value: "low", label: "Low stock (<20)" },
          { value: "out", label: "Sold out" },
          ...data.categories.map((c) => ({ value: `cat:${c}`, label: `Category · ${c}` })),
        ],
        [
          { value: "newest", label: "Newest first" },
          { value: "name", label: "Name A–Z" },
          { value: "price-asc", label: "Price ↑" },
          { value: "price-desc", label: "Price ↓" },
          { value: "stock", label: "Stock ↑" },
          { value: "views", label: "Most viewed" },
        ],
        <button
          type="button"
          className={btnGhost}
          onClick={() =>
            exportCSV("products.csv", [
              ["id", "slug", "name", "price", "compare_at", "stock", "category", "collection", "featured", "views", "rating"],
              ...productRows.map((p) => [p.id, p.slug, p.name, (p.priceCents / 100).toFixed(2), p.compareAtCents ? (p.compareAtCents / 100).toFixed(2) : "", p.stock, p.category, p.collection, p.featured ? "yes" : "no", p.views, p.rating]),
            ])
          }
        >
          Export CSV
        </button>
      )}
      {bulkBar("products", "product")}
      <div className={`${card} overflow-hidden`}>
        {productRows.length === 0 ? (
          <EmptyState
            icon="👕"
            title="No products found"
            text={filtered ? "Try a different search or filter." : "Create your first product to get started."}
            action={
              <button type="button" className={btnDark} onClick={() => setModal({ kind: "product", mode: "create" })}>
                + New product
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[880px] text-sm">
              <thead className={theadCls}>
                <tr>
                  <th className={`${th} w-10`}>{checkAll(productRows.map((p) => p.id))}</th>
                  <th className={th}>Product</th>
                  <th className={th}>Category</th>
                  <th className={th}>Price</th>
                  <th className={th}>Stock</th>
                  <th className={`${th} hidden min-[1400px]:table-cell`}>Performance</th>
                  <th className={th}>Homepage</th>
                  <th className={`${th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {productRows.map((p) => (
                  <tr key={p.id} className={rowCls(p.id)}>
                    <td className={td}>{checkOne(p.id)}</td>
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <img src={p.images[0]} alt="" className="h-14 w-11 shrink-0 rounded-lg bg-[#f1ece9] object-cover" />
                        <div className="min-w-0">
                          <p className="max-w-[190px] truncate font-semibold">{p.name}</p>
                          <p className="max-w-[190px] truncate text-xs text-black/40">/{p.slug}</p>
                          {p.badge && <span className="mt-1 inline-block rounded-full bg-[#d1322f] text-white px-2 py-0.5 text-[10px] font-bold uppercase">{p.badge}</span>}
                        </div>
                      </div>
                    </td>
                    <td className={td}>
                      <p className="text-black/75">{p.category}</p>
                      <p className="text-xs text-black/40">{p.collection}</p>
                    </td>
                    <td className={`${td} font-semibold`}>
                      {money(p.priceCents)}
                      {p.compareAtCents ? <p className="text-xs font-normal text-black/40 line-through">{money(p.compareAtCents)}</p> : null}
                    </td>
                    <td className={td}>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => adjustStock(p, -1)} disabled={p.stock <= 0} className={iconBtn} aria-label="Decrease stock">
                          −
                        </button>
                        <span className={`w-10 text-center font-bold ${p.stock <= 0 ? "text-red-600" : p.stock < 20 ? "text-orange-600" : ""}`}>{p.stock}</span>
                        <button type="button" onClick={() => adjustStock(p, 1)} className={iconBtn} aria-label="Increase stock">
                          +
                        </button>
                      </div>
                    </td>
                    <td className={`${td} hidden text-xs text-black/60 min-[1400px]:table-cell`}>
                      {p.views.toLocaleString("en-US")} views
                      <br />
                      {Number(p.rating).toFixed(1)}★ · {p.reviewCount.toLocaleString("en-US")} reviews
                    </td>
                    <td className={td}>
                      <button
                        type="button"
                        onClick={() => toggleFeatured(p)}
                        disabled={busy}
                        className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${p.featured ? "bg-[#d1322f] text-white" : "border border-black/15 hover:border-black"}`}
                      >
                        {p.featured ? "★ Featured" : "Feature"}
                      </button>
                    </td>
                    <td className={td}>
                      <div className="flex justify-end gap-1.5">
                        <a href={`/product/${p.slug}`} target="_blank" rel="noreferrer" className={btnSm} title="Open in shop" aria-label="View in shop">
                          ↗
                        </a>
                        <button type="button" onClick={() => setModal({ kind: "product", mode: "duplicate", product: p })} className={btnSm} title="Duplicate" aria-label="Duplicate">
                          ⧉
                        </button>
                        <button type="button" onClick={() => setModal({ kind: "product", mode: "edit", product: p })} className={btnSmDark}>
                          Edit
                        </button>
                        <button type="button" onClick={() => askDelete("Delete product?", `“${p.name}” will be removed from the shop along with its reviews.`, { type: "product", id: p.id }, "Product deleted")} className={btnSmDanger}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  const renderOrders = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[{ value: "all", label: "All", count: data.orders.length }, ...["awaiting_payment", ...ORDER_STATUSES].map((st) => ({ value: st, label: statusLabel(st), count: data.byStatus[st] ?? 0 }))].map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => {
              setFilter(c.value);
              setSelected([]);
            }}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-bold capitalize transition ${filter === c.value ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/10 bg-white hover:border-black"}`}
          >
            {c.label} · {c.count}
          </button>
        ))}
      </div>
      {toolbar(
        "Search by order #, customer, email, city, promo…",
        undefined,
        [
          { value: "newest", label: "Newest first" },
          { value: "oldest", label: "Oldest first" },
          { value: "total", label: "Highest total" },
        ],
        <button
          type="button"
          className={btnGhost}
          onClick={() =>
            exportCSV("orders.csv", [
              ["order", "date", "customer", "email", "items", "subtotal", "discount", "shipping", "tax", "total", "promo", "status"],
              ...orderRows.map((o) => [o.orderNumber, o.createdAt, o.fullName, o.email, (o.items ?? []).reduce((a, i) => a + i.qty, 0), (o.subtotalCents / 100).toFixed(2), (o.discountCents / 100).toFixed(2), (o.shippingCents / 100).toFixed(2), (o.taxCents / 100).toFixed(2), (o.totalCents / 100).toFixed(2), o.promoCode ?? "", o.status]),
            ])
          }
        >
          Export CSV
        </button>
      )}
      {bulkBar(
        "orders",
        "order",
        <div className="flex items-center gap-2">
          <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} className="rounded-full bg-white/10 px-3 py-2 text-xs font-bold text-white outline-none" aria-label="Bulk status">
            {ORDER_STATUSES.map((st) => (
              <option key={st} value={st} className="text-black">
                {statusLabel(st)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const ok = await mutate("PATCH", { type: "orderStatusBulk", ids: selected, status: bulkStatus }, `${selected.length} orders → ${statusLabel(bulkStatus)}`);
              if (ok) setSelected([]);
            }}
            className="rounded-full bg-[#d1322f] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            Apply status
          </button>
        </div>
      )}
      <div className={`${card} overflow-hidden`}>
        {orderRows.length === 0 ? (
          <EmptyState
            icon="🧾"
            title={filtered ? "No orders match" : "No orders yet"}
            text={filtered ? "Try another search or status." : "Orders from the shop appear here — or create one manually."}
            action={
              <button type="button" className={btnDark} onClick={() => setModal({ kind: "order", mode: "create" })}>
                + New order
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[960px] text-sm">
              <thead className={theadCls}>
                <tr>
                  <th className={`${th} w-10`}>{checkAll(orderRows.map((o) => o.id))}</th>
                  <th className={th}>Order</th>
                  <th className={th}>Customer</th>
                  <th className={th}>Items</th>
                  <th className={th}>Total</th>
                  <th className={th}>Status</th>
                  <th className={th}>Date</th>
                  <th className={`${th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {orderRows.map((o) => (
                  <tr key={o.id} className={rowCls(o.id)}>
                    <td className={td}>{checkOne(o.id)}</td>
                    <td className={td}>
                      <button type="button" onClick={() => setModal({ kind: "orderView", order: o })} className="font-bold underline-offset-2 hover:underline">
                        {o.orderNumber}
                      </button>
                      {o.promoCode && <span className="ml-2 rounded-full bg-[#d1322f] text-white px-2 py-0.5 text-[10px] font-bold">{o.promoCode}</span>}
                    </td>
                    <td className={td}>
                      <p className="font-medium">{o.fullName}</p>
                      <p className="text-xs text-black/40">{o.email}</p>
                    </td>
                    <td className={`${td} text-black/60`}>{(o.items ?? []).reduce((a, i) => a + i.qty, 0)} units</td>
                    <td className={`${td} font-bold`}>{money(o.totalCents)}</td>
                    <td className={td}>
                      <select
                        value={o.status}
                        onChange={(e) => setOrderStatus(o, e.target.value)}
                        className="cursor-pointer rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-bold capitalize outline-none focus:border-black"
                        aria-label={`Status for ${o.orderNumber}`}
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {statusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className={`${td} whitespace-nowrap text-black/50`}>{fmtDate(o.createdAt)}</td>
                    <td className={td}>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => setModal({ kind: "orderView", order: o })} className={btnSm}>
                          View
                        </button>
                        <button type="button" onClick={() => setModal({ kind: "order", mode: "edit", order: o })} className={btnSmDark}>
                          Edit
                        </button>
                        <button type="button" onClick={() => askDelete("Delete order?", `Order ${o.orderNumber} for ${o.fullName} (${money(o.totalCents)}) will be deleted.`, { type: "order", id: o.id }, "Order deleted")} className={btnSmDanger}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  const renderCustomers = () => {
    const openTaskCount = (data.crmTasks ?? []).filter((t) => !t.done).length;
    const vipCount = data.customers.filter((c) => c.segment === "VIP").length;
    const totalLtv = data.customers.reduce((acc, c) => acc + c.totalCents, 0);

    return (
      <div className="space-y-4">
        {/* CRM Summary Strip + Directory / Follow-up Tasks Switcher */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-black/10 bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Total Contacts</p>
            <p className="mt-1 font-display text-2xl font-bold">{data.customers.length}</p>
            <p className="mt-0.5 text-xs text-black/50">{vipCount} VIP · {data.customers.filter((c) => c.subscribed).length} subscribed</p>
          </div>
          <div className="rounded-2xl border border-black/10 bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Combined LTV</p>
            <p className="mt-1 font-display text-2xl font-bold">{money(totalLtv)}</p>
            <p className="mt-0.5 text-xs text-black/50">Avg {money(data.customers.length ? Math.round(totalLtv / data.customers.length) : 0)} / contact</p>
          </div>
          <button
            type="button"
            onClick={() => setCrmSubView("directory")}
            className={`rounded-2xl border p-4 text-left transition ${
              crmSubView === "directory" ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/10 bg-white hover:border-black"
            }`}
          >
            <p className={`text-[10px] font-bold uppercase tracking-widest ${crmSubView === "directory" ? "text-white/50" : "text-black/40"}`}>CRM View</p>
            <p className="mt-1 font-display text-xl font-bold">👥 Customer Directory</p>
            <p className={`mt-0.5 text-xs ${crmSubView === "directory" ? "text-white/60" : "text-black/50"}`}>360° profiles, tags &amp; notes</p>
          </button>
          <button
            type="button"
            onClick={() => setCrmSubView("tasks")}
            className={`rounded-2xl border p-4 text-left transition ${
              crmSubView === "tasks" ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/10 bg-white hover:border-black"
            }`}
          >
            <p className={`text-[10px] font-bold uppercase tracking-widest ${crmSubView === "tasks" ? "text-white/50" : "text-black/40"}`}>CRM Queue</p>
            <p className="mt-1 font-display text-xl font-bold">✅ Follow-up Tasks ({openTaskCount})</p>
            <p className={`mt-0.5 text-xs ${crmSubView === "tasks" ? "text-white/60" : "text-black/50"}`}>VIP outreach &amp; reminders</p>
          </button>
        </div>

        {crmSubView === "tasks" ? (
          <CrmTasksQueue
            tasks={data.crmTasks ?? []}
            busy={busy}
            onToggleTask={(t: AdminCrmTask) => mutate("PATCH", { type: "crmTask", id: t.id, done: !t.done }, t.done ? "Task reopened" : "Task completed ✓")}
            onDeleteTask={(t: AdminCrmTask) => askDelete("Delete follow-up task?", `“${t.title}” will be removed.`, { type: "crmTask", id: t.id }, "Task deleted")}
            onOpenCustomer={(email: string) => setModal({ kind: "customer360", email })}
          />
        ) : (
          <>
            {toolbar(
              "Search customers by name, email, tag, @handle, notes…",
              [
                { value: "all", label: "All contacts" },
                ...CRM_SEGMENTS.map((seg) => ({ value: `seg:${seg}`, label: `Segment · ${seg}` })),
                { value: "repeat", label: "Repeat buyers (2+)" },
                { value: "subscribed", label: "Newsletter subscribers" },
                { value: "tasks", label: "Has open tasks" },
              ],
              [
                { value: "newest", label: "Recent activity" },
                { value: "spent", label: "Highest LTV" },
                { value: "orders", label: "Most orders" },
                { value: "name", label: "Name A–Z" },
              ],
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  exportCSV("crm-customers.csv", [
                    ["name", "email", "phone", "instagram", "segment", "tags", "orders", "ltv", "subscribed", "notes"],
                    ...customerRows.map((c) => [
                      c.name,
                      c.email,
                      c.phone,
                      c.instagram,
                      c.segment,
                      c.tags.join("|"),
                      c.orders,
                      (c.totalCents / 100).toFixed(2),
                      c.subscribed ? "yes" : "no",
                      c.notes,
                    ]),
                  ])
                }
              >
                Export CSV
              </button>
            )}
            <div className={`${card} overflow-hidden`}>
              {customerRows.length === 0 ? (
                <EmptyState
                  icon="👥"
                  title={filtered ? "No contacts match" : "No CRM contacts yet"}
                  text="Customers appear automatically from orders, or add a VIP / influencer manually."
                  action={
                    <button type="button" className={btnDark} onClick={() => setModal({ kind: "crmCustomer", customer: null })}>
                      + New CRM customer
                    </button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="admin-table w-full min-w-[920px] text-sm">
                    <thead className={theadCls}>
                      <tr>
                        <th className={th}>Customer</th>
                        <th className={th}>Segment &amp; Tags</th>
                        <th className={th}>Orders / LTV</th>
                        <th className={th}>Newsletter</th>
                        <th className={th}>Tasks</th>
                        <th className={`${th} text-right`}>Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {customerRows.map((c) => (
                        <tr key={c.email} className="transition hover:bg-[#faf7f5]">
                          <td className={td}>
                            <div className="flex items-center gap-3">
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#d1322f] text-white text-sm font-bold">
                                {(c.name || c.email).charAt(0).toUpperCase()}
                              </span>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setModal({ kind: "customer360", email: c.email })}
                                  className="truncate font-semibold underline-offset-2 hover:underline text-left"
                                >
                                  {c.name}
                                </button>
                                <p className="truncate text-xs text-black/45">
                                  {c.email}
                                  {c.instagram ? ` · @${c.instagram}` : ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className={td}>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <SegmentBadge segment={c.segment} />
                              {c.tags.slice(0, 2).map((t) => (
                                <span key={t} className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-bold text-black/60">
                                  #{t}
                                </span>
                              ))}
                              {c.tags.length > 2 && <span className="text-[10px] font-bold text-black/40">+{c.tags.length - 2}</span>}
                            </div>
                          </td>
                          <td className={td}>
                            <p className="font-bold">{money(c.totalCents)}</p>
                            <p className="text-xs text-black/45">
                              {c.orders} order{c.orders === 1 ? "" : "s"} · {fmtDate(c.lastOrderAt)}
                            </p>
                          </td>
                          <td className={td}>
                            {c.subscribed ? (
                              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">Subscribed</span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => mutate("POST", { type: "subscriber", email: c.email, source: "crm" }, `${c.email} added to newsletter`)}
                                className={btnSm}
                              >
                                + Subscribe
                              </button>
                            )}
                          </td>
                          <td className={td}>
                            {c.openTasks > 0 ? (
                              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                                {c.openTasks} open
                              </span>
                            ) : (
                              <span className="text-xs text-black/35">—</span>
                            )}
                          </td>
                          <td className={td}>
                            <div className="flex justify-end gap-1.5">
                              <button type="button" onClick={() => setModal({ kind: "customer360", email: c.email })} className={btnSmDark}>
                                360° Profile
                              </button>
                              <button type="button" onClick={() => setModal({ kind: "crmCustomer", customer: c })} className={btnSm}>
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  askDelete(
                                    "Delete customer data?",
                                    `This permanently deletes all ${c.orders} order(s), CRM profile, tasks, and newsletter signup for ${c.email}.`,
                                    { type: "customer", email: c.email },
                                    "Customer data deleted",
                                    "Delete data"
                                  )
                                }
                                className={btnSmDanger}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  const renderReviews = () => (
    <div className="space-y-4">
      {toolbar(
        "Search reviews by author, title, text, product…",
        [
          { value: "all", label: "All ratings" },
          { value: "5", label: "★★★★★ 5" },
          { value: "4", label: "★★★★ 4" },
          { value: "3", label: "★★★ 3" },
          { value: "2", label: "★★ 2" },
          { value: "1", label: "★ 1" },
          { value: "unverified", label: "Unverified only" },
        ],
        [
          { value: "newest", label: "Newest first" },
          { value: "helpful", label: "Most helpful" },
          { value: "lowest", label: "Lowest rated" },
        ]
      )}
      {bulkBar("reviews", "review")}
      <div className={`${card} overflow-hidden`}>
        {reviewRows.length === 0 ? (
          <EmptyState
            icon="★"
            title={filtered ? "No reviews match" : "No reviews yet"}
            action={
              <button type="button" className={btnDark} onClick={() => setModal({ kind: "review", mode: "create" })}>
                + New review
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[900px] text-sm">
              <thead className={theadCls}>
                <tr>
                  <th className={`${th} w-10`}>{checkAll(reviewRows.map((r) => r.id))}</th>
                  <th className={th}>Review</th>
                  <th className={th}>Product</th>
                  <th className={th}>Rating</th>
                  <th className={th}>Helpful</th>
                  <th className={th}>Date</th>
                  <th className={`${th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {reviewRows.map((r) => (
                  <tr key={r.id} className={rowCls(r.id)}>
                    <td className={td}>{checkOne(r.id)}</td>
                    <td className={`${td} max-w-[360px]`}>
                      <p className="font-semibold">
                        {r.author}
                        {r.verified && <span className="ml-2 rounded-full bg-[#d1322f] text-white px-2 py-0.5 text-[10px] font-bold uppercase">Verified</span>}
                      </p>
                      <p className="mt-0.5 truncate font-medium text-black/80">{r.title}</p>
                      <p className="line-clamp-2 text-xs text-black/50">{r.body}</p>
                    </td>
                    <td className={`${td} max-w-[200px] truncate text-black/70`}>{r.productName}</td>
                    <td className={td}>
                      <Stars value={r.rating} />
                    </td>
                    <td className={`${td} text-black/60`}>{r.helpful}</td>
                    <td className={`${td} whitespace-nowrap text-black/50`}>{fmtDate(r.createdAt)}</td>
                    <td className={td}>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => toggleVerified(r)} disabled={busy} className={btnSm}>
                          {r.verified ? "Unverify" : "Verify"}
                        </button>
                        <button type="button" onClick={() => setModal({ kind: "review", mode: "edit", review: r })} className={btnSmDark}>
                          Edit
                        </button>
                        <button type="button" onClick={() => askDelete("Delete review?", `“${r.title}” by ${r.author} will be removed from ${r.productName}.`, { type: "review", id: r.id }, "Review deleted")} className={btnSmDanger}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  const renderPromos = () => (
    <div className="space-y-4">
      {toolbar("Search promo codes…", [
        { value: "all", label: "All codes" },
        { value: "active", label: "Active" },
        { value: "inactive", label: "Disabled" },
      ])}
      {bulkBar("promo codes", "promo")}
      <div className={`${card} overflow-hidden`}>
        {promoRows.length === 0 ? (
          <EmptyState
            icon="🏷"
            title={filtered ? "No promo codes match" : "No promo codes yet"}
            action={
              <button type="button" className={btnDark} onClick={() => setModal({ kind: "promo", mode: "create" })}>
                + New promo
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[860px] text-sm">
              <thead className={theadCls}>
                <tr>
                  <th className={`${th} w-10`}>{checkAll(promoRows.map((p) => p.id))}</th>
                  <th className={th}>Code</th>
                  <th className={th}>Discount</th>
                  <th className={th}>Minimum</th>
                  <th className={th}>Usage</th>
                  <th className={th}>Status</th>
                  <th className={`${th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {promoRows.map((p) => (
                  <tr key={p.id} className={rowCls(p.id)}>
                    <td className={td}>{checkOne(p.id)}</td>
                    <td className={td}>
                      <button type="button" onClick={() => copyText(p.code, "Code")} className="font-mono text-base font-bold hover:underline" title="Copy code">
                        {p.code}
                      </button>
                    </td>
                    <td className={`${td} font-semibold`}>{p.type === "percent" ? `${p.value}% off` : p.type === "fixed" ? `${money(p.value)} off` : "Free shipping"}</td>
                    <td className={`${td} text-black/60`}>{p.minSubtotalCents ? money(p.minSubtotalCents) : "None"}</td>
                    <td className={td}>
                      <p className="font-semibold">
                        {p.uses} / {p.maxUses ?? "∞"}
                      </p>
                      {p.maxUses ? (
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-black/10">
                          <div className="h-full bg-[#1a1414]" style={{ width: `${Math.min(100, (p.uses / p.maxUses) * 100)}%` }} />
                        </div>
                      ) : null}
                    </td>
                    <td className={td}>
                      <button
                        type="button"
                        onClick={() => togglePromo(p)}
                        disabled={busy}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition disabled:opacity-50 ${p.active ? "bg-[#1a1414]" : "bg-black/15"}`}
                        aria-label={p.active ? "Disable code" : "Enable code"}
                        aria-pressed={p.active}
                      >
                        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${p.active ? "translate-x-5" : "translate-x-0.5"}`} />
                      </button>
                    </td>
                    <td className={td}>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => setModal({ kind: "promo", mode: "edit", promo: p })} className={btnSmDark}>
                          Edit
                        </button>
                        <button type="button" onClick={() => askDelete("Delete promo code?", `${p.code} will stop working immediately.`, { type: "promo", id: p.id }, "Promo code deleted")} className={btnSmDanger}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  const subSources = Array.from(new Set(data.subscribers.map((x) => x.source)));
  const renderSubscribers = () => (
    <div className="space-y-4">
      {toolbar(
        "Search subscribers by email or source…",
        [{ value: "all", label: "All sources" }, ...subSources.map((src) => ({ value: src, label: `Source · ${src}` }))],
        undefined,
        <>
          <button type="button" className={btnGhost} onClick={() => copyText(subRows.map((x) => x.email).join(", "), `${subRows.length} emails`)} disabled={subRows.length === 0}>
            Copy emails
          </button>
          <button type="button" className={btnGhost} onClick={() => exportCSV("subscribers.csv", [["email", "source", "joined"], ...subRows.map((x) => [x.email, x.source, x.createdAt])])}>
            Export CSV
          </button>
        </>
      )}
      {bulkBar("subscribers", "subscriber")}
      <div className={`${card} overflow-hidden`}>
        {subRows.length === 0 ? (
          <EmptyState
            icon="✉"
            title={filtered ? "No subscribers match" : "No subscribers yet"}
            text={filtered ? undefined : "Newsletter signups from the footer & homepage land here."}
            action={
              <button type="button" className={btnDark} onClick={() => setModal({ kind: "subscriber", mode: "create" })}>
                + Add subscriber
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[640px] text-sm">
              <thead className={theadCls}>
                <tr>
                  <th className={`${th} w-10`}>{checkAll(subRows.map((x) => x.id))}</th>
                  <th className={th}>Email</th>
                  <th className={th}>Source</th>
                  <th className={th}>Joined</th>
                  <th className={`${th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {subRows.map((x) => (
                  <tr key={x.id} className={rowCls(x.id)}>
                    <td className={td}>{checkOne(x.id)}</td>
                    <td className={`${td} font-medium`}>{x.email}</td>
                    <td className={td}>
                      <span className="rounded-full bg-black/5 px-2.5 py-1 text-xs font-semibold">{x.source}</span>
                    </td>
                    <td className={`${td} text-black/50`}>{fmtDate(x.createdAt)}</td>
                    <td className={td}>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => setModal({ kind: "subscriber", mode: "edit", subscriber: x })} className={btnSmDark}>
                          Edit
                        </button>
                        <button type="button" onClick={() => askDelete("Remove subscriber?", `${x.email} will be removed from the newsletter list.`, { type: "subscriber", id: x.id }, "Subscriber removed", "Remove")} className={btnSmDanger}>
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  const renderWishlist = () => (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className={`${card} p-5`}>
        <h3 className="font-display text-lg font-bold">Most wished</h3>
        <div className="mt-3 divide-y divide-black/5">
          {data.wishStats.length === 0 && <p className="py-6 text-center text-sm text-black/40">No hearts yet</p>}
          {data.wishStats.slice(0, 10).map((w) => {
            const p = productBySlug.get(w.slug);
            return (
              <div key={w.slug} className="flex items-center gap-3 py-2.5">
                {p ? <img src={p.images[0]} alt="" className="h-11 w-9 shrink-0 rounded-md bg-[#f1ece9] object-cover" /> : <span className="h-11 w-9 shrink-0 rounded-md bg-black/5" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p?.name ?? w.slug}</p>
                  <p className="truncate text-xs text-black/40">{p ? `${p.stock} in stock` : "Product removed"}</p>
                </div>
                <span className="text-sm font-bold">♥ {w.count}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="space-y-4 lg:col-span-2">
        {toolbar(
          "Search by product or visitor…",
          undefined,
          undefined,
          <button type="button" className={btnGhost} onClick={() => exportCSV("wishlist.csv", [["visitor", "product", "saved"], ...wishRows.map((w) => [w.visitorId, w.productSlug, w.createdAt])])}>
            Export CSV
          </button>
        )}
        {bulkBar("saves", "wishlist")}
        <div className={`${card} overflow-hidden`}>
          {wishRows.length === 0 ? (
            <EmptyState icon="♥" title={filtered ? "No saves match" : "No wishlist saves yet"} text="When shoppers tap the heart on a product, it shows up here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-table w-full min-w-[560px] text-sm">
                <thead className={theadCls}>
                  <tr>
                    <th className={`${th} w-10`}>{checkAll(wishRows.map((w) => w.id))}</th>
                    <th className={th}>Product</th>
                    <th className={th}>Visitor</th>
                    <th className={th}>Saved</th>
                    <th className={`${th} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {wishRows.map((w) => (
                    <tr key={w.id} className={rowCls(w.id)}>
                      <td className={td}>{checkOne(w.id)}</td>
                      <td className={`${td} font-medium`}>{productBySlug.get(w.productSlug)?.name ?? w.productSlug}</td>
                      <td className={`${td} font-mono text-xs text-black/50`}>{w.visitorId.slice(0, 10)}…</td>
                      <td className={`${td} text-black/50`}>{fmtDate(w.createdAt)}</td>
                      <td className={td}>
                        <div className="flex justify-end">
                          <button type="button" onClick={() => askDelete("Remove this save?", `Removes ${w.productSlug} from this visitor's wishlist.`, { type: "wishlist", id: w.id }, "Wishlist save removed", "Remove")} className={btnSmDanger}>
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const viewOrder = modal?.kind === "orderView" ? data.orders.find((o) => o.id === modal.order.id) ?? modal.order : null;

  return (
    <div className="min-h-screen bg-[#f4f0ee] text-[#1a1414]">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-[#1a1414] text-white lg:flex">
        <div className="border-b border-white/10 px-6 pb-6 pt-7">
          <a href="/" className="inline-block rounded-xl bg-white px-3 py-2 shadow-sm">
            <img src="/logo.png" alt="GEAR n WEAR — Everyday Essential" className="h-10 w-auto object-contain" />
          </a>
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#d1322f] px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white">★ Super Admin</div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Admin sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => goTab(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${tab === t.id ? "bg-white text-black" : "text-white/70 hover:bg-white/10 hover:text-white"}`}
            >
              <span className="w-5 text-center">{t.icon}</span>
              <span className="flex-1 text-left">{t.label}</span>
              {counts[t.id] !== undefined && <span className={`rounded-full px-2 py-0.5 text-[11px] ${tab === t.id ? "bg-black text-white" : "bg-white/10"}`}>{counts[t.id]}</span>}
            </button>
          ))}
        </nav>
        <div className="space-y-2 border-t border-white/10 p-4">
          <a href="/" target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold transition hover:bg-white/20">
            View storefront ↗
          </a>
          <p className="text-center text-[11px] text-white/40">Synced {fmtTime(data.generatedAt)}</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-black/10 bg-[#f4f0ee]/90 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-black/40 lg:hidden">Gear & Wear · Super Admin</p>
              <h1 className="truncate font-display text-xl font-bold sm:text-2xl">{currentTab.label}</h1>
            </div>
            <div className="flex items-center gap-2">
              <a href="/" className={`${btnGhost} hidden sm:inline-flex lg:hidden`}>
                Store
              </a>
              <button type="button" onClick={() => refresh()} disabled={refreshing} className={btnGhost} aria-label="Refresh data">
                <span className={refreshing ? "inline-block animate-spin" : ""}>↻</span>
                <span className="hidden sm:inline">{refreshing ? "Syncing…" : "Refresh"}</span>
              </button>
              {primary && (
                <button type="button" onClick={primary.onClick} className={btnDark}>
                  + <span className="hidden sm:inline">{primary.label}</span>
                  <span className="sm:hidden">New</span>
                </button>
              )}
              {showLogout && (
                <button
                  type="button"
                  aria-label="Log out of Super Admin"
                  title="Log out"
                  onClick={async () => {
                    try {
                      await fetch("/api/admin-auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) });
                    } catch {
                      /* cookie is cleared server-side on the next request anyway */
                    }
                    window.location.href = "/admin";
                  }}
                  className={btnGhost}
                >
                  <span aria-hidden>⎋</span>
                  <span className="hidden sm:inline">Log out</span>
                </button>
              )}
            </div>
          </div>
          {/* Section pills (mobile/tablet) */}
          <nav className="flex gap-2 overflow-x-auto px-4 pb-3 lg:hidden" aria-label="Admin sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => goTab(t.id)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${tab === t.id ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/10 bg-white"}`}
              >
                {t.icon} {t.label}
                {counts[t.id] !== undefined ? ` · ${counts[t.id]}` : ""}
              </button>
            ))}
          </nav>
        </header>

        <main className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
          {tab === "overview" && renderOverview()}
          {tab === "products" && renderProducts()}
          {tab === "orders" && renderOrders()}
          {tab === "customers" && renderCustomers()}
          {tab === "erp" && (
            <AdminErp
              data={data}
              busy={busy}
              onMutate={mutate}
              onAskDelete={askDelete}
              onExportCsv={exportCSV}
            />
          )}
          {tab === "b2b" && <AdminB2B data={data} busy={busy} onMutate={mutate} onAskDelete={askDelete} onExportCsv={exportCSV} />}
          {tab === "company" && <AdminCompany data={data} busy={busy} onMutate={mutate} onAskDelete={askDelete} onExportCsv={exportCSV} onToast={pushToast} />}
          {tab === "ops" && <AdminOps onToast={pushToast} />}
          {tab === "reviews" && renderReviews()}
          {tab === "promos" && renderPromos()}
          {tab === "subscribers" && renderSubscribers()}
          {tab === "wishlist" && renderWishlist()}
          {tab === "media" && (
            <MediaLibraryTab
              media={data.media ?? []}
              query={q}
              setQuery={setQuery}
              onRefresh={() => refresh(true)}
              onToast={pushToast}
              onCreateWithImage={(url: string) => setModal({ kind: "product", mode: "create", presetImages: [url] })}
              onDelete={(m) =>
                askDelete(
                  "Delete uploaded image?",
                  `“${m.filename}” will be permanently removed. Any product using it will lose this photo.`,
                  { type: "media", id: m.id },
                  "Image deleted"
                )
              }
            />
          )}
          {tab === "settings" && (
            <StoreSettingsTab
              initial={data.settings}
              busy={busy}
              onSave={(patch) => mutate("PATCH", { type: "settings", ...patch }, "Storefront settings saved — live now ✓")}
            />
          )}
        </main>
      </div>

      <Toasts toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />

      {/* ---------- Modals ---------- */}
      {modal?.kind === "product" && (
        <Modal
          title={modal.mode === "edit" ? "Edit product" : modal.mode === "duplicate" ? "Duplicate product" : "New product"}
          subtitle={modal.mode === "edit" ? modal.product?.name : "Saved products go live in the shop instantly"}
          onClose={closeModal}
          size="lg"
        >
          <ProductForm
            initial={{
              ...productToForm(modal.product, modal.mode === "duplicate"),
              ...(modal.presetImages ? { images: modal.presetImages } : {}),
            }}
            submitLabel={modal.mode === "edit" ? "Save changes" : "Create product"}
            categories={data.categories}
            collections={data.collections}
            mediaLibrary={data.media ?? []}
            busy={busy}
            onSubmit={saveProduct}
            onCancel={closeModal}
          />
        </Modal>
      )}
      {modal?.kind === "order" && (
        <Modal title={modal.mode === "edit" ? `Edit order ${modal.order?.orderNumber ?? ""}` : "New order"} subtitle={modal.mode === "edit" ? modal.order?.fullName : "Create a manual order (phone, DM or wholesale)"} onClose={closeModal} size="lg">
          <OrderForm
            initial={{
              ...orderToForm(modal.order),
              ...(modal.prefillCustomer ? { email: modal.prefillCustomer.email, fullName: modal.prefillCustomer.name } : {}),
            }}
            mode={modal.mode}
            products={data.products}
            busy={busy}
            onSubmit={saveOrder}
            onCancel={closeModal}
          />
        </Modal>
      )}
      {viewOrder && (
        <Modal title={`Order ${viewOrder.orderNumber}`} subtitle={`Placed ${fmtDate(viewOrder.createdAt)}`} onClose={closeModal} size="lg">
          <OrderDetails
            order={viewOrder}
            busy={busy}
            onStatus={(st) => setOrderStatus(viewOrder, st)}
            onEdit={() => setModal({ kind: "order", mode: "edit", order: viewOrder })}
            onDelete={() => askDelete("Delete order?", `Order ${viewOrder.orderNumber} (${money(viewOrder.totalCents)}) will be deleted.`, { type: "order", id: viewOrder.id }, "Order deleted")}
          />
        </Modal>
      )}
      {modal?.kind === "review" && (
        <Modal title={modal.mode === "edit" ? "Edit review" : "New review"} subtitle={modal.mode === "edit" ? modal.review?.productName : undefined} onClose={closeModal}>
          <ReviewForm initial={reviewToForm(modal.review)} products={data.products} submitLabel={modal.mode === "edit" ? "Save changes" : "Publish review"} busy={busy} onSubmit={saveReview} onCancel={closeModal} />
        </Modal>
      )}
      {modal?.kind === "promo" && (
        <Modal title={modal.mode === "edit" ? `Edit ${modal.promo?.code ?? "promo"}` : "New promo code"} onClose={closeModal}>
          <PromoForm initial={promoToForm(modal.promo)} submitLabel={modal.mode === "edit" ? "Save changes" : "Create code"} busy={busy} onSubmit={savePromo} onCancel={closeModal} />
        </Modal>
      )}
      {modal?.kind === "subscriber" && (
        <Modal title={modal.mode === "edit" ? "Edit subscriber" : "Add subscriber"} onClose={closeModal} size="sm">
          <SubscriberForm initial={subscriberToForm(modal.subscriber)} submitLabel={modal.mode === "edit" ? "Save changes" : "Add subscriber"} busy={busy} onSubmit={saveSubscriber} onCancel={closeModal} />
        </Modal>
      )}
      {modal?.kind === "crmCustomer" && (
        <CrmCustomerModal
          initial={modal.customer}
          busy={busy}
          onClose={closeModal}
          onSave={async (payload) => {
            const { subscribe, ...crmFields } = payload;
            const ok = await mutate(
              modal.customer ? "PATCH" : "POST",
              { type: "crmCustomer", ...crmFields },
              modal.customer ? "CRM profile updated ✓" : "Customer added to CRM ✓"
            );
            if (ok && !modal.customer && subscribe && typeof crmFields.email === "string") {
              await mutate("POST", { type: "subscriber", email: crmFields.email, source: "crm" }, "", { quiet: true });
            }
            return ok;
          }}
        />
      )}
      {modal?.kind === "customer360" && (() => {
        const cust = data.customers.find((c) => c.email.toLowerCase() === modal.email.toLowerCase());
        if (!cust) return null;
        return (
          <Customer360Modal
            customer={cust}
            orders={data.orders}
            reviews={data.reviews}
            tasks={data.crmTasks ?? []}
            busy={busy}
            onClose={closeModal}
            onEditProfile={() => setModal({ kind: "crmCustomer", customer: cust })}
            onSaveQuickNote={(notes, segment) =>
              mutate("PATCH", { type: "crmCustomer", email: cust.email, fullName: cust.name, notes, segment }, "CRM note & segment saved ✓")
            }
            onAddTask={(title, dueDate, priority) =>
              mutate("POST", { type: "crmTask", customerEmail: cust.email, title, dueDate, priority }, "Follow-up task added ✓")
            }
            onToggleTask={(task) =>
              mutate("PATCH", { type: "crmTask", id: task.id, done: !task.done }, task.done ? "Task reopened" : "Task completed ✓")
            }
            onDeleteTask={(task) =>
              askDelete("Delete follow-up task?", `“${task.title}” will be removed.`, { type: "crmTask", id: task.id }, "Task deleted")
            }
            onSubscribe={() =>
              mutate("POST", { type: "subscriber", email: cust.email, source: "crm" }, `${cust.email} subscribed ✓`)
            }
            onCreateOrderFor={() =>
              setModal({ kind: "order", mode: "create", prefillCustomer: { email: cust.email, name: cust.name } })
            }
            onInspectOrder={(o) => setModal({ kind: "orderView", order: o })}
          />
        );
      })()}
      {confirm && (
        <ConfirmDialog title={confirm.title} message={confirm.message} confirmLabel={confirm.confirmLabel} busy={busy} onConfirm={runConfirm} onCancel={() => setConfirm(null)} />
      )}
    </div>
  );
}
