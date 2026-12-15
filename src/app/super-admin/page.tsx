import type { Metadata } from "next";
import AdminServerPage from "@/components/admin/AdminServerPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Super Admin — GEAR & WEAR",
  robots: { index: false, follow: false },
};

export default async function SuperAdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <AdminServerPage tab={typeof sp.tab === "string" ? sp.tab : undefined} />;
}
