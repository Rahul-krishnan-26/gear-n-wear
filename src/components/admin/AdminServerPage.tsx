import AdminDashboard from "./AdminDashboard";
import LoginScreen from "./LoginScreen";
import { getAdminData } from "@/lib/admin-data";
import { adminLoginEnabled, isAdminAuthenticated, usingDemoPassword } from "@/lib/admin-auth";
import type { AdminData } from "./types";

/**
 * Server-rendered entry for the Super Admin. Data is loaded on the server and
 * rendered into the HTML, so the dashboard shows real data immediately — no
 * client-side loading step that can get stuck.
 */
export default async function AdminServerPage({ tab }: { tab?: string }) {
  if (adminLoginEnabled() && !(await isAdminAuthenticated())) {
    return <LoginScreen next="/admin" demoPassword={usingDemoPassword()} />;
  }

  let data: AdminData | null = null;
  try {
    data = await getAdminData();
  } catch (e) {
    console.error("[super admin] failed to load data:", e);
  }

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f4f0ee] p-6">
        <div className="w-full max-w-md rounded-[28px] border border-black/10 bg-white p-10 text-center">
          <p className="text-5xl">⚠️</p>
          <h1 className="mt-4 font-display text-2xl font-bold">Super Admin couldn&apos;t load</h1>
          <p className="mt-2 break-words text-sm text-black/50">The database didn&apos;t respond. Check your database connection in the hosting dashboard, then retry.</p>
          <a href="/admin" className="mt-6 inline-block rounded-full bg-[#1a1414] px-8 py-3.5 text-sm font-bold text-white">
            Retry
          </a>
        </div>
      </div>
    );
  }

  return <AdminDashboard initialData={data} initialTab={tab} showLogout={adminLoginEnabled()} />;
}
