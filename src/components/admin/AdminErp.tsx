"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ERP_EXPENSE_CATEGORIES,
  ERP_MOVEMENT_TYPES,
  ERP_PO_STATUSES,
  ERP_SUPPLIER_STATUSES,
  statusLabel,
  type AdminData,
  type AdminErpExpense,
  type AdminErpPurchaseOrder,
  type AdminErpStockMovement,
  type AdminErpSupplier,
  type AdminErpWarehouse,
  type AdminProduct,
} from "./types";
import { EmptyState, Field, FormError, Modal, fmtDate, inputCls, labelCls, money, selectCls, toCents, toDollars } from "./ui";

type ErpView = "overview" | "pos" | "inventory" | "suppliers" | "finance";
type MutateFn = (method: "POST" | "PATCH" | "DELETE", payload: Record<string, unknown>, success: string) => Promise<boolean>;
type AskDeleteFn = (title: string, message: string, payload: Record<string, unknown>, success: string, confirmLabel?: string) => void;

const PO_BADGE: Record<string, string> = {
  draft: "bg-black/10 text-black/70",
  ordered: "bg-sky-100 text-sky-800",
  in_transit: "bg-amber-100 text-amber-800",
  received: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-700",
};

const card = "rounded-2xl border border-black/10 bg-white";
const th = "p-3 font-bold";
const td = "p-3 align-middle";
const btnDark = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#1a1414] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50";
const btnGhost = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-bold transition hover:border-black disabled:opacity-50";
const btnSm = "whitespace-nowrap rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-bold transition hover:border-black hover:bg-black hover:text-white";
const btnSmDark = "whitespace-nowrap rounded-lg bg-[#1a1414] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-black/80";
const btnSmDanger = "whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-600 hover:text-white";

export default function AdminErp({
  data,
  busy,
  onMutate,
  onAskDelete,
  onExportCsv,
}: {
  data: AdminData;
  busy: boolean;
  onMutate: MutateFn;
  onAskDelete: AskDeleteFn;
  onExportCsv: (filename: string, rows: (string | number)[][]) => void;
}) {
  const [view, setView] = useState<ErpView>("overview");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modals
  const [poModal, setPoModal] = useState<{ mode: "create" | "edit"; po?: AdminErpPurchaseOrder; prefillProduct?: AdminProduct } | null>(null);
  const [supplierModal, setSupplierModal] = useState<{ mode: "create" | "edit"; supplier?: AdminErpSupplier } | null>(null);
  const [warehouseModal, setWarehouseModal] = useState<{ mode: "create" | "edit"; warehouse?: AdminErpWarehouse } | null>(null);
  const [adjustModal, setAdjustModal] = useState<{ product?: AdminProduct } | null>(null);
  const [expenseModal, setExpenseModal] = useState<{ mode: "create" | "edit"; expense?: AdminErpExpense } | null>(null);

  const summary = data.erpSummary;
  const suppliers = data.erpSuppliers ?? [];
  const warehouses = data.erpWarehouses ?? [];
  const pos = data.erpPurchaseOrders ?? [];
  const movements = data.erpStockMovements ?? [];
  const expenses = data.erpExpenses ?? [];

  const switchView = (v: ErpView) => {
    setView(v);
    setSearch("");
    setStatusFilter("all");
  };

  const q = search.trim().toLowerCase();

  const filteredPos = useMemo(() => {
    return pos.filter((po) => {
      if (statusFilter !== "all" && po.status !== statusFilter) return false;
      if (q && !`${po.poNumber} ${po.supplierName} ${po.warehouseCode} ${po.notes}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [pos, statusFilter, q]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (statusFilter !== "all" && e.category !== statusFilter) return false;
      if (q && !`${e.title} ${e.vendor} ${e.category} ${e.reference}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [expenses, statusFilter, q]);

  const filteredProducts = useMemo(() => {
    return data.products.filter((p) => {
      if (statusFilter === "low" && !(p.stock > 0 && p.stock < 20)) return false;
      if (statusFilter === "out" && p.stock > 0) return false;
      if (q && !`${p.name} ${p.slug} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.products, statusFilter, q]);

  const lowStockProducts = useMemo(
    () => [...data.products].filter((p) => p.stock < 25).sort((a, b) => a.stock - b.stock),
    [data.products]
  );

  return (
    <div className="space-y-5">
      {/* ERP Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white p-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "overview" as const, label: "Overview & P&L" },
            { id: "pos" as const, label: `Purchase Orders (${pos.length})` },
            { id: "inventory" as const, label: `Inventory & Ledger (${summary.totalUnitsInStock} units)` },
            { id: "suppliers" as const, label: `Suppliers (${suppliers.length}) & Warehouses (${warehouses.length})` },
            { id: "finance" as const, label: `Expenses (${expenses.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => switchView(t.id)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                view === t.id ? "bg-[#1a1414] text-white" : "bg-[#faf7f5] text-black/75 hover:bg-black/10"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAdjustModal({})} className={btnGhost}>
            ± Adjust Stock
          </button>
          <button type="button" onClick={() => setPoModal({ mode: "create" })} className={btnDark}>
            + New Purchase Order
          </button>
        </div>
      </div>

      {/* ==================== 1. OVERVIEW & P&L ==================== */}
      {view === "overview" && (
        <div className="space-y-6">
          {/* Top ERP KPIs */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-2xl bg-[#1a1414] p-4 text-white">
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">Gross Revenue (D2C + B2B)</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-[#fd3c39]">{money(summary.netProfitCents + summary.totalExpensesCents)}</p>
              <p className="mt-0.5 text-xs text-white/60">D2C {money(data.stats.revenueCents)} · B2B {money(summary.netProfitCents + summary.totalExpensesCents - data.stats.revenueCents)}</p>
            </div>
            <div className={`${card} p-4`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Total Expenses &amp; COGS</p>
              <p className="mt-1.5 font-display text-2xl font-bold">{money(summary.totalExpensesCents)}</p>
              <p className="mt-0.5 text-xs text-black/50">
                COGS {money(summary.cogsExpensesCents)} · OpEx {money(summary.opexExpensesCents)}
              </p>
            </div>
            <div className={`${card} p-4`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Net Operating Profit</p>
              <p className={`mt-1.5 font-display text-2xl font-bold ${summary.netProfitCents >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                {money(summary.netProfitCents)}
              </p>
              <p className="mt-0.5 text-xs text-black/50">Net margin: {summary.netMarginPct}%</p>
            </div>
            <div className={`${card} p-4`}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Inventory Valuation</p>
              <p className="mt-1.5 font-display text-2xl font-bold">{money(summary.inventoryRetailCents)}</p>
              <p className="mt-0.5 text-xs text-black/50">
                Est. COGS {money(summary.inventoryCostCents)} · {summary.totalUnitsInStock} units
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Replenishment Queue */}
            <div className={`${card} p-5 lg:col-span-2`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold">Replenishment Queue (Low &amp; Sold-Out SKUs)</h3>
                  <p className="text-xs text-black/50">
                    {summary.openPoCount} active Purchase Order(s) · {summary.incomingUnits} units inbound ({money(summary.openPoSpendCents)})
                  </p>
                </div>
                <button type="button" onClick={() => switchView("pos")} className="text-xs font-bold underline underline-offset-2">
                  View all POs →
                </button>
              </div>
              <div className="mt-4 divide-y divide-black/5">
                {lowStockProducts.length === 0 && (
                  <p className="py-8 text-center text-sm text-black/40">All SKUs have healthy stock levels (25+ units) ✓</p>
                )}
                {lowStockProducts.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={p.images[0]} alt="" className="h-12 w-10 shrink-0 rounded-lg bg-[#f1ece9] object-cover" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{p.name}</p>
                        <p className="text-xs text-black/45">
                          {p.category} · Retail {money(p.priceCents)} · Est. COGS {money(Math.round(p.priceCents * 0.38))}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${p.stock <= 0 ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-800"}`}>
                        {p.stock <= 0 ? "0 in stock" : `${p.stock} left`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPoModal({ mode: "create", prefillProduct: p })}
                        className={btnSmDark}
                      >
                        + Restock PO
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Stock Ledger */}
            <div className={`${card} p-5`}>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">Stock Ledger</h3>
                <button type="button" onClick={() => switchView("inventory")} className="text-xs font-bold underline underline-offset-2">
                  Full ledger
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {movements.length === 0 && <p className="py-6 text-center text-sm text-black/40">No movements logged yet</p>}
                {movements.slice(0, 7).map((m) => (
                  <div key={m.id} className="rounded-xl bg-[#faf7f5] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold">{m.productName}</span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${m.delta >= 0 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
                        {m.delta >= 0 ? `+${m.delta}` : m.delta}
                      </span>
                    </div>
                    <p className="mt-1 text-black/50">
                      {statusLabel(m.type)} · {m.reference || m.warehouseCode} · Bal: {m.balanceAfter}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. PURCHASE ORDERS ==================== */}
      {view === "pos" && (
        <div className="space-y-4">
          <div className={`${card} flex flex-wrap items-center gap-2 p-3`}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search PO #, supplier, warehouse…"
              className={`${inputCls} min-w-[200px] flex-1`}
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selectCls} aria-label="Filter PO status">
              <option value="all">All statuses</option>
              {ERP_PO_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {statusLabel(st)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                onExportCsv("purchase-orders.csv", [
                  ["po_number", "supplier", "warehouse", "status", "expected_date", "total", "items"],
                  ...filteredPos.map((po) => [
                    po.poNumber,
                    po.supplierName,
                    po.warehouseCode,
                    po.status,
                    po.expectedDate,
                    (po.totalCents / 100).toFixed(2),
                    po.items.map((i) => `${i.name} x${i.qty}`).join("; "),
                  ]),
                ])
              }
            >
              Export CSV
            </button>
            <button type="button" onClick={() => setPoModal({ mode: "create" })} className={btnDark}>
              + New PO
            </button>
          </div>

          <div className={`${card} overflow-hidden`}>
            {filteredPos.length === 0 ? (
              <EmptyState
                icon="📦"
                title="No Purchase Orders match"
                text="Create a Purchase Order to replenish stock from your suppliers."
                action={
                  <button type="button" className={btnDark} onClick={() => setPoModal({ mode: "create" })}>
                    + New Purchase Order
                  </button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="admin-table w-full min-w-[920px] text-sm">
                  <thead className="bg-[#faf7f5] text-left text-[11px] uppercase tracking-[0.12em] text-black/45">
                    <tr>
                      <th className={th}>PO #</th>
                      <th className={th}>Supplier &amp; Warehouse</th>
                      <th className={th}>Line Items</th>
                      <th className={th}>Total Cost</th>
                      <th className={th}>ETA / Received</th>
                      <th className={th}>Status</th>
                      <th className={`${th} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {filteredPos.map((po) => {
                      const totalQty = (po.items ?? []).reduce((a, b) => a + b.qty, 0);
                      const canReceive = po.status !== "received" && po.status !== "cancelled";
                      return (
                        <tr key={po.id} className="transition hover:bg-[#faf7f5]">
                          <td className={`${td} font-mono font-bold`}>{po.poNumber}</td>
                          <td className={td}>
                            <p className="font-semibold">{po.supplierName}</p>
                            <p className="text-xs text-black/45">Warehouse: {po.warehouseCode}</p>
                          </td>
                          <td className={td}>
                            <p className="font-semibold">{totalQty} units ({po.items.length} SKU{po.items.length === 1 ? "" : "s"})</p>
                            <p className="max-w-[260px] truncate text-xs text-black/50">
                              {po.items.map((it) => `${it.name} ×${it.qty}`).join(", ")}
                            </p>
                          </td>
                          <td className={`${td} font-bold`}>{money(po.totalCents)}</td>
                          <td className={`${td} text-xs text-black/60`}>
                            {po.receivedAt ? `Received ${fmtDate(po.receivedAt)}` : po.expectedDate ? `ETA ${po.expectedDate}` : fmtDate(po.createdAt)}
                          </td>
                          <td className={td}>
                            <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${PO_BADGE[po.status] ?? "bg-black/5"}`}>
                              {statusLabel(po.status)}
                            </span>
                          </td>
                          <td className={td}>
                            <div className="flex justify-end gap-1.5">
                              {canReceive && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    onMutate(
                                      "PATCH",
                                      { type: "receiveErpPo", id: po.id },
                                      `${po.poNumber} received — stock incremented & COGS logged ✓`
                                    )
                                  }
                                  className="whitespace-nowrap rounded-lg bg-[#d1322f] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#b91c1c] disabled:opacity-50"
                                >
                                  ✓ Receive Stock
                                </button>
                              )}
                              <button type="button" onClick={() => setPoModal({ mode: "edit", po })} className={btnSmDark}>
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onAskDelete("Delete Purchase Order?", `Delete ${po.poNumber} (${po.supplierName})?`, { type: "erpPurchaseOrder", id: po.id }, "Purchase Order deleted")
                                }
                                className={btnSmDanger}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 3. INVENTORY & STOCK LEDGER ==================== */}
      {view === "inventory" && (
        <div className="space-y-6">
          <div className={`${card} flex flex-wrap items-center gap-2 p-3`}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU by product name or category…"
              className={`${inputCls} min-w-[200px] flex-1`}
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selectCls} aria-label="Filter stock level">
              <option value="all">All SKUs ({data.products.length})</option>
              <option value="low">Low stock (&lt;20)</option>
              <option value="out">Sold out (0)</option>
            </select>
            <button type="button" onClick={() => setAdjustModal({})} className={btnDark}>
              ± Log Stock Movement
            </button>
          </div>

          <div className={`${card} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="admin-table w-full min-w-[880px] text-sm">
                <thead className="bg-[#faf7f5] text-left text-[11px] uppercase tracking-[0.12em] text-black/45">
                  <tr>
                    <th className={th}>SKU / Product</th>
                    <th className={th}>On Hand</th>
                    <th className={th}>Retail Price</th>
                    <th className={th}>Est. Unit COGS</th>
                    <th className={th}>Retail Value</th>
                    <th className={th}>Est. Margin</th>
                    <th className={`${th} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {filteredProducts.map((p) => {
                    const estCost = Math.round(p.priceCents * 0.38);
                    const retailVal = Math.max(0, p.stock) * p.priceCents;
                    const costVal = Math.max(0, p.stock) * estCost;
                    return (
                      <tr key={p.id} className="transition hover:bg-[#faf7f5]">
                        <td className={td}>
                          <div className="flex items-center gap-3">
                            <img src={p.images[0]} alt="" className="h-11 w-9 shrink-0 rounded-lg bg-[#f1ece9] object-cover" />
                            <div>
                              <p className="font-semibold">{p.name}</p>
                              <p className="text-xs text-black/40">{p.slug} · {p.category}</p>
                            </div>
                          </div>
                        </td>
                        <td className={td}>
                          <span className={`font-bold ${p.stock <= 0 ? "text-red-600" : p.stock < 20 ? "text-orange-600" : ""}`}>
                            {p.stock} units
                          </span>
                        </td>
                        <td className={td}>{money(p.priceCents)}</td>
                        <td className={`${td} text-black/60`}>{money(estCost)}</td>
                        <td className={`${td} font-bold`}>{money(retailVal)}</td>
                        <td className={`${td} font-semibold text-emerald-700`}>{money(retailVal - costVal)} (62%)</td>
                        <td className={td}>
                          <div className="flex justify-end gap-1.5">
                            <button type="button" onClick={() => setAdjustModal({ product: p })} className={btnSm}>
                              ± Adjust
                            </button>
                            <button type="button" onClick={() => setPoModal({ mode: "create", prefillProduct: p })} className={btnSmDark}>
                              + PO
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Trail Table */}
          <div className={`${card} overflow-hidden`}>
            <div className="flex items-center justify-between border-b border-black/10 p-4">
              <h3 className="font-display text-lg font-bold">Stock Movement Audit Trail ({movements.length})</h3>
              <button
                type="button"
                className={btnGhost}
                onClick={() =>
                  onExportCsv("stock-movements.csv", [
                    ["date", "product", "type", "delta", "balance_after", "reference", "warehouse", "note"],
                    ...movements.map((m) => [m.createdAt, m.productName, m.type, m.delta, m.balanceAfter, m.reference, m.warehouseCode, m.note]),
                  ])
                }
              >
                Export Ledger CSV
              </button>
            </div>
            {movements.length === 0 ? (
              <EmptyState icon="📋" title="No stock movements recorded yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="admin-table w-full min-w-[820px] text-sm">
                  <thead className="bg-[#faf7f5] text-left text-[11px] uppercase tracking-[0.12em] text-black/45">
                    <tr>
                      <th className={th}>Date</th>
                      <th className={th}>Product</th>
                      <th className={th}>Type</th>
                      <th className={th}>Change</th>
                      <th className={th}>Balance</th>
                      <th className={th}>Ref / Warehouse</th>
                      <th className={`${th} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {movements.map((m) => (
                      <tr key={m.id} className="transition hover:bg-[#faf7f5]">
                        <td className={`${td} whitespace-nowrap text-xs text-black/50`}>{fmtDate(m.createdAt)}</td>
                        <td className={`${td} font-semibold`}>{m.productName}</td>
                        <td className={`${td} capitalize text-xs`}>{statusLabel(m.type)}</td>
                        <td className={td}>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${m.delta >= 0 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
                            {m.delta >= 0 ? `+${m.delta}` : m.delta}
                          </span>
                        </td>
                        <td className={`${td} font-bold`}>{m.balanceAfter}</td>
                        <td className={`${td} text-xs text-black/60`}>
                          {m.reference} · {m.warehouseCode}
                          {m.note ? ` — ${m.note}` : ""}
                        </td>
                        <td className={td}>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => onAskDelete("Delete ledger entry?", `Remove movement record #${m.id}?`, { type: "erpStockMovement", id: m.id }, "Ledger entry deleted")}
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
        </div>
      )}

      {/* ==================== 4. SUPPLIERS & WAREHOUSES ==================== */}
      {view === "suppliers" && (
        <div className="space-y-6">
          {/* Suppliers */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold">Suppliers &amp; Manufacturers ({suppliers.length})</h3>
              <button type="button" onClick={() => setSupplierModal({ mode: "create" })} className={btnDark}>
                + New Supplier
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {suppliers.map((sup) => (
                <div key={sup.id} className={`${card} flex flex-col justify-between p-5`}>
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-display text-lg font-bold">{sup.name}</h4>
                        <p className="text-xs text-black/50">{sup.location || "Location not set"}</p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          sup.status === "active" ? "bg-[#d1322f] text-white" : "bg-black/10 text-black/60"
                        }`}
                      >
                        {sup.status}
                      </span>
                    </div>
                    <p className="mt-2 inline-block rounded-lg bg-[#faf7f5] px-2.5 py-1 text-xs font-semibold">{sup.specialty}</p>
                    <div className="mt-3 space-y-1 text-xs text-black/60">
                      <p>
                        Contact: <strong className="text-black">{sup.contactName || "—"}</strong> {sup.email ? `· ${sup.email}` : ""}
                      </p>
                      <p>
                        Lead time: <strong className="text-black">{sup.leadTimeDays} days</strong> · Terms: <strong className="text-black">{sup.paymentTerms}</strong> · Rating: {"★".repeat(sup.rating)}
                      </p>
                    </div>
                    {sup.notes && <p className="mt-2.5 text-xs text-black/50 line-clamp-2">{sup.notes}</p>}
                  </div>
                  <div className="mt-4 flex gap-2 border-t border-black/5 pt-3">
                    <button type="button" onClick={() => setPoModal({ mode: "create" })} className={btnSmDark}>
                      + Create PO
                    </button>
                    <button type="button" onClick={() => setSupplierModal({ mode: "edit", supplier: sup })} className={btnSm}>
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onAskDelete("Delete supplier?", `Remove ${sup.name} from ERP suppliers?`, { type: "erpSupplier", id: sup.id }, "Supplier deleted")}
                      className={btnSmDanger}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Warehouses */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold">Warehouses &amp; 3PL Locations ({warehouses.length})</h3>
              <button type="button" onClick={() => setWarehouseModal({ mode: "create" })} className={btnDark}>
                + New Warehouse
              </button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {warehouses.map((w) => (
                <div key={w.id} className={`${card} flex flex-col justify-between p-5`}>
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold uppercase tracking-wider text-black/45">{w.code}</span>
                        <h4 className="font-display text-lg font-bold">{w.name}</h4>
                        <p className="text-xs text-black/50">{w.address ? `${w.address}, ` : ""}{w.city}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${w.active ? "bg-emerald-100 text-emerald-800" : "bg-black/10 text-black/50"}`}>
                        {w.active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-black/60">
                      Manager: <strong className="text-black">{w.manager || "—"}</strong> · Capacity: <strong className="text-black">{w.capacityUnits.toLocaleString()} units</strong>
                    </p>
                  </div>
                  <div className="mt-4 flex gap-2 border-t border-black/5 pt-3">
                    <button type="button" onClick={() => setWarehouseModal({ mode: "edit", warehouse: w })} className={btnSm}>
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onAskDelete("Delete warehouse?", `Remove ${w.name} (${w.code})?`, { type: "erpWarehouse", id: w.id }, "Warehouse deleted")}
                      className={btnSmDanger}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 5. FINANCE & EXPENSES ==================== */}
      {view === "finance" && (
        <div className="space-y-4">
          <div className={`${card} flex flex-wrap items-center gap-2 p-3`}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expense title, vendor, invoice #…"
              className={`${inputCls} min-w-[200px] flex-1`}
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={selectCls} aria-label="Filter expense category">
              <option value="all">All categories</option>
              {ERP_EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={btnGhost}
              onClick={() =>
                onExportCsv("erp-expenses.csv", [
                  ["date", "title", "category", "vendor", "amount", "reference", "status"],
                  ...filteredExpenses.map((e) => [e.expenseDate, e.title, e.category, e.vendor, (e.amountCents / 100).toFixed(2), e.reference, e.status]),
                ])
              }
            >
              Export CSV
            </button>
            <button type="button" onClick={() => setExpenseModal({ mode: "create" })} className={btnDark}>
              + Record Expense
            </button>
          </div>

          <div className={`${card} overflow-hidden`}>
            {filteredExpenses.length === 0 ? (
              <EmptyState
                icon="💸"
                title="No expenses match"
                action={
                  <button type="button" className={btnDark} onClick={() => setExpenseModal({ mode: "create" })}>
                    + Record Expense
                  </button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="admin-table w-full min-w-[840px] text-sm">
                  <thead className="bg-[#faf7f5] text-left text-[11px] uppercase tracking-[0.12em] text-black/45">
                    <tr>
                      <th className={th}>Expense</th>
                      <th className={th}>Category</th>
                      <th className={th}>Vendor</th>
                      <th className={th}>Amount</th>
                      <th className={th}>Date / Ref</th>
                      <th className={th}>Status</th>
                      <th className={`${th} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {filteredExpenses.map((ex) => (
                      <tr key={ex.id} className="transition hover:bg-[#faf7f5]">
                        <td className={`${td} font-semibold`}>{ex.title}</td>
                        <td className={td}>
                          <span className="rounded-full bg-black/[0.06] px-2.5 py-1 text-xs font-bold">{ex.category}</span>
                        </td>
                        <td className={`${td} text-black/70`}>{ex.vendor || "—"}</td>
                        <td className={`${td} font-bold`}>{money(ex.amountCents)}</td>
                        <td className={`${td} text-xs text-black/50`}>
                          {ex.expenseDate || fmtDate(ex.createdAt)} {ex.reference ? `· ${ex.reference}` : ""}
                        </td>
                        <td className={td}>
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${ex.status === "paid" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                            {ex.status}
                          </span>
                        </td>
                        <td className={td}>
                          <div className="flex justify-end gap-1.5">
                            <button type="button" onClick={() => setExpenseModal({ mode: "edit", expense: ex })} className={btnSmDark}>
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onAskDelete("Delete expense?", `Remove “${ex.title}” (${money(ex.amountCents)})?`, { type: "erpExpense", id: ex.id }, "Expense deleted")}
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
        </div>
      )}

      {/* ==================== MODALS ==================== */}
      {poModal && (
        <PoFormModal
          mode={poModal.mode}
          initial={poModal.po}
          prefillProduct={poModal.prefillProduct}
          suppliers={suppliers}
          warehouses={warehouses}
          products={data.products}
          busy={busy}
          onClose={() => setPoModal(null)}
          onSave={async (payload) => {
            const ok =
              poModal.mode === "edit" && poModal.po
                ? await onMutate("PATCH", { type: "erpPurchaseOrder", id: poModal.po.id, ...payload }, "Purchase Order updated ✓")
                : await onMutate("POST", { type: "erpPurchaseOrder", ...payload }, "Purchase Order created ✓");
            if (ok) setPoModal(null);
            return ok;
          }}
        />
      )}

      {supplierModal && (
        <SupplierFormModal
          mode={supplierModal.mode}
          initial={supplierModal.supplier}
          busy={busy}
          onClose={() => setSupplierModal(null)}
          onSave={async (payload) => {
            const ok =
              supplierModal.mode === "edit" && supplierModal.supplier
                ? await onMutate("PATCH", { type: "erpSupplier", id: supplierModal.supplier.id, ...payload }, "Supplier updated ✓")
                : await onMutate("POST", { type: "erpSupplier", ...payload }, "Supplier created ✓");
            if (ok) setSupplierModal(null);
            return ok;
          }}
        />
      )}

      {warehouseModal && (
        <WarehouseFormModal
          mode={warehouseModal.mode}
          initial={warehouseModal.warehouse}
          busy={busy}
          onClose={() => setWarehouseModal(null)}
          onSave={async (payload) => {
            const ok =
              warehouseModal.mode === "edit" && warehouseModal.warehouse
                ? await onMutate("PATCH", { type: "erpWarehouse", id: warehouseModal.warehouse.id, ...payload }, "Warehouse updated ✓")
                : await onMutate("POST", { type: "erpWarehouse", ...payload }, "Warehouse created ✓");
            if (ok) setWarehouseModal(null);
            return ok;
          }}
        />
      )}

      {adjustModal && (
        <StockAdjustModal
          prefillProduct={adjustModal.product}
          products={data.products}
          warehouses={warehouses}
          busy={busy}
          onClose={() => setAdjustModal(null)}
          onSave={async (payload) => {
            const ok = await onMutate("POST", { type: "erpStockMovement", ...payload }, "Stock adjusted & logged ✓");
            if (ok) setAdjustModal(null);
            return ok;
          }}
        />
      )}

      {expenseModal && (
        <ExpenseFormModal
          mode={expenseModal.mode}
          initial={expenseModal.expense}
          busy={busy}
          onClose={() => setExpenseModal(null)}
          onSave={async (payload) => {
            const ok =
              expenseModal.mode === "edit" && expenseModal.expense
                ? await onMutate("PATCH", { type: "erpExpense", id: expenseModal.expense.id, ...payload }, "Expense updated ✓")
                : await onMutate("POST", { type: "erpExpense", ...payload }, "Expense recorded ✓");
            if (ok) setExpenseModal(null);
            return ok;
          }}
        />
      )}
    </div>
  );
}

/* ==================== PO FORM MODAL ==================== */
function PoFormModal({
  mode,
  initial,
  prefillProduct,
  suppliers,
  warehouses,
  products,
  busy,
  onSave,
  onClose,
}: {
  mode: "create" | "edit";
  initial?: AdminErpPurchaseOrder;
  prefillProduct?: AdminProduct;
  suppliers: AdminErpSupplier[];
  warehouses: AdminErpWarehouse[];
  products: AdminProduct[];
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<boolean>;
  onClose: () => void;
}) {
  const [supplierName, setSupplierName] = useState(initial?.supplierName ?? suppliers[0]?.name ?? "Tiruppur Knit & Dye Mills");
  const [warehouseCode, setWarehouseCode] = useState(initial?.warehouseCode ?? warehouses[0]?.code ?? "MUM-MAIN");
  const [status, setStatus] = useState(initial?.status ?? "ordered");
  const [expectedDate, setExpectedDate] = useState(initial?.expectedDate ?? new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");
  const [items, setItems] = useState<Array<{ productId: number; slug: string; name: string; qty: string; unitCost: string }>>(() => {
    if (initial?.items?.length) {
      return initial.items.map((it) => ({
        productId: it.productId,
        slug: it.slug,
        name: it.name,
        qty: String(it.qty),
        unitCost: toDollars(it.unitCostCents),
      }));
    }
    const seed = prefillProduct ?? products[0];
    return seed
      ? [{ productId: seed.id, slug: seed.slug, name: seed.name, qty: "30", unitCost: toDollars(Math.round(seed.priceCents * 0.38)) }]
      : [];
  });

  const addLine = () => {
    const p = products[0];
    if (!p) return;
    setItems((prev) => [...prev, { productId: p.id, slug: p.slug, name: p.name, qty: "25", unitCost: toDollars(Math.round(p.priceCents * 0.38)) }]);
  };

  const totalCents = items.reduce((s, it) => s + (parseInt(it.qty, 10) || 0) * (toCents(it.unitCost) || 0), 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!supplierName.trim()) return setError("Choose or enter a supplier.");
    if (items.length === 0) return setError("Add at least one product line item.");
    await onSave({
      supplierName: supplierName.trim(),
      warehouseCode,
      status,
      expectedDate,
      notes,
      items: items.map((it) => ({
        productId: it.productId,
        slug: it.slug,
        name: it.name,
        qty: Math.max(1, parseInt(it.qty, 10) || 1),
        unitCostCents: Math.max(0, toCents(it.unitCost) || 1400),
      })),
    });
  };

  return (
    <Modal title={mode === "edit" ? `Edit ${initial?.poNumber}` : "New Purchase Order"} subtitle="Order inventory from a supplier — receive stock in 1 click once delivered" onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-4">
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Supplier *">
            <input list="erp-suppliers-list" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className={inputCls} />
            <datalist id="erp-suppliers-list">
              {suppliers.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </Field>
          <Field label="Destination Warehouse">
            <select value={warehouseCode} onChange={(e) => setWarehouseCode(e.target.value)} className={inputCls}>
              {warehouses.map((w) => (
                <option key={w.id} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
              {warehouses.length === 0 && <option value="MUM-MAIN">LA-MAIN</option>}
            </select>
          </Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
              {ERP_PO_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {statusLabel(st)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Expected Delivery Date">
            <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className={inputCls} />
          </Field>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span className={labelCls}>Line Items *</span>
            <button type="button" onClick={addLine} className="rounded-full bg-[#1a1414] px-3.5 py-1.5 text-xs font-bold text-white">
              + Add SKU
            </button>
          </div>
          <div className="mt-2 space-y-2">
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 items-end gap-2 rounded-2xl border border-black/10 bg-white p-3">
                <div className="col-span-12 sm:col-span-6">
                  <span className={labelCls}>Product</span>
                  <select
                    value={it.slug}
                    onChange={(e) => {
                      const prod = products.find((p) => p.slug === e.target.value);
                      if (!prod) return;
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { productId: prod.id, slug: prod.slug, name: prod.name, qty: row.qty, unitCost: toDollars(Math.round(prod.priceCents * 0.38)) }
                            : row
                        )
                      );
                    }}
                    className={`${inputCls} mt-1`}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.slug}>
                        {p.name} (Stock: {p.stock})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <span className={labelCls}>Qty</span>
                  <input
                    type="number"
                    min={1}
                    value={it.qty}
                    onChange={(e) => setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, qty: e.target.value } : row)))}
                    className={`${inputCls} mt-1`}
                  />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <span className={labelCls}>Unit Cost ($)</span>
                  <input
                    inputMode="decimal"
                    value={it.unitCost}
                    onChange={(e) => setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, unitCost: e.target.value } : row)))}
                    className={`${inputCls} mt-1`}
                  />
                </div>
                <div className="col-span-2 flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="grid h-10 w-10 place-items-center rounded-xl border border-red-200 text-red-600 hover:bg-red-600 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between rounded-xl bg-white px-4 py-3 text-sm font-bold border border-black/10">
            <span>Total PO Cost</span>
            <span>{money(totalCents)}</span>
          </div>
        </div>

        <Field label="Notes">
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Batch notes, dye lot, freight terms…" className={inputCls} />
        </Field>

        <div className="sticky bottom-0 -mx-6 mt-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white">
            {busy ? "Saving…" : mode === "edit" ? "Save PO" : "Create Purchase Order"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ==================== SUPPLIER MODAL ==================== */
function SupplierFormModal({
  mode,
  initial,
  busy,
  onSave,
  onClose,
}: {
  mode: "create" | "edit";
  initial?: AdminErpSupplier;
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<boolean>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [contactName, setContactName] = useState(initial?.contactName ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [specialty, setSpecialty] = useState(initial?.specialty ?? "240gsm Heavyweight Blanks");
  const [leadTimeDays, setLeadTimeDays] = useState(String(initial?.leadTimeDays ?? 14));
  const [paymentTerms, setPaymentTerms] = useState(initial?.paymentTerms ?? "Net 30");
  const [status, setStatus] = useState(initial?.status ?? "active");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Supplier name is required.");
    await onSave({
      name: name.trim(),
      contactName: contactName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      location: location.trim(),
      specialty: specialty.trim(),
      leadTimeDays: Math.max(1, parseInt(leadTimeDays, 10) || 14),
      paymentTerms: paymentTerms.trim(),
      status,
      notes: notes.trim(),
    });
  };

  return (
    <Modal title={mode === "edit" ? `Edit ${initial?.name}` : "New Supplier"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Supplier / Factory Name *" className="sm:col-span-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tiruppur Cotton Mills Pvt. Ltd." className={inputCls} />
          </Field>
          <Field label="Contact Person">
            <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Rajesh Kumar" className={inputCls} />
          </Field>
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="orders@supplier.com" className={inputCls} />
          </Field>
          <Field label="Phone">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className={inputCls} />
          </Field>
          <Field label="City / Country">
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Tiruppur, Tamil Nadu" className={inputCls} />
          </Field>
          <Field label="Specialty" className="sm:col-span-2">
            <input value={specialty} onChange={(e) => setSpecialty(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Lead Time (Days)">
            <input type="number" min={1} value={leadTimeDays} onChange={(e) => setLeadTimeDays(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Payment Terms">
            <input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
              {ERP_SUPPLIER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${inputCls} resize-y`} />
        </Field>
        <div className="sticky bottom-0 -mx-6 mt-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white">
            {busy ? "Saving…" : mode === "edit" ? "Save Supplier" : "Create Supplier"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ==================== WAREHOUSE MODAL ==================== */
function WarehouseFormModal({
  mode,
  initial,
  busy,
  onSave,
  onClose,
}: {
  mode: "create" | "edit";
  initial?: AdminErpWarehouse;
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<boolean>;
  onClose: () => void;
}) {
  const [code, setCode] = useState(initial?.code ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [manager, setManager] = useState(initial?.manager ?? "");
  const [capacityUnits, setCapacityUnits] = useState(String(initial?.capacityUnits ?? 5000));
  const [active, setActive] = useState(initial?.active ?? true);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return setError("Code and warehouse name are required.");
    await onSave({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      city: city.trim(),
      address: address.trim(),
      manager: manager.trim(),
      capacityUnits: Math.max(100, parseInt(capacityUnits, 10) || 5000),
      active,
    });
  };

  return (
    <Modal title={mode === "edit" ? `Edit ${initial?.code}` : "New Warehouse"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code *">
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="BLR-3PL" className={`${inputCls} font-mono uppercase`} />
          </Field>
          <Field label="Warehouse Name *">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Bengaluru Fulfilment Hub" className={inputCls} />
          </Field>
          <Field label="City">
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Bengaluru, Karnataka" className={inputCls} />
          </Field>
          <Field label="Manager">
            <input value={manager} onChange={(e) => setManager(e.target.value)} placeholder="Priya Nair" className={inputCls} />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Capacity (Units)">
            <input type="number" min={100} value={capacityUnits} onChange={(e) => setCapacityUnits(e.target.value)} className={inputCls} />
          </Field>
          <label className="flex cursor-pointer items-center gap-3 self-end rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-black" />
            Active fulfillment location
          </label>
        </div>
        <div className="sticky bottom-0 -mx-6 mt-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white">
            {busy ? "Saving…" : mode === "edit" ? "Save Warehouse" : "Create Warehouse"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ==================== STOCK ADJUSTMENT MODAL ==================== */
function StockAdjustModal({
  prefillProduct,
  products,
  warehouses,
  busy,
  onSave,
  onClose,
}: {
  prefillProduct?: AdminProduct;
  products: AdminProduct[];
  warehouses: AdminErpWarehouse[];
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<boolean>;
  onClose: () => void;
}) {
  const [productId, setProductId] = useState(String(prefillProduct?.id ?? products[0]?.id ?? ""));
  const [movementType, setMovementType] = useState("manual_adjustment");
  const [delta, setDelta] = useState("15");
  const [warehouseCode, setWarehouseCode] = useState(warehouses[0]?.code ?? "MUM-MAIN");
  const [reference, setReference] = useState("COUNT-2026");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const d = parseInt(delta, 10);
    if (!productId) return setError("Choose a product.");
    if (!Number.isFinite(d) || d === 0) return setError("Enter a non-zero quantity adjustment (e.g. +15 or -3).");
    await onSave({
      productId: Number(productId),
      movementType,
      delta: d,
      warehouseCode,
      reference: reference.trim(),
      note: note.trim(),
    });
  };

  return (
    <Modal title="Log Stock Movement" subtitle="Updates live product stock and records an immutable ledger entry" onClose={onClose} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <FormError message={error} />
        <Field label="Product *">
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className={inputCls}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Current: {p.stock})
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Movement Type">
            <select value={movementType} onChange={(e) => setMovementType(e.target.value)} className={inputCls}>
              {ERP_MOVEMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {statusLabel(t)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quantity Delta *" hint="Positive to add, negative to deduct">
            <input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Warehouse">
            <select value={warehouseCode} onChange={(e) => setWarehouseCode(e.target.value)} className={inputCls}>
              {warehouses.map((w) => (
                <option key={w.id} value={w.code}>
                  {w.code}
                </option>
              ))}
              {warehouses.length === 0 && <option value="MUM-MAIN">LA-MAIN</option>}
            </select>
          </Field>
          <Field label="Reference #">
            <input value={reference} onChange={(e) => setReference(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <Field label="Reason / Note">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Cycle count reconciliation, sample pull…" className={inputCls} />
        </Field>
        <div className="sticky bottom-0 -mx-6 mt-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white">
            {busy ? "Recording…" : "Apply Stock Movement"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ==================== EXPENSE MODAL ==================== */
function ExpenseFormModal({
  mode,
  initial,
  busy,
  onSave,
  onClose,
}: {
  mode: "create" | "edit";
  initial?: AdminErpExpense;
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<boolean>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState(initial?.category ?? "Marketing");
  const [vendor, setVendor] = useState(initial?.vendor ?? "");
  const [amount, setAmount] = useState(initial ? toDollars(initial.amountCents) : "5000.00");
  const [reference, setReference] = useState(initial?.reference ?? "");
  const [expenseDate, setExpenseDate] = useState(initial?.expenseDate ?? new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState(initial?.status ?? "paid");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const amountCents = toCents(amount);
    if (!title.trim()) return setError("Expense title is required.");
    if (!Number.isFinite(amountCents) || amountCents <= 0) return setError("Enter a valid rupee amount.");
    await onSave({
      title: title.trim(),
      category,
      vendor: vendor.trim(),
      amountCents,
      reference: reference.trim(),
      expenseDate,
      status,
      notes: notes.trim(),
    });
  };

  return (
    <Modal title={mode === "edit" ? "Edit Expense" : "Record Expense"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Expense Title *" className="sm:col-span-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Instagram Creator Seeding Campaign" className={inputCls} />
          </Field>
          <Field label="Category">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {ERP_EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Amount (₹ INR) *">
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Vendor / Payee">
            <input value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Delhivery / Meta Ads India" className={inputCls} />
          </Field>
          <Field label="Invoice / Reference #">
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="INV-2026-09" className={inputCls} />
          </Field>
          <Field label="Date">
            <input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Payment Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="scheduled">Scheduled</option>
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${inputCls} resize-y`} />
        </Field>
        <div className="sticky bottom-0 -mx-6 mt-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white">
            {busy ? "Saving…" : mode === "edit" ? "Save Expense" : "Record Expense"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
