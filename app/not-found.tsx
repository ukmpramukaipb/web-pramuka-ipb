import type { Metadata } from "next";

import { NotFoundState } from "@/components/patterns/NotFoundState";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <div className="identity-line flex min-h-dvh items-center justify-center bg-accent-subtle pt-1">
      <NotFoundState />
    </div>
  );
}
