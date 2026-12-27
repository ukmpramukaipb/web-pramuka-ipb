import type { Metadata } from "next";
import { PusatBantuanPortal } from "@/components/bantuan/halaman";

export const metadata: Metadata = { title: "Bantuan" };

export default function Page() {
  return <PusatBantuanPortal portal="pengurus" />;
}