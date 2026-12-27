import { BadgeInfo, History, House, MapPin, PanelBottom, Search, Shield, Target, Users, type LucideIcon } from "lucide-react";

import type { BagianSitus } from "@/lib/services/situs/types";

/** Ikon tiap bagian Pengaturan Situs (membantu memindai daftar di ponsel). */
export const IKON_BAGIAN: Record<BagianSitus, LucideIcon> = {
  identitas: BadgeInfo,
  beranda: House,
  tentang: Users,
  sejarah: History,
  visiMisi: Target,
  lambang: Shield,
  kontak: MapPin,
  footer: PanelBottom,
  seo: Search,
};
