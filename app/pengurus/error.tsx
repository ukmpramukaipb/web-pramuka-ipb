"use client";

import { SegmentError } from "@/components/patterns/SegmentError";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <SegmentError error={error} reset={reset} homeHref="/pengurus" homeLabel="Kembali ke dasbor" />;
}
