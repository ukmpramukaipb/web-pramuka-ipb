import type { Metadata } from "next";
import { LogAuditHalaman } from "@/components/audit/LogAuditHalaman";
import { requirePortalUser } from "@/lib/authz/session";

export const metadata: Metadata = { title: "Log Audit" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePortalUser("pengurus");
  return <LogAuditHalaman user={user} portal="pengurus" href="/pengurus/audit" params={await searchParams} />;
}
