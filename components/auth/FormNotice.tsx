import { CircleAlert, CircleCheck, Info, type LucideIcon } from "lucide-react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Tone = "danger" | "success" | "info";

const TONES: Record<Tone, { icon: LucideIcon; className: string; label: string }> = {
  danger: { icon: CircleAlert, className: "border-tunas-200 bg-danger-subtle text-danger-text", label: "Galat" },
  success: { icon: CircleCheck, className: "border-daun-200 bg-success-subtle text-success-text", label: "Berhasil" },
  info: { icon: Info, className: "border-tirta-200 bg-info-subtle text-info-text", label: "Info" },
};

/**
 * Pesan status formulir: ikon + label tersembunyi + teks + warna (status tidak hanya warna, Req 31.7).
 * `role="alert"` untuk galat agar diumumkan pembaca layar; `status` untuk info/sukses.
 */
export const FormNotice = forwardRef<HTMLDivElement, { tone: Tone; children: React.ReactNode; className?: string }>(function FormNotice(
  { tone, children, className },
  ref,
) {
  const { icon: Icon, className: toneClass, label } = TONES[tone];
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", toneClass, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 text-pretty">
        <span className="sr-only">{label}: </span>
        {children}
      </div>
    </div>
  );
});
