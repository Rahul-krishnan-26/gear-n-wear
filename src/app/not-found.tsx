export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#faf7f5] px-6 text-center">
      <div>
        <p className="font-display text-[22vw] font-bold leading-none tracking-tighter text-black/[0.07] sm:text-[160px]">404</p>
        <h1 className="-mt-6 font-display text-3xl font-bold sm:text-4xl">
          This page went <span className="font-serif font-normal italic">offline</span>
        </h1>
        <p className="mt-3 text-sm text-black/50">The link may be broken or the product was removed.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href="/" className="rounded-full bg-[#1a1414] px-7 py-3.5 text-sm font-bold text-white">
            Back to the shop
          </a>
          <a href="/shop" className="rounded-full border border-black/15 bg-white px-7 py-3.5 text-sm font-bold">
            Browse all tees
          </a>
        </div>
      </div>
    </div>
  );
}
