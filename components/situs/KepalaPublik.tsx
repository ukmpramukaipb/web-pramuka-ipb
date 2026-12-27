"use client";

import { ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { Lambang } from "@/components/patterns/BrandMark";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { publicCta, publicNav } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function isActive(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const linkClass =
  "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-label transition-colors duration-150 hover:bg-primary-subtle hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-active:font-semibold data-active:text-primary";

/**
 * Bagian klien header Portal Publik: garis identitas Merah–Putih, menu, CTA daftar + masuk.
 * Nama situs dan keterangan di bawahnya berasal dari Pengaturan Situs (lihat `PublicHeader`).
 */
export function KepalaPublik({ namaSitus, tagline }: { namaSitus: string; tagline: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-t-4 border-b border-t-primary border-b-border bg-surface">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-md pr-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Lambang className="size-11" priority />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-base font-bold tracking-tight text-gudep-950">{namaSitus}</span>
            {tagline ? <span className="hidden truncate text-xs text-muted-foreground sm:block">{tagline}</span> : null}
          </span>
        </Link>

        <nav aria-label="Menu utama" className="ml-6 hidden items-center gap-1 lg:flex">
          {publicNav.map((item) =>
            item.children ? (
              <DropdownMenu key={item.href}>
                <DropdownMenuTrigger asChild>
                  <button type="button" className={linkClass} data-active={isActive(item.href, pathname) || undefined}>
                    {item.title}
                    <ChevronDown className="ml-1 size-4" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60">
                  <DropdownMenuGroup>
                    {item.children.map((child) => (
                      <DropdownMenuItem key={child.href} asChild className="min-h-11">
                        <Link href={child.href} aria-current={pathname === child.href ? "page" : undefined}>
                          {child.title}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                className={linkClass}
                data-active={isActive(item.href, pathname) || undefined}
                aria-current={pathname === item.href ? "page" : undefined}
              >
                {item.title}
              </Link>
            )
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link href={publicCta.masuk.href}>{publicCta.masuk.title}</Link>
          </Button>
          <Button asChild variant="accent" className="hidden sm:inline-flex">
            <Link href={publicCta.daftar.href}>{publicCta.daftar.title}</Link>
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Buka menu">
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" showCloseButton={false} className="w-[min(88vw,340px)] gap-0 bg-surface p-0">
              <div className="flex items-center justify-between border-t-4 border-b border-t-primary border-b-border px-4 py-3">
                <SheetTitle className="text-base font-bold text-gudep-950">{namaSitus}</SheetTitle>
                <SheetDescription className="sr-only">Menu Portal Publik</SheetDescription>
                <SheetClose asChild>
                  <Button variant="ghost" size="icon" aria-label="Tutup menu">
                    <X aria-hidden="true" />
                  </Button>
                </SheetClose>
              </div>
              <nav aria-label="Menu utama" className="flex-1 overflow-y-auto px-3 py-3">
                <ul className="flex flex-col gap-0.5">
                  {publicNav.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={cn(linkClass, "w-full")}
                        data-active={isActive(item.href, pathname) || undefined}
                        aria-current={pathname === item.href ? "page" : undefined}
                      >
                        {item.title}
                      </Link>
                      {item.children ? (
                        <ul className="ml-3 flex flex-col border-l border-border pl-2">
                          {item.children.map((child) => (
                            <li key={child.href}>
                              <Link
                                href={child.href}
                                onClick={() => setOpen(false)}
                                className={cn(linkClass, "w-full font-normal")}
                                data-active={pathname === child.href || undefined}
                                aria-current={pathname === child.href ? "page" : undefined}
                              >
                                {child.title}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="flex flex-col gap-2 border-t border-border p-4">
                <Button asChild variant="accent">
                  <Link href={publicCta.daftar.href} onClick={() => setOpen(false)}>
                    {publicCta.daftar.title}
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={publicCta.masuk.href} onClick={() => setOpen(false)}>
                    {publicCta.masuk.title}
                  </Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
