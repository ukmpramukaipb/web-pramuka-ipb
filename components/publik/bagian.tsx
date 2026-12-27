import Image from "next/image";
import Link from "next/link";
import { paragrafTeks } from "@/lib/services/konten/teks";
import { cn } from "@/lib/utils";

/** Lebar isi Portal Publik: kiri dan kanan sama di semua bagian. */
export function Wadah({ className, children, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("mx-auto w-full max-w-[1200px] px-4 sm:px-6", className)} {...props}>
      {children}
    </div>
  );
}

/** Pembatas bergerigi (lihat utilitas `gerigi` di globals.css). */
export function Gerigi({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("gerigi", className)} />;
}

/** Judul halaman dalam: h1 besar, pengantar singkat, ditutup gerigi. */
export function JudulHalaman({ judul, pengantar, children }: { judul: string; pengantar?: string; children?: React.ReactNode }) {
  return (
    <header className="border-b border-border bg-surface">
      <Wadah className="py-10 sm:py-14">
        <h1 className="masuk max-w-[22ch] text-3xl leading-[1.1] font-bold tracking-tight text-gudep-950 sm:text-4xl lg:text-5xl">{judul}</h1>
        {pengantar ? (
          <p className="masuk mt-4 max-w-[62ch] text-base leading-7 text-label sm:text-lg sm:leading-8" style={{ "--tunda": "80ms" } as React.CSSProperties}>
            {pengantar}
          </p>
        ) : null}
        {children}
      </Wadah>
      <Gerigi />
    </header>
  );
}

export function JudulBagian({ judul, id, children, className }: { judul: string; id?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-2", className)}>
      <h2 id={id} className="text-2xl leading-tight font-bold tracking-tight text-gudep-950 sm:text-3xl">{judul}</h2>
      {children}
    </div>
  );
}

/** Tautan teks dengan garis bawah yang tergambar saat disorot. */
export function TautanPanah({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "group/tautan inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_2px] bg-bottom bg-no-repeat transition-[background-size] duration-200 ease-out-racana group-hover/tautan:bg-[length:100%_2px]">{children}</span>
      <span aria-hidden="true" className="transition-transform duration-200 ease-out-racana group-hover/tautan:translate-x-0.5">
        →
      </span>
    </Link>
  );
}

/** Lambang di atas latar gelap (anggrek-900): gigi emas dan lingkaran magenta tetap terbaca. */
export function LambangBesar({ className }: { className?: string }) {
  return <Image src="/brand/lambang-pramuka-ipb.png" alt="" width={516} height={516} sizes="(min-width: 1024px) 400px, 70vw" className={cn("object-contain", className)} />;
}

/** Logo lengkap (dengan tulisan hitam) hanya di atas putih. */
export function LogoLengkap({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/brand/logo-pramuka-ipb.png"
      alt="Logo Pramuka IPB: roda gigi emas berisi lingkaran magenta dengan dua tunas kelapa kuning dan bintang"
      width={656}
      height={651}
      priority={priority}
      sizes="(min-width: 1024px) 440px, 80vw"
      className={cn("h-auto w-full object-contain", className)}
    />
  );
}

/** Pecah teks polos menjadi paragraf; mengenali baris baru dari formulir peramban (`\r\n`). */
export function paragrafDari(teks: string): string[] {
  return paragrafTeks(teks);
}
