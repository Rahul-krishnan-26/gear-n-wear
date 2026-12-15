"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { formatPrice, gstRateForUnitPrice, INDIAN_STATES } from "@/lib/utils";

import { COD_FEE, SHIPPING_OPTIONS, deliveryFee } from "@/lib/checkout";

type Step = 1 | 2 | 3;
export default function CheckoutClient({ freeShippingCents, onlineMode }: {
  freeShippingCents: number;
  onlineMode: "test" | "live" | null;
}) {
  const { items, subtotalCents, clear, count, promo, discountCents, applyPromo, removePromo } = useCart();
  const [promoInput, setPromoInput] = useState("");
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [shippingId, setShippingId] = useState("standard");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "online">("cod");
  const [pendingPayment, setPendingPayment] = useState<{ url?: string; confirmed: boolean } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [confirmedTotal, setConfirmedTotal] = useState(0);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [idemKey] = useState(() => crypto.randomUUID());
  const [form, setForm] = useState({
    email: "",
    phone: "",
    firstName: "",
    lastName: "",
    address: "",
    landmark: "",
    city: "",
    state: "Maharashtra",
    pincode: "",
    country: "India",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const shipping = SHIPPING_OPTIONS.find((s) => s.id === shippingId)!;
  const effectiveSubtotal = subtotalCents - discountCents;
  const shippingCents = deliveryFee(shipping, effectiveSubtotal, freeShippingCents, Boolean(promo?.freeShipping));

  const taxCents = items.reduce((sum, i) => {
    const lineBeforeDiscount = i.priceCents * i.qty;
    const share = subtotalCents > 0 ? lineBeforeDiscount / subtotalCents : 0;
    const lineAfterDiscount = Math.round(effectiveSubtotal * share);
    return sum + Math.round(lineAfterDiscount * gstRateForUnitPrice(i.priceCents));
  }, 0);
  const codFee = paymentMethod === "cod" ? COD_FEE : 0;
  const totalCents = effectiveSubtotal + shippingCents + taxCents + codFee;

  const handlePromo = async () => {
    if (!promoInput.trim()) return;
    setPromoLoading(true);
    setPromoMsg(null);
    const res = await applyPromo(promoInput);
    setPromoMsg(res.ok ? { ok: true, text: "Promo applied!" } : { ok: false, text: res.error ?? "Invalid code" });
    setPromoLoading(false);
    if (res.ok) setPromoInput("");
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: "" }));
  };

  const validateStep1 = () => {
    const er: Record<string, string> = {};
    if (!form.email.includes("@")) er.email = "Enter a valid email";
    if (!/^[6-9]\d{9}$/.test(form.phone.replace(/\D/g, ""))) er.phone = "Enter a valid 10-digit Indian mobile number";
    if (!form.firstName.trim()) er.firstName = "Required";
    if (!form.lastName.trim()) er.lastName = "Required";
    if (!form.address.trim()) er.address = "Required";
    if (!form.city.trim()) er.city = "Required";
    if (!/^[1-9]\d{5}$/.test(form.pincode.trim())) er.pincode = "Enter a valid 6-digit PIN code";
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const placeOrder = async () => {
    if (placing) return;
    setOrderError("");
    setPlacing(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idemKey },
        body: JSON.stringify({
          email: form.email,
          phone: form.phone,
          state: form.state,
          paymentMethod,
          fullName: `${form.firstName} ${form.lastName}`,
          addressLine: `${form.address}${form.landmark ? `, ${form.landmark}` : ""}`,
          city: form.city,
          zip: form.pincode,
          country: form.country,
          shippingId,
          expectedTotalCents: totalCents,
          promoCode: promo?.code ?? null,
          items: items.map((i) => ({
            slug: i.slug,
            size: i.size,
            color: i.color,
            qty: i.qty,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.orderNumber) {
        setConfirmedTotal(typeof data.totalCents === "number" ? data.totalCents : totalCents);
        setOrderNumber(data.orderNumber);
        if (data.checkout) {
          setPendingPayment({ url: data.checkout.checkoutUrl, confirmed: data.checkout.status === "confirmed" });
        }
        clear();
      } else {
        setOrderError(data.error ?? "Something went wrong placing your order. Please try again.");
      }
    } catch {
      setOrderError("Network error — please check your connection and try again.");
    }
    setPlacing(false);
  };

  // Success screen
  if (orderNumber) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:py-24 text-center">
        <div className="w-24 h-24 mx-auto rounded-full bg-[#d1322f] text-white grid place-items-center animate-pop">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#1a1414" strokeWidth="2.5"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <h1 className="mt-8 font-display font-bold text-4xl sm:text-5xl tracking-tight">
          Order <span className="font-serif italic font-normal">{pendingPayment && !pendingPayment.confirmed ? "awaiting payment" : "confirmed!"}</span>
        </h1>
        <p className="mt-4 text-black/60">
          Thanks {form.firstName}. {pendingPayment && !pendingPayment.confirmed
            ? "Complete payment on Razorpay or use your order number and checkout email to resume from tracking."
            : "Keep your order number and checkout email to track delivery."}
        </p>
        <div className="mt-8 bg-white border border-black/10 rounded-[24px] p-6 text-left">
          <div className="flex justify-between text-sm py-2 border-b border-black/5"><span className="text-black/50">Order number</span><span className="font-bold">{orderNumber}</span></div>
          <div className="flex justify-between text-sm py-2 border-b border-black/5"><span className="text-black/50">{pendingPayment ? "Order total" : "Amount payable on delivery"}</span><span className="font-bold">{formatPrice(confirmedTotal)}</span></div>
          <div className="flex justify-between text-sm py-2 border-b border-black/5"><span className="text-black/50">Payment method</span><span className="font-bold">{pendingPayment ? "Online via Razorpay" : "Cash on delivery"}</span></div>
          <div className="flex justify-between text-sm py-2"><span className="text-black/50">Estimated delivery</span><span className="font-bold">{shippingId === "express" ? "1–2 days" : "3–6 days"}</span></div>
        </div>
        {pendingPayment?.url && (
          <a href={pendingPayment.url} className="mt-8 mr-3 inline-block rounded-full bg-[#d1322f] px-8 py-4 text-sm font-bold text-white">
            Continue to Razorpay
          </a>
        )}
        <Link href={`/track?orderNumber=${encodeURIComponent(orderNumber)}`} className="mt-8 mr-3 inline-block rounded-full border px-8 py-4 text-sm font-bold">Track order</Link>
        <Link href="/shop" className="mt-8 inline-block bg-[#1a1414] text-white px-8 py-4 rounded-full font-bold text-sm hover:bg-black/85 transition">
          Continue Shopping
        </Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <p className="text-6xl">🛍️</p>
        <h1 className="mt-6 font-display font-bold text-3xl">Your bag is empty</h1>
        <p className="mt-2 text-black/50">Add some tees before checking out.</p>
        <Link href="/shop" className="mt-6 inline-block bg-[#1a1414] text-white px-8 py-4 rounded-full font-bold text-sm">Shop tees</Link>
      </div>
    );
  }

  const inputCls = (hasErr: boolean) =>
    `w-full border rounded-xl px-4 py-3.5 text-sm outline-none transition bg-white ${hasErr ? "border-red-400" : "border-black/10 focus:border-black"}`;

  const errMsg = (k: string) => (errors[k] ? <p className="text-xs text-red-600 mt-1">{errors[k]}</p> : null);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-tight">
        Checkout <span className="font-serif italic font-normal">— almost yours</span>
      </h1>

      {/* Steps indicator */}
      <div className="mt-8 flex items-center gap-2 sm:gap-4 max-w-lg">
        {[
          { n: 1, label: "Address" },
          { n: 2, label: "Payment" },
          { n: 3, label: "Review" },
        ].map((s, i) => (
          <div key={s.n} className="flex items-center gap-2 sm:gap-4 flex-1 last:flex-none">
            <button
              onClick={() => { if (s.n < step) setStep(s.n as Step); }}
              className={`flex items-center gap-2 shrink-0 ${s.n <= step ? "cursor-pointer" : "cursor-default"}`}
            >
              <span className={`w-8 h-8 rounded-full grid place-items-center text-sm font-bold border-2 transition ${step > s.n ? "bg-[#d1322f] border-[#d1322f] text-white" : step === s.n ? "bg-[#1a1414] text-white border-[#1a1414]" : "border-black/20 text-black/40"}`}>
                {step > s.n ? "✓" : s.n}
              </span>
              <span className={`text-sm font-semibold hidden sm:inline ${step === s.n ? "" : "text-black/40"}`}>{s.label}</span>
            </button>
            {i < 2 && <div className={`flex-1 h-[2px] rounded ${step > s.n ? "bg-[#1a1414]" : "bg-black/10"}`} />}
          </div>
        ))}
      </div>

      <div className="mt-10 grid lg:grid-cols-[1fr_420px] gap-10 items-start">
        {/* Left: form */}
        <div>
          {step === 1 && (
            <div className="space-y-8 animate-fade">
              <section className="bg-white border border-black/10 rounded-[24px] p-6 sm:p-8">
                <h2 className="font-display font-bold text-xl">Contact &amp; delivery address</h2>
                <div className="mt-5 grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-email">Email</label>
                    <input id="checkout-email" value={form.email} onChange={set("email")} placeholder="you@email.com" className={`${inputCls(!!errors.email)} mt-1.5`} />
                    {errMsg("email")}
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-phone">Mobile number</label>
                    <div className="relative mt-1.5">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-black/50">+91</span>
                      <input
                        id="checkout-phone" value={form.phone}
                        onChange={(e) => { setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })); setErrors((er) => ({ ...er, phone: "" })); }}
                        placeholder="98765 43210"
                        inputMode="numeric"
                        className={`${inputCls(!!errors.phone)} pl-12`}
                      />
                    </div>
                    {errMsg("phone")}
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-firstName">First name</label>
                    <input id="checkout-firstName" value={form.firstName} onChange={set("firstName")} placeholder="Aarav" className={`${inputCls(!!errors.firstName)} mt-1.5`} />
                    {errMsg("firstName")}
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-lastName">Last name</label>
                    <input id="checkout-lastName" value={form.lastName} onChange={set("lastName")} placeholder="Sharma" className={`${inputCls(!!errors.lastName)} mt-1.5`} />
                    {errMsg("lastName")}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-address">Flat / House no., Building, Street</label>
                    <input id="checkout-address" value={form.address} onChange={set("address")} placeholder="Flat 402, Sea Breeze Apartments, Hill Road" className={`${inputCls(!!errors.address)} mt-1.5`} />
                    {errMsg("address")}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-landmark">Landmark (optional)</label>
                    <input id="checkout-landmark" value={form.landmark} onChange={set("landmark")} placeholder="Near Bandra Station" className={`${inputCls(false)} mt-1.5`} />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-pincode">PIN code</label>
                    <input
                      id="checkout-pincode" value={form.pincode}
                      onChange={(e) => { setForm((f) => ({ ...f, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })); setErrors((er) => ({ ...er, pincode: "" })); }}
                      placeholder="400050"
                      inputMode="numeric"
                      className={`${inputCls(!!errors.pincode)} mt-1.5`}
                    />
                    {errMsg("pincode")}
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-city">City</label>
                    <input id="checkout-city" value={form.city} onChange={set("city")} placeholder="Mumbai" className={`${inputCls(!!errors.city)} mt-1.5`} />
                    {errMsg("city")}
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-state">State</label>
                    <select id="checkout-state" value={form.state} onChange={set("state")} className={`${inputCls(false)} mt-1.5`}>
                      {INDIAN_STATES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-black/50" htmlFor="checkout-country">Country</label>
                    <input value="India" disabled className={`${inputCls(false)} mt-1.5 bg-black/[0.03]`} />
                  </div>
                </div>
              </section>

              <section className="bg-white border border-black/10 rounded-[24px] p-6 sm:p-8">
                <h2 className="font-display font-bold text-xl">Delivery speed</h2>
                <div className="mt-5 space-y-3">
                  {SHIPPING_OPTIONS.map((opt) => {
                    const price = deliveryFee(opt, effectiveSubtotal, freeShippingCents, Boolean(promo?.freeShipping));
                    const active = shippingId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => setShippingId(opt.id)}
                        className={`w-full flex items-center justify-between gap-4 border-2 rounded-2xl px-5 py-4 text-left transition ${active ? "border-[#1a1414] bg-[#faf7f5]" : "border-black/10 hover:border-black/30"}`}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`w-5 h-5 rounded-full border-2 grid place-items-center ${active ? "border-[#1a1414]" : "border-black/20"}`}>
                            {active && <span className="w-2.5 h-2.5 rounded-full bg-[#1a1414]" />}
                          </span>
                          <div>
                            <p className="font-bold text-sm">{opt.label} <span className="font-normal text-black/50">· {opt.desc}</span></p>
                            {opt.id === "standard" && <p className="text-xs text-green-700 font-medium">{`Free from ${formatPrice(freeShippingCents)}`}</p>}
                          </div>
                        </div>
                        <span className="font-bold text-sm">{price === 0 ? "Free" : formatPrice(price)}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <button
                onClick={() => { if (validateStep1()) setStep(2); }}
                className="w-full sm:w-auto bg-[#1a1414] text-white px-10 py-4 rounded-full font-bold text-sm hover:bg-black/85 transition active:scale-[0.98]"
              >
                Continue to payment →
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-8 animate-fade">
              <section className="bg-white border border-black/10 rounded-[24px] p-6 sm:p-8">
                <h2 className="font-display font-bold text-xl">Payment method</h2>
                <fieldset className="mt-4 space-y-3">
                  <legend className="sr-only">Choose your payment method</legend>
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-black/10 p-4">
                    <input type="radio" className="mt-1" name="payment-method" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} />
                    <span><strong className="block">Cash on delivery</strong><span className="text-sm text-black/60">Pay on delivery. Includes a {formatPrice(COD_FEE)} handling fee.</span></span>
                  </label>
                  {onlineMode && (
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-black/10 p-4">
                      <input type="radio" className="mt-1" name="payment-method" checked={paymentMethod === "online"} onChange={() => setPaymentMethod("online")} />
                      <span><strong className="block">UPI or card via Razorpay{onlineMode === "test" ? " (test mode)" : ""}</strong><span className="text-sm text-black/60">Complete payment on Razorpay’s checkout page.</span></span>
                    </label>
                  )}
                </fieldset>
              </section>

              <div className="flex gap-3">
                <button onClick={() => setStep(1)} className="px-8 py-4 rounded-full border border-black/15 font-bold text-sm hover:bg-black hover:text-white transition">← Back</button>
                <button onClick={() => setStep(3)} className="flex-1 sm:flex-none bg-[#1a1414] text-white px-10 py-4 rounded-full font-bold text-sm hover:bg-black/85 transition active:scale-[0.98]">
                  Review order →
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6 animate-fade">
              <section className="bg-white border border-black/10 rounded-[24px] p-6 sm:p-8">
                <h2 className="font-display font-bold text-xl">Review your order</h2>
                <div className="mt-5 grid sm:grid-cols-2 gap-6 text-sm">
                  <div className="bg-[#faf7f5] rounded-2xl p-5">
                    <div className="flex justify-between items-center">
                      <p className="font-bold">Deliver to</p>
                      <button onClick={() => setStep(1)} className="text-xs underline underline-offset-2 text-black/50">Edit</button>
                    </div>
                    <p className="mt-2 text-black/60 leading-relaxed">
                      {form.firstName} {form.lastName}<br />{form.address}{form.landmark ? `, ${form.landmark}` : ""}<br />{form.city}, {form.state} — {form.pincode}<br />India
                    </p>
                    <p className="mt-2 text-black/40 text-xs">{form.email} · +91 {form.phone}</p>
                  </div>
                  <div className="bg-[#faf7f5] rounded-2xl p-5">
                    <div className="flex justify-between items-center">
                      <p className="font-bold">Payment</p>
                      <button onClick={() => setStep(2)} className="text-xs underline underline-offset-2 text-black/50">Edit</button>
                    </div>
                    <p className="mt-2 text-black/60"><strong className="text-black">{paymentMethod === "online" ? "UPI or card via Razorpay" : "Cash on delivery"}</strong> · {formatPrice(totalCents)} {paymentMethod === "online" ? "online" : "on arrival"}</p>
                    <p className="mt-3 text-black/60">Delivery: <strong className="text-black">{shipping.label}</strong> — {shippingCents === 0 ? "Free" : formatPrice(shippingCents)}</p>
                  </div>
                </div>
              </section>

              <div className="flex flex-col sm:flex-row gap-3">
                <button onClick={() => setStep(2)} className="px-8 py-4 rounded-full border border-black/15 font-bold text-sm hover:bg-black hover:text-white transition">← Back</button>
                <button
                  onClick={placeOrder}
                  disabled={placing}
                  className="flex-1 bg-[#d1322f] text-white px-10 py-4 rounded-full font-bold text-sm hover:bg-[#b91c1c] transition active:scale-[0.98] disabled:opacity-60"
                >
                  {placing ? "Placing order..." : paymentMethod === "online" ? `Continue to online payment — ${formatPrice(totalCents)}` : `Place COD order — ${formatPrice(totalCents)}`}
                </button>
              </div>
              {orderError && (
                <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  ⚠️ {orderError}
                </div>
              )}
              <p className="text-xs text-black/40 text-center sm:text-left">Your order document will be available on the tracking page.</p>
            </div>
          )}
        </div>

        {/* Right: summary */}
        <aside className="lg:sticky lg:top-32">
          <div className="bg-[#1a1414] text-white rounded-[24px] p-6 sm:p-7">
            <h2 className="font-display font-bold text-lg">Order summary <span className="text-white/40 font-normal">({count})</span></h2>
            <div className="mt-5 space-y-4 max-h-[320px] overflow-y-auto pr-1">
              {items.map((i) => (
                <div key={i.key} className="flex gap-3">
                  <div className="w-14 h-16 rounded-xl overflow-hidden bg-white/10 shrink-0">
                    <img src={i.image} alt={i.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold leading-tight truncate">{i.name}</p>
                    <p className="text-xs text-white/50 mt-0.5">{i.color} · {i.size} · Qty {i.qty}</p>
                  </div>
                  <p className="text-sm font-semibold shrink-0">{formatPrice(i.priceCents * i.qty)}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-white/15 space-y-2.5 text-sm">
              <div className="flex justify-between text-white/60"><span>Subtotal</span><span className="text-white">{formatPrice(subtotalCents)}</span></div>
              {discountCents > 0 && <div className="flex justify-between text-[#fd3c39]"><span>Discount ({promo?.code})</span><span>−{formatPrice(discountCents)}</span></div>}
              <div className="flex justify-between text-white/60"><span>Shipping</span><span className="text-white">{shippingCents === 0 ? "Free" : formatPrice(shippingCents)}</span></div>
              {codFee > 0 && <div className="flex justify-between text-white/60"><span>COD handling fee</span><span className="text-white">{formatPrice(codFee)}</span></div>}
              <div className="flex justify-between text-white/60"><span>GST</span><span className="text-white">{formatPrice(taxCents)}</span></div>
              <div className="flex justify-between font-bold text-base pt-3 border-t border-white/15"><span>Total</span><span>{formatPrice(totalCents)}</span></div>
              <p className="text-[11px] text-white/40">Total includes the GST shown above</p>
            </div>
            <div className="mt-5">
              {promo ? (
                <div className="flex items-center justify-between bg-white/10 rounded-xl px-4 py-3">
                  <span className="text-sm font-bold">{promo.code} — {promo.label}</span>
                  <button onClick={removePromo} className="text-xs underline underline-offset-2 text-white/60">Remove</button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <input value={promoInput} onChange={(e) => setPromoInput(e.target.value.toUpperCase())} placeholder="Promo code" className="flex-1 bg-white/10 border border-white/15 rounded-full px-4 py-2.5 text-sm outline-none placeholder:text-white/40 min-w-0" />
                    <button onClick={handlePromo} disabled={promoLoading} className="bg-[#d1322f] text-white px-5 py-2.5 rounded-full text-sm font-bold disabled:opacity-50 shrink-0">{promoLoading ? "..." : "Apply"}</button>
                  </div>
                  {promoMsg && <p className={`text-xs mt-1.5 ${promoMsg.ok ? "text-[#fd3c39]" : "text-red-400"}`}>{promoMsg.text}</p>}
                  
                </>
              )}
            </div>
            <div className="mt-5 flex items-center gap-2 text-xs text-white/40">
              <span className="w-2 h-2 rounded-full bg-[#d1322f] text-white" />
              Pan-India delivery · 15-day easy returns · COD available
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
