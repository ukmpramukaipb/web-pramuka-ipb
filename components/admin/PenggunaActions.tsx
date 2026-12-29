"use client";

import { KeyRound, MailPlus, Settings2, ShieldPlus, UserPlus, UserX, X } from "lucide-react";
import { Fragment, useState } from "react";
import { FormNotice } from "@/components/auth/FormNotice";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { aksiBeriPeran, aksiCabutPeran, aksiKirimAturUlangSandi, aksiKirimUlangUndangan, aksiTambahPengguna, aksiUbahStatusAkun } from "@/lib/actions/admin";
import { PERAN_INFO } from "@/lib/authz/peran-info";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/authz/roles";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { PilihanKartu } from "./PilihanKartu";
import { type OpsiOrang, PilihOrang } from "./PilihOrang";

export interface KandidatAkun {
  id: string;
  nama: string;
  nim: string | null;
  email: string | null;
}

type JenisPengguna = "anggota" | "baru" | "luar";

function IsiTambahPengguna({ e, kandidat, demo }: { e: Record<string, string>; kandidat: readonly KandidatAkun[]; demo: boolean }) {
  const [jenis, setJenis] = useState<JenisPengguna>(kandidat.length ? "anggota" : "baru");
  const [anggotaId, setAnggotaId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const opsi: OpsiOrang[] = kandidat.map((k) => ({ id: k.id, nama: k.nama, keterangan: [k.nim, k.email].filter(Boolean).join(" · ") || null, tanda: k.email ? null : "Belum ada email" }));
  return (
    <>
      <PilihanKartu
        name="jenis"
        legend="Siapa yang dibuatkan akun?"
        value={jenis}
        onChange={setJenis}
        opsi={[
          {
            value: "anggota",
            judul: "Anggota yang sudah tercatat",
            keterangan: kandidat.length ? `Pilih dari ${kandidat.length} anggota yang belum punya akun.` : "Semua anggota di buku induk sudah punya akun.",
            disabled: kandidat.length === 0,
          },
          { value: "baru", judul: "Anggota baru", keterangan: "Belum ada di buku induk. Datanya dicatat sekaligus." },
          { value: "luar", judul: "Bukan anggota", keterangan: "Pembina atau pengelola aplikasi. Peran diberikan sesudahnya." },
        ]}
      />
      {/* Kunci berbeda per cabang: kolom Email terkendali (anggota) tidak dipakai ulang sebagai kolom tak terkendali. */}
      {jenis === "anggota" ? (
        <Fragment key="anggota">
          <input type="hidden" name="anggotaId" value={anggotaId ?? ""} />
          <Field data-invalid={e.anggotaId ? true : undefined}>
            <FieldLabel htmlFor="f-anggota">Nama anggota</FieldLabel>
            <PilihOrang
              id="f-anggota"
              opsi={opsi}
              value={anggotaId}
              invalid={Boolean(e.anggotaId)}
              placeholder="Cari nama atau NIM"
              onChange={(id) => {
                setAnggotaId(id);
                setEmail(kandidat.find((k) => k.id === id)?.email ?? "");
              }}
            />
            {e.anggotaId ? <FieldError>{e.anggotaId}</FieldError> : null}
          </Field>
          <TextField
            name="email"
            label="Email"
            type="email"
            inputMode="email"
            required
            value={email}
            onChange={(ev) => setEmail(ev.target.value)}
            placeholder="nama@apps.ipb.ac.id"
            description="Diisi dari buku induk bila ada. Email yang diubah di sini ikut disimpan ke buku induk."
            error={e.email}
          />
        </Fragment>
      ) : (
        <Fragment key="lain">
          <TextField name="nama" label="Nama lengkap" required autoComplete="off" error={e.nama} />
          {jenis === "baru" ? (
            <TextField name="nim" label="NIM" placeholder="G6401231045" description="Kosongkan bila bukan mahasiswa IPB." autoCapitalize="characters" spellCheck={false} error={e.nim} />
          ) : null}
          <TextField name="email" label="Email" type="email" inputMode="email" required placeholder="nama@apps.ipb.ac.id" error={e.email} />
          {jenis === "baru" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                name="jenisKelamin"
                label="Jenis kelamin"
                required
                options={[
                  { value: "L", label: "Laki-laki (Surya Tirta Kencana)" },
                  { value: "P", label: "Perempuan (Inggita Puspa Kirana)" },
                ]}
                error={e.jenisKelamin}
              />
              <SelectField
                name="jenjang"
                label="Jenjang"
                required
                defaultValue="pandega"
                options={(["tamu", "calon_pandega", "pandega"] as const).map((j) => ({ value: j, label: LABEL_JENJANG[j] }))}
                error={e.jenjang}
              />
            </div>
          ) : null}
        </Fragment>
      )}
      <p className="text-sm text-muted-foreground">
        {demo
          ? "Mode demo: akun tercatat dan bisa diberi Peran, tetapi tidak bisa dipakai masuk karena email tidak dikirim."
          : jenis === "luar"
            ? "Undangan dikirim ke email ini. Orangnya membuat kata sandi sendiri."
            : "Akun langsung mendapat Peran Anggota. Undangan dikirim ke email ini; orangnya membuat kata sandi sendiri."}
      </p>
    </>
  );
}

export function TambahPenggunaDialog({ demo, kandidat }: { demo: boolean; kandidat: readonly KandidatAkun[] }) {
  return (
    <FormDialog
      trigger={
        <Button>
          <UserPlus data-icon="inline-start" aria-hidden="true" />
          Tambah pengguna
        </Button>
      }
      title="Tambah pengguna"
      description="Buat akun masuk untuk satu orang."
      action={aksiTambahPengguna}
      submitLabel="Buat akun & kirim undangan"
      pendingText="Membuat akun…"
      className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
    >
      {(e) => <IsiTambahPengguna e={e} kandidat={kandidat} demo={demo} />}
    </FormDialog>
  );
}

export interface OpsiBidang {
  value: string;
  label: string;
  kepalaNama: string | null;
}

function PenjelasanPeran({ role }: { role: Role }) {
  const info = PERAN_INFO[role];
  return (
    <div className="rounded-lg bg-surface-2 px-4 py-3 text-sm" aria-live="polite">
      <p className="font-medium text-foreground">{info.ringkas}</p>
      <ul className="mt-2 ml-4 flex list-disc flex-col gap-1 text-label">
        {info.bisa.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      {info.catatan ? <p className="mt-2 text-muted-foreground">{info.catatan}</p> : null}
      <p className="mt-2 text-xs text-muted-foreground">{info.lintasPeriode ? "Tetap berlaku saat kepengurusan berganti." : "Berakhir otomatis saat kepengurusan berganti."}</p>
    </div>
  );
}

function IsiBeriPeran({ e, bidang, dimiliki, nama, tertaut }: { e: Record<string, string>; bidang: readonly OpsiBidang[]; dimiliki: readonly Role[]; nama: string; tertaut: boolean }) {
  const [role, setRole] = useState<Role | "">("");
  const [bidangId, setBidangId] = useState("");
  const terpilih = bidang.find((b) => b.value === bidangId);
  return (
    <>
      <SelectField
        name="role"
        label="Peran"
        required
        options={ROLES.filter((r) => r === "Kepala_Bidang" || !dimiliki.includes(r)).map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
        onValueChange={(v) => setRole(v as Role)}
        error={e.role}
      />
      {role ? <PenjelasanPeran role={role} /> : <p className="text-sm text-muted-foreground">Pilih Peran untuk melihat apa saja yang bisa dilakukan.</p>}
      {role === "Kepala_Bidang" ? (
        <>
          <SelectField
            name="bidangId"
            label="Bidang yang dipimpin"
            required
            options={bidang.map((b) => ({ value: b.value, label: b.label }))}
            onValueChange={setBidangId}
            description={tertaut ? `${nama} sekaligus dicatat sebagai kepala bidang ini di struktur organisasi.` : "Akun ini belum tertaut ke buku induk, jadi struktur bidang tidak ikut berubah."}
            error={e.bidangId}
          />
          {terpilih?.kepalaNama && tertaut ? (
            <FormNotice tone="info">
              {terpilih.label} saat ini dipimpin {terpilih.kepalaNama}. Hak Kepala Bidang {terpilih.kepalaNama} untuk bidang ini akan dicabut.
            </FormNotice>
          ) : null}
        </>
      ) : (
        <input type="hidden" name="bidangId" value="" />
      )}
    </>
  );
}

export function BeriPeranDialog({
  userId,
  nama,
  bidang,
  dimiliki,
  tertaut,
}: {
  userId: string;
  nama: string;
  bidang: readonly OpsiBidang[];
  dimiliki: Role[];
  /** Akun tertaut ke data Anggota (struktur bidang bisa ikut diperbarui). */
  tertaut: boolean;
}) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm">
          <ShieldPlus data-icon="inline-start" aria-hidden="true" />
          Beri Peran
        </Button>
      }
      title={`Beri Peran kepada ${nama}`}
      description="Hak akses baru berlaku pada halaman berikutnya yang dibuka orang tersebut."
      action={aksiBeriPeran}
      submitLabel="Beri Peran"
      hidden={{ userId }}
      className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
    >
      {(e) => <IsiBeriPeran e={e} bidang={bidang} dimiliki={dimiliki} nama={nama} tertaut={tertaut} />}
    </FormDialog>
  );
}

export function PeranChip({ peranId, label, nama }: { peranId: string; label: string; nama: string }) {
  return (
    <Badge variant="secondary" className="h-7 gap-0.5 pr-0.5">
      <span>{label}</span>
      <FormDialog
        trigger={
          <Button variant="ghost" size="icon-xs" aria-label={`Cabut Peran ${label} dari ${nama}`} className="rounded-full">
            <X aria-hidden="true" />
          </Button>
        }
        title={`Cabut Peran ${label}?`}
        description={`${nama} kehilangan hak akses Peran ini pada halaman berikutnya yang ia buka. Riwayat Peran tetap tersimpan, dan Peran bisa diberikan lagi kapan saja.`}
        action={aksiCabutPeran}
        submitLabel="Cabut Peran"
        pendingText="Mencabut…"
        submitVariant="destructive"
        hidden={{ peranId }}
      />
    </Badge>
  );
}

function BarisAksi({ ikon: Ikon, judul, keterangan, children }: { ikon: typeof KeyRound; judul: string; keterangan: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex gap-3">
        <Ikon className="mt-0.5 size-5 shrink-0 text-anggrek-600" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-semibold text-foreground">{judul}</p>
          <p className="text-sm text-muted-foreground">{keterangan}</p>
        </div>
      </div>
      <div className="shrink-0 sm:pl-4">{children}</div>
    </div>
  );
}

/** Dialog "Kelola akun": kirim ulang undangan, kirim tautan atur ulang sandi, nonaktif/aktifkan. */
export function KelolaAkunDialog({
  userId,
  nama,
  email,
  status,
  diriSendiri,
  pernahMasuk,
  adminTerakhir,
}: {
  userId: string;
  nama: string;
  email: string;
  status: "aktif" | "nonaktif";
  diriSendiri: boolean;
  /** null = tidak diketahui (mode demo). */
  pernahMasuk: boolean | null;
  adminTerakhir: boolean;
}) {
  const [konfirmasi, setKonfirmasi] = useState(false);
  const aktif = status === "aktif";
  return (
    <Dialog onOpenChange={() => setKonfirmasi(false)}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Kelola akun ${nama}`}>
          <Settings2 data-icon="inline-start" aria-hidden="true" />
          Kelola
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Kelola akun {nama}</DialogTitle>
          <DialogDescription className="break-all">
            {email}
            {pernahMasuk === false ? " · belum pernah masuk" : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col divide-y divide-border">
          <BarisAksi
            ikon={MailPlus}
            judul="Kirim ulang undangan"
            keterangan={pernahMasuk === false ? "Orang ini belum pernah masuk. Kirim ulang bila email undangannya hilang atau kedaluwarsa." : "Untuk yang belum pernah masuk atau kehilangan email undangan."}
          >
            <ActionForm action={aksiKirimUlangUndangan} errorDisplay="toast">
              <input type="hidden" name="userId" value={userId} />
              <SubmitButton variant={pernahMasuk === false ? "default" : "outline"} size="sm" disabled={!aktif} pendingText="Mengirim…">
                Kirim undangan
              </SubmitButton>
            </ActionForm>
          </BarisAksi>
          <BarisAksi ikon={KeyRound} judul="Kirim tautan atur ulang sandi" keterangan="Untuk yang lupa kata sandi. Tautan berlaku 60 menit; sandi lama tetap berlaku sampai diganti.">
            <ActionForm action={aksiKirimAturUlangSandi} errorDisplay="toast">
              {(state) => (
                <div className="flex flex-col items-start gap-2">
                  <input type="hidden" name="userId" value={userId} />
                  <SubmitButton variant="outline" size="sm" disabled={!aktif} pendingText="Mengirim…">
                    Kirim tautan
                  </SubmitButton>
                  {state.data?.tautanDemo ? (
                    <a href={state.data.tautanDemo} className="text-sm font-semibold text-primary underline underline-offset-4">
                      Buka tautan atur ulang (mode demo)
                    </a>
                  ) : null}
                </div>
              )}
            </ActionForm>
          </BarisAksi>
          <BarisAksi
            ikon={UserX}
            judul={aktif ? "Nonaktifkan akun" : "Aktifkan akun"}
            keterangan={
              aktif
                ? diriSendiri
                  ? "Anda tidak bisa menonaktifkan akun sendiri."
                  : adminTerakhir
                    ? "Ini Admin Sistem terakhir, jadi tidak bisa dinonaktifkan."
                    : "Orang ini tidak bisa masuk sampai diaktifkan lagi. Data dan riwayatnya tetap tersimpan."
                : "Orang ini bisa masuk lagi dengan kata sandinya."
            }
          >
            {aktif && !konfirmasi ? (
              <Button variant="destructive-subtle" size="sm" disabled={diriSendiri || adminTerakhir} onClick={() => setKonfirmasi(true)}>
                Nonaktifkan
              </Button>
            ) : (
              <ActionForm action={aksiUbahStatusAkun} errorDisplay="toast" onSuccess={() => setKonfirmasi(false)}>
                <input type="hidden" name="userId" value={userId} />
                <input type="hidden" name="status" value={aktif ? "nonaktif" : "aktif"} />
                <div className="flex flex-wrap gap-2">
                  {aktif ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => setKonfirmasi(false)}>
                      Batal
                    </Button>
                  ) : null}
                  <SubmitButton variant={aktif ? "destructive" : "outline"} size="sm" pendingText="Memproses…">
                    {aktif ? "Ya, nonaktifkan" : "Aktifkan"}
                  </SubmitButton>
                </div>
              </ActionForm>
            )}
          </BarisAksi>
        </div>
        <Separator />
        <DialogFooter>
          <p className="text-xs text-muted-foreground">Setiap tindakan tercatat di Log Audit.</p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
