"use client";

import { ArrowLeft, ArrowRight, CalendarCheck, CircleCheck, Copy, ExternalLink, Plus, RefreshCcw, Save, ShieldCheck, Trash2, TriangleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormNotice } from "@/components/auth/FormNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { FormDialog } from "@/components/forms/FormDialog";
import {
  aksiAktifkanKepengurusan,
  aksiBatalkanJadwalKepengurusan,
  aksiHapusRencanaKepengurusan,
  aksiJadwalkanKepengurusan,
  aksiSimpanDrafKepengurusan,
  aksiTinjauKepengurusan,
} from "@/lib/actions/kepengurusan";
import { lihatDariPortal } from "@/lib/auth/sesi-publik";
import { ROLE_LABELS } from "@/lib/authz/roles";
import type { ActionState } from "@/lib/services/action-state";
import type { DataWizard } from "@/lib/services/organisasi/kepengurusan";
import { type BarisPerubahan, type IsiRencana, JABATAN_INTI, type KeadaanBaris, type Perubahan } from "@/lib/services/organisasi/rencana";
import { cn } from "@/lib/utils";
import { PilihanKartu } from "./PilihanKartu";
import { type OpsiOrang, PilihBanyakOrang, PilihOrang } from "./PilihOrang";

const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const tgl = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? fmt.format(new Date(`${d}T00:00:00Z`)) : "—");

const LANGKAH = [
  { n: 1, judul: "Periode baru" },
  { n: 2, judul: "Susunan pengurus" },
  { n: 3, judul: "Periksa perubahan" },
  { n: 4, judul: "Aktifkan" },
] as const;
type Langkah = 1 | 2 | 3 | 4;

const KET_JABATAN: Record<(typeof JABATAN_INTI)[number], string> = {
  Ketua_DR: "Wajib diisi.",
  Pemangku_Adat: "Memimpin Dewan Kehormatan.",
  Sekretaris: "Mengelola buku induk dan surat.",
  Bendahara: "Mengelola kas dan iuran.",
};

function keForm(isi: IsiRencana): FormData {
  const fd = new FormData();
  fd.set("rencana", JSON.stringify(isi));
  return fd;
}

const IDLE: ActionState<never> = { status: "idle" };

function Stepper({ langkah, onPilih, maks }: { langkah: Langkah; onPilih: (n: Langkah) => void; maks: Langkah }) {
  return (
    <nav aria-label="Langkah Ganti Kepengurusan" className="mb-6">
      <ol className="grid grid-cols-4 gap-2">
        {LANGKAH.map((l) => {
          const aktif = l.n === langkah;
          const selesai = l.n < langkah;
          const bisa = l.n <= maks;
          return (
            <li key={l.n}>
              <button
                type="button"
                disabled={!bisa}
                onClick={() => onPilih(l.n)}
                aria-current={aktif ? "step" : undefined}
                className={cn(
                  "flex min-h-11 w-full flex-col items-start gap-1 rounded-lg border-t-4 px-1 pt-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed",
                  aktif ? "border-anggrek-600" : selesai ? "border-anggrek-300" : "border-abu-200",
                )}
              >
                <span className={cn("nums text-xs font-semibold", aktif ? "text-anggrek-700" : "text-muted-foreground")}>Langkah {l.n}</span>
                <span className={cn("hidden text-sm font-medium sm:block", aktif ? "text-foreground" : "text-label")}>{l.judul}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm font-medium text-foreground sm:hidden">{LANGKAH[langkah - 1].judul}</p>
    </nav>
  );
}

const GRUP: { keadaan: KeadaanBaris; judul: string; ket: string; variant: "success" | "info" | "neutral" | "warning" }[] = [
  { keadaan: "baru", judul: "Mendapat jabatan", ket: "Belum menjabat di periode sekarang.", variant: "success" },
  { keadaan: "berganti", judul: "Berganti jabatan", ket: "Jabatan lama diganti jabatan baru.", variant: "info" },
  { keadaan: "tetap", judul: "Tetap menjabat", ket: "Jabatannya sama seperti sekarang.", variant: "neutral" },
  { keadaan: "selesai", judul: "Selesai menjabat", ket: "Kembali menjadi anggota biasa. Peran Anggota tetap.", variant: "warning" },
];

function BarisOrang({ b }: { b: BarisPerubahan }) {
  return (
    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:gap-4">
      <span className="font-semibold text-foreground sm:w-56 sm:shrink-0">{b.nama}</span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-label">
        {b.sebelum.length ? <span className={cn(b.keadaan !== "tetap" && "text-muted-foreground line-through decoration-abu-400")}>{b.sebelum.join(", ")}</span> : null}
        {b.keadaan === "berganti" ? <ArrowRight className="size-4 text-muted-foreground" aria-label="menjadi" /> : null}
        {b.keadaan !== "tetap" && b.sesudah.length ? <span className="font-medium text-foreground">{b.sesudah.join(", ")}</span> : null}
        {b.keadaan === "selesai" ? <span className="text-muted-foreground">Anggota</span> : null}
      </span>
    </li>
  );
}

/** Rencana yang sudah dijadwalkan: ringkasan + tombol batalkan (kembali menjadi draf). */
export function RencanaTerjadwal({ data }: { data: DataWizard }) {
  const r = data.rencana!;
  const nama = new Map(data.kandidat.map((k) => [k.id, k.nama]));
  const inti = JABATAN_INTI.filter((j) => r.inti[j]).map((j) => `${ROLE_LABELS[j]}: ${nama.get(r.inti[j]!) ?? "?"}`);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <CalendarCheck className="size-5 text-anggrek-600" aria-hidden="true" />
          Kepengurusan {r.periode.nama} dijadwalkan aktif {tgl(r.periode.mulai)}
        </CardTitle>
        <CardDescription>
          Berjalan otomatis pukul 06.00 WIB pada tanggal itu. Sampai saat itu pengurus sekarang tetap menjabat. Untuk mengubah susunan, batalkan jadwal dulu; isinya tetap tersimpan
          sebagai draf.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <ul className="ml-4 list-disc text-label">
          {inti.map((t) => (
            <li key={t}>{t}</li>
          ))}
          <li>
            {r.bidang.length} bidang, {r.bidang.filter((b) => b.kepala).length} dengan kepala bidang, {r.bidang.reduce((n, b) => n + b.staf.length, 0)} staf
          </li>
          {r.admin.tambah.length || r.admin.lepas.length ? <li>Ada serah terima Admin Sistem</li> : null}
        </ul>
        <p className="text-muted-foreground">Bila tugas terjadwal harian belum diatur di server, batalkan jadwal pada tanggal mulai lalu pilih Aktifkan sekarang.</p>
      </CardContent>
      <CardFooter>
        <FormDialog
          trigger={
            <Button variant="outline">
              <RefreshCcw data-icon="inline-start" aria-hidden="true" />
              Batalkan jadwal
            </Button>
          }
          title="Batalkan jadwal pergantian?"
          description="Tidak ada yang berubah pada kepengurusan sekarang. Susunan yang sudah diisi disimpan sebagai draf agar bisa diubah lalu dijadwalkan atau diaktifkan lagi."
          action={aksiBatalkanJadwalKepengurusan}
          submitLabel="Ya, batalkan jadwal"
          pendingText="Membatalkan…"
        />
      </CardFooter>
    </Card>
  );
}

export function GantiKepengurusanWizard({ data }: { data: DataWizard }) {
  const router = useRouter();
  const awal: IsiRencana = data.rencana ? { periode: data.rencana.periode, inti: data.rencana.inti, bidang: data.rencana.bidang, admin: data.rencana.admin } : data.saran;
  const [isi, setIsi] = useState<IsiRencana>(awal);
  const [langkah, setLangkah] = useState<Langkah>(1);
  const [maks, setMaks] = useState<Langkah>(data.rencana ? 2 : 1);
  const [perubahan, setPerubahan] = useState<Perubahan | null>(null);
  const [galat1, setGalat1] = useState<Record<string, string>>({});
  const [cara, setCara] = useState<"sekarang" | "jadwal">(isi.periode.mulai > data.hariIni ? "jadwal" : "sekarang");
  const [sudahPeriksa, setSudahPeriksa] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [salinDialog, setSalinDialog] = useState(false);
  const [buangDialog, setBuangDialog] = useState(false);
  const [selesai, setSelesai] = useState<string | null>(null);
  const [pending, mulai] = useTransition();

  const opsiAnggota: OpsiOrang[] = data.kandidat.map((k) => ({
    id: k.id,
    nama: k.nama,
    keterangan: [k.nim, k.bidangNama].filter(Boolean).join(" · ") || null,
    tanda: k.punyaAkun ? null : "Belum punya akun",
  }));
  const adminSekarang = data.akun.filter((a) => a.admin);
  const opsiAdminBaru: OpsiOrang[] = data.akun.filter((a) => !a.admin).map((a) => ({ id: a.id, nama: a.nama, keterangan: a.email }));

  const ubah = (f: (v: IsiRencana) => IsiRencana) => {
    setIsi(f);
    setPerubahan(null);
    setSudahPeriksa(false);
  };
  const pergi = (n: Langkah) => {
    setLangkah(n);
    setMaks((m) => (n > m ? n : m));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  function cekLangkah1(): boolean {
    const g: Record<string, string> = {};
    if (!isi.periode.nama.trim()) g.nama = "Isi nama periode, misalnya 2026/2027.";
    if (!isi.periode.mulai) g.mulai = "Pilih tanggal mulai.";
    if (!isi.periode.selesai) g.selesai = "Pilih tanggal selesai.";
    else if (isi.periode.mulai && isi.periode.selesai <= isi.periode.mulai) g.selesai = "Tanggal selesai harus setelah tanggal mulai.";
    setGalat1(g);
    return Object.keys(g).length === 0;
  }

  function simpanDraf(lalu?: () => void) {
    mulai(async () => {
      const r = await aksiSimpanDrafKepengurusan(IDLE, keForm(isi));
      if (r.status === "success") {
        toast.success(r.message);
        lalu?.();
      } else toast.error(r.message ?? "Draf belum tersimpan.");
    });
  }

  function tinjau() {
    mulai(async () => {
      const r = await aksiTinjauKepengurusan(IDLE, keForm(isi));
      if (r.status === "success" && r.data) {
        setPerubahan(r.data);
        pergi(3);
      } else toast.error(r.message ?? "Perubahan belum bisa dihitung.");
    });
  }

  function jalankan() {
    mulai(async () => {
      const aksi = cara === "sekarang" ? aksiAktifkanKepengurusan : aksiJadwalkanKepengurusan;
      const r = await aksi(IDLE, keForm(isi));
      setKonfirmasi(false);
      if (r.status !== "success") {
        toast.error(r.message ?? "Belum berhasil.");
        return;
      }
      toast.success(r.message);
      if (cara === "sekarang") setSelesai(r.message ?? "Kepengurusan baru sudah aktif.");
      router.refresh();
    });
  }

  function buang() {
    mulai(async () => {
      const r = await aksiHapusRencanaKepengurusan(IDLE, new FormData());
      setBuangDialog(false);
      if (r.status === "success") {
        toast.success(r.message);
        setIsi(data.saran);
        setPerubahan(null);
        setLangkah(1);
        setMaks(1);
        router.refresh();
      } else toast.error(r.message ?? "Draf belum dibuang.");
    });
  }

  if (selesai) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CircleCheck className="size-6 text-success" aria-hidden="true" />
            Serah terima selesai
          </CardTitle>
          <CardDescription>{selesai}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm text-label">
          <p>Pengurus baru langsung bisa memakai hak barunya pada halaman berikutnya yang mereka buka. Pengurus lama mendapat pemberitahuan bahwa masa jabatannya selesai.</p>
          <p>Ketua Reka Kerja kegiatan yang masih berjalan perlu ditetapkan ulang dari halaman Kegiatan.</p>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          <Button asChild>
            <a href={lihatDariPortal("/tentang/struktur")} target="_blank" rel="noreferrer">
              Lihat struktur di situs
              <ExternalLink data-icon="inline-end" aria-hidden="true" />
            </a>
          </Button>
          <Button asChild variant="outline">
            <Link href="/pengurus/admin">Ke Pengguna &amp; Peran</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  const blokir = perubahan?.masalah.filter((m) => m.tingkat === "blokir") ?? [];
  const peringatan = perubahan?.masalah.filter((m) => m.tingkat === "peringatan") ?? [];
  const bisaJadwal = isi.periode.mulai > data.hariIni;

  return (
    <div className="flex flex-col">
      {data.rencana?.galatAktivasi ? (
        <FormNotice tone="danger" className="mb-4">
          Aktivasi terjadwal pada {new Date(data.rencana.galatAktivasi.pada).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} gagal: {data.rencana.galatAktivasi.pesan} Rencana
          dikembalikan menjadi draf. Perbaiki lalu aktifkan atau jadwalkan lagi.
        </FormNotice>
      ) : data.rencana ? (
        <FormNotice tone="info" className="mb-4">
          Melanjutkan draf yang disimpan {new Date(data.rencana.diubahPada).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" })}.
        </FormNotice>
      ) : null}

      <Stepper langkah={langkah} maks={maks} onPilih={(n) => (n === 3 && !perubahan ? tinjau() : setLangkah(n))} />

      {langkah === 1 ? (
        <Card>
          <CardHeader>
            <CardTitle>Nama dan tanggal periode baru</CardTitle>
            <CardDescription>
              {data.periodeAktif
                ? `Periode sekarang: ${data.periodeAktif.nama} (${tgl(data.periodeAktif.mulai)} sampai ${tgl(data.periodeAktif.selesai)}). Periode baru harus mulai setelah ${tgl(data.periodeAktif.mulai)}.`
                : "Belum ada periode. Ini akan menjadi periode pertama."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup className="gap-4">
              <Field data-invalid={galat1.nama ? true : undefined}>
                <FieldLabel htmlFor="p-nama">Nama periode</FieldLabel>
                <Input id="p-nama" value={isi.periode.nama} aria-invalid={galat1.nama ? true : undefined} onChange={(e) => ubah((v) => ({ ...v, periode: { ...v.periode, nama: e.target.value } }))} />
                <FieldDescription>{galat1.nama ?? "Biasanya tahun kepengurusan, misalnya 2026/2027."}</FieldDescription>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={galat1.mulai ? true : undefined}>
                  <FieldLabel htmlFor="p-mulai">Tanggal mulai</FieldLabel>
                  <Input id="p-mulai" type="date" value={isi.periode.mulai} aria-invalid={galat1.mulai ? true : undefined} onChange={(e) => ubah((v) => ({ ...v, periode: { ...v.periode, mulai: e.target.value } }))} />
                  <FieldDescription>{galat1.mulai ?? "Pengurus baru bisa diaktifkan otomatis pada tanggal ini."}</FieldDescription>
                </Field>
                <Field data-invalid={galat1.selesai ? true : undefined}>
                  <FieldLabel htmlFor="p-selesai">Tanggal selesai</FieldLabel>
                  <Input id="p-selesai" type="date" value={isi.periode.selesai} aria-invalid={galat1.selesai ? true : undefined} onChange={(e) => ubah((v) => ({ ...v, periode: { ...v.periode, selesai: e.target.value } }))} />
                  {galat1.selesai ? <FieldDescription>{galat1.selesai}</FieldDescription> : null}
                </Field>
              </div>
            </FieldGroup>
          </CardContent>
          {data.rencana ? (
            <CardFooter>
              <Button type="button" variant="ghost" size="sm" onClick={() => setBuangDialog(true)}>
                <Trash2 data-icon="inline-start" aria-hidden="true" />
                Buang draf dan mulai dari awal
              </Button>
            </CardFooter>
          ) : null}
        </Card>
      ) : null}

      {langkah === 2 ? (
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Pengurus inti</CardTitle>
              <CardDescription>Cari dengan mengetik nama atau NIM. Hanya anggota aktif yang bisa dipilih.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col divide-y divide-border">
              {JABATAN_INTI.map((j) => (
                <div key={j} className="grid gap-2 py-3 first:pt-0 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
                  <div>
                    <Label htmlFor={`inti-${j}`} className="text-sm font-semibold text-foreground">
                      {ROLE_LABELS[j]}
                    </Label>
                    <p className="text-xs text-muted-foreground">{KET_JABATAN[j]}</p>
                  </div>
                  <PilihOrang
                    id={`inti-${j}`}
                    labelAria={ROLE_LABELS[j]}
                    opsi={opsiAnggota}
                    value={isi.inti[j]}
                    placeholder="Pilih anggota"
                    onChange={(id) => ubah((v) => ({ ...v, inti: { ...v.inti, [j]: id } }))}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Bidang</CardTitle>
              <CardDescription>Kepala bidang otomatis mendapat hak Kepala Bidang. Staf dipindah ke bidang ini; staf Huminfo juga mendapat hak mengelola berita.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={data.salinan.length === 0} onClick={() => setSalinDialog(true)}>
                  <Copy data-icon="inline-start" aria-hidden="true" />
                  Salin bidang &amp; staf dari periode lalu
                </Button>
              </div>
              {isi.bidang.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada bidang. Tambahkan bidang atau salin dari periode lalu.</p> : null}
              {isi.bidang.map((b, i) => (
                <section key={i} aria-label={`Bidang ${b.nama || i + 1}`} className="flex flex-col gap-3 rounded-lg bg-surface-2 p-4">
                  <div className="flex items-end gap-2">
                    <Field className="flex-1">
                      <FieldLabel htmlFor={`b-nama-${i}`}>Nama bidang</FieldLabel>
                      <Input
                        id={`b-nama-${i}`}
                        value={b.nama}
                        readOnly={b.kode === "huminfo"}
                        onChange={(e) => ubah((v) => ({ ...v, bidang: v.bidang.map((x, k) => (k === i ? { ...x, nama: e.target.value } : x)) }))}
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={b.kode === "huminfo"}
                      aria-label={`Hapus bidang ${b.nama || i + 1}`}
                      title={b.kode === "huminfo" ? "Bidang Huminfo dipakai untuk hak kelola berita dan tidak bisa dihapus" : undefined}
                      onClick={() => ubah((v) => ({ ...v, bidang: v.bidang.filter((_, k) => k !== i) }))}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
                    <Label htmlFor={`b-kepala-${i}`} className="text-sm font-medium text-label">
                      Kepala bidang
                    </Label>
                    <PilihOrang
                      id={`b-kepala-${i}`}
                      labelAria={`Kepala ${b.nama || "bidang"}`}
                      opsi={opsiAnggota}
                      value={b.kepala}
                      placeholder="Pilih kepala bidang"
                      onChange={(id) => ubah((v) => ({ ...v, bidang: v.bidang.map((x, k) => (k === i ? { ...x, kepala: id, staf: x.staf.filter((s) => s !== id) } : x)) }))}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-start">
                    <span className="pt-2 text-sm font-medium text-label">Staf ({b.staf.length})</span>
                    <PilihBanyakOrang
                      labelAria={`staf ${b.nama || "bidang"}`}
                      opsi={opsiAnggota.filter((o) => o.id !== b.kepala)}
                      value={b.staf}
                      onChange={(ids) => ubah((v) => ({ ...v, bidang: v.bidang.map((x, k) => (k === i ? { ...x, staf: ids } : x)) }))}
                    />
                  </div>
                </section>
              ))}
              <Button type="button" variant="outline" className="self-start" onClick={() => ubah((v) => ({ ...v, bidang: [...v.bidang, { kode: "", nama: "", kepala: null, staf: [] }] }))}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Tambah bidang
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-anggrek-600" aria-hidden="true" />
                Admin Sistem
              </CardTitle>
              <CardDescription>Admin Sistem tidak ikut berganti otomatis. Bila pengelola aplikasi berganti, tambahkan penerusnya lalu lepaskan yang lama. Minimal satu harus tersisa.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <ul className="flex flex-col gap-2">
                {adminSekarang.map((a) => {
                  const lepas = isi.admin.lepas.includes(a.id);
                  return (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                      <span className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {a.nama}
                          {a.id === data.saya ? <span className="ml-1.5 text-xs text-muted-foreground">(Anda)</span> : null}
                        </span>
                        <span className="text-xs break-all text-muted-foreground">{a.email}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <Checkbox
                          id={`lepas-${a.id}`}
                          checked={lepas}
                          onCheckedChange={(c) => ubah((v) => ({ ...v, admin: { ...v.admin, lepas: c === true ? [...v.admin.lepas, a.id] : v.admin.lepas.filter((x) => x !== a.id) } }))}
                        />
                        <Label htmlFor={`lepas-${a.id}`} className="text-sm">
                          Lepas Peran Admin
                        </Label>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {isi.admin.tambah.length ? (
                <ul className="flex flex-col gap-2">
                  {isi.admin.tambah.map((id) => {
                    const a = data.akun.find((x) => x.id === id);
                    return (
                      <li key={id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-success-subtle px-3 py-2 text-sm">
                        <span>
                          <span className="font-medium text-foreground">{a?.nama ?? "Pengguna"}</span> <span className="text-success-text">menjadi Admin Sistem</span>
                        </span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => ubah((v) => ({ ...v, admin: { ...v.admin, tambah: v.admin.tambah.filter((x) => x !== id) } }))}>
                          Batal
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
                <Label htmlFor="admin-baru" className="text-sm font-medium text-label">
                  Tambah Admin Sistem
                </Label>
                <PilihOrang
                  id="admin-baru"
                  labelAria="Admin Sistem baru"
                  opsi={opsiAdminBaru.filter((o) => !isi.admin.tambah.includes(o.id))}
                  value={null}
                  placeholder="Pilih akun penerus (tidak wajib)"
                  onChange={(id) => id && ubah((v) => ({ ...v, admin: { ...v.admin, tambah: [...v.admin.tambah, id] } }))}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {langkah === 3 && perubahan ? (
        <div className="flex flex-col gap-6">
          {blokir.length ? (
            <FormNotice tone="danger">
              <p className="font-semibold">Perbaiki dulu sebelum melanjutkan:</p>
              <ul className="mt-1 ml-4 list-disc">
                {blokir.map((m) => (
                  <li key={m.pesan}>
                    {m.pesan}{" "}
                    <button type="button" className="font-semibold underline underline-offset-4" onClick={() => setLangkah(m.langkah)}>
                      Ke langkah {m.langkah}
                    </button>
                  </li>
                ))}
              </ul>
            </FormNotice>
          ) : (
            <FormNotice tone="success">Susunan lengkap dan siap diaktifkan.</FormNotice>
          )}
          {perubahan.tanpaAkun.length ? (
            <Card>
              <CardHeader>
                <CardTitle>{perubahan.tanpaAkun.length} orang belum punya akun</CardTitle>
                <CardDescription>Mereka harus punya akun agar bisa memakai hak pengurusnya. Simpan draf, buatkan akunnya, lalu kembali ke halaman ini.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-foreground">{perubahan.tanpaAkun.map((t) => t.nama).join(", ")}</p>
              </CardContent>
              <CardFooter>
                <Button type="button" onClick={() => simpanDraf(() => router.push("/pengurus/anggota/buat-akun"))} disabled={pending}>
                  <UserPlus data-icon="inline-start" aria-hidden="true" />
                  Simpan draf lalu buat akun
                </Button>
              </CardFooter>
            </Card>
          ) : null}
          {peringatan.length ? (
            <FormNotice tone="info">
              <p className="font-semibold">Perlu diketahui:</p>
              <ul className="mt-1 ml-4 list-disc">
                {peringatan.map((m) => (
                  <li key={m.pesan}>{m.pesan}</li>
                ))}
              </ul>
            </FormNotice>
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>Yang berubah pada {isi.periode.nama || "periode baru"}</CardTitle>
              <CardDescription>
                Tidak berubah: {perubahan.tetap.anggota} anggota tetap anggota, {perubahan.tetap.pembina} Pembina tetap Pembina, dan seluruh data anggota, keuangan, serta arsip tetap
                tersimpan.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              {GRUP.map((g) => {
                const baris = perubahan.baris.filter((b) => b.keadaan === g.keadaan);
                if (!baris.length) return null;
                return (
                  <section key={g.keadaan} aria-labelledby={`grup-${g.keadaan}`}>
                    <h3 id={`grup-${g.keadaan}`} className="flex items-center gap-2 text-base font-semibold text-foreground">
                      {g.judul}
                      <Badge variant={g.variant}>{baris.length} orang</Badge>
                    </h3>
                    <p className="text-sm text-muted-foreground">{g.ket}</p>
                    <ul className="mt-1 flex flex-col divide-y divide-border">
                      {baris.map((b) => (
                        <BarisOrang key={b.kunci} b={b} />
                      ))}
                    </ul>
                  </section>
                );
              })}
              <section aria-labelledby="grup-admin">
                <h3 id="grup-admin" className="text-base font-semibold text-foreground">
                  Admin Sistem
                </h3>
                <p className="mt-1 text-sm text-label">
                  Sekarang: {perubahan.admin.sebelum.join(", ") || "tidak ada"}. Sesudahnya: <span className="font-medium text-foreground">{perubahan.admin.sesudah.join(", ") || "tidak ada"}</span>.
                </p>
              </section>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {langkah === 4 && perubahan ? (
        <Card>
          <CardHeader>
            <CardTitle>Kapan pengurus baru mulai berlaku?</CardTitle>
            <CardDescription>
              Periode {isi.periode.nama} mulai {tgl(isi.periode.mulai)}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <PilihanKartu
              name="cara"
              legend="Pilih salah satu"
              value={cara}
              onChange={setCara}
              opsi={[
                { value: "sekarang", judul: "Aktifkan sekarang", keterangan: "Peran lama berakhir dan Peran baru berlaku hari ini." },
                {
                  value: "jadwal",
                  judul: `Jadwalkan pada ${tgl(isi.periode.mulai)}`,
                  keterangan: bisaJadwal
                    ? "Berjalan otomatis pukul 06.00 WIB pada tanggal itu. Sampai saat itu pengurus lama tetap menjabat dan jadwal bisa dibatalkan."
                    : "Tidak tersedia karena tanggal mulai sudah tiba.",
                  disabled: !bisaJadwal,
                },
              ]}
            />
            <div className="flex items-start gap-3">
              <Checkbox id="sudah-periksa" checked={sudahPeriksa} onCheckedChange={(c) => setSudahPeriksa(c === true)} className="mt-0.5" />
              <Label htmlFor="sudah-periksa" className="text-sm leading-snug font-normal">
                Saya sudah memeriksa daftar perubahan di langkah 3.
              </Label>
            </div>
          </CardContent>
          <CardFooter className="justify-end">
            <Button type="button" size="lg" disabled={!sudahPeriksa || blokir.length > 0 || pending} onClick={() => setKonfirmasi(true)}>
              {cara === "sekarang" ? <RefreshCcw data-icon="inline-start" aria-hidden="true" /> : <CalendarCheck data-icon="inline-start" aria-hidden="true" />}
              {cara === "sekarang" ? "Aktifkan kepengurusan baru" : "Jadwalkan pergantian"}
            </Button>
          </CardFooter>
        </Card>
      ) : null}

      <div className="sticky bottom-0 z-20 mt-6 rounded-lg border border-border bg-surface/95 px-3 py-3 shadow-raised backdrop-blur supports-[backdrop-filter]:bg-surface/85">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => simpanDraf()} disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <Save data-icon="inline-start" aria-hidden="true" />}
            Simpan draf
          </Button>
          <div className="flex gap-2">
            {langkah > 1 ? (
              <Button type="button" variant="outline" onClick={() => setLangkah((l) => (l - 1) as Langkah)} disabled={pending}>
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                Kembali
              </Button>
            ) : null}
            {langkah === 1 ? (
              <Button type="button" onClick={() => cekLangkah1() && pergi(2)}>
                Lanjut
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            ) : null}
            {langkah === 2 ? (
              <Button type="button" onClick={tinjau} disabled={pending}>
                {pending ? <Spinner data-icon="inline-start" aria-hidden="true" /> : null}
                Periksa perubahan
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            ) : null}
            {langkah === 3 ? (
              <Button type="button" onClick={() => pergi(4)} disabled={blokir.length > 0}>
                Lanjut
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{cara === "sekarang" ? `Aktifkan kepengurusan ${isi.periode.nama} sekarang?` : `Jadwalkan pada ${tgl(isi.periode.mulai)}?`}</DialogTitle>
            <DialogDescription>
              {cara === "sekarang"
                ? `${perubahan?.baris.filter((b) => b.keadaan === "selesai" || b.keadaan === "berganti").length ?? 0} orang kehilangan jabatan lama dan ${
                    perubahan?.baris.filter((b) => b.keadaan === "baru" || b.keadaan === "berganti").length ?? 0
                  } orang mendapat jabatan baru hari ini. Pergantian ini tidak bisa dibatalkan otomatis; perbaikan dilakukan lewat Pengguna & Peran.`
                : "Sampai tanggal itu tidak ada yang berubah. Jadwal bisa dibatalkan dari halaman ini kapan saja sebelum tanggal mulai."}
            </DialogDescription>
          </DialogHeader>
          {cara === "sekarang" ? (
            <p className="flex gap-2 text-sm text-warning-text">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Pastikan pengurus baru sudah diberi tahu.
            </p>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Kembali
              </Button>
            </DialogClose>
            <Button type="button" onClick={jalankan} disabled={pending}>
              {pending ? <Spinner data-icon="inline-start" aria-hidden="true" /> : null}
              {cara === "sekarang" ? "Ya, aktifkan sekarang" : "Ya, jadwalkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={salinDialog} onOpenChange={setSalinDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Salin bidang dari periode lalu?</DialogTitle>
            <DialogDescription>
              Daftar bidang di langkah ini diganti dengan {data.salinan.length} bidang periode sekarang beserta stafnya. Kepala bidang tidak disalin. Pilihan pengurus inti dan Admin
              Sistem tidak berubah.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              onClick={() => {
                ubah((v) => ({ ...v, bidang: data.salinan.map((b) => ({ ...b, staf: [...b.staf] })) }));
                setSalinDialog(false);
                toast.success("Bidang dan staf disalin. Pilih kepala tiap bidang.");
              }}
            >
              Ya, salin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={buangDialog} onOpenChange={setBuangDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Buang draf?</DialogTitle>
            <DialogDescription>Susunan yang sudah Anda isi dihapus. Kepengurusan yang sekarang tidak berubah.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Batal
              </Button>
            </DialogClose>
            <Button type="button" variant="destructive" onClick={buang} disabled={pending}>
              Ya, buang draf
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
