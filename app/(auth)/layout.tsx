import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="identity-line flex min-h-dvh flex-col bg-accent-subtle pt-1">
      <header className="mx-auto flex h-16 w-full max-w-[1200px] items-center px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-md text-base font-bold tracking-tight text-anggrek-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Pramuka IPB
        </Link>
      </header>
      <main id="konten" className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0">
        {children}
      </main>
    </div>
  );
}
