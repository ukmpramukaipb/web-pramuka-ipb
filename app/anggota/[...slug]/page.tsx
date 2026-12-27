import type { Metadata } from "next";

import { PortalPlaceholder, portalPlaceholderParams } from "@/components/patterns/PortalPlaceholder";
import { findPortalLink } from "@/lib/navigation";

// Hanya path yang ada di menu; path lain menjadi 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return portalPlaceholderParams("anggota");
}

type Props = { params: Promise<{ slug: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const link = findPortalLink("anggota", `/anggota/${slug.join("/")}`);
  return { title: link?.title };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <PortalPlaceholder portal="anggota" slug={slug} />;
}
