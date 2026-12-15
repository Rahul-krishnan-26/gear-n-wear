"use client";

import { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { CATEGORIES, COLLECTIONS, ALL_COLORS, ALL_SIZES } from "@/lib/data";

type Props = {
  category: string;
  collection: string;
  search: string;
  maxPrice: number;
  colorsParam: string;
  sizesParam: string;
  inStock: boolean;
  activeCount: number;
  categories?: string[];
  collections?: string[];
};

const COLOR_HEX: Record<string, string> = {
  "Washed Black": "#1a1a1a", Ecru: "#e8dcc3", White: "#fff", "Washed Grey": "#9a9a9a", Sage: "#a8b89a", "Baby Pink": "#fce7e7", "Baby Blue": "#a8c8e8",
};

export default function ShopFilters(props: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(props.search);
  const [localPrice, setLocalPrice] = useState(props.maxPrice);

  const push = (overrides: Record<string, string | null>) => {
    const params = new URLSearchParams();
    const base: Record<string, string> = {
      category: props.category !== "All" ? props.category : "",
      collection: props.collection !== "All" ? props.collection : "",
      search: props.search,
      maxPrice: props.maxPrice < 200000 ? String(props.maxPrice) : "",
      colors: props.colorsParam,
      sizes: props.sizesParam,
      inStock: props.inStock ? "1" : "",
    };
    Object.entries({ ...base, ...overrides }).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    router.push(`${pathname}?${params.toString()}`);
  };

  const toggleList = (current: string, value: string) => {
    const arr = current ? current.split(",") : [];
    const next = arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
    return next.join(",");
  };

  const Panel = (
    <div className="space-y-7">
      <form
        onSubmit={(e) => { e.preventDefault(); push({ search: localSearch, page: null }); }}
        className="relative"
      >
        <label className="text-xs font-bold uppercase tracking-[0.16em] text-black/50">Search</label>
        <input
          value={localSearch}
          onChange={(e) => setLocalSearch(e.target.value)}
          placeholder="Search tees..."
          className="mt-2 w-full bg-white border border-black/10 rounded-full pl-10 pr-4 py-3 text-sm outline-none focus:border-black transition"
        />
        <svg className="absolute left-3.5 bottom-3.5 text-black/40" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
      </form>

      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-black/50">Category</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(props.categories ?? CATEGORIES).map((c) => (
            <button key={c} onClick={() => push({ category: c === "All" ? null : c, page: null })} className={`px-4 py-2 rounded-full text-sm font-medium border transition ${props.category === c ? "bg-[#1a1414] text-white border-[#1a1414]" : "bg-white border-black/10 hover:border-black"}`}>
              {c}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-black/50">Collection</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(props.collections ?? COLLECTIONS).map((c) => (
            <button key={c} onClick={() => push({ collection: c === "All" ? null : c, page: null })} className={`px-4 py-2 rounded-full text-sm font-medium border transition ${props.collection === c ? "bg-[#d1322f] text-white border-[#d1322f]" : "bg-white border-black/10 hover:border-black"}`}>
              {c}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-black/50">Color</p>
        <div className="mt-3 space-y-2">
          {ALL_COLORS.map((c) => {
            const active = props.colorsParam.split(",").includes(c);
            return (
              <label key={c} className="flex items-center gap-3 text-sm cursor-pointer group">
                <input type="checkbox" checked={active} onChange={() => push({ colors: toggleList(props.colorsParam, c) || null, page: null })} className="w-4 h-4 accent-black" />
                <span className="w-4 h-4 rounded-full border border-black/15" style={{ background: COLOR_HEX[c] }} />
                <span className="group-hover:underline">{c}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-black/50">Size</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {ALL_SIZES.map((s) => {
            const active = props.sizesParam.split(",").includes(s);
            return (
              <button key={s} onClick={() => push({ sizes: toggleList(props.sizesParam, s) || null, page: null })} className={`w-11 h-11 rounded-full text-sm font-semibold border transition ${active ? "bg-[#1a1414] text-white border-[#1a1414]" : "bg-white border-black/10 hover:border-black"}`}>
                {s}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-black/50">Max price</p>
          <p className="text-sm font-bold">₹{(localPrice / 100).toLocaleString("en-IN")}</p>
        </div>
        <input type="range" min={90000} max={200000} step={5000} value={localPrice} onChange={(e) => setLocalPrice(Number(e.target.value))} onMouseUp={() => push({ maxPrice: localPrice < 200000 ? String(localPrice) : null, page: null })} onTouchEnd={() => push({ maxPrice: localPrice < 200000 ? String(localPrice) : null, page: null })} className="w-full mt-3 accent-black" />
        <div className="flex justify-between text-xs text-black/40"><span>₹900</span><span>₹2,000</span></div>
      </div>

      <label className="flex items-center gap-3 text-sm cursor-pointer">
        <input type="checkbox" checked={props.inStock} onChange={(e) => push({ inStock: e.target.checked ? "1" : null, page: null })} className="w-4 h-4 accent-black" />
        In stock only
      </label>

      {props.activeCount > 0 && (
        <button onClick={() => router.push("/shop")} className="w-full py-3 rounded-full border border-black/15 text-sm font-semibold hover:bg-black hover:text-white transition">
          Clear all filters ({props.activeCount})
        </button>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block">
        <div className="sticky top-32 bg-white/60 border border-black/10 rounded-[24px] p-6">{Panel}</div>
      </aside>
      <div className="lg:hidden mb-4">
        <button onClick={() => setMobileOpen(true)} className="bg-white border border-black/15 px-5 py-3 rounded-full text-sm font-semibold w-full">
          Filters {props.activeCount > 0 && <span className="ml-1 bg-[#d1322f] text-white px-2 py-0.5 rounded-full text-xs">{props.activeCount}</span>}
        </button>
      </div>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-[85%] max-w-sm bg-[#faf7f5] p-6 overflow-y-auto animate-fade">
            <div className="flex justify-between items-center mb-6">
              <p className="font-display font-bold text-xl">Filters</p>
              <button onClick={() => setMobileOpen(false)} className="w-9 h-9 rounded-full border border-black/15 grid place-items-center">✕</button>
            </div>
            {Panel}
          </div>
        </div>
      )}
    </>
  );
}
