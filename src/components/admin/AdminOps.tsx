"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, fmtDate, fmtTime, inputCls, money } from "./ui";

type Notif = { id: number; channel: string; recipient: string; template: string; subject: string; body: string; status: string; attempts: number; lastError: string; sentAt: string | null; createdAt: string };
type Audit = { id: number; actor: string; action: string; entity: string; entityId: string; summary: string; ip: string; createdAt: string };
type Hook = { id: number; url: string; events: string[]; secret: string; active: boolean; lastStatus: number | null; lastFiredAt: string | null; failures: number };
type Pay = { id: number; orderNumber: string; method: string; gateway: string; gatewayPaymentId: string; amountCents: number; status: string; refundedCents: number; createdAt: string };
type OpsData = {
  notifications: Notif[];
  auditLogs: Audit[];
  webhooks: Hook[];
  payments: Pay[];
  stats: { queued: number; sent: number; failed: number; captured_cents: number; pending_cod_cents: number; refunded_cents: number; invoices: number };
  env: {
    emailProvider: string;
    googleScriptUrl?: string;
    googleScriptSource?: "env" | "admin" | "none";
    googleScriptSecretSet?: boolean;
    googleScriptReady?: boolean;
    smsProvider: string;
    cronSecretSet: boolean;
    adminLogin: boolean;
  };
};

const card = "rounded-2xl border border-black/10 bg-white";
const btnDark = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#1a1414] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-black/85 disabled:opacity-50";
const btnGhost = "inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-bold transition hover:border-black disabled:opacity-50";
const btnSm = "whitespace-nowrap rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-bold transition hover:border-black hover:bg-black hover:text-white";
const btnSmDanger = "whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-600 hover:text-white";
const th = "p-3 font-bold";
const td = "p-3 align-middle";
const theadCls = "bg-[#faf7f5] text-left text-[11px] uppercase tracking-[0.12em] text-black/45";

const STATUS: Record<string, string> = {
  queued: "bg-amber-100 text-amber-800",
  sent: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-700",
  captured: "bg-emerald-100 text-emerald-800",
  collected: "bg-emerald-100 text-emerald-800",
  pending_cod: "bg-amber-100 text-amber-800",
  refunded: "bg-violet-100 text-violet-800",
};

export default function AdminOps({ onToast }: { onToast: (kind: "success" | "error" | "info", msg: string) => void }) {
  const [data, setData] = useState<OpsData | null>(null);
  const [view, setView] = useState<"queue" | "email" | "payments" | "audit" | "webhooks" | "jobs">("queue");
  const [busy, setBusy] = useState(false);
  const [hookUrl, setHookUrl] = useState("");
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [jobOut, setJobOut] = useState<string>("");
  const [loadError, setLoadError] = useState("");
  const [gasUrl, setGasUrl] = useState("");
  const [gasSecret, setGasSecret] = useState("");
  const [testTo, setTestTo] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/ops", { cache: "no-store" });
      if (r.ok) {
        const j: OpsData = await r.json();
        setLoadError("");
        setData(j);
        setGasUrl((prev) => prev || j.env.googleScriptUrl || "");
      } else {
        setLoadError("Operations could not load. Check your admin session and database connection.");
      }
    } catch {
      setLoadError("Operations could not load. Check your connection and retry.");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const post = async (payload: Record<string, unknown>, success: string) => {
    setBusy(true);
    try {
      const r = await fetch("/api/ops", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        onToast("error", j.error || "Request failed");
        return null;
      }
      if (success) onToast("success", success);
      await load();
      return j;
    } catch {
      onToast("error", "Network error. Check your connection and retry.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const runJob = async (job: string) => {
    setBusy(true);
    setJobOut("");
    try {
      const r = await fetch(`/api/cron?job=${job}`, { cache: "no-store" });
      const j = await r.json();
      setJobOut(JSON.stringify(j, null, 2));
      onToast(r.ok ? "success" : "error", r.ok ? `Job "${job}" completed` : j.error || "Job failed");
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!data && loadError) return <div role="alert" className={`${card} p-8`}>{loadError} <button type="button" className={btnSm} onClick={load}>Retry</button></div>;
  if (!data) return <div className={`${card} p-10 text-center text-black/50`}>Loading operations console…</div>;
  const s = data.stats;

  return (
    <div className="space-y-5">
      {/* Health strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {[
          { label: "Payments captured", value: money(s.captured_cents) },
          { label: "COD pending", value: money(s.pending_cod_cents) },
          { label: "Refunded", value: money(s.refunded_cents) },
          { label: "GST invoices", value: String(s.invoices) },
          { label: "Queue", value: `${s.queued} queued`, sub: `${s.sent} sent · ${s.failed} failed` },
          { label: "Email provider", value: data.env.emailProvider },
          { label: "SMS provider", value: data.env.smsProvider },
        ].map((k) => (
          <div key={k.label} className={`${card} p-3.5`}>
            <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">{k.label}</p>
            <p className="mt-1 truncate font-display text-lg font-bold">{k.value}</p>
            {k.sub && <p className="text-[11px] text-black/50">{k.sub}</p>}
          </div>
        ))}
      </div>

      <div className={`${card} flex flex-wrap items-center justify-between gap-2 p-3`}>
        <div className="flex flex-wrap gap-1.5">
          {([
            ["queue", `Notification queue (${data.notifications.length})`],
            ["email", "Google Script Email"],
            ["payments", `Payments (${data.payments.length})`],
            ["audit", `Audit log (${data.auditLogs.length})`],
            ["webhooks", `Webhooks (${data.webhooks.length})`],
            ["jobs", "Background jobs"],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setView(id)} className={`rounded-full px-4 py-2 text-xs font-bold transition ${view === id ? "bg-[#1a1414] text-white" : "bg-[#faf7f5] text-black/75 hover:bg-black/10"}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={load} className={btnGhost}>↻ Refresh</button>
          <button type="button" disabled={busy} onClick={async () => { const result = await post({ action: "processQueue" }, ""); if (result) onToast(result.failed ? "error" : "info", `${result.sent} sent · ${result.failed} failed · ${result.waitingForSetup} waiting for provider setup`); }} className={btnDark}>▶ Send queued now</button>
        </div>
      </div>

      {view === "queue" && (
        <div className={`${card} overflow-hidden`}>
          {data.notifications.length === 0 ? (
            <EmptyState icon="✉" title="No notifications yet" text="Order confirmations, shipping updates and alerts queue here, then a worker delivers them." />
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-table w-full min-w-[900px] text-sm">
                <thead className={theadCls}><tr><th className={th}>When</th><th className={th}>Channel</th><th className={th}>Recipient</th><th className={th}>Template / Subject</th><th className={th}>Status</th><th className={`${th} text-right`}>Actions</th></tr></thead>
                <tbody className="divide-y divide-black/5">
                  {data.notifications.map((n) => (
                    <tr key={n.id} className="hover:bg-[#faf7f5]">
                      <td className={`${td} whitespace-nowrap text-xs text-black/50`}>{fmtDate(n.createdAt)} {fmtTime(n.createdAt)}</td>
                      <td className={td}><span className="rounded-full bg-black/[0.06] px-2.5 py-1 text-[11px] font-bold uppercase">{n.channel}</span></td>
                      <td className={`${td} max-w-[200px] truncate`}>{n.recipient}</td>
                      <td className={`${td} max-w-[360px]`}><p className="truncate font-semibold">{n.subject || n.template}</p><p className="truncate text-xs text-black/45">{n.body.slice(0, 120)}</p>{n.lastError && <p className="truncate text-xs text-red-600">{n.lastError}</p>}</td>
                      <td className={td}><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS[n.status] ?? "bg-black/5"}`}>{n.status}</span><span className="ml-1 text-[11px] text-black/40">×{n.attempts}</span></td>
                      <td className={td}><div className="flex justify-end gap-1.5">{n.status === "failed" && <button type="button" onClick={() => post({ action: "retryNotification", id: n.id }, "Requeued")} className={btnSm}>Retry</button>}<button type="button" onClick={() => { navigator.clipboard?.writeText(n.body).catch(() => {}); onToast("info", "Message copied"); }} className={btnSm}>Copy</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === "email" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={`${card} p-5 space-y-4`}>
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d1322f] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                Google Apps Script Relay
              </span>
              <h3 className="mt-2 font-display text-lg font-bold">Connect Gmail / Google Workspace</h3>
              <p className="text-xs text-black/55">
                Deploy <code className="font-mono">google-apps-script/Code.gs</code> as a Web App on <code className="font-mono">script.google.com</code>, then paste its <code className="font-mono">/exec</code> URL below (or set <code className="font-mono">GOOGLE_SCRIPT_URL</code> in <code className="font-mono">.env</code>).
              </p>
            </div>

            {data.env.googleScriptSource === "env" && (
              <p className="rounded-xl bg-[#d1322f]/10 px-3.5 py-2.5 text-xs font-semibold text-[#8b1212]">
                Currently using <code className="font-mono">GOOGLE_SCRIPT_URL</code> from environment variables.
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-black/50">Web App URL</label>
                <input
                  value={gasUrl}
                  onChange={(e) => setGasUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className={`${inputCls} mt-1 font-mono text-xs`}
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-black/50">
                  Shared Secret {data.env.googleScriptSecretSet ? "(configured)" : "(required)"}
                </label>
                <input
                  type="password"
                  value={gasSecret}
                  onChange={(e) => setGasSecret(e.target.value)}
                  placeholder="Matches EMAIL_SECRET in Script Properties"
                  className={`${inputCls} mt-1 font-mono text-xs`}
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || data.env.googleScriptSource === "env"}
                  onClick={async () => { if (await post({ action: "saveGoogleScript", url: gasUrl, secret: gasSecret || undefined }, "Google Apps Script settings saved")) setGasSecret(""); }}
                  className={btnDark}
                >
                  Save configuration
                </button>
                {data.env.googleScriptSource === "admin" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setGasUrl("");
                      setGasSecret("");
                      await post({ action: "saveGoogleScript", url: "", secret: "" }, "Cleared Google Script URL");
                    }}
                    className={btnGhost}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className={`${card} p-5 space-y-4`}>
            <div>
              <h3 className="font-display text-lg font-bold">Send a test email</h3>
              <p className="text-xs text-black/55">
                Sends a branded <strong>GEAR n WEAR</strong> HTML email immediately through your configured Google Apps Script Web App.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="email"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="you@example.com"
                className={inputCls}
              />
              <button
                type="button"
                disabled={busy || !testTo.trim() || !data.env.googleScriptReady}
                onClick={async () => {
                  const res = await post({ action: "testEmail", to: testTo.trim() }, "Test email sent!");
                  if (res?.remainingDailyQuota !== undefined) {
                    onToast("info", `Remaining Gmail daily quota: ${res.remainingDailyQuota}`);
                  }
                }}
                className={btnDark}
              >
                Send test
              </button>
            </div>
            <div className="rounded-xl border border-black/10 bg-[#faf7f5] p-4 text-xs text-black/65 space-y-1.5">
              <p className="font-bold text-[#1a1414]">Active provider: <span className="text-[#d1322f]">{data.env.emailProvider}</span></p>
              {!data.env.googleScriptReady && <p>Gmail is not ready. Save the deployed /exec URL and the matching shared secret first.</p>}
              <p>• Order confirmations, shipping updates, welcome emails, B2B enquiries &amp; daily digests all render with the GEAR n WEAR HTML template.</p>
              <p>• Full setup steps are in <code className="font-mono">GOOGLE_APPS_SCRIPT_SETUP.md</code>.</p>
            </div>
          </div>
        </div>
      )}

      {view === "payments" && (
        <div className={`${card} overflow-hidden`}>
          {data.payments.length === 0 ? <EmptyState icon="💳" title="No payments recorded yet" /> : (
            <div className="overflow-x-auto">
              <table className="admin-table w-full min-w-[820px] text-sm">
                <thead className={theadCls}><tr><th className={th}>Order</th><th className={th}>Method</th><th className={th}>Gateway ID</th><th className={th}>Amount</th><th className={th}>Status</th><th className={th}>Date</th></tr></thead>
                <tbody className="divide-y divide-black/5">
                  {data.payments.map((p) => (
                    <tr key={p.id} className="hover:bg-[#faf7f5]">
                      <td className={`${td} font-bold`}>{p.orderNumber}</td>
                      <td className={`${td} uppercase text-xs font-bold`}>{p.method}</td>
                      <td className={`${td} font-mono text-xs`}>{p.gatewayPaymentId}<span className="ml-1 text-black/40">· {p.gateway}</span></td>
                      <td className={`${td} font-bold`}>{money(p.amountCents)}{p.refundedCents > 0 && <span className="ml-1 text-xs text-violet-700">(−{money(p.refundedCents)})</span>}</td>
                      <td className={td}><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS[p.status] ?? "bg-black/5"}`}>{p.status.replace(/_/g, " ")}</span></td>
                      <td className={`${td} whitespace-nowrap text-xs text-black/50`}>{fmtDate(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === "audit" && (
        <div className={`${card} overflow-hidden`}>
          {data.auditLogs.length === 0 ? <EmptyState icon="🧾" title="Audit log is empty" text="Every admin create / update / delete is recorded here." /> : (
            <div className="overflow-x-auto">
              <table className="admin-table w-full min-w-[820px] text-sm">
                <thead className={theadCls}><tr><th className={th}>When</th><th className={th}>Actor</th><th className={th}>Action</th><th className={th}>Entity</th><th className={th}>Summary</th><th className={th}>IP</th></tr></thead>
                <tbody className="divide-y divide-black/5">
                  {data.auditLogs.map((a) => (
                    <tr key={a.id} className="hover:bg-[#faf7f5]">
                      <td className={`${td} whitespace-nowrap text-xs text-black/50`}>{fmtDate(a.createdAt)} {fmtTime(a.createdAt)}</td>
                      <td className={`${td} text-xs font-bold`}>{a.actor}</td>
                      <td className={td}><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${a.action === "delete" ? "bg-red-100 text-red-700" : a.action === "create" ? "bg-emerald-100 text-emerald-800" : "bg-sky-100 text-sky-800"}`}>{a.action}</span></td>
                      <td className={`${td} text-xs`}><span className="font-semibold">{a.entity}</span>{a.entityId && <span className="text-black/45"> · {a.entityId}</span>}</td>
                      <td className={`${td} max-w-[360px] truncate text-xs`}>{a.summary}</td>
                      <td className={`${td} font-mono text-[11px] text-black/40`}>{a.ip}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === "webhooks" && (
        <div className="space-y-4">
          <div className={`${card} p-5`}>
            <h3 className="font-display text-lg font-bold">Register webhook endpoint</h3>
            <p className="text-xs text-black/50">Receives signed JSON (HMAC-SHA256 in <code>X-GW-Signature</code>) for order.placed, order.shipped, order.cancelled, inventory.low_stock, inventory.po_received.</p>
            <div className="mt-3 flex gap-2">
              <input value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} placeholder="https://hooks.zapier.com/…  or your 3PL endpoint" className={inputCls} />
              <button type="button" disabled={busy || !hookUrl.trim()} onClick={async () => { const j = await post({ action: "createWebhook", url: hookUrl.trim() }, "Webhook registered"); if (j?.secret) { setNewSecret(j.secret); setHookUrl(""); } }} className={btnDark}>Add</button>
            </div>
            {newSecret && <p className="mt-3 rounded-xl bg-[#d1322f]/15 text-[#8b1212] px-4 py-2.5 text-xs font-semibold">Signing secret (shown once): <code className="font-mono">{newSecret}</code></p>}
          </div>
          <div className={`${card} overflow-hidden`}>
            {data.webhooks.length === 0 ? <EmptyState icon="🔗" title="No webhooks yet" /> : (
              <table className="w-full text-sm">
                <thead className={theadCls}><tr><th className={th}>URL</th><th className={th}>Events</th><th className={th}>Last</th><th className={`${th} text-right`}>Actions</th></tr></thead>
                <tbody className="divide-y divide-black/5">
                  {data.webhooks.map((h) => (
                    <tr key={h.id} className="hover:bg-[#faf7f5]">
                      <td className={`${td} max-w-[320px] truncate font-mono text-xs`}>{h.url}</td>
                      <td className={`${td} text-xs text-black/60`}>{h.events.join(", ")}</td>
                      <td className={`${td} text-xs`}>{h.lastStatus === null ? "never fired" : <span className={h.lastStatus >= 200 && h.lastStatus < 300 ? "text-emerald-700 font-bold" : "text-red-600 font-bold"}>HTTP {h.lastStatus}</span>}{h.failures > 0 && <span className="ml-1 text-black/40">· {h.failures} failures</span>}</td>
                      <td className={td}><div className="flex justify-end gap-1.5"><button type="button" onClick={() => post({ action: "testWebhook", id: h.id }, "Ping sent")} className={btnSm}>Test</button><button type="button" onClick={() => post({ action: "toggleWebhook", id: h.id, active: !h.active }, h.active ? "Disabled" : "Enabled")} className={btnSm}>{h.active ? "Disable" : "Enable"}</button><button type="button" onClick={() => post({ action: "deleteWebhook", id: h.id }, "Webhook deleted")} className={btnSmDanger}>Delete</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {view === "jobs" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={`${card} p-5 space-y-3`}>
            <h3 className="font-display text-lg font-bold">Scheduled jobs</h3>
            <p className="text-xs text-black/50">Point any scheduler at <code className="font-mono">GET /api/cron?job=all</code> with <code className="font-mono">Authorization: Bearer $CRON_SECRET</code>. Cron secret: <strong>{data.env.cronSecretSet ? "configured ✓" : "not set — admin session required"}</strong></p>
            {[
              ["notifications", "Drain notification queue", "Delivers queued email / SMS via Google Apps Script, Resend & MSG91 (unconfigured channels stay queued)."],
              ["low-stock", "Low-stock scan & auto-PO", "Finds SKUs under the reorder point, drafts a Purchase Order per SKU and alerts ops."],
              ["digest", "Daily ops digest", "24h revenue, orders, AOV, low stock and draft POs — emailed to ADMIN_ALERT_EMAIL."],
              ["cleanup", "Cleanup", "Purges idempotency keys older than 7 days and sent notifications older than 30 days."],
              ["all", "Run everything", "All of the above in sequence."],
            ].map(([job, title, desc]) => (
              <div key={job} className="flex items-center justify-between gap-3 rounded-xl border border-black/10 bg-[#faf7f5] px-4 py-3">
                <div><p className="text-sm font-bold">{title}</p><p className="text-xs text-black/50">{desc}</p></div>
                <button type="button" disabled={busy} onClick={() => runJob(job)} className={btnDark}>Run</button>
              </div>
            ))}
          </div>
          <div className={`${card} p-5`}>
            <h3 className="font-display text-lg font-bold">Last run output</h3>
            <pre className="mt-3 max-h-[420px] overflow-auto rounded-xl bg-[#1a1414] p-4 text-xs text-[#fd3c39]">{jobOut || "Run a job to see its output here."}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
