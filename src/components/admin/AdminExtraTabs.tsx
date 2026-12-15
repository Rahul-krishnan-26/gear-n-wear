"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { parseNavigation } from "@/lib/navigation";
import type { AdminMedia, AdminStoreSettings } from "./types";
import { EmptyState, Field, FormError, fmtDate, inputCls, toCents, toDollars, type Toast } from "./ui";

export function MediaLibraryTab({
  media,
  query,
  setQuery,
  onRefresh,
  onToast,
  onCreateWithImage,
  onDelete,
}: {
  media: AdminMedia[];
  query: string;
  setQuery: (q: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (kind: Toast["kind"], msg: string) => void;
  onCreateWithImage: (url: string) => void;
  onDelete: (m: AdminMedia) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = media.filter((m) => !query || `${m.filename} ${m.mimeType}`.toLowerCase().includes(query.toLowerCase()));

  const upload = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast("error", data.error || "Upload failed");
      } else {
        onToast("success", `Uploaded ${data.files?.length ?? 1} image(s) ✓`);
        await onRefresh();
      }
    } catch {
      onToast("error", "Network error while uploading");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) upload(e.dataTransfer.files);
  };

  return (
    <div className="space-y-5">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        multiple
        onChange={(e) => upload(e.target.files)}
        className="sr-only"
      />

      {/* Upload dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => !uploading && fileRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
          dragOver ? "border-black bg-[#d1322f] text-white/25" : "border-black/20 bg-white hover:border-black"
        }`}
      >
        <p className="text-3xl">{uploading ? "⏳" : "📸"}</p>
        <p className="mt-2 font-display text-lg font-bold">{uploading ? "Uploading to library…" : "Drop product photos here, or click to upload"}</p>
        <p className="mt-1 text-xs text-black/50">PNG, JPG, WebP, GIF, AVIF · Up to 5 MB each · Stored in PostgreSQL</p>
        <button
          type="button"
          disabled={uploading}
          onClick={(e) => {
            e.stopPropagation();
            fileRef.current?.click();
          }}
          className="mt-4 rounded-full bg-[#1a1414] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-black/85 disabled:opacity-50"
        >
          {uploading ? "Uploading…" : "+ Upload photos"}
        </button>
      </div>

      {/* Search bar */}
      <div className="rounded-2xl border border-black/10 bg-white p-3">
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-black/30">⌕</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search uploaded photos by filename…"
            className={`${inputCls} pl-9`}
            aria-label="Search media"
          />
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-black/10 bg-white">
          <EmptyState
            icon="🖼"
            title={query ? "No photos match" : "No uploaded photos yet"}
            text={query ? "Try another filename." : "Upload product photos above — then attach them to any product."}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {filtered.map((m) => (
            <div key={m.id} className="flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white">
              <div className="relative aspect-[3/4] bg-[#f1ece9]">
                <img src={m.url} alt={m.filename} className="h-full w-full object-cover" loading="lazy" />
                <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                  {Math.max(1, Math.round(m.sizeBytes / 1024))} KB
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between p-3">
                <div>
                  <p className="truncate text-xs font-bold" title={m.filename}>
                    {m.filename}
                  </p>
                  <p className="mt-0.5 text-[11px] text-black/40">{fmtDate(m.createdAt)}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onCreateWithImage(m.url)}
                    className="flex-1 whitespace-nowrap rounded-lg bg-[#1a1414] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-black/80"
                  >
                    + Product
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(m.url);
                        onToast("success", "Image path copied");
                      } catch {
                        onToast("info", m.url);
                      }
                    }}
                    className="rounded-lg border border-black/15 px-2.5 py-1.5 text-[11px] font-bold hover:border-black"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(m)}
                    className="rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-600 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StoreSettingsTab({
  initial,
  busy,
  onSave,
}: {
  initial: AdminStoreSettings;
  busy: boolean;
  onSave: (patch: Partial<AdminStoreSettings>) => Promise<boolean>;
}) {
  const [navigation, setNavigation] = useState(initial.navigation);
  const [announcementText, setAnnouncementText] = useState(initial.announcementText);
  const [heroBadge, setHeroBadge] = useState(initial.heroBadge);
  const [heroTitle, setHeroTitle] = useState(initial.heroTitle);
  const [heroAccent, setHeroAccent] = useState(initial.heroAccent);
  const [heroIntro, setHeroIntro] = useState(initial.heroIntro);
  const [freeShipping, setFreeShipping] = useState(toDollars(initial.freeShippingCents));
  const [flashBannerText, setFlashBannerText] = useState(initial.flashBannerText);
  const [flashBannerActive, setFlashBannerActive] = useState(initial.flashBannerActive);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const freeShippingCents = toCents(freeShipping);
    if (!announcementText.trim()) return setError("Announcement bar text cannot be empty.");
    if (!heroTitle.trim()) return setError("Homepage headline cannot be empty.");
    if (!heroBadge.trim()) return setError("Hero drop badge cannot be empty.");
    if (!Number.isFinite(freeShippingCents) || freeShippingCents < 0) return setError("Enter a valid free-shipping threshold (e.g. 1999.00).");
    const links = parseNavigation(navigation);
    if (!links) return setError("Enter a label and a store path such as /shop for each link.");
    await onSave({
      navigation: links,
      announcementText: announcementText.trim(),
      heroBadge: heroBadge.trim(),
      heroTitle: heroTitle.trim(),
      heroAccent: heroAccent.trim(),
      heroIntro: heroIntro.trim(),
      freeShippingCents,
      flashBannerText: flashBannerText.trim(),
      flashBannerActive,
    });
  };

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6" noValidate>
      <div className="rounded-2xl border border-black/10 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold">Live storefront banners & thresholds</h3>
            <p className="mt-0.5 text-sm text-black/50">Save to update the homepage, header, menus and cart shipping threshold.</p>
          </div>
          <a href="/" target="_blank" rel="noreferrer" className="rounded-full border border-black/15 px-4 py-2 text-xs font-bold hover:border-black">
            Preview storefront ↗
          </a>
        </div>

        <div className="mt-5 space-y-4">
          <FormError message={error} />

          <Field label="Top announcement bar" hint="Shown at the very top of every storefront page">
            <input className={inputCls} value={announcementText} onChange={(e) => setAnnouncementText(e.target.value)} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Hero drop badge" hint="Pill above the main headline on the homepage">
              <input className={inputCls} value={heroBadge} onChange={(e) => setHeroBadge(e.target.value)} />
            </Field>
            <Field label="Free shipping threshold (₹ INR)" hint="Cart progress bar target (e.g. 1999.00)">
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-black/40">₹</span>
                <input inputMode="decimal" className={`${inputCls} pl-7`} value={freeShipping} onChange={(e) => setFreeShipping(e.target.value)} />
              </div>
            </Field>
          </div>

          <fieldset className="space-y-3 rounded-2xl border border-black/10 p-4">
            <legend className="px-2 font-bold">Homepage hero</legend>
            <Field label="Homepage headline" htmlFor="store-hero-title">
              <input id="store-hero-title" className={inputCls} maxLength={48} required value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} />
            </Field>
            <Field label="Headline second line" htmlFor="store-hero-accent" hint="Optional, shown in italic below the headline">
              <input id="store-hero-accent" className={inputCls} maxLength={48} value={heroAccent} onChange={(e) => setHeroAccent(e.target.value)} />
            </Field>
            <Field label="Homepage intro" htmlFor="store-hero-intro" hint="Optional, shown above the Shop buttons">
              <textarea id="store-hero-intro" className={inputCls} rows={3} maxLength={240} value={heroIntro} onChange={(e) => setHeroIntro(e.target.value)} />
            </Field>
          </fieldset>

          <div className="rounded-2xl border border-black/10 bg-[#faf7f5] p-4 space-y-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold">Show promo strip below header</p>
                <p className="text-xs text-black/50">Links shoppers straight to the 3-Tee Pack Builder (/bundles)</p>
              </div>
              <input
                type="checkbox"
                checked={flashBannerActive}
                onChange={(e) => setFlashBannerActive(e.target.checked)}
                className="h-5 w-5 accent-black"
              />
            </label>
            <Field label="Promo strip message">
              <input className={inputCls} value={flashBannerText} onChange={(e) => setFlashBannerText(e.target.value)} />
            </Field>
          </div>
        </div>

        <fieldset className="mt-6 space-y-3 rounded-2xl border border-black/10 p-4">
          <legend className="px-2 font-bold">Navigation menu</legend>
          <p className="text-sm text-black/60">Add, edit or remove links for the desktop and mobile menus. Save to publish your changes.</p>
          {navigation.map((link, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <label className="text-sm font-medium">Label {index + 1}
                <input className={inputCls} maxLength={35} value={link.label}
                  onChange={(e) => setNavigation((links) => links.map((row, i) => i === index ? { ...row, label: e.target.value } : row))} />
              </label>
              <label className="text-sm font-medium">Path {index + 1}
                <input className={inputCls} maxLength={240} placeholder="/shop" value={link.href}
                  onChange={(e) => setNavigation((links) => links.map((row, i) => i === index ? { ...row, href: e.target.value } : row))} />
              </label>
              <button type="button" className="rounded-xl border px-4 py-3 text-sm font-bold" aria-label={`Remove navigation link ${index + 1}`}
                onClick={() => setNavigation((links) => links.filter((_, i) => i !== index))}>Remove</button>
            </div>
          ))}
          <button type="button" disabled={navigation.length >= 12} className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50"
            onClick={() => setNavigation((links) => [...links, { label: "", href: "" }])}>Add link</button>
        </fieldset>

        <div className="mt-6 flex justify-end">
          <button type="submit" disabled={busy} className="rounded-full bg-[#1a1414] px-7 py-3 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50">
            {busy ? "Saving…" : "Save storefront settings"}
          </button>
        </div>
      </div>
    </form>
  );
}
