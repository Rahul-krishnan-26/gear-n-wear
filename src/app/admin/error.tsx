"use client";

import AdminErrorView from "@/components/admin/AdminErrorView";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <AdminErrorView error={error} reset={reset} />;
}
