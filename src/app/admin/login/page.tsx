import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LoginScreen from "@/components/admin/LoginScreen";
import { adminLoginEnabled, isAdminAuthenticated, usingDemoPassword } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin login — GEAR & WEAR",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  // Login disabled → the dashboard is open, so bounce straight there.
  if (!adminLoginEnabled()) redirect("/admin");
  if (await isAdminAuthenticated()) redirect("/admin");
  return <LoginScreen next="/admin" demoPassword={usingDemoPassword()} />;
}
