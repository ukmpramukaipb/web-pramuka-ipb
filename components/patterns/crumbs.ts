import { findPortalLink, portals, type PortalKey } from "@/lib/navigation";

export interface Crumb {
  title: string;
  href?: string;
}

/** Breadcrumb dari definisi menu: Portal › Induk › Halaman (+ tambahan, mis. nama Anggota). */
export function crumbsFor(portal: PortalKey, href: string, extra: readonly Crumb[] = []): Crumb[] {
  const def = portals[portal];
  const link = findPortalLink(portal, href);
  const out: Crumb[] = [{ title: def.title, href: def.basePath }];
  if (link?.parent && link.parent.href !== link.href) out.push({ title: link.parent.title, href: link.parent.href });
  if (link && link.href !== def.basePath) out.push({ title: link.title, href: extra.length ? link.href : undefined });
  return [...out, ...extra];
}

/** Judul + deskripsi halaman dari menu (satu sumber kebenaran teks menu). */
export function linkMeta(portal: PortalKey, href: string): { title: string; description?: string } {
  const link = findPortalLink(portal, href);
  return { title: link?.title ?? "", description: link?.description };
}
