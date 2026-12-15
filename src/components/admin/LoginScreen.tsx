"use client";

import { useState, type FormEvent } from "react";

export default function LoginScreen({ next = "/admin", demoPassword }: { next?: string; demoPassword?: boolean }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        // Full reload so the server renders the dashboard with the fresh cookie.
        window.location.href = next;
        return;
      }
      setError(data.error || "Something went wrong — please try again.");
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-[#1a1414] px-4 py-12 text-white">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <div className="mx-auto inline-block rounded-2xl bg-white px-5 py-3 shadow-lg">
            <img src="/logo.png" alt="GEAR n WEAR — Everyday Essential" className="h-14 w-auto object-contain" />
          </div>
          <div className="mt-4" />
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#d1322f] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white">
            ★ Super Admin
          </p>
          <p className="mt-5 text-sm text-white/50">Enter the admin password to manage products, orders and customers.</p>
        </div>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <div>
            <label htmlFor="admin-password" className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/40">
              Password
            </label>
            <div className="relative mt-2">
              <input
                id="admin-password"
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                autoFocus
                autoComplete="current-password"
                placeholder="••••••••"
                className={`w-full rounded-xl border bg-white/[0.07] px-4 py-3.5 pr-16 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#d1322f] ${
                  error ? "border-red-500" : "border-white/15"
                }`}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-white/40 hover:text-white"
              >
                {show ? "Hide" : "Show"}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-2 text-sm font-semibold text-red-400">
                ⚠️ {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy || !password}
            className="w-full rounded-full bg-[#d1322f] py-3.5 text-sm font-bold text-white transition hover:bg-[#b91c1c] disabled:opacity-50"
          >
            {busy ? "Checking…" : "Log in"}
          </button>
        </form>

        {demoPassword && (
          <p className="mt-6 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-center text-xs text-white/50">
            Demo store — the password is <button type="button" onClick={() => setPassword("admin")} className="font-mono font-bold text-[#fd3c39] underline underline-offset-2">admin</button>
            <br />
            Set <span className="font-mono text-white/70">ADMIN_PASSWORD</span> in .env to change it.
          </p>
        )}

        <a href="/" className="mt-6 block text-center text-xs font-semibold text-white/35 hover:text-white/70">
          ← Back to the shop
        </a>
      </div>
    </div>
  );
}
