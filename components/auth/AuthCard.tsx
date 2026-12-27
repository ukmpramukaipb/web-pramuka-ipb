import { Lambang } from "@/components/patterns/BrandMark";

/**
 * Kartu formulir autentikasi. Kedalaman lewat border tonal (tanpa shadow), radius kartu 10px,
 * lambang resmi sebagai penanda identitas. Satu fokus per layar: formulirnya.
 */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="flex w-full max-w-[420px] flex-col gap-4">
      <section aria-labelledby="judul-auth" className="rounded-card border border-border bg-surface px-5 py-6 sm:px-8 sm:py-8">
        <header className="mb-6 flex flex-col gap-3">
          <Lambang className="size-14" priority />
          <div className="flex flex-col gap-1">
            <h1 id="judul-auth" className="text-[22px] leading-tight font-bold tracking-tight text-balance text-anggrek-800">
              {title}
            </h1>
            <p className="text-sm text-pretty text-muted-foreground">{description}</p>
          </div>
        </header>
        {children}
      </section>
      {footer}
    </div>
  );
}
