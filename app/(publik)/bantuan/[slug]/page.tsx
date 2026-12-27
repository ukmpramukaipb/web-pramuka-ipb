import type { Metadata } from "next";
import { metadataPanduan, PanduanPublik } from "@/components/bantuan/halaman";
import { Wadah } from "@/components/publik/bagian";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return metadataPanduan((await params).slug);
}

export default async function Page({ params }: Props) {
  return (
    <Wadah className="py-8 sm:py-12">
      <PanduanPublik slug={(await params).slug} />
    </Wadah>
  );
}
