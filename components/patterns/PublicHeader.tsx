import { KepalaPublik } from "@/components/situs/KepalaPublik";
import { ambilSitus } from "@/lib/services/situs";

/**
 * Header marketing Portal Publik. Komponen server tipis: membaca nama situs dan keterangannya dari
 * Pengaturan Situs, lalu merender menu klien (`KepalaPublik`).
 */
export async function PublicHeader() {
  const { identitas } = await ambilSitus();
  return <KepalaPublik namaSitus={identitas.namaSitus} tagline={identitas.tagline} />;
}
