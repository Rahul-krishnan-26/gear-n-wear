"use client";

export default function SortSelect({ value, hiddenParams }: { value: string; hiddenParams: Record<string, string> }) {
  return (
    <form method="get" className="flex items-center gap-2 bg-white border border-black/10 rounded-full px-4 py-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-black/50 hidden sm:inline">Sort</span>
      {Object.entries(hiddenParams).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <select
        name="sort"
        defaultValue={value}
        onChange={(e) => (e.target.form as HTMLFormElement).requestSubmit()}
        className="text-sm font-semibold outline-none bg-transparent py-2 pr-2 cursor-pointer"
      >
        <option value="featured">Featured</option>
        <option value="trending">Trending</option>
        <option value="newest">Newest</option>
        <option value="price-asc">Price: Low to High</option>
        <option value="price-desc">Price: High to Low</option>
        <option value="rating">Top Rated</option>
        <option value="name">Name A–Z</option>
      </select>
    </form>
  );
}
