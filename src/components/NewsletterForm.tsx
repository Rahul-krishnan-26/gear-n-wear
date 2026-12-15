"use client";

import { useState } from "react";

export default function NewsletterForm({ variant = "light", source = "site" }: { variant?: "light" | "dark"; source?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) { setState("error"); setMsg("Enter a valid email"); return; }
    setState("loading");
    try {
      const res = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, source }) });
      const data = await res.json();
      if (res.ok) { setState("done"); setMsg(data.message ?? "You're in!"); }
      else { setState("error"); setMsg(data.error ?? "Something went wrong"); }
    } catch { setState("error"); setMsg("Network error"); }
  };

  if (state === "done") {
    return (
      <div className={`mt-8 max-w-md mx-auto rounded-full px-6 py-4 text-sm font-semibold text-center ${variant === "light" ? "bg-white" : "bg-white/10 border border-white/15"}`}>
        {msg} 🎉
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={submit} className={`mt-8 flex max-w-md mx-auto rounded-full p-1.5 shadow-lg ${variant === "light" ? "bg-white" : "bg-white/10 border border-white/15"}`}>
        <input
          type="email"
          aria-label="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="your@email.com"
          required
          className={`flex-1 px-5 text-sm outline-none min-w-0 bg-transparent ${variant === "dark" ? "placeholder:text-white/40 text-white" : ""}`}
        />
        <button disabled={state === "loading"} className={`px-7 py-3.5 rounded-full text-sm font-bold shrink-0 transition disabled:opacity-60 ${variant === "light" ? "bg-[#1a1414] text-white hover:bg-black/85" : "bg-[#d1322f] text-white hover:bg-[#b91c1c]"}`}>
          {state === "loading" ? "..." : "Join"}
        </button>
      </form>
      {state === "error" && <p className="mt-2 text-xs text-red-600 text-center">{msg}</p>}
    </div>
  );
}
