import { db } from "@/db";
import { auditLogs } from "@/db/schema";

export type AuditAction = "create" | "update" | "delete" | "receive" | "cancel" | "login" | "logout" | "bulk";

/** Fire-and-forget audit entry — never throws, never blocks the request. */
export function audit(input: {
  action: AuditAction;
  entity: string;
  entityId?: string | number;
  summary?: string;
  diff?: Record<string, unknown>;
  actor?: string;
  ip?: string;
}) {
  db.insert(auditLogs)
    .values({
      actor: input.actor ?? "admin",
      action: input.action,
      entity: input.entity,
      entityId: String(input.entityId ?? ""),
      summary: (input.summary ?? "").slice(0, 240),
      diff: input.diff ?? {},
      ip: input.ip ?? "",
    })
    .catch((e) => console.error("[audit] failed:", e));
}
