"use client";

import { CalendarClock, DoorClosed, DoorOpen, UserCheck } from "lucide-react";
import { ActionForm, SubmitButton, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { aksiAturJadwalPendaftaran } from "@/lib/actions/akun";
import { aksiAturPendaftaran, aksiLantikTamu } from "@/lib/actions/pendaftaran";

const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const tgl = (d: string) => fmt.format(new Date(`${d}T00:00:00Z`));

export interface JadwalPendaftaranView {
  buka: string | null;
  tutup: string | null;
}

/** Tombol "Catat pelantikan" per Pendaftar (Req 29.4): membuat akun Tamu Racana dan mengirim undangan aktivasi. */
export function LantikTamuDialog({ anggotaId, nama, email, hariIni }: { anggotaId: string; nama: string; email: string | null; hariIni: string }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="outline" disabled={!email}>
          <UserCheck data-icon="inline-start" aria-hidden="true" />
          Catat pelantikan
        </Button>
      }
      title={`Lantik ${nama} sebagai Tamu Racana`}
      description={
        email ? (
          <>
            Akun dibuat dan undangan untuk membuat kata sandi dikirim ke <strong className="font-semibold break-all">{email}</strong>. Status berubah menjadi Anggota aktif berjenjang Tamu
            Racana.
          </>
        ) : (
          "Pendaftar ini belum punya email, sehingga undangan akun tidak dapat dikirim."
        )
      }
      action={aksiLantikTamu}
      submitLabel="Lantik dan kirim undangan"
      pendingText="Memproses…"
      hidden={{ anggotaId }}
    >
      {(e) => <TextField name="tanggal" label="Tanggal pelantikan" type="date" required defaultValue={hariIni} max={hariIni} error={e.tanggal} />}
    </FormDialog>
  );
}

function kalimatJadwal(j: JadwalPendaftaranView): string | null {
  if (j.buka && j.tutup) return `Terjadwal dibuka ${tgl(j.buka)} sampai ${tgl(j.tutup)}.`;
  if (j.buka) return `Terjadwal dibuka mulai ${tgl(j.buka)}.`;
  if (j.tutup) return `Terjadwal ditutup setelah ${tgl(j.tutup)}.`;
  return null;
}

/** Buka atau tutup masa pendaftaran publik (Req 29.1, 29.5). */
export function PendaftaranToggle({ dibuka, jadwal }: { dibuka: boolean; jadwal?: JadwalPendaftaranView }) {
  const terjadwal = jadwal ? kalimatJadwal(jadwal) : null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {dibuka ? <DoorOpen className="size-5 text-success" aria-hidden="true" /> : <DoorClosed className="size-5 text-muted-foreground" aria-hidden="true" />}
          Pendaftaran anggota baru: {dibuka ? "dibuka" : "ditutup"}
        </CardTitle>
        <CardDescription>
          {dibuka
            ? "Formulir Daftar Tamu Racana tampil di situs publik. Tutup bila kuota gelombang ini sudah cukup."
            : "Pengunjung hanya melihat informasi penutupan dan kontak sekretariat. Buka saat gelombang pendaftaran dimulai."}
          {terjadwal ? ` ${terjadwal}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {/* Mengubah tampilan situs publik seketika, jadi dikonfirmasi dulu. */}
        <FormDialog
          trigger={<Button variant={dibuka ? "outline" : "default"}>{dibuka ? "Tutup pendaftaran sekarang" : "Buka pendaftaran sekarang"}</Button>}
          title={dibuka ? "Tutup pendaftaran sekarang?" : "Buka pendaftaran sekarang?"}
          description={
            <>
              {dibuka
                ? "Formulir Daftar Tamu Racana langsung hilang dari situs publik. Pendaftar yang sudah masuk tetap tersimpan."
                : "Formulir Daftar Tamu Racana langsung tampil di situs publik dan siapa pun dapat mendaftar."}
              {terjadwal ? " Jadwal otomatis yang sudah diatur akan dihapus." : ""}
            </>
          }
          action={aksiAturPendaftaran}
          submitLabel={dibuka ? "Ya, tutup pendaftaran" : "Ya, buka pendaftaran"}
          submitVariant={dibuka ? "destructive" : "default"}
          pendingText="Menyimpan…"
          hidden={{ buka: dibuka ? "false" : "true" }}
        />
        {terjadwal ? <p className="text-xs text-muted-foreground">Menekan tombol ini menghapus jadwal otomatis.</p> : null}
      </CardContent>
    </Card>
  );
}

/** Jadwal buka/tutup otomatis. Status dihitung setiap halaman dibuka, jadi tidak bergantung pada cron. */
export function JadwalPendaftaranForm({ jadwal, hariIni }: { jadwal: JadwalPendaftaranView; hariIni: string }) {
  return (
    <ActionForm action={aksiAturJadwalPendaftaran}>
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="size-5 text-anggrek-600" aria-hidden="true" />
                Jadwal otomatis (tidak wajib)
              </CardTitle>
              <CardDescription>Pendaftaran terbuka dan tertutup sendiri pada tanggal yang Anda pilih, mengikuti waktu WIB. Kosongkan kedua tanggal untuk menghapus jadwal.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField name="buka" label="Mulai dibuka pada" type="date" defaultValue={jadwal.buka ?? ""} min={hariIni} error={e.buka} />
                <TextField name="tutup" label="Hari terakhir pendaftaran" type="date" defaultValue={jadwal.tutup ?? ""} min={hariIni} description="Setelah tanggal ini formulir ditutup." error={e.tutup} />
              </div>
            </CardContent>
            <CardFooter className="justify-end">
              <SubmitButton variant="secondary" pendingText="Menyimpan…">
                Simpan jadwal
              </SubmitButton>
            </CardFooter>
          </Card>
        );
      }}
    </ActionForm>
  );
}
