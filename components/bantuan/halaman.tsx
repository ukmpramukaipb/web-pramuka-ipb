import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { panduanBySlug } from "@/lib/bantuan";
import { primaryPortal } from "@/lib/authz/portals";
import { getSessionUser, requirePortalUser } from "@/lib/authz/session";
import type { PortalKey } from "@/lib/navigation";

import { HalamanPanduan } from "./HalamanPanduan";
import { PusatBantuan } from "./PusatBantuan";

/**
 * Isi rute bantuan per portal (`app/<portal>/bantuan/**`) dan versi publik (`app/(publik)/bantuan/**`).
 * Berkas `page.tsx` cukup memanggil komponen ini agar ketiga portal selalu sama.
 */

export async function PusatBantuanPortal({ portal }: { portal: PortalKey }) {
  const user = await requirePortalUser(portal);
  return <PusatBantuan portal={portal} user={user} />;
}

export async function PanduanPortal({ portal, slug }: { portal: PortalKey; slug: string }) {
  const user = await requirePortalUser(portal);
  const panduan = panduanBySlug(slug);
  if (!panduan) notFound();
  return <HalamanPanduan panduan={panduan} portal={portal} user={user} />;
}

/** Versi publik: pengguna yang sudah masuk dialihkan ke pusat bantuan portalnya agar menu tetap terlihat. */
async function portalSesi(): Promise<PortalKey | null> {
  const user = await getSessionUser();
  return user ? primaryPortal(user.roles) : null;
}

export async function PusatBantuanPublik() {
  const portal = await portalSesi();
  if (portal) redirect(`/${portal}/bantuan`);
  return <PusatBantuan portal={null} user={null} />;
}

export async function PanduanPublik({ slug }: { slug: string }) {
  const panduan = panduanBySlug(slug);
  if (!panduan) notFound();
  const portal = await portalSesi();
  if (portal) redirect(`/${portal}/bantuan/${slug}`);
  return <HalamanPanduan panduan={panduan} portal={null} user={null} />;
}

export function metadataPanduan(slug: string): Metadata {
  const p = panduanBySlug(slug);
  return p ? { title: p.judul, description: p.ringkasan } : { title: "Bantuan" };
}
