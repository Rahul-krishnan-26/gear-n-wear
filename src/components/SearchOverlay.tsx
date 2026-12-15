"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/utils";

type Result = { id: number; slug: string; name: string; priceCents: number; image: string; category: string; rating: string };

export default function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQ("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (q.trim().length < 2) {
      setSuggestions([]); setResults([]); setTotal(0); setLoading(false);
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((d) => {
          setSuggestions(d.suggestions ?? []);
          setResults(d.products ?? []);
          setTotal(d.total ?? 0);
          setLoading(false);
        })
        .catch(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(t); controller.abort(); };
  }, [q, open]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) {
      onClose();
      router.push(`/shop?search=${encodeURIComponent(q.trim())}`);
    }
  };

  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade" onClick={onClose} />
      <div className="relative bg-[#faf7f5] shadow-2xl animate-pop">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
          <form onSubmit={submit} className="flex items-center gap-3 bg-white border-2 border-black rounded-full px-5 py-1.5">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-black/40"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search tees, collections, vibes..."
              className="flex-1 py-3 text-base sm:text-lg outline-none min-w-0 bg-transparent"
            />
            {loading && <span className="text-xs text-black/40 shrink-0">Searching...</span>}
            <button type="button" onClick={onClose} className="w-9 h-9 rounded-full bg-black text-white grid place-items-center shrink-0">✕</button>
          </form>

          {q.trim().length >= 2 && (
            <div className="mt-6">
              {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-5">
                  {suggestions.map((s) => (
                    <button key={s} onClick={() => setQ(s)} className="text-xs font-medium bg-white border border-black/10 px-3.5 py-2 rounded-full hover:border-black transition">
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {results.length > 0 ? (
                <>
                  <p className="text-xs font-bold uppercase tracking-widest text-black/40 mb-3">{total} result{total !== 1 ? "s" : ""}</p>
                  <div className="space-y-2 max-h-[50vh] overflow-y-auto">
                    {results.map((r) => (
                      <Link key={r.id} href={`/product/${r.slug}`} onClick={onClose} className="flex items-center gap-4 bg-white border border-black/10 rounded-2xl p-3 hover:border-black transition group">
                        <img src={r.image} alt={r.name} className="w-14 h-16 rounded-xl object-cover bg-[#f1ece9] shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm truncate group-hover:underline">{r.name}</p>
                          <p className="text-xs text-black/50">{r.category} · ★ {r.rating}</p>
                        </div>
                        <p className="font-bold text-sm shrink-0">{formatPrice(r.priceCents)}</p>
                      </Link>
                    ))}
                  </div>
                  <button onClick={submit} className="mt-4 w-full text-center text-sm font-bold py-3 rounded-full bg-[#1a1414] text-white hover:bg-black/85 transition">
                    View all results for "{q}"
                  </button>
                </>
              ) : !loading ? (
                <p className="text-center text-black/50 py-8">No matches for "{q}". Try "oversized" or "baby tee".</p>
              ) : null}
            </div>
          )}

          {q.trim().length < 2 && (
            <div className="mt-6 flex flex-wrap gap-2 items-center">
              <span className="text-xs font-bold uppercase tracking-widest text-black/40 mr-1">Popular:</span>
              {["Oversized", "Baby Tee", "Graphic", "Vintage", "New Drops"].map((t) => (
                <button key={t} onClick={() => { onClose(); router.push(`/shop?search=${encodeURIComponent(t)}`); }} className="text-xs font-medium bg-white border border-black/10 px-3.5 py-2 rounded-full hover:border-black transition">
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
