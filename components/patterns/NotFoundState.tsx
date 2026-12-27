import { Compass } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { ErrorState } from "./ErrorState";

export function NotFoundState({ homeHref = "/", homeLabel = "Ke beranda" }: { homeHref?: string; homeLabel?: string }) {
  return (
    <ErrorState
      code="404"
      icon={Compass}
      title="Halaman tidak ditemukan"
      description="Alamat yang Anda buka tidak ada atau sudah dipindahkan. Periksa kembali tautannya atau kembali ke halaman utama."
      actions={
        <Button asChild>
          <Link href={homeHref}>{homeLabel}</Link>
        </Button>
      }
    />
  );
}
