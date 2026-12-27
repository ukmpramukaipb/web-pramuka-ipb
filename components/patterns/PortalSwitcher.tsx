"use client";

import { ArrowLeftRight, Check, ChevronsUpDown } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { portals, type PortalKey } from "@/lib/navigation";

interface PortalSwitcherProps {
  current: PortalKey;
  /** Hanya portal yang diizinkan peran pengguna (Req 2.4). */
  available: readonly PortalKey[];
}

/** Pemilih portal. Tampil hanya bila pengguna punya akses ke lebih dari satu portal. */
export function PortalSwitcher({ current, available }: PortalSwitcherProps) {
  if (available.length < 2) return null;
  const currentPortal = portals[current];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="w-11 justify-center gap-2 px-0 sm:w-auto sm:justify-between sm:px-3"
          aria-label={`Ganti portal, saat ini ${currentPortal.title}`}
        >
          <span className="hidden truncate sm:inline">
            <span className="text-muted-foreground">Portal </span>
            {currentPortal.shortTitle}
          </span>
          <ArrowLeftRight className="sm:hidden" aria-hidden="true" />
          <ChevronsUpDown data-icon="inline-end" className="hidden text-muted-foreground sm:block" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Pindah portal</DropdownMenuLabel>
        <DropdownMenuGroup>
          {available.map((key) => {
            const portal = portals[key];
            const selected = key === current;
            return (
              <DropdownMenuItem key={key} asChild className="min-h-11 items-start py-2">
                <Link href={portal.basePath} aria-current={selected ? "page" : undefined}>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-semibold">{portal.title}</span>
                    <span className="text-xs text-muted-foreground">{portal.description}</span>
                  </span>
                  {selected ? <Check className="mt-0.5 text-primary" aria-hidden="true" /> : null}
                </Link>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
