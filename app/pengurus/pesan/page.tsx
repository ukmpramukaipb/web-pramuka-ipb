import type { Metadata } from "next";
import { HalamanPesan } from "@/components/pesan/HalamanPesan";

export const metadata: Metadata = { title: "Pesan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  return <HalamanPesan portal="pengurus" percakapanId={c} />;
}
