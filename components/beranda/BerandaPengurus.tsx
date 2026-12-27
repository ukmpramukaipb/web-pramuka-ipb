import { PageHeader } from "@/components/patterns/PageHeader";
import { portalsFor } from "@/lib/authz/portals";
import { roleSummary } from "@/lib/authz/roles";
import type { SessionUser } from "@/lib/authz/types";
import { bolehBuka } from "@/lib/navigation-akses";

import { DaftarPekerjaan } from "./DaftarPekerjaan";
import { KotakPintas } from "./KotakPintas";
import { MulaiDariSini } from "./MulaiDariSini";
import { muatPekerjaan } from "./muat";
import { PINTAS_PRIBADI, ruangUntuk, salamWaktu } from "./definisi";

/**
 * Beranda Portal Pengurus untuk Peran selain Ketua DR. Fokus: "Yang perlu Anda kerjakan" (angka nyata dari
 * service), lalu jalan pintas pekerjaan sehari-hari. Pengguna dengan beberapa Peran mendapat satu bagian per Peran.
 */
export async function BerandaPengurus({ user, now = new Date() }: { user: SessionUser; now?: Date }) {
  const ruang = ruangUntuk(user);
  const pekerjaan = await muatPekerjaan(
    ruang.map((r) => r.kunci),
    user,
    now
  );
  const menunggu = Object.values(pekerjaan)
    .flat()
    .filter((p) => p.jumlah > 0 && p.nada === "perhatian")
    .reduce((n, p) => n + p.jumlah, 0);
  const tunggal = ruang.length === 1;
  const namaDepan = user.nama.trim().split(/\s+/)[0] || user.nama;
  const pribadi = portalsFor(user).includes("anggota") ? PINTAS_PRIBADI.filter((p) => bolehBuka(user, p.href)) : [];
  const ringkas = menunggu > 0 ? `Ada ${menunggu} hal yang menunggu Anda.` : "Tidak ada pekerjaan yang menunggu Anda.";

  return (
    <>
      <PageHeader title={`${salamWaktu(now)}, ${namaDepan}`} description={`Anda masuk sebagai ${roleSummary(user.roles)}. ${ringkas}`} />
      <div className="flex flex-col gap-10">
        {user.roles.includes("Admin_Sistem") ? <MulaiDariSini userId={user.id} /> : null}

        {ruang.length === 0 ? (
          <p className="text-sm text-muted-foreground">Peran Anda belum punya beranda khusus. Buka menu di samping untuk mulai bekerja.</p>
        ) : null}

        {ruang.map((r) => {
          const idJudul = `ruang-${r.kunci}`;
          const daftar = pekerjaan[r.kunci] ?? [];
          return (
            <section key={r.kunci} aria-labelledby={idJudul} className="flex flex-col gap-4">
              {tunggal ? (
                <h2 id={idJudul} className="sr-only">
                  {r.judul}
                </h2>
              ) : (
                <div className="flex flex-col gap-0.5 border-b border-border pb-2">
                  <h2 id={idJudul} className="text-xl font-semibold text-foreground">
                    Sebagai {r.judul}
                  </h2>
                  <p className="text-sm text-muted-foreground">{r.keterangan}</p>
                </div>
              )}
              <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8">
                <div className="flex flex-col gap-3">
                  <h3 className="text-base font-semibold text-foreground">Yang perlu Anda kerjakan</h3>
                  <DaftarPekerjaan daftar={daftar} label={`Yang perlu dikerjakan sebagai ${r.judul}`} peranLabel={r.judul} />
                </div>
                {r.pintas.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    <h3 className="text-base font-semibold text-foreground">Jalan pintas</h3>
                    <KotakPintas daftar={r.pintas} label={`Jalan pintas ${r.judul}`} className="lg:grid-cols-2 xl:grid-cols-3" />
                  </div>
                ) : null}
              </div>
            </section>
          );
        })}

        {pribadi.length > 0 ? (
          <section aria-labelledby="ruang-pribadi" className="flex flex-col gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 id="ruang-pribadi" className="text-base font-semibold text-foreground">
                Keperluan pribadi
              </h2>
              <p className="text-sm text-muted-foreground">Presensi, tugas, dan iuran Anda sendiri ada di Portal Anggota.</p>
            </div>
            <KotakPintas daftar={pribadi} label="Keperluan pribadi" className="sm:grid-cols-3 lg:grid-cols-3 xl:max-w-3xl" />
          </section>
        ) : null}
      </div>
    </>
  );
}
