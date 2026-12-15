"use client";

import { useEffect } from "react";

export default function AdminErrorView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[super admin] render error:", error);
  }, [error]);

  return (
    <div className="grid min-h-screen place-items-center bg-[#f4f0ee] p-6">
      <div className="w-full max-w-md rounded-[28px] border border-black/10 bg-white p-10 text-center">
        <p className="text-5xl">🛠️</p>
        <h1 className="mt-4 font-display text-2xl font-bold">Something went wrong in Super Admin</h1>
        <p className="mt-2 break-words text-sm text-black/50">{error.message || "Unexpected error"}</p>
        {error.digest && <p className="mt-1 font-mono text-xs text-black/30">ref: {error.digest}</p>}
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={() => reset()} className="rounded-full bg-[#1a1414] px-6 py-3 text-sm font-bold text-white">
            Try again
          </button>
          <a href="/admin" className="rounded-full border border-black/15 px-6 py-3 text-sm font-bold">
            Reload admin
          </a>
        </div>
      </div>
    </div>
  );
}
