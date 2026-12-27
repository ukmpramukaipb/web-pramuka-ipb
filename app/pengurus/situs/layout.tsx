import { AccessDenied } from "@/components/patterns/AccessDenied";
import { authorize } from "@/lib/authz/guard";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";

/** Pengaturan Situs untuk Admin_Sistem, Kepala Bidang Huminfo, dan Staf_Huminfo (`situs.kelola`). */
export default async function SitusLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePortalUser("pengurus");
  const izin = await muatHalaman(() => authorize(user, "situs.kelola"));
  if (!izin.ok) return <AccessDenied what="Pengaturan Situs" />;
  return children;
}
