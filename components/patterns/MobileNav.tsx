"use client";

import { Menu, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { NavSection } from "@/lib/navigation";

import { BrandMark } from "./BrandMark";
import { SidebarNav } from "./SidebarNav";

interface MobileNavProps {
  sections: readonly NavSection[];
  basePath: string;
  portalTitle: string;
  helpHref?: string;
}

export function MobileNav({ sections, basePath, portalTitle, helpHref }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Buka menu">
          <Menu aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton={false}
        className="w-[min(85vw,300px)] gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"
      >
        <div className="flex items-center justify-between gap-2 border-b border-sidebar-border px-4 py-3">
          <BrandMark subtitle={portalTitle} />
          <SheetClose asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-sidebar-foreground hover:bg-sidebar-accent focus-visible:ring-sidebar-ring focus-visible:ring-offset-sidebar"
              aria-label="Tutup menu"
            >
              <X aria-hidden="true" />
            </Button>
          </SheetClose>
        </div>
        <SheetTitle className="sr-only">Menu {portalTitle}</SheetTitle>
        <SheetDescription className="sr-only">Navigasi utama {portalTitle}</SheetDescription>
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <SidebarNav sections={sections} basePath={basePath} helpHref={helpHref} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
