"use client";

import { LifeBuoy } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { isNavActive, type NavSection } from "@/lib/navigation";
import { cn } from "@/lib/utils";

import { navIcons } from "./nav-icons";

interface SidebarNavProps {
  sections: readonly NavSection[];
  basePath: string;
  /** Pusat bantuan portal; tampil sebagai item terakhir menu di setiap halaman. */
  helpHref?: string;
  /** Dipanggil setelah tautan diklik (mis. menutup Sheet di ponsel). */
  onNavigate?: () => void;
}

const ITEM_CLASS = cn(
  "group/nav relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-sidebar-foreground/85 transition-colors duration-150",
  "hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
  "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
  "data-active:bg-sidebar-accent data-active:text-sidebar-foreground"
);

/**
 * Navigasi sidebar di atas anggrek-800. Item aktif: latar anggrek-700 + penanda kencana-300
 * (7,01:1 di atas anggrek-800). Sub-menu terbuka hanya untuk induk yang aktif.
 */
export function SidebarNav({ sections, basePath, helpHref, onNavigate }: SidebarNavProps) {
  const pathname = usePathname();
  const helpActive = helpHref ? pathname === helpHref || pathname.startsWith(`${helpHref}/`) : false;

  return (
    <nav aria-label="Menu portal" className="flex flex-col gap-5 px-3 py-4">
      {sections.map((section, index) => (
        <div key={section.title ?? `bagian-${index}`} className="flex flex-col gap-0.5">
          {section.title ? (
            <p className="px-3 pb-1.5 text-xs font-semibold text-sidebar-muted">{section.title}</p>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const Icon = navIcons[item.icon];
              const active = isNavActive(item.href, pathname, basePath);
              const exact = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={exact ? "page" : undefined}
                    data-active={active || undefined}
                    className={ITEM_CLASS}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-sidebar-primary opacity-0 transition-opacity group-data-active/nav:opacity-100"
                    />
                    <Icon className="size-[18px] shrink-0 text-sidebar-muted group-data-active/nav:text-sidebar-primary" aria-hidden="true" />
                    <span className="truncate">{item.title}</span>
                  </Link>
                  {item.children && active ? (
                    <ul className="mt-0.5 mb-1 ml-[22px] flex flex-col border-l border-sidebar-border pl-3">
                      {item.children.map((child) => {
                        const childActive = pathname === child.href;
                        return (
                          <li key={child.href}>
                            <Link
                              href={child.href}
                              onClick={onNavigate}
                              aria-current={childActive ? "page" : undefined}
                              className={cn(
                                "flex min-h-11 items-center rounded-md px-2.5 text-sm text-sidebar-muted transition-colors duration-150",
                                "hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                                "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
                                childActive && "font-semibold text-sidebar-primary"
                              )}
                            >
                              <span className="truncate">{child.title}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {helpHref ? (
        <div className="flex flex-col gap-0.5 border-t border-sidebar-border pt-4">
          <Link
            href={helpHref}
            onClick={onNavigate}
            aria-current={pathname === helpHref ? "page" : undefined}
            data-active={helpActive || undefined}
            className={ITEM_CLASS}
          >
            <span
              aria-hidden="true"
              className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-sidebar-primary opacity-0 transition-opacity group-data-active/nav:opacity-100"
            />
            <LifeBuoy className="size-[18px] shrink-0 text-sidebar-muted group-data-active/nav:text-sidebar-primary" aria-hidden="true" />
            <span className="truncate">Bantuan</span>
          </Link>
        </div>
      ) : null}
    </nav>
  );
}
