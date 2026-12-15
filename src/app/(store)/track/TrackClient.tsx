"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { formatPrice } from "@/lib/utils";

type Order = {
  orderNumber: string;
  email: string;
  fullName: string;
  status: string;
  totalCents: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  discountCents: number;
  promoCode: string | null;
  shippingMethod: string;
  city: string;
  country: string;
  items: Array<{ slug: string; name: string; size: string; color: string; qty: number; priceCents: number; image: string }>;
  createdAt: string;
  timeline?: Array<{ id: number; type: string; message: string; actor: string; createdAt: string; toStatus?: string | null }>;
  payment?: { gateway?: string; method: string; status: string; gatewayPaymentId: string; amountCents: number; refundedCents: number } | null;
  invoice?: { invoiceNumber: string; issuedAt: string } | null;
};

const STEPS = ["confirmed", "packed", "shipped", "out_for_delivery", "delivered"];

export default function TrackClient({ initialOrderNumber }: { initialOrderNumber: string }) {
  const { addItem, openCart } = useCart();
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState("");

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setOrder(null);
    setConfirmCancel(false);
    setLoading(true);
    try {
      const qs = new URLSearchParams({ orderNumber: orderNumber.trim(), email: email.trim() });
      const res = await fetch(`/api/orders?${qs}`);
      const data = await res.json();
      if (res.ok) {
        setOrder(data);
      } else {
        setError(data.error ?? "Order not found");
      }
    } catch {
      setError("Network error");
    }
    setLoading(false);
  };

  const handleReorder = (o: Order) => {
    for (const item of o.items) {
      addItem(
        {
          slug: item.slug,
          name: item.name,
          priceCents: item.priceCents,
          image: item.image,
          size: item.size,
          color: item.color,
        },
        item.qty
      );
    }
    openCart();
  };

  const handleCancel = async () => {
    if (!order || cancelling) return;
    setCancelling(true);
    setError("");
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          orderNumber: order.orderNumber,
          email: order.email,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setOrder(data);
        setConfirmCancel(false);
        setNotice(`Order ${data.orderNumber} has been cancelled and stock restored.`);
      } else {
        setError(data.error ?? "Could not cancel order");
      }
    } catch {
      setError("Network error while cancelling");
    }
    setCancelling(false);
  };

  const resumePayment = async () => {
    if (!order || resuming) return;
    setResuming(true);
    setError("");
    try {
      const response = await fetch("/api/payments/razorpay/resume", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: order.orderNumber, email: order.email }),
      });
      const result = await response.json();
      if (result.status === "pending" && result.checkoutUrl) window.location.assign(result.checkoutUrl);
      else if (result.status === "confirmed") setNotice("Payment confirmed. Select Track my order to refresh the status.");
      else setError(result.error || (result.status === "expired" ? "This payment reservation expired. Place a new order." : "Payment is temporarily unavailable."));
    } catch {
      setError("Could not open the payment page. Please try again.");
    } finally {
      setResuming(false);
    }
  };

  const stepIdx = order ? STEPS.indexOf(order.status) : -1;
  const progress = stepIdx >= 0 ? ((stepIdx + 1) / STEPS.length) * 100 : 0;
  const canCancel = order && order.payment?.gateway !== "razorpay" && (order.status === "confirmed" || order.status === "packed");

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
      <p className="text-xs font-bold tracking-[0.22em] uppercase text-black/40 text-center">Order tracking</p>
      <h1 className="mt-2 font-display font-bold text-4xl sm:text-5xl tracking-tight text-center">
        Where&apos;s <span className="font-serif italic font-normal">my tee?</span>
      </h1>
      <p className="mt-3 text-black/50 text-center text-sm">
        Enter your order number and the email used at checkout.
      </p>

      <form onSubmit={lookup} className="mt-8 bg-white border border-black/10 rounded-[24px] p-6 sm:p-8 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold uppercase tracking-wide text-black/50">Order number</label>
            <input
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="GNW-123456"
              className="mt-1.5 w-full border border-black/10 rounded-xl px-4 py-3.5 text-sm outline-none focus:border-black"
            />
          </div>
          <div>
            <label className="text-xs font-bold uppercase tracking-wide text-black/50">Email *</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
              className="mt-1.5 w-full border border-black/10 rounded-xl px-4 py-3.5 text-sm outline-none focus:border-black"
              required
            />
          </div>
        </div>
        <button disabled={loading} className="w-full bg-[#1a1414] text-white py-4 rounded-full font-bold text-sm disabled:opacity-50 hover:bg-black/85 transition">
          {loading ? "Looking up..." : "Track my order"}
        </button>
        {error && <p className="text-sm text-red-600 text-center font-medium">{error}</p>}
        {notice && <p className="text-sm text-emerald-700 text-center font-semibold">{notice}</p>}
      </form>

      {/* Order History List when looking up by email */}
      {order && (
        <div className="mt-8 bg-white border border-black/10 rounded-[24px] p-6 sm:p-8 animate-pop">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <p className="font-display font-bold text-2xl">{order.orderNumber}</p>
              <p className="text-sm text-black/50">{order.fullName} · {order.city}, {order.country}</p>
            </div>
            <span className={`h-fit text-xs font-bold uppercase tracking-wide px-3.5 py-2 rounded-full ${order.status === "cancelled" ? "bg-red-100 text-red-700" : "bg-[#d1322f] text-white"}`}>
              {order.status.replace(/_/g, " ")}
            </span>
          </div>

          {/* Progress */}
          {order.status === "awaiting_payment" && (
            <div className="mt-6 rounded-xl border border-black/10 p-4">
              <p className="mb-3 text-sm text-black/60">Payment confirmation can take a moment. If you already paid, use Track my order to check again.</p>
              <button type="button" disabled={resuming} onClick={resumePayment} className="rounded-full bg-[#1a1414] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                {resuming ? "Opening Razorpay…" : "Resume online payment"}
              </button>
            </div>
          )}
          {stepIdx >= 0 && (
            <div className="mt-8">
              <div className="h-2 bg-black/10 rounded-full overflow-hidden">
                <div className="h-full bg-[#1a1414] rounded-full transition-all duration-700" style={{ width: `${progress}%` }} />
              </div>
              <div className="mt-3 flex justify-between text-[11px] font-semibold uppercase tracking-wide text-black/40">
                {STEPS.map((s, i) => (
                  <span key={s} className={i <= stepIdx ? "text-black" : ""}>{s.replace(/_/g, " ")}</span>
                ))}
              </div>
            </div>
          )}

          <div className="mt-8 space-y-3">
            {order.items.map((item, i) => (
              <Link
                key={i}
                href={`/product/${item.slug}`}
                className="flex gap-4 items-center bg-[#faf7f5] rounded-2xl p-3 hover:bg-[#f1ece9] transition"
              >
                <img src={item.image} alt={item.name} className="w-14 h-16 rounded-xl object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{item.name}</p>
                  <p className="text-xs text-black/50">{item.color} · {item.size} · Qty {item.qty}</p>
                </div>
                <p className="font-bold text-sm">{formatPrice(item.priceCents * item.qty)}</p>
              </Link>
            ))}
          </div>

          <div className="mt-6 pt-5 border-t border-black/10 space-y-2 text-sm">
            <div className="flex justify-between text-black/60"><span>Subtotal</span><span>{formatPrice(order.subtotalCents)}</span></div>
            {order.discountCents > 0 && <div className="flex justify-between text-green-700"><span>Discount {order.promoCode ? `(${order.promoCode})` : ""}</span><span>−{formatPrice(order.discountCents)}</span></div>}
            <div className="flex justify-between text-black/60"><span>Shipping ({order.shippingMethod})</span><span>{order.shippingCents === 0 ? "Free" : formatPrice(order.shippingCents)}</span></div>
            <div className="flex justify-between text-black/60"><span>Tax</span><span>{formatPrice(order.taxCents)}</span></div>
            <div className="flex justify-between font-bold text-base pt-2"><span>Total</span><span>{formatPrice(order.totalCents)}</span></div>
          </div>

          <p className="mt-4 text-xs text-black/40">
            Ordered {new Date(order.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
          </p>

          {/* Payment + GST invoice */}
          {(order.payment || order.invoice) && (
            <div className="mt-6 grid gap-3 sm:grid-cols-2 text-sm">
              {order.payment && (
                <div className="rounded-2xl bg-[#faf7f5] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-black/45">Payment</p>
                  <p className="mt-1 font-bold uppercase">{order.payment.method} · <span className="capitalize">{order.payment.status.replace(/_/g, " ")}</span></p>
                  <p className="text-xs text-black/50 font-mono">{order.payment.gatewayPaymentId}</p>
                  {order.payment.refundedCents > 0 && <p className="mt-1 text-xs font-semibold text-violet-700">Refund of {formatPrice(order.payment.refundedCents)} initiated · 5–7 working days</p>}
                </div>
              )}
              {order.invoice && (
                <div className="rounded-2xl bg-[#faf7f5] p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-black/45">Order document</p>
                    <p className="mt-1 font-bold">{order.invoice.invoiceNumber}</p>
                    <p className="text-xs text-black/50">Issued {new Date(order.invoice.issuedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                  </div>
                  <a href={`/api/orders/invoice?orderNumber=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(order.email)}`} target="_blank" rel="noreferrer" className="shrink-0 rounded-full bg-[#1a1414] px-4 py-2.5 text-xs font-bold text-white hover:bg-black/85">
                    Download ↗
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Timeline */}
          {order.timeline && order.timeline.length > 0 && (
            <div className="mt-6">
              <p className="text-[11px] font-bold uppercase tracking-widest text-black/45">Order timeline</p>
              <ol className="mt-3 space-y-3 border-l-2 border-black/10 pl-4">
                {[...order.timeline].reverse().map((ev) => (
                  <li key={ev.id} className="relative text-sm">
                    <span className="absolute -left-[23px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-[#1a1414]" />
                    <p className="font-semibold">{ev.message}</p>
                    <p className="text-xs text-black/45">{new Date(ev.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} IST · {ev.actor}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Self-service actions: Reorder + Cancel */}
          <div className="mt-6 pt-5 border-t border-black/10 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleReorder(order)}
              className="rounded-full bg-[#1a1414] px-6 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-black/85"
            >
              ↻ Reorder items
            </button>

            {canCancel && !confirmCancel && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="rounded-full border border-red-200 px-5 py-3 text-xs font-bold uppercase tracking-wider text-red-600 transition hover:bg-red-600 hover:text-white"
              >
                Cancel order
              </button>
            )}

            {confirmCancel && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5">
                <span className="text-xs font-semibold text-red-800">Cancel this order?</span>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {cancelling ? "Cancelling…" : "Yes, cancel"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-black/60"
                >
                  Keep
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mt-10 text-center">
        <Link href="/shop" className="font-semibold text-sm link-underline">Keep shopping →</Link>
      </div>
    </div>
  );
}
