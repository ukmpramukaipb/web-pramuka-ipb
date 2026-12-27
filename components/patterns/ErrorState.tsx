import type { LucideIcon } from "lucide-react";
import { TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";

import { Heptagon } from "./Heptagon";

interface ErrorStateProps {
  /** Kode besar, mis. "404" atau "500". */
  code?: string;
  title: string;
  description: string;
  icon?: LucideIcon;
  /** ID galat dari Next (error.digest) agar pengguna dapat melaporkannya. */
  reference?: string;
  actions?: React.ReactNode;
  className?: string;
}

/** Tampilan galat ber-brand (bingkai segi tujuh). Aman dipakai di Server maupun Client Component. */
export function ErrorState({ code, title, description, icon: Icon = TriangleAlert, reference, actions, className }: ErrorStateProps) {
  return (
    <section
      className={cn("mx-auto flex w-full max-w-lg flex-col items-center gap-5 px-4 py-16 text-center", className)}
      aria-labelledby="judul-galat"
    >
      <Heptagon className="size-20" shapeClassName="fill-surface stroke-anggrek-300">
        <Icon className="size-8 text-primary" aria-hidden="true" />
      </Heptagon>
      <div className="flex flex-col gap-2">
        {code ? <p className="nums text-sm font-bold text-kencana-700">Galat {code}</p> : null}
        <h1 id="judul-galat" className="text-2xl font-bold text-anggrek-700">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">{description}</p>
        {reference ? (
          <p className="nums mt-1 text-xs text-muted-foreground">
            Kode referensi: <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-label">{reference}</code>
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
    </section>
  );
}
