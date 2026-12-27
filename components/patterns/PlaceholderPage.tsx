import { Hammer } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { NavLink } from "@/lib/navigation";

import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";

interface PlaceholderPageProps {
  link: NavLink;
  /** Tautan "kembali" (mis. dasbor portal). */
  backHref: string;
  backLabel: string;
  breadcrumbs?: readonly { title: string; href?: string }[];
  /** Ganti kalimat bawaan "Fitur X sedang dibangun…". */
  message?: string;
}

/** Halaman sementara untuk menu yang modulnya belum dibangun. */
export function PlaceholderPage({ link, backHref, backLabel, breadcrumbs, message }: PlaceholderPageProps) {
  return (
    <>
      <PageHeader title={link.title} description={link.description} breadcrumbs={breadcrumbs} />
      <EmptyState
        variant="page"
        icon={Hammer}
        title="Halaman ini sedang disiapkan"
        description={message ?? `Fitur ${link.title} sedang dibangun dan akan tersedia pada pembaruan berikutnya.`}
        action={
          <Button asChild variant="outline">
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        }
      />
    </>
  );
}
