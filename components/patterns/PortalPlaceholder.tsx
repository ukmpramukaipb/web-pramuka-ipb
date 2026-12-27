import { notFound } from "next/navigation";

import { builtRoutes, findPortalLink, flattenPortalLinks, portals, type PortalKey } from "@/lib/navigation";

import { PlaceholderPage } from "./PlaceholderPage";

/** Parameter statis untuk rute catch-all `app/<portal>/[...slug]` (seluruh item menu kecuali dasbor). */
export function portalPlaceholderParams(portal: PortalKey): { slug: string[] }[] {
  const base = portals[portal].basePath;
  return flattenPortalLinks(portal)
    .filter((link) => link.href !== base && !builtRoutes.has(link.href))
    .map((link) => ({ slug: link.href.slice(base.length + 1).split("/") }));
}

/** Render placeholder untuk path portal; 404 bila path tidak ada di menu. */
export function PortalPlaceholder({ portal, slug }: { portal: PortalKey; slug?: readonly string[] }) {
  const def = portals[portal];
  const pathname = slug && slug.length > 0 ? `${def.basePath}/${slug.join("/")}` : def.basePath;
  const link = findPortalLink(portal, pathname);
  if (!link) notFound();

  const crumbs: { title: string; href?: string }[] = [{ title: def.title, href: def.basePath }];
  if (link.parent && link.parent.href !== link.href) crumbs.push({ title: link.parent.title, href: link.parent.href });
  if (link.href !== def.basePath) crumbs.push({ title: link.title });

  const isHome = link.href === def.basePath;
  return (
    <PlaceholderPage
      link={link}
      breadcrumbs={isHome ? undefined : crumbs}
      backHref={isHome ? "/" : def.basePath}
      backLabel={isHome ? "Ke beranda publik" : "Kembali ke dasbor"}
    />
  );
}
