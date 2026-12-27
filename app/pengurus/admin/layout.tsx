import { AccessDenied } from "@/components/patterns/AccessDenied";
import { authorize } from "@/lib/authz/guard";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";

/** Seluruh halaman Admin Sistem mensyaratkan `akun.kelola`; penolakan dicatat ke Log_Audit. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePortalUser("pengurus");
  const izin = await muatHalaman(() => authorize(user, "akun.kelola"));
  if (!izin.ok) return <AccessDenied what="Admin Sistem" />;
  return children;
}
