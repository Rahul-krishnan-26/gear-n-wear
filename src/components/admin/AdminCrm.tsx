"use client";

import { useState, type FormEvent } from "react";
import {
  CRM_SEGMENTS,
  statusLabel,
  type AdminCrmTask,
  type AdminCustomer,
  type AdminOrder,
  type AdminReview,
} from "./types";
import { EmptyState, Field, FormError, Modal, StatusBadge, fmtDate, inputCls, labelCls, money, selectCls } from "./ui";

const SEGMENT_BADGE: Record<string, string> = {
  VIP: "bg-[#d1322f] text-white",
  Repeat: "bg-emerald-100 text-emerald-800",
  Influencer: "bg-purple-100 text-purple-800",
  New: "bg-sky-100 text-sky-800",
  "At Risk": "bg-orange-100 text-orange-800",
  Lead: "bg-amber-100 text-amber-800",
  Regular: "bg-black/5 text-black/70",
};

export function SegmentBadge({ segment }: { segment: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${SEGMENT_BADGE[segment] ?? "bg-black/5 text-black/70"}`}>
      {segment}
    </span>
  );
}

/* ==================== CREATE / EDIT CRM CONTACT MODAL ==================== */
export function CrmCustomerModal({
  initial,
  busy,
  onSave,
  onClose,
}: {
  initial?: AdminCustomer | null;
  busy: boolean;
  onSave: (payload: Record<string, unknown>) => Promise<boolean>;
  onClose: () => void;
}) {
  const isEdit = Boolean(initial);
  const [email, setEmail] = useState(initial?.email ?? "");
  const [fullName, setFullName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [instagram, setInstagram] = useState(initial?.instagram ?? "");
  const [segment, setSegment] = useState(initial?.segment ?? "VIP");
  const [tags, setTags] = useState((initial?.tags ?? []).join(", "));
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [subscribe, setSubscribe] = useState(initial?.subscribed ?? true);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError("Enter a valid customer email address.");
    }
    const ok = await onSave({
      email: email.trim().toLowerCase(),
      fullName: fullName.trim(),
      phone: phone.trim(),
      instagram: instagram.trim().replace(/^@+/, ""),
      segment,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      notes: notes.trim(),
      subscribe,
    });
    if (ok) onClose();
  };

  return (
    <Modal
      title={isEdit ? `Edit CRM profile · ${initial?.name || initial?.email}` : "New CRM customer"}
      subtitle={isEdit ? "Update segment, tags, social handle & internal notes" : "Add a VIP, influencer, wholesale buyer, or lead"}
      onClose={onClose}
      size="md"
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email *">
            <input
              type="email"
              disabled={isEdit}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ananya@email.com"
              className={inputCls}
            />
          </Field>
          <Field label="Full name">
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ananya Rao" className={inputCls} />
          </Field>
          <Field label="Phone">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98200 12345" className={inputCls} />
          </Field>
          <Field label="Instagram / TikTok handle">
            <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@mayastyle" className={inputCls} />
          </Field>
          <Field label="CRM Segment">
            <select value={segment} onChange={(e) => setSegment(e.target.value)} className={inputCls}>
              {CRM_SEGMENTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tags" hint="Comma separated (e.g. Size M, Mumbai Local, Seeding)">
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="VIP, Size M, Early Access" className={inputCls} />
          </Field>
        </div>

        <Field label="Internal CRM notes" hint="Fit preferences, gifting history, support context">
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Prefers 240gsm boxy oversized in Washed Black. Sent SS26 Lookbook seeding pack…"
            className={`${inputCls} resize-y`}
          />
        </Field>

        {!isEdit && (
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold">
            <input type="checkbox" checked={subscribe} onChange={(e) => setSubscribe(e.target.checked)} className="h-4 w-4 accent-black" />
            Also subscribe to the drop newsletter
          </label>
        )}

        <div className="sticky bottom-0 -mx-6 mt-6 flex justify-end gap-3 border-t border-black/10 bg-[#faf7f5] px-6 py-4">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-full border border-black/15 bg-white px-6 py-3 text-sm font-bold">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white hover:bg-black/85 disabled:opacity-50">
            {busy ? "Saving…" : isEdit ? "Save CRM profile" : "Create customer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ==================== CUSTOMER 360° PROFILE MODAL ==================== */
export function Customer360Modal({
  customer,
  orders,
  reviews,
  tasks,
  busy,
  onClose,
  onEditProfile,
  onSaveQuickNote,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onSubscribe,
  onCreateOrderFor,
  onInspectOrder,
}: {
  customer: AdminCustomer;
  orders: AdminOrder[];
  reviews: AdminReview[];
  tasks: AdminCrmTask[];
  busy: boolean;
  onClose: () => void;
  onEditProfile: () => void;
  onSaveQuickNote: (notes: string, segment: string) => Promise<boolean>;
  onAddTask: (title: string, dueDate: string, priority: string) => Promise<boolean>;
  onToggleTask: (task: AdminCrmTask) => Promise<boolean>;
  onDeleteTask: (task: AdminCrmTask) => void;
  onSubscribe: () => Promise<boolean>;
  onCreateOrderFor: () => void;
  onInspectOrder: (o: AdminOrder) => void;
}) {
  const [noteDraft, setNoteDraft] = useState(customer.notes);
  const [segmentDraft, setSegmentDraft] = useState(customer.segment);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskPriority, setTaskPriority] = useState("normal");

  const customerOrders = orders.filter((o) => o.email.toLowerCase() === customer.email.toLowerCase());
  const customerReviews = reviews.filter((r) => r.author.toLowerCase() === customer.name.toLowerCase());
  const customerTasks = tasks.filter((t) => t.customerEmail.toLowerCase() === customer.email.toLowerCase());

  // Favorite products & sizes bought
  const itemCounts = new Map<string, number>();
  const sizeCounts = new Map<string, number>();
  for (const o of customerOrders) {
    if (o.status === "cancelled") continue;
    for (const it of o.items ?? []) {
      itemCounts.set(it.name, (itemCounts.get(it.name) ?? 0) + it.qty);
      sizeCounts.set(it.size, (sizeCounts.get(it.size) ?? 0) + it.qty);
    }
  }
  const topSize = [...sizeCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
  const topItems = [...itemCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);

  const submitTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const ok = await onAddTask(taskTitle.trim(), taskDue, taskPriority);
    if (ok) {
      setTaskTitle("");
      setTaskDue("");
      setTaskPriority("normal");
    }
  };

  return (
    <Modal
      title={customer.name || customer.email}
      subtitle={`${customer.email}${customer.phone ? ` · ${customer.phone}` : ""}${customer.instagram ? ` · @${customer.instagram}` : ""}`}
      onClose={onClose}
      size="lg"
    >
      <div className="space-y-6 pb-6">
        {/* Top KPI strip + Quick Segment & Actions */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-[#1a1414] p-4 text-white">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">Lifetime Value</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#fd3c39]">{money(customer.totalCents)}</p>
            <p className="mt-0.5 text-xs text-white/60">{customer.orders} order{customer.orders === 1 ? "" : "s"}</p>
          </div>
          <div className="rounded-2xl border border-black/10 bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Avg Order</p>
            <p className="mt-1 font-display text-2xl font-bold">{money(customer.aovCents)}</p>
            <p className="mt-0.5 text-xs text-black/50">Top size: {topSize}</p>
          </div>
          <div className="rounded-2xl border border-black/10 bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Segment</p>
            <div className="mt-1.5">
              <SegmentBadge segment={customer.segment} />
            </div>
            <p className="mt-1.5 text-xs text-black/50">{customer.subscribed ? "✓ Newsletter" : "Not subscribed"}</p>
          </div>
          <div className="rounded-2xl border border-black/10 bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Follow-ups</p>
            <p className="mt-1 font-display text-2xl font-bold">{customerTasks.filter((t) => !t.done).length} open</p>
            <p className="mt-0.5 text-xs text-black/50">{customerTasks.length} total tasks</p>
          </div>
        </div>

        {/* Action bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onEditProfile} className="rounded-full bg-[#1a1414] px-4 py-2 text-xs font-bold text-white hover:bg-black/85">
            Edit full profile
          </button>
          <button type="button" onClick={onCreateOrderFor} className="rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-bold hover:border-black">
            + Create order for customer
          </button>
          {!customer.subscribed && (
            <button type="button" disabled={busy} onClick={onSubscribe} className="rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-bold hover:border-black">
              + Subscribe to newsletter
            </button>
          )}
          {customer.tags.length > 0 && (
            <div className="ml-auto flex flex-wrap gap-1.5">
              {customer.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-black/[0.06] px-2.5 py-1 text-[11px] font-bold text-black/70">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Notes & Segment quick-update */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={labelCls}>CRM Notes &amp; Segment</span>
            <select
              value={segmentDraft}
              onChange={(e) => setSegmentDraft(e.target.value)}
              aria-label="Customer segment"
              className={selectCls}
            >
              {CRM_SEGMENTS.map((s) => (
                <option key={s} value={s}>
                  Segment: {s}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Add private CRM notes about this customer (sizing, VIP perks, support history)…"
            className={`${inputCls} resize-y`}
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => onSaveQuickNote(noteDraft, segmentDraft)}
              className="rounded-full bg-[#1a1414] px-5 py-2 text-xs font-bold text-white hover:bg-black/85 disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save note & segment"}
            </button>
          </div>
        </div>

        {/* Follow-up Tasks */}
        <div className="rounded-2xl border border-black/10 bg-white p-4 space-y-3">
          <span className={labelCls}>Follow-up tasks &amp; reminders</span>
          <form onSubmit={submitTask} className="grid gap-2 sm:grid-cols-12">
            <input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Send VIP early-access code for Friday drop…"
              aria-label="Follow-up task title"
              className={`${inputCls} sm:col-span-6`}
            />
            <input
              type="date"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              aria-label="Task due date"
              className={`${inputCls} sm:col-span-3`}
            />
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value)}
              aria-label="Task priority"
              className={`${inputCls} sm:col-span-2`}
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
            <button type="submit" disabled={busy || !taskTitle.trim()} className="rounded-xl bg-[#1a1414] px-3 py-2.5 text-xs font-bold text-white disabled:opacity-40 sm:col-span-1">
              Add
            </button>
          </form>

          <div className="divide-y divide-black/5">
            {customerTasks.length === 0 && <p className="py-3 text-xs text-black/40">No follow-up tasks yet.</p>}
            {customerTasks.map((t) => (
              <div key={t.id} className="flex items-center gap-3 py-2.5">
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() => onToggleTask(t)}
                  aria-label={`Mark "${t.title}" done`}
                  className="h-4 w-4 accent-black"
                />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${t.done ? "line-through text-black/40" : ""}`}>{t.title}</p>
                  <p className="text-[11px] text-black/45">
                    {t.priority === "high" ? "🔴 High priority · " : ""}
                    {t.dueDate ? `Due ${t.dueDate}` : "No due date"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteTask(t)}
                  className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Favorite Pieces */}
        {topItems.length > 0 && (
          <div className="rounded-2xl border border-black/10 bg-white p-4">
            <span className={labelCls}>Most purchased tees</span>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {topItems.map(([name, qty]) => (
                <span key={name} className="rounded-full bg-[#faf7f5] border border-black/10 px-3.5 py-1.5 text-xs font-semibold">
                  {name} <strong className="ml-1 text-black/60">×{qty}</strong>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Order History Timeline */}
        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <span className={labelCls}>Order history ({customerOrders.length})</span>
          <div className="mt-2 divide-y divide-black/5">
            {customerOrders.length === 0 && <p className="py-4 text-sm text-black/40">No orders placed yet.</p>}
            {customerOrders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <button type="button" onClick={() => onInspectOrder(o)} className="font-bold underline-offset-2 hover:underline">
                    {o.orderNumber}
                  </button>
                  <span className="ml-2 text-xs text-black/45">{fmtDate(o.createdAt)}</span>
                  <p className="text-xs text-black/55">
                    {(o.items ?? []).map((it) => `${it.name} (${it.size}) ×${it.qty}`).join(", ") || "—"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={o.status} />
                  <span className="font-bold">{money(o.totalCents)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reviews left by customer */}
        {customerReviews.length > 0 && (
          <div className="rounded-2xl border border-black/10 bg-white p-4">
            <span className={labelCls}>Reviews posted ({customerReviews.length})</span>
            <div className="mt-2 divide-y divide-black/5">
              {customerReviews.map((r) => (
                <div key={r.id} className="py-2.5 text-sm">
                  <p className="font-semibold">
                    {r.rating}★ — {r.title} <span className="text-xs font-normal text-black/45">on {r.productName}</span>
                  </p>
                  <p className="text-xs text-black/60">{r.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ==================== GLOBAL CRM TASKS QUEUE ==================== */
export function CrmTasksQueue({
  tasks,
  busy,
  onToggleTask,
  onDeleteTask,
  onOpenCustomer,
}: {
  tasks: AdminCrmTask[];
  busy: boolean;
  onToggleTask: (t: AdminCrmTask) => Promise<boolean>;
  onDeleteTask: (t: AdminCrmTask) => void;
  onOpenCustomer: (email: string) => void;
}) {
  const openTasks = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);

  if (tasks.length === 0) {
    return (
      <div className="rounded-2xl border border-black/10 bg-white">
        <EmptyState
          icon="✅"
          title="No CRM follow-up tasks yet"
          text="Open any customer's 360° profile to create a follow-up task or VIP reminder."
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-black/10 bg-white p-5">
        <h3 className="font-display text-lg font-bold">Open follow-ups ({openTasks.length})</h3>
        <div className="mt-3 divide-y divide-black/5">
          {openTasks.length === 0 && <p className="py-4 text-sm text-black/40">All caught up ✓</p>}
          {openTasks.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 py-3">
              <input
                type="checkbox"
                checked={t.done}
                disabled={busy}
                onChange={() => onToggleTask(t)}
                aria-label={`Complete "${t.title}"`}
                className="h-4 w-4 accent-black"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.title}</p>
                <p className="text-xs text-black/50">
                  For{" "}
                  <button type="button" onClick={() => onOpenCustomer(t.customerEmail)} className="font-bold underline underline-offset-2">
                    {t.customerEmail}
                  </button>
                  {t.dueDate ? ` · Due ${t.dueDate}` : ""}
                  {t.priority === "high" ? " · 🔴 High" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDeleteTask(t)}
                className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </div>

      {doneTasks.length > 0 && (
        <div className="rounded-2xl border border-black/10 bg-white p-5 opacity-75">
          <h3 className="font-display text-base font-bold text-black/60">Completed ({doneTasks.length})</h3>
          <div className="mt-2 divide-y divide-black/5">
            {doneTasks.slice(0, 10).map((t) => (
              <div key={t.id} className="flex items-center gap-3 py-2 text-sm">
                <input type="checkbox" checked={t.done} disabled={busy} onChange={() => onToggleTask(t)} className="h-4 w-4 accent-black" />
                <span className="flex-1 line-through text-black/45">{t.title}</span>
                <span className="text-xs text-black/40">{t.customerEmail}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
