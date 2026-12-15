"use client";

import { useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { COLOR_HEX } from "@/lib/utils";
import {
  ALL_COLORS,
  ALL_SIZES,
  DEFAULT_PRODUCT_IMAGE,
  ORDER_STATUSES,
  statusLabel,
  type AdminMedia,
  type AdminOrder,
  type AdminProduct,
  type AdminPromo,
  type AdminReview,
  type AdminSubscriber,
} from "./types";
import { Field, FormActions, FormError, StatusBadge, inputCls, labelCls, money, selectCls, toCents, toDollars } from "./ui";

type SubmitFn = (payload: Record<string, unknown>) => Promise<boolean>;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Chip({ active, onClick, children, swatch }: { active: boolean; onClick: () => void; children: string; swatch?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
        active ? "border-[#1a1414] bg-[#1a1414] text-white" : "border-black/15 bg-white hover:border-black"
      }`}
    >
      {swatch && <span className="h-3.5 w-3.5 rounded-full border border-black/20" style={{ background: swatch }} />}
      {children}
    </button>
  );
}

/* ================= PRODUCT ================= */
export type ProductFormValues = {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  price: string;
  compareAt: string;
  category: string;
  collection: string;
  colors: string[];
  sizes: string[];
  images: string[];
  badge: string;
  featured: boolean;
  stock: string;
  rating: string;
  reviewCount: string;
  views: string;
};

export function productToForm(p?: AdminProduct | null, duplicate = false): ProductFormValues {
  if (!p) {
    return {
      name: "",
      slug: "",
      tagline: "",
      description: "",
      price: "",
      compareAt: "",
      category: "Oversized",
      collection: "New Drops",
      colors: ["Washed Black"],
      sizes: ["XS", "S", "M", "L", "XL"],
      images: [],
      badge: "",
      featured: false,
      stock: "50",
      rating: "4.80",
      reviewCount: "0",
      views: "0",
    };
  }
  return {
    name: duplicate ? `${p.name} (Copy)` : p.name,
    slug: duplicate ? "" : p.slug,
    tagline: p.tagline ?? "",
    description: p.description,
    price: toDollars(p.priceCents),
    compareAt: p.compareAtCents ? toDollars(p.compareAtCents) : "",
    category: p.category,
    collection: p.collection,
    colors: [...(p.colors ?? [])],
    sizes: [...(p.sizes ?? [])],
    images: [...(p.images ?? [])],
    badge: p.badge ?? "",
    featured: duplicate ? false : p.featured,
    stock: String(p.stock),
    rating: String(p.rating),
    reviewCount: duplicate ? "0" : String(p.reviewCount),
    views: duplicate ? "0" : String(p.views),
  };
}

export function ProductForm({
  initial,
  submitLabel,
  categories,
  collections,
  mediaLibrary = [],
  busy,
  onSubmit,
  onCancel,
}: {
  initial: ProductFormValues;
  submitLabel: string;
  categories: string[];
  collections: string[];
  mediaLibrary?: AdminMedia[];
  busy: boolean;
  onSubmit: SubmitFn;
  onCancel: () => void;
}) {
  const [f, setF] = useState<ProductFormValues>(initial);
  const [error, setError] = useState("");
  const [customColor, setCustomColor] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof ProductFormValues>(k: K, v: ProductFormValues[K]) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (k: "colors" | "sizes", v: string) =>
    setF((p) => ({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] }));
  const colorOptions = useMemo(() => Array.from(new Set([...ALL_COLORS, ...f.colors])), [f.colors]);
  const sizeOptions = useMemo(() => Array.from(new Set([...ALL_SIZES, ...f.sizes])), [f.sizes]);

  const addCustomColor = () => {
    const c = customColor.trim();
    if (!c) return;
    if (!f.colors.includes(c)) set("colors", [...f.colors, c]);
    setCustomColor("");
  };

  const handleFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError("");
    setUploading(true);
    try {
      const fd = new FormData();
      Array.from(fileList).forEach((file) => fd.append("files", file));
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { files?: Array<{ url: string }>; error?: string };
      if (!res.ok || !data.files) {
        setUploadError(data.error || "Couldn't upload image — please try again.");
      } else {
        const urls = data.files.map((x) => x.url);
        setF((prev) => ({ ...prev, images: [...prev.images, ...urls] }));
      }
    } catch {
      setUploadError("Network error while uploading image.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
  };

  const addUrl = () => {
    const u = urlDraft.trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u) && !u.startsWith("/")) {
      setUploadError(`"${u.slice(0, 40)}" isn't a valid image URL (must start with https:// or /).`);
      return;
    }
    setUploadError("");
    setF((prev) => ({ ...prev, images: [...prev.images, u] }));
    setUrlDraft("");
    setShowUrlInput(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (uploading) return setError("Please wait for the image upload to finish.");
    const priceCents = toCents(f.price);
    const compareAtCents = f.compareAt.trim() ? toCents(f.compareAt) : null;
    const stock = parseInt(f.stock, 10);
    const rating = parseFloat(f.rating);
    if (!f.name.trim()) return setError("Product name is required.");
    if (!Number.isFinite(priceCents) || priceCents <= 0) return setError("Enter a valid price, e.g. 1299.00");
    if (compareAtCents !== null && (!Number.isFinite(compareAtCents) || compareAtCents <= 0)) return setError("Compare-at price must be a valid amount.");
    if (!Number.isFinite(stock) || stock < 0) return setError("Stock must be 0 or more.");
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) return setError("Rating must be between 0 and 5.");
    if (f.sizes.length === 0) return setError("Pick at least one size.");
    if (f.colors.length === 0) return setError("Pick at least one color.");
    await onSubmit({
      name: f.name.trim(),
      ...(f.slug.trim() ? { slug: f.slug.trim() } : {}),
      tagline: f.tagline.trim(),
      description: f.description.trim(),
      priceCents,
      compareAtCents,
      category: f.category.trim() || "Oversized",
      collection: f.collection.trim() || "New Drops",
      colors: f.colors,
      sizes: f.sizes,
      images: f.images,
      badge: f.badge.trim(),
      featured: f.featured,
      stock,
      rating,
      reviewCount: Math.max(0, parseInt(f.reviewCount, 10) || 0),
      views: Math.max(0, parseInt(f.views, 10) || 0),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormError message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Product name *" className="sm:col-span-2">
          <input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Main Character Energy Tee" />
        </Field>
        <Field label="URL slug" hint="Leave blank to auto-generate from the name">
          <input className={inputCls} value={f.slug} onChange={(e) => set("slug", e.target.value)} placeholder="main-character-tee" />
        </Field>
        <Field label="Tagline">
          <input className={inputCls} value={f.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Boxy, heavyweight, loud" />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <textarea rows={4} className={`${inputCls} resize-y`} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Fabric, fit, details…" />
        </Field>
        <Field label="Price (₹ INR) *">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-black/40">₹</span>
            <input inputMode="decimal" className={`${inputCls} pl-7`} value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="1299.00" />
          </div>
        </Field>
        <Field label="MRP / Compare-at price (₹)" hint="Optional — shows as a struck-through MRP">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-black/40">₹</span>
            <input inputMode="decimal" className={`${inputCls} pl-7`} value={f.compareAt} onChange={(e) => set("compareAt", e.target.value)} placeholder="1799.00" />
          </div>
        </Field>
        <Field label="Category" hint="Pick one or type a new category">
          <input list="gnw-admin-categories" className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)} />
          <datalist id="gnw-admin-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Collection" hint="Pick one or type a new collection">
          <input list="gnw-admin-collections" className={inputCls} value={f.collection} onChange={(e) => set("collection", e.target.value)} />
          <datalist id="gnw-admin-collections">
            {collections.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Stock *">
          <input type="number" min={0} className={inputCls} value={f.stock} onChange={(e) => set("stock", e.target.value)} />
        </Field>
        <Field label="Badge" hint="e.g. New, Bestseller, Limited, Viral">
          <input list="gnw-admin-badges" className={inputCls} value={f.badge} onChange={(e) => set("badge", e.target.value)} placeholder="None" />
          <datalist id="gnw-admin-badges">
            {["New", "Bestseller", "Trending", "Limited", "Viral", "Sale"].map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </Field>
      </div>

      <Field label="Sizes *">
        <div className="flex flex-wrap gap-2">
          {sizeOptions.map((s) => (
            <Chip key={s} active={f.sizes.includes(s)} onClick={() => toggle("sizes", s)}>
              {s}
            </Chip>
          ))}
        </div>
      </Field>

      <Field label="Colors *">
        <div className="flex flex-wrap gap-2">
          {colorOptions.map((c) => (
            <Chip key={c} active={f.colors.includes(c)} onClick={() => toggle("colors", c)} swatch={COLOR_HEX[c] ?? "#ccc"}>
              {c}
            </Chip>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            className={inputCls}
            value={customColor}
            onChange={(e) => setCustomColor(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomColor();
              }
            }}
            placeholder="Add a custom color (e.g. Forest Green)"
          />
          <button type="button" onClick={addCustomColor} className="shrink-0 rounded-xl border border-black/15 bg-white px-4 text-sm font-bold hover:border-black">
            Add
          </button>
        </div>
      </Field>

      <Field label="Product images" hint="Upload photos from your device — the first photo is shown as the main image. Leave empty for a placeholder.">
        <input
          ref={fileInputRef}
          id="product-image-upload"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          multiple
          aria-label="Upload product images"
          onChange={(e) => handleFiles(e.target.files)}
          className="sr-only"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition ${
            dragOver ? "border-black bg-[#d1322f] text-white/25" : "border-black/20 bg-white hover:border-black"
          }`}
        >
          <p className="text-2xl">{uploading ? "⏳" : "📸"}</p>
          <p className="mt-1.5 text-sm font-bold">{uploading ? "Uploading images…" : "Drop product photos here, or click to browse"}</p>
          <p className="mt-0.5 text-xs text-black/45">PNG, JPG, WebP, GIF, or AVIF · Up to 5 MB each · Select multiple</p>
          <button
            type="button"
            disabled={uploading}
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#1a1414] px-5 py-2 text-xs font-bold text-white transition hover:bg-black/85 disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "+ Upload photos"}
          </button>
        </div>

        {uploadError && (
          <p role="alert" className="mt-2 text-xs font-semibold text-red-600">
            ⚠️ {uploadError}
          </p>
        )}

        {f.images.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {f.images.map((src, i) => (
              <div key={`${src}-${i}`} className="group relative rounded-xl border border-black/10 bg-white p-1.5">
                <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-[#f1ece9]">
                  <img src={src} alt={`Product photo ${i + 1}`} className="h-full w-full object-cover" />
                  {i === 0 && (
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-[#d1322f] px-2 py-0.5 text-[9px] font-bold uppercase text-white shadow">
                      MAIN
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove image ${i + 1}`}
                    onClick={() => set("images", f.images.filter((_, idx) => idx !== i))}
                    className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/75 text-xs font-bold text-white transition hover:bg-red-600"
                  >
                    ✕
                  </button>
                </div>
                {i > 0 && (
                  <button
                    type="button"
                    onClick={() => set("images", [f.images[i], ...f.images.filter((_, idx) => idx !== i)])}
                    className="mt-1.5 w-full rounded-lg border border-black/10 py-1 text-[11px] font-bold text-black/70 transition hover:border-black hover:text-black"
                  >
                    Set main
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-4">
          {!showUrlInput ? (
            <button
              type="button"
              onClick={() => setShowUrlInput(true)}
              className="text-xs font-semibold text-black/45 underline underline-offset-2 hover:text-black"
            >
              Or add image by URL
            </button>
          ) : (
            <div className="mt-2 flex gap-2">
              <input
                className={inputCls}
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addUrl();
                  }
                }}
                placeholder="https://images.pexels.com/…"
                aria-label="Image URL"
              />
              <button type="button" onClick={addUrl} className="shrink-0 rounded-xl border border-black/15 bg-white px-4 text-sm font-bold hover:border-black">
                Add
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUrlInput(false);
                  setUrlDraft("");
                }}
                className="shrink-0 rounded-xl px-3 text-xs font-bold text-black/50 hover:text-black"
              >
                Cancel
              </button>
            </div>
          )}
          {mediaLibrary.length > 0 && !showUrlInput && (
            <button
              type="button"
              onClick={() => setShowLibrary((s) => !s)}
              className="text-xs font-semibold text-black/45 underline underline-offset-2 hover:text-black"
            >
              {showLibrary ? "Hide uploaded library" : `Pick from uploaded library (${mediaLibrary.length})`}
            </button>
          )}
        </div>

        {showLibrary && mediaLibrary.length > 0 && (
          <div className="mt-3 rounded-2xl border border-black/10 bg-white p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-black/45">Uploaded media library — click to attach</p>
            <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {mediaLibrary.slice(0, 18).map((m) => {
                const added = f.images.includes(m.url);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (!added) set("images", [...f.images, m.url]);
                    }}
                    className={`relative overflow-hidden rounded-lg border-2 text-left transition ${
                      added ? "border-[#d1322f] opacity-60" : "border-black/10 hover:border-black"
                    }`}
                  >
                    <img src={m.url} alt={m.filename} className="aspect-square w-full object-cover" />
                    <span className="block truncate px-1 py-0.5 text-[9px] font-medium text-black/60">{m.filename}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Rating (0–5)">
          <input inputMode="decimal" className={inputCls} value={f.rating} onChange={(e) => set("rating", e.target.value)} />
        </Field>
        <Field label="Review count">
          <input type="number" min={0} className={inputCls} value={f.reviewCount} onChange={(e) => set("reviewCount", e.target.value)} />
        </Field>
        <Field label="Views">
          <input type="number" min={0} className={inputCls} value={f.views} onChange={(e) => set("views", e.target.value)} />
        </Field>
      </div>

      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold">
        <input type="checkbox" checked={f.featured} onChange={(e) => set("featured", e.target.checked)} className="h-4 w-4 accent-black" />
        Feature this product on the homepage
      </label>

      <FormActions busy={busy || uploading} submitLabel={uploading ? "Uploading…" : submitLabel} onCancel={onCancel} />
    </form>
  );
}

/* ================= ORDER ================= */
type ItemRow = { key: string; slug: string; name: string; size: string; color: string; qty: string; price: string; image: string };
export type OrderFormValues = {
  email: string;
  fullName: string;
  addressLine: string;
  city: string;
  zip: string;
  country: string;
  shippingMethod: string;
  status: string;
  promoCode: string;
  items: ItemRow[];
  shipping: string;
  discount: string;
  tax: string;
  deductStock: boolean;
};

let rowSeq = 0;
const rowKey = () => `row-${++rowSeq}`;

export function orderToForm(o?: AdminOrder | null): OrderFormValues {
  if (!o) {
    return {
      email: "",
      fullName: "",
      addressLine: "",
      city: "",
      zip: "",
      country: "India",
      shippingMethod: "Standard",
      status: "confirmed",
      promoCode: "",
      items: [],
      shipping: "0.00",
      discount: "0.00",
      tax: "0.00",
      deductStock: true,
    };
  }
  return {
    email: o.email,
    fullName: o.fullName,
    addressLine: o.addressLine,
    city: o.city,
    zip: o.zip,
    country: o.country,
    shippingMethod: o.shippingMethod,
    status: o.status,
    promoCode: o.promoCode ?? "",
    items: (o.items ?? []).map((it) => ({
      key: rowKey(),
      slug: it.slug,
      name: it.name,
      size: it.size,
      color: it.color,
      qty: String(it.qty),
      price: toDollars(it.priceCents),
      image: it.image,
    })),
    shipping: toDollars(o.shippingCents),
    discount: toDollars(o.discountCents),
    tax: toDollars(o.taxCents),
    deductStock: false,
  };
}

export function OrderForm({
  initial,
  mode,
  products,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: OrderFormValues;
  mode: "create" | "edit";
  products: AdminProduct[];
  busy: boolean;
  onSubmit: SubmitFn;
  onCancel: () => void;
}) {
  const [f, setF] = useState<OrderFormValues>(initial);
  const [error, setError] = useState("");
  const set = <K extends keyof OrderFormValues>(k: K, v: OrderFormValues[K]) => setF((p) => ({ ...p, [k]: v }));
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);

  const subtotal = f.items.reduce((s, it) => s + (toCents(it.price) || 0) * (parseInt(it.qty, 10) || 0), 0);
  const discount = Math.max(0, toCents(f.discount) || 0);
  const shipping = Math.max(0, toCents(f.shipping) || 0);
  const tax = Math.max(0, toCents(f.tax) || 0);
  const total = Math.max(0, subtotal - discount) + shipping + tax;

  const updateItem = (key: string, patch: Partial<ItemRow>) =>
    setF((p) => ({ ...p, items: p.items.map((it) => (it.key === key ? { ...it, ...patch } : it)) }));

  const rowFor = (prod: AdminProduct | undefined): ItemRow =>
    prod
      ? {
          key: rowKey(),
          slug: prod.slug,
          name: prod.name,
          image: prod.images[0] ?? "",
          price: toDollars(prod.priceCents),
          size: prod.sizes.includes("M") ? "M" : prod.sizes[0] ?? "M",
          color: prod.colors[0] ?? "Washed Black",
          qty: "1",
        }
      : { key: rowKey(), slug: "", name: "", image: "", price: "0.00", size: "M", color: "Washed Black", qty: "1" };

  const pickProduct = (key: string, slug: string) => {
    const prod = bySlug.get(slug);
    if (!prod) return updateItem(key, { slug });
    const fresh = rowFor(prod);
    updateItem(key, { slug, name: fresh.name, image: fresh.image, price: fresh.price, size: fresh.size, color: fresh.color });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!EMAIL_RE.test(f.email.trim())) return setError("Enter a valid customer email.");
    if (!f.fullName.trim()) return setError("Customer name is required.");
    if (f.items.length === 0) return setError("Add at least one item.");
    for (const it of f.items) {
      if (!it.slug) return setError("Choose a product for every item row.");
      const q = parseInt(it.qty, 10);
      if (!Number.isFinite(q) || q < 1) return setError("Every quantity must be at least 1.");
      const pc = toCents(it.price);
      if (!Number.isFinite(pc) || pc < 0) return setError("Every item price must be a valid amount.");
    }
    await onSubmit({
      email: f.email.trim(),
      fullName: f.fullName.trim(),
      addressLine: f.addressLine.trim(),
      city: f.city.trim(),
      zip: f.zip.trim(),
      country: f.country.trim() || "India",
      shippingMethod: f.shippingMethod,
      status: f.status,
      promoCode: f.promoCode.trim(),
      items: f.items.map((it) => ({
        slug: it.slug,
        name: it.name || bySlug.get(it.slug)?.name || it.slug,
        size: it.size,
        color: it.color,
        qty: parseInt(it.qty, 10),
        priceCents: toCents(it.price),
        image: it.image || bySlug.get(it.slug)?.images[0] || "",
      })),
      subtotalCents: subtotal,
      discountCents: discount,
      shippingCents: shipping,
      taxCents: tax,
      totalCents: total,
      ...(mode === "create" ? { deductStock: f.deductStock } : {}),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormError message={error} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer email *">
          <input type="email" className={inputCls} value={f.email} onChange={(e) => set("email", e.target.value)} placeholder="aarav@email.com" />
        </Field>
        <Field label="Customer name *">
          <input className={inputCls} value={f.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Aarav Sharma" />
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <input className={inputCls} value={f.addressLine} onChange={(e) => set("addressLine", e.target.value)} placeholder="12, Hill Road, Bandra West" />
        </Field>
        <Field label="City">
          <input className={inputCls} value={f.city} onChange={(e) => set("city", e.target.value)} />
        </Field>
        <Field label="PIN Code">
          <input className={inputCls} value={f.zip} onChange={(e) => set("zip", e.target.value)} />
        </Field>
        <Field label="Country">
          <input className={inputCls} value={f.country} onChange={(e) => set("country", e.target.value)} />
        </Field>
        <Field label="Shipping method">
          <select className={inputCls} value={f.shippingMethod} onChange={(e) => set("shippingMethod", e.target.value)}>
            {Array.from(new Set(["Standard", "Express Metro", "Same-Day", "Store Pickup", f.shippingMethod])).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select className={inputCls} value={f.status} onChange={(e) => set("status", e.target.value)}>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Promo code">
          <input className={inputCls} value={f.promoCode} onChange={(e) => set("promoCode", e.target.value.toUpperCase())} placeholder="Optional" />
        </Field>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className={labelCls}>Items *</span>
          <button
            type="button"
            onClick={() => setF((p) => ({ ...p, items: [...p.items, rowFor(products[0])] }))}
            disabled={products.length === 0}
            className="rounded-full bg-[#1a1414] px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
          >
            + Add item
          </button>
        </div>
        <div className="mt-3 space-y-2">
          {f.items.length === 0 && (
            <p className="rounded-xl border border-dashed border-black/20 bg-white px-4 py-6 text-center text-sm text-black/50">No items yet — click “Add item”.</p>
          )}
          {f.items.map((it) => {
            const prod = bySlug.get(it.slug);
            const sizes = Array.from(new Set([...(prod?.sizes?.length ? prod.sizes : ALL_SIZES), it.size].filter(Boolean)));
            const colors = Array.from(new Set([...(prod?.colors?.length ? prod.colors : ALL_COLORS), it.color].filter(Boolean)));
            return (
              <div key={it.key} className="grid grid-cols-12 items-end gap-2 rounded-2xl border border-black/10 bg-white p-3">
                <div className="col-span-12 sm:col-span-5">
                  <span className={labelCls}>Product</span>
                  <select className={`${inputCls} mt-1`} value={it.slug} onChange={(e) => pickProduct(it.key, e.target.value)}>
                    <option value="">Select a product…</option>
                    {!prod && it.slug && <option value={it.slug}>{it.name || it.slug} (removed)</option>}
                    {products.map((p) => (
                      <option key={p.id} value={p.slug}>
                        {p.name} — {money(p.priceCents)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <span className={labelCls}>Size</span>
                  <select className={`${inputCls} mt-1`} value={it.size} onChange={(e) => updateItem(it.key, { size: e.target.value })}>
                    {sizes.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-8 sm:col-span-2">
                  <span className={labelCls}>Color</span>
                  <select className={`${inputCls} mt-1`} value={it.color} onChange={(e) => updateItem(it.key, { color: e.target.value })}>
                    {colors.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-4 sm:col-span-1">
                  <span className={labelCls}>Qty</span>
                  <input type="number" min={1} className={`${inputCls} mt-1 px-2`} value={it.qty} onChange={(e) => updateItem(it.key, { qty: e.target.value })} />
                </div>
                <div className="col-span-6 sm:col-span-1">
                  <span className={labelCls}>Price</span>
                  <input inputMode="decimal" className={`${inputCls} mt-1 px-2`} value={it.price} onChange={(e) => updateItem(it.key, { price: e.target.value })} />
                </div>
                <div className="col-span-2 flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => setF((p) => ({ ...p, items: p.items.filter((x) => x.key !== it.key) }))}
                    className="grid h-10 w-10 place-items-center rounded-xl border border-red-200 text-red-600 hover:bg-red-600 hover:text-white"
                    aria-label="Remove item"
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Shipping (₹)">
            <input inputMode="decimal" className={inputCls} value={f.shipping} onChange={(e) => set("shipping", e.target.value)} />
          </Field>
          <Field label="Discount (₹)">
            <input inputMode="decimal" className={inputCls} value={f.discount} onChange={(e) => set("discount", e.target.value)} />
          </Field>
          <Field label="GST (₹)">
            <div className="flex gap-2">
              <input inputMode="decimal" className={inputCls} value={f.tax} onChange={(e) => set("tax", e.target.value)} />
              <button
                type="button"
                onClick={() => set("tax", (Math.round(Math.max(0, subtotal - discount) * 0.05) / 100).toFixed(2))}
                className="shrink-0 rounded-xl border border-black/15 px-3 text-xs font-bold hover:border-black"
                title="Calculate 5% GST"
              >
                5% GST
              </button>
            </div>
          </Field>
        </div>
        <div className="mt-4 space-y-1.5 border-t border-black/10 pt-3 text-sm">
          <div className="flex justify-between text-black/60">
            <span>Subtotal</span>
            <span>{money(subtotal)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span>−{money(discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-black/60">
            <span>Shipping</span>
            <span>{shipping ? money(shipping) : "Free"}</span>
          </div>
          <div className="flex justify-between text-black/60">
            <span>Tax</span>
            <span>{money(tax)}</span>
          </div>
          <div className="flex justify-between pt-1 text-base font-bold">
            <span>Total</span>
            <span>{money(total)}</span>
          </div>
        </div>
      </div>

      {mode === "create" && (
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold">
          <input type="checkbox" checked={f.deductStock} onChange={(e) => set("deductStock", e.target.checked)} className="h-4 w-4 accent-black" />
          Deduct these items from inventory
        </label>
      )}

      <FormActions busy={busy} submitLabel={mode === "create" ? "Create order" : "Save changes"} onCancel={onCancel} />
    </form>
  );
}

export function OrderDetails({
  order,
  busy,
  onStatus,
  onEdit,
  onDelete,
}: {
  order: AdminOrder;
  busy: boolean;
  onStatus: (status: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const items = order.items ?? [];
  const steps = ORDER_STATUSES.filter((s) => s !== "cancelled");
  const current = steps.indexOf(order.status as (typeof steps)[number]);
  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white p-4">
        <div>
          <span className={labelCls}>Status</span>
          <div className="mt-1.5">
            <StatusBadge status={order.status} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Change to
          <select value={order.status} disabled={busy} onChange={(e) => onStatus(e.target.value)} className={`${selectCls}`}>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {order.status !== "cancelled" && (
        <div className="flex gap-1.5">
          {steps.map((s, i) => (
            <div key={s} className="flex-1">
              <div className={`h-1.5 rounded-full ${i <= current ? "bg-[#1a1414]" : "bg-black/10"}`} />
              <p className={`mt-1.5 text-[10px] font-bold uppercase tracking-wide ${i <= current ? "text-black" : "text-black/30"}`}>{statusLabel(s)}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-black/10 bg-white p-4 text-sm">
          <span className={labelCls}>Customer</span>
          <p className="mt-2 font-semibold">{order.fullName}</p>
          <p className="break-all text-black/60">{order.email}</p>
        </div>
        <div className="rounded-2xl border border-black/10 bg-white p-4 text-sm">
          <span className={labelCls}>Ship to</span>
          <p className="mt-2 text-black/70">
            {order.addressLine || "—"}
            <br />
            {[order.city, order.zip].filter(Boolean).join(", ")}
            <br />
            {order.country}
          </p>
          <p className="mt-1 text-xs text-black/40">{order.shippingMethod} shipping</p>
        </div>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white p-4">
        <span className={labelCls}>Items ({items.length})</span>
        <div className="mt-2 divide-y divide-black/5">
          {items.map((it, i) => (
            <div key={`${it.slug}-${i}`} className="flex items-center gap-3 py-2.5">
              <img
                src={it.image || DEFAULT_PRODUCT_IMAGE}
                alt=""
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
                }}
                className="h-14 w-12 shrink-0 rounded-lg bg-[#f1ece9] object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{it.name}</p>
                <p className="text-xs text-black/50">
                  {it.color} · {it.size} · Qty {it.qty} × {money(it.priceCents)}
                </p>
              </div>
              <p className="text-sm font-bold">{money(it.priceCents * it.qty)}</p>
            </div>
          ))}
          {items.length === 0 && <p className="py-3 text-sm text-black/40">No items on this order.</p>}
        </div>
        <div className="mt-3 space-y-1.5 border-t border-black/10 pt-3 text-sm">
          <div className="flex justify-between text-black/60">
            <span>Subtotal</span>
            <span>{money(order.subtotalCents)}</span>
          </div>
          {order.discountCents > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount{order.promoCode ? ` (${order.promoCode})` : ""}</span>
              <span>−{money(order.discountCents)}</span>
            </div>
          )}
          <div className="flex justify-between text-black/60">
            <span>Shipping</span>
            <span>{order.shippingCents ? money(order.shippingCents) : "Free"}</span>
          </div>
          <div className="flex justify-between text-black/60">
            <span>Tax</span>
            <span>{money(order.taxCents)}</span>
          </div>
          <div className="flex justify-between pt-1 text-base font-bold">
            <span>Total</span>
            <span>{money(order.totalCents)}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onDelete} disabled={busy} className="rounded-full border border-red-200 bg-white px-6 py-3 text-sm font-bold text-red-600 hover:bg-red-600 hover:text-white disabled:opacity-50">
          Delete order
        </button>
        <button type="button" onClick={onEdit} disabled={busy} className="rounded-full bg-[#1a1414] px-6 py-3 text-sm font-bold text-white hover:bg-black/85 disabled:opacity-50">
          Edit order
        </button>
      </div>
    </div>
  );
}

/* ================= REVIEW ================= */
export type ReviewFormValues = { productId: string; author: string; rating: number; title: string; body: string; verified: boolean; helpful: string };

export function reviewToForm(r?: AdminReview | null): ReviewFormValues {
  if (!r) return { productId: "", author: "", rating: 5, title: "", body: "", verified: true, helpful: "0" };
  return { productId: String(r.productId), author: r.author, rating: r.rating, title: r.title, body: r.body, verified: r.verified, helpful: String(r.helpful) };
}

export function ReviewForm({
  initial,
  products,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: ReviewFormValues;
  products: AdminProduct[];
  submitLabel: string;
  busy: boolean;
  onSubmit: SubmitFn;
  onCancel: () => void;
}) {
  const [f, setF] = useState<ReviewFormValues>(initial);
  const [error, setError] = useState("");
  const set = <K extends keyof ReviewFormValues>(k: K, v: ReviewFormValues[K]) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!f.productId) return setError("Choose which product this review is for.");
    if (!f.author.trim()) return setError("Reviewer name is required.");
    if (!f.title.trim()) return setError("Review title is required.");
    if (!f.body.trim()) return setError("Review text is required.");
    await onSubmit({
      productId: Number(f.productId),
      author: f.author.trim(),
      rating: f.rating,
      title: f.title.trim(),
      body: f.body.trim(),
      verified: f.verified,
      helpful: Math.max(0, parseInt(f.helpful, 10) || 0),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Product *">
        <select className={inputCls} value={f.productId} onChange={(e) => set("productId", e.target.value)}>
          <option value="">Select a product…</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reviewer name *">
          <input className={inputCls} value={f.author} onChange={(e) => set("author", e.target.value)} placeholder="Maya R." />
        </Field>
        <Field label="Rating *">
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => set("rating", n)}
                aria-label={`${n} stars`}
                className={`text-2xl leading-none transition ${n <= f.rating ? "text-[#1a1414]" : "text-black/15 hover:text-black/40"}`}
              >
                ★
              </button>
            ))}
            <span className="ml-2 self-center text-sm font-semibold text-black/50">{f.rating}/5</span>
          </div>
        </Field>
      </div>
      <Field label="Title *">
        <input className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="The perfect boxy fit" />
      </Field>
      <Field label="Review *">
        <textarea rows={4} className={`${inputCls} resize-y`} value={f.body} onChange={(e) => set("body", e.target.value)} placeholder="How's the fit, quality, vibe?" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Helpful votes">
          <input type="number" min={0} className={inputCls} value={f.helpful} onChange={(e) => set("helpful", e.target.value)} />
        </Field>
        <label className="flex cursor-pointer items-center gap-3 self-end rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold">
          <input type="checkbox" checked={f.verified} onChange={(e) => set("verified", e.target.checked)} className="h-4 w-4 accent-black" />
          Verified buyer
        </label>
      </div>
      <FormActions busy={busy} submitLabel={submitLabel} onCancel={onCancel} />
    </form>
  );
}

/* ================= PROMO ================= */
export type PromoFormValues = { code: string; kind: string; value: string; minSubtotal: string; maxUses: string; uses: string; active: boolean };

export function promoToForm(p?: AdminPromo | null): PromoFormValues {
  if (!p) return { code: "", kind: "percent", value: "10", minSubtotal: "0.00", maxUses: "", uses: "0", active: true };
  return {
    code: p.code,
    kind: p.type,
    value: p.type === "fixed" ? toDollars(p.value) : String(p.value),
    minSubtotal: toDollars(p.minSubtotalCents),
    maxUses: p.maxUses ? String(p.maxUses) : "",
    uses: String(p.uses),
    active: p.active,
  };
}

export function PromoForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: PromoFormValues;
  submitLabel: string;
  busy: boolean;
  onSubmit: SubmitFn;
  onCancel: () => void;
}) {
  const [f, setF] = useState<PromoFormValues>(initial);
  const [error, setError] = useState("");
  const set = <K extends keyof PromoFormValues>(k: K, v: PromoFormValues[K]) => setF((p) => ({ ...p, [k]: v }));

  const generate = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "GNW";
    for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    set("code", s);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const code = f.code.trim().toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) return setError("Code must be 3–40 characters: letters, numbers, - or _.");
    let value = 0;
    if (f.kind === "percent") {
      value = parseInt(f.value, 10);
      if (!Number.isFinite(value) || value < 1 || value > 100) return setError("Percent off must be between 1 and 100.");
    } else if (f.kind === "fixed") {
      value = toCents(f.value);
      if (!Number.isFinite(value) || value <= 0) return setError("Enter a valid rupee amount off, e.g. 200.00");
    }
    const minSubtotalCents = f.minSubtotal.trim() ? toCents(f.minSubtotal) : 0;
    if (!Number.isFinite(minSubtotalCents) || minSubtotalCents < 0) return setError("Minimum order must be a valid amount.");
    const maxUses = f.maxUses.trim() ? parseInt(f.maxUses, 10) : null;
    if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses < 1)) return setError("Max uses must be 1 or more (or leave blank for unlimited).");
    await onSubmit({ code, promoType: f.kind, value, minSubtotalCents, maxUses, uses: Math.max(0, parseInt(f.uses, 10) || 0), active: f.active });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Code *">
        <div className="flex gap-2">
          <input className={`${inputCls} font-mono font-bold uppercase`} value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="SUMMER20" />
          <button type="button" onClick={generate} className="shrink-0 rounded-xl border border-black/15 bg-white px-4 text-sm font-bold hover:border-black">
            Generate
          </button>
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Discount type">
          <select className={inputCls} value={f.kind} onChange={(e) => set("kind", e.target.value)}>
            <option value="percent">Percentage off</option>
            <option value="fixed">Fixed amount off</option>
            <option value="freeship">Free shipping</option>
          </select>
        </Field>
        {f.kind !== "freeship" ? (
          <Field label={f.kind === "percent" ? "Percent off *" : "Amount off (₹) *"}>
            <input inputMode="decimal" className={inputCls} value={f.value} onChange={(e) => set("value", e.target.value)} placeholder={f.kind === "percent" ? "10" : "200.00"} />
          </Field>
        ) : (
          <div className="self-end rounded-xl border border-black/10 bg-white px-4 py-3 text-sm text-black/60">Shipping becomes free at checkout.</div>
        )}
        <Field label="Minimum order (₹)">
          <input inputMode="decimal" className={inputCls} value={f.minSubtotal} onChange={(e) => set("minSubtotal", e.target.value)} />
        </Field>
        <Field label="Max uses" hint="Leave blank for unlimited">
          <input type="number" min={1} className={inputCls} value={f.maxUses} onChange={(e) => set("maxUses", e.target.value)} />
        </Field>
        <Field label="Times used">
          <input type="number" min={0} className={inputCls} value={f.uses} onChange={(e) => set("uses", e.target.value)} />
        </Field>
        <label className="flex cursor-pointer items-center gap-3 self-end rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold">
          <input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} className="h-4 w-4 accent-black" />
          Active (usable at checkout)
        </label>
      </div>
      <FormActions busy={busy} submitLabel={submitLabel} onCancel={onCancel} />
    </form>
  );
}

/* ================= SUBSCRIBER ================= */
export type SubscriberFormValues = { email: string; source: string };

export function subscriberToForm(s?: AdminSubscriber | null): SubscriberFormValues {
  return s ? { email: s.email, source: s.source } : { email: "", source: "admin" };
}

export function SubscriberForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  initial: SubscriberFormValues;
  submitLabel: string;
  busy: boolean;
  onSubmit: SubmitFn;
  onCancel: () => void;
}) {
  const [f, setF] = useState<SubscriberFormValues>(initial);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!EMAIL_RE.test(f.email.trim())) return setError("Enter a valid email address.");
    await onSubmit({ email: f.email.trim().toLowerCase(), source: f.source.trim() || "admin" });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Email *">
        <input type="email" className={inputCls} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="fan@email.com" />
      </Field>
      <Field label="Source" hint="Where they signed up — footer, homepage, admin, instagram…">
        <input list="gnw-admin-sources" className={inputCls} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} />
        <datalist id="gnw-admin-sources">
          {["admin", "footer", "homepage", "checkout", "instagram", "tiktok"].map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </Field>
      <FormActions busy={busy} submitLabel={submitLabel} onCancel={onCancel} />
    </form>
  );
}
