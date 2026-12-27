import type { Metadata } from "next";
import { PusatBantuanPublik } from "@/components/bantuan/halaman";
import { Wadah } from "@/components/publik/bagian";

export const metadata: Metadata = {
  title: "Bantuan",
  description: "Panduan langkah demi langkah memakai aplikasi Pramuka IPB: masuk, presensi, iuran, dan lainnya.",
};

export default function Page() {
  return (
    <Wadah className="py-8 sm:py-12">
      <PusatBantuanPublik />
    </Wadah>
  );
}
