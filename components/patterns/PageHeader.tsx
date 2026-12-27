import Link from "next/link";
import { Fragment } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { TombolBantuan } from "@/components/bantuan/TombolBantuan";
import { cn } from "@/lib/utils";

interface Crumb {
  title: string;
  href?: string;
}

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: readonly Crumb[];
  actions?: React.ReactNode;
  /** Tampilkan tombol Bantuan yang membuka panduan halaman ini (bawaan: ya). */
  help?: boolean;
  className?: string;
}

/** Judul halaman: h1 28/600 sebagai fokus, deskripsi 14/muted, aksi di kanan, tombol Bantuan terakhir. */
export function PageHeader({ title, description, breadcrumbs, actions, help = true, className }: PageHeaderProps) {
  return (
    <div className={cn("mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="flex min-w-0 flex-col gap-2">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <Breadcrumb>
            <BreadcrumbList>
              {breadcrumbs.map((crumb, index) => {
                const last = index === breadcrumbs.length - 1;
                return (
                  <Fragment key={`${crumb.title}-${index}`}>
                    <BreadcrumbItem>
                      {last || !crumb.href ? (
                        <BreadcrumbPage>{crumb.title}</BreadcrumbPage>
                      ) : (
                        <BreadcrumbLink asChild>
                          <Link href={crumb.href}>{crumb.title}</Link>
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                    {!last ? <BreadcrumbSeparator /> : null}
                  </Fragment>
                );
              })}
            </BreadcrumbList>
          </Breadcrumb>
        ) : null}
        <h1 className="text-2xl font-bold text-anggrek-700">{title}</h1>
        {description ? <p className="max-w-[70ch] text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {/* Tombol Bantuan selalu di urutan terakhir agar letaknya sama di setiap halaman (WCAG 3.2.6). */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {actions}
        {help ? <TombolBantuan /> : null}
      </div>
    </div>
  );
}
