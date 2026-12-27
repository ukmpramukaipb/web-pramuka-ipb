import type { Metadata } from "next";
import { metadataPanduan, PanduanPortal } from "@/components/bantuan/halaman";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return metadataPanduan((await params).slug);
}

export default async function Page({ params }: Props) {
  return <PanduanPortal portal="pengurus" slug={(await params).slug} />;
}