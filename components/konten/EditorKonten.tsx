"use client";

/**
 * Editor berita/galeri satu halaman penuh, dirancang untuk ponsel: judul, isi (toolbar sederhana), foto, lalu
 * penerbitan. Tulisan disimpan otomatis di perangkat; meninggalkan halaman dengan perubahan yang belum disimpan
 * memunculkan peringatan. Bila server menolak (galat, sesi berakhir, sinyal putus), semua isian tetap ada.
 */
import { CalendarClock, ExternalLink, Eye, RotateCcw, Save, Send, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { FormNotice } from "@/components/auth/FormNotice";
import { KonfirmasiAksi } from "@/components/patterns/KonfirmasiAksi";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { AlbumGaleri } from "@/components/publik/kartu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { aksiSimpanKonten } from "@/lib/actions/desain";
import { lihatDariPortal } from "@/lib/auth/sesi-publik";
import type { ActionState } from "@/lib/services/action-state";
import { dateKeWaktuWib, type StatusKonten, waktuWibKeDate } from "@/lib/services/konten/aturan";
import { bersihkanHtml } from "@/lib/services/konten/html";
import type { FotoKonten, HasilSimpanKonten, KontenEditor } from "@/lib/services/konten";
import { buatSlug } from "@/lib/validation/desain";
import { ArtikelBerita } from "./ArtikelBerita";
import { bacaDraf, type DrafLokal, hapusDraf, kunciDraf, tulisDraf } from "./drafLokal";
import { EditorTeks } from "./EditorTeks";
import { buangUnggahan, type FotoEditor, fotoDariServer, KelolaFoto } from "./KelolaFoto";

type Aksi = "draf" | "terbit" | "tarik";

const WAKTU = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const JAM = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" });

const panjangTeks = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim().length;

function fotoSiap(f: FotoEditor): FotoKonten | null {
  return f.status === "siap" && f.data ? { ...f.data, keterangan: f.keterangan.trim() } : null;
}

interface Isian {
  judul: string;
  isi: string;
  modeTanggal: "sekarang" | "pilih";
  tanggal: string;
  slug: string;
  foto: readonly FotoEditor[];
}

/** Sidik isian untuk mendeteksi perubahan yang belum tersimpan di server. */
function sidik(x: Isian): string {
  return JSON.stringify([x.judul.trim(), x.isi, x.modeTanggal, x.modeTanggal === "pilih" ? x.tanggal : "", x.slug.trim(), x.foto.map((f) => [f.data?.id ?? f.kunci, f.keterangan.trim()])]);
}

export function EditorKonten({ awal, breadcrumbs, maksFoto }: { awal: KontenEditor; breadcrumbs: { title: string; href?: string }[]; maksFoto: number }) {
  const router = useRouter();
  const uid = useId();
  const jenis = awal.jenis;
  const label = jenis === "berita" ? "berita" : "album";

  const [kontenId, setKontenId] = useState(awal.id);
  const [baru, setBaru] = useState(awal.baru);
  const [judul, setJudul] = useState(awal.judul);
  const [isi, setIsi] = useState(awal.isi);
  const [kunciReset, setKunciReset] = useState(0);
  const [foto, setFoto] = useState<FotoEditor[]>(() => awal.media.map((m) => fotoDariServer(m, true)));
  const [modeTanggal, setModeTanggal] = useState<"sekarang" | "pilih">(awal.terbitPada ? "pilih" : "sekarang");
  const [tanggal, setTanggal] = useState(awal.terbitPada);
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState<StatusKonten>(awal.status);
  const [versi, setVersi] = useState(awal.versi);
  const [slugTersimpan, setSlugTersimpan] = useState(awal.slug);
  const [slugTerkunci, setSlugTerkunci] = useState(awal.slugTerkunci);
  const [galat, setGalat] = useState<Record<string, string>>({});
  const [pesanGalat, setPesanGalat] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState<Aksi | null>(null);
  const [drafDitemukan, setDrafDitemukan] = useState<DrafLokal | null>(null);
  const [disimpanLokal, setDisimpanLokal] = useState<number | null>(null);
  const [lokalGagal, setLokalGagal] = useState(false);
  const [pratinjau, setPratinjau] = useState(false);
  const [konfirmasiTarik, setKonfirmasiTarik] = useState(false);
  const [konfirmasiTerbit, setKonfirmasiTerbit] = useState(false);
  const [sekarang, setSekarang] = useState<number | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  const kunci = kunciDraf({ baru, id: kontenId, jenis });
  const isian: Isian = { judul, isi, modeTanggal, tanggal, slug, foto };
  const sidikKini = sidik(isian);
  const tersimpan = useRef(sidik({ judul: awal.judul, isi: awal.isi, modeTanggal: awal.terbitPada ? "pilih" : "sekarang", tanggal: awal.terbitPada, slug: "", foto: awal.media.map((m) => fotoDariServer(m, true)) }));
  const kotor = sidikKini !== tersimpan.current;

  // Jam dibaca di peramban saja (menghindari beda render server/klien).
  useEffect(() => {
    setSekarang(Date.now());
    const t = setInterval(() => setSekarang(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Draf di perangkat dari kunjungan sebelumnya.
  useEffect(() => {
    const d = bacaDraf(kunciDraf({ baru: awal.baru, id: awal.id, jenis: awal.jenis }));
    if (!d) return;
    const isiDraf: Isian = { judul: d.judul, isi: d.isi, modeTanggal: d.modeTanggal, tanggal: d.tanggal, slug: d.slug, foto: d.media.map((m) => fotoDariServer(m, false)) };
    if (sidik(isiDraf) !== tersimpan.current) setDrafDitemukan(d);
    else hapusDraf(kunciDraf({ baru: awal.baru, id: awal.id, jenis: awal.jenis }));
  }, [awal.baru, awal.id, awal.jenis]);

  // Simpan otomatis di perangkat (tidak menimpa draf lama yang belum diputuskan pengguna).
  useEffect(() => {
    if (!kotor || drafDitemukan) return;
    const t = setTimeout(() => {
      const ok = tulisDraf(kunci, {
        v: 1,
        id: kontenId,
        jenis,
        judul,
        isi,
        media: foto.map(fotoSiap).filter((f): f is FotoKonten => f !== null),
        modeTanggal,
        tanggal,
        slug,
        versi,
        disimpanPada: Date.now(),
      });
      setLokalGagal(!ok);
      if (ok) setDisimpanLokal(Date.now());
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sidikKini, kotor, drafDitemukan]);

  // Peringatan saat menutup tab atau berpindah halaman dengan perubahan yang belum tersimpan di server.
  useEffect(() => {
    if (!kotor) return;
    const sebelumTutup = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const klik = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.origin !== window.location.origin) return;
      if (a.pathname === window.location.pathname) return;
      if (!window.confirm("Perubahan belum disimpan ke situs. Tulisan tetap tersimpan di perangkat ini. Tetap tinggalkan halaman?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", sebelumTutup);
    document.addEventListener("click", klik, true);
    return () => {
      window.removeEventListener("beforeunload", sebelumTutup);
      document.removeEventListener("click", klik, true);
    };
  }, [kotor]);

  function pulihkan(d: DrafLokal) {
    setKontenId(d.id);
    setJudul(d.judul);
    setIsi(d.isi);
    setModeTanggal(d.modeTanggal);
    setTanggal(d.tanggal);
    setSlug(d.slug);
    const disimpanDiServer = new Set(awal.media.map((m) => m.id));
    setFoto(d.media.map((m) => fotoDariServer(m, disimpanDiServer.has(m.id))));
    setKunciReset((k) => k + 1);
    setDrafDitemukan(null);
    toast.success("Tulisan dari perangkat ini dipulihkan. Tekan simpan agar tersimpan di situs.");
  }

  function buangDraf(d: DrafLokal) {
    const diServer = new Set(awal.media.map((m) => m.id));
    for (const m of d.media) if (!diServer.has(m.id)) buangUnggahan(d.id, m.id);
    hapusDraf(kunci);
    setDrafDitemukan(null);
  }

  const tanggalDipilih = modeTanggal === "pilih" ? waktuWibKeDate(tanggal) : null;
  const masaDepan = Boolean(tanggalDipilih && sekarang !== null && tanggalDipilih.getTime() > sekarang);
  const urlPublik = `/kegiatan/${slugTersimpan}`;
  const slugOtomatis = buatSlug(judul) || "…";

  const fotoPratinjau = useMemo(
    () =>
      foto
        .map(fotoSiap)
        .filter((f): f is FotoKonten => f !== null)
        .map((f, i) => ({ url: f.url, urlKecil: f.urlKecil, keterangan: f.keterangan, alt: f.keterangan || `${judul || "Foto"}, foto ke-${i + 1}`, lebar: f.lebar ?? null, tinggi: f.tinggi ?? null })),
    [foto, judul],
  );

  const tampilkanGalat = useCallback((pesan: string, field?: Record<string, string>) => {
    setPesanGalat(pesan);
    setGalat(field ?? {});
    requestAnimationFrame(() => noticeRef.current?.focus());
  }, []);

  /** Periksa isian sebelum dikirim; false = galat sudah ditampilkan. */
  function periksa(aksi: Aksi): boolean {
    const g: Record<string, string> = {};
    if (judul.trim().length < 3) g.judul = "Judul wajib diisi (min. 3 karakter)";
    if (jenis === "berita" && panjangTeks(isi) < 10) g.isi = "Isi berita wajib diisi (min. 10 karakter)";
    const terbit = aksi === "terbit";
    const siap = foto.filter((f) => f.status === "siap").length;
    if (jenis === "galeri" && terbit && siap === 0) g.media = "Album yang diterbitkan harus memuat minimal satu foto.";
    if (modeTanggal === "pilih" && !waktuWibKeDate(tanggal)) g.terbitPada = "Isi tanggal dan jam terbit, atau pilih Saat diterbitkan.";
    if (foto.some((f) => f.status === "memproses" || f.status === "mengunggah")) {
      tampilkanGalat("Tunggu sampai semua foto selesai diunggah, lalu tekan simpan lagi.", g);
      return false;
    }
    if (foto.some((f) => f.status === "gagal")) {
      tampilkanGalat("Ada foto yang gagal diunggah. Tekan Coba lagi pada foto itu, atau hapus fotonya.", { ...g, media: "Ada foto yang gagal diunggah." });
      return false;
    }
    if (Object.keys(g).length > 0) {
      tampilkanGalat("Periksa isian yang ditandai merah.", g);
      return false;
    }
    return true;
  }

  async function simpan(aksi: Aksi) {
    if (!periksa(aksi)) return;
    const terbit = aksi === "terbit";

    const fd = new FormData();
    fd.set("id", kontenId);
    fd.set("jenis", jenis);
    fd.set("judul", judul);
    fd.set("isi", isi);
    fd.set("formatIsi", jenis === "berita" ? "html" : "teks");
    if (terbit) fd.set("terbit", "on");
    fd.set("terbitPada", modeTanggal === "pilih" ? tanggal : "");
    fd.set("slug", slug.trim());
    fd.set("media", JSON.stringify(foto.map(fotoSiap).filter(Boolean)));
    fd.set("versi", baru ? "" : versi);
    setMenyimpan(aksi);
    setPesanGalat(null);
    let hasil: ActionState<HasilSimpanKonten>;
    try {
      hasil = await aksiSimpanKonten({ status: "idle" }, fd);
    } catch {
      setMenyimpan(null);
      return tampilkanGalat("Tidak tersambung ke server. Tulisan Anda aman di perangkat ini. Periksa sinyal, lalu tekan simpan lagi.");
    }
    setMenyimpan(null);
    if (hasil.status !== "success" || !hasil.data) {
      return tampilkanGalat(hasil.message ?? "Belum tersimpan. Coba lagi.", hasil.fieldErrors);
    }
    const r = hasil.data;
    hapusDraf(kunci);
    setGalat({});
    setStatus(r.status);
    setVersi(r.versi);
    setSlugTersimpan(r.slug);
    setSlugTerkunci(r.slugTerkunci);
    setSlug("");
    setDisimpanLokal(null);
    if (r.terbitPada && r.status !== "draf") {
      setModeTanggal("pilih");
      setTanggal(dateKeWaktuWib(new Date(r.terbitPada)));
    }
    const fotoBaru = foto.map((f) => ({ ...f, tersimpan: true }));
    setFoto(fotoBaru);
    tersimpan.current = sidik({ judul, isi, modeTanggal: r.terbitPada && r.status !== "draf" ? "pilih" : modeTanggal, tanggal: r.terbitPada && r.status !== "draf" ? dateKeWaktuWib(new Date(r.terbitPada)) : tanggal, slug: "", foto: fotoBaru });
    toast.success(hasil.message);
    if (baru) {
      setBaru(false);
      router.replace(`/pengurus/huminfo/konten/${r.id}`);
    } else {
      router.refresh();
    }
  }

  const tombol = (() => {
    if (status === "draf") return { sekunder: { aksi: "draf" as const, label: "Simpan draf", ikon: Save }, utama: { aksi: "terbit" as const, label: masaDepan ? "Jadwalkan terbit" : "Terbitkan", ikon: masaDepan ? CalendarClock : Send } };
    if (status === "terjadwal") return { sekunder: { aksi: "tarik" as const, label: "Batalkan jadwal", ikon: Undo2 }, utama: { aksi: "terbit" as const, label: masaDepan ? "Simpan perubahan" : "Terbitkan sekarang", ikon: masaDepan ? Save : Send } };
    return { sekunder: { aksi: "tarik" as const, label: "Tarik dari situs", ikon: Undo2 }, utama: { aksi: "terbit" as const, label: masaDepan ? "Jadwalkan ulang" : "Simpan perubahan", ikon: masaDepan ? CalendarClock : Save } };
  })();

  const jalankan = (aksi: Aksi) => {
    if (aksi === "tarik" && status === "terbit") setKonfirmasiTarik(true);
    // Terbit sekarang (bukan dijadwalkan): langsung terlihat semua pengunjung, jadi ditanyakan dulu.
    else if (aksi === "terbit" && status !== "terbit" && !masaDepan) {
      if (periksa(aksi)) setKonfirmasiTerbit(true);
    } else void simpan(aksi);
  };

  const keteranganTerbit = (() => {
    if (modeTanggal === "pilih" && tanggalDipilih) {
      const w = `${WAKTU.format(tanggalDipilih)} WIB`;
      return masaDepan ? `Setelah Anda menekan "${tombol.utama.label}", ${label} disembunyikan dan tampil otomatis pada ${w}.` : `${label === "berita" ? "Berita" : "Album"} tampil di situs dengan tanggal ${w}.`;
    }
    if (status === "terbit") return `${label === "berita" ? "Berita" : "Album"} sudah tampil. Tanggalnya tidak berubah saat Anda menyimpan perubahan.`;
    return `Tanggal ${label} adalah saat Anda menekan Terbitkan.`;
  })();

  const ketStatus = { draf: "Belum tampil di situs. Hanya pengurus yang bisa melihat.", terjadwal: "Sudah dijadwalkan. Tampil otomatis pada tanggal terbit.", terbit: "Sedang tampil di situs untuk semua pengunjung." }[status];

  const tombolSimpan = (jenisTombol: "utama" | "sekunder") => {
    const t = tombol[jenisTombol];
    const Ikon = t.ikon;
    const sibuk = menyimpan === t.aksi;
    return (
      <Button type="button" size="lg" variant={jenisTombol === "utama" ? "default" : "outline"} className="w-full" disabled={menyimpan !== null} onClick={() => jalankan(t.aksi)}>
        {sibuk ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <Ikon data-icon="inline-start" aria-hidden="true" />}
        {sibuk ? "Menyimpan…" : t.label}
      </Button>
    );
  };

  const statusLokal = lokalGagal ? "Penyimpanan perangkat penuh: tulisan tidak tersimpan otomatis." : disimpanLokal && kotor ? `Tersimpan di perangkat ini pukul ${JAM.format(disimpanLokal)}. Belum tersimpan di situs.` : kotor ? "Ada perubahan yang belum disimpan." : "Semua perubahan sudah tersimpan.";

  const judulHalaman = awal.baru ? (jenis === "berita" ? "Tulis berita baru" : "Buat album galeri") : jenis === "berita" ? "Ubah berita" : "Ubah album galeri";

  return (
    <>
      <PageHeader
        title={judulHalaman}
        breadcrumbs={breadcrumbs}
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => setPratinjau(true)}>
              <Eye data-icon="inline-start" aria-hidden="true" />
              Pratinjau
            </Button>
            {status === "terbit" ? (
              <Button asChild variant="ghost">
                <Link href={lihatDariPortal(jenis === "berita" ? urlPublik : "/galeri")} target="_blank" rel="noopener">
                  <ExternalLink data-icon="inline-start" aria-hidden="true" />
                  Lihat di situs
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="pb-40 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8 lg:pb-0">
        <div className="flex min-w-0 flex-col gap-6">
          {drafDitemukan ? (
            <div role="status" className="flex flex-col gap-3 rounded-xl border border-tirta-200 bg-info-subtle p-4 text-sm leading-6 text-info-text">
              <p>
                <strong className="font-semibold">Ada tulisan yang belum tersimpan di situs</strong> dari {WAKTU.format(new Date(drafDitemukan.disimpanPada))} WIB di perangkat ini
                {drafDitemukan.judul ? `: "${drafDitemukan.judul}"` : ""}.
                {!awal.baru && drafDitemukan.versi !== awal.versi ? " Sejak itu konten ini sudah diubah pengurus lain; memulihkan akan menimpa perubahan mereka saat Anda menyimpan." : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => pulihkan(drafDitemukan)}>
                  <RotateCcw data-icon="inline-start" aria-hidden="true" />
                  Pulihkan tulisan
                </Button>
                <Button type="button" variant="outline" onClick={() => buangDraf(drafDitemukan)}>
                  Buang
                </Button>
              </div>
            </div>
          ) : null}

          {pesanGalat ? (
            <FormNotice ref={noticeRef} tone="danger">
              {pesanGalat}
            </FormNotice>
          ) : null}

          <Field data-invalid={galat.judul ? true : undefined}>
            <FieldLabel htmlFor={`${uid}-judul`} className="text-base">
              Judul {label}
              <span className="text-danger-text" aria-hidden="true">
                *
              </span>
            </FieldLabel>
            <Input
              id={`${uid}-judul`}
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              maxLength={150}
              required
              autoComplete="off"
              enterKeyHint="next"
              placeholder={jenis === "berita" ? "Contoh: Bakti Desa Cibanteng Membangun Taman Baca" : "Contoh: Dokumentasi Kemah Bakti Cibodas"}
              className="h-12 text-lg font-semibold"
              aria-invalid={galat.judul ? true : undefined}
              aria-describedby={galat.judul ? `${uid}-judul-galat` : undefined}
            />
            {galat.judul ? <FieldError id={`${uid}-judul-galat`}>{galat.judul}</FieldError> : null}
          </Field>

          {jenis === "berita" ? (
            <div className="flex flex-col gap-2">
              <span id={`${uid}-isi-label`} className="text-base font-medium text-label">
                Isi berita
                <span className="text-danger-text" aria-hidden="true">
                  {" "}
                  *
                </span>
              </span>
              <p id={`${uid}-isi-ket`} className="text-sm text-muted-foreground">
                Tekan Enter untuk paragraf baru. Pilih teks lalu tekan tombol di atas untuk menebalkan, membuat subjudul, atau memasang tautan.
              </p>
              <EditorTeks
                id={`${uid}-isi`}
                nilai={isi}
                kunciReset={kunciReset}
                onUbah={setIsi}
                labelledBy={`${uid}-isi-label`}
                invalid={Boolean(galat.isi)}
                describedBy={[`${uid}-isi-ket`, galat.isi ? `${uid}-isi-galat` : null].filter(Boolean).join(" ")}
              />
              {galat.isi ? (
                <p id={`${uid}-isi-galat`} className="text-sm font-medium text-danger-text">
                  {galat.isi}
                </p>
              ) : null}
            </div>
          ) : (
            <Field data-invalid={galat.isi ? true : undefined}>
              <FieldLabel htmlFor={`${uid}-isi`} className="text-base">
                Deskripsi album <span className="font-normal text-muted-foreground">(boleh dikosongkan)</span>
              </FieldLabel>
              <Textarea id={`${uid}-isi`} value={isi} onChange={(e) => setIsi(e.target.value)} rows={4} maxLength={2000} placeholder="Contoh: Foto kegiatan renovasi taman baca dan penyuluhan sanitasi di Desa Cibanteng." />
              {galat.isi ? <FieldError>{galat.isi}</FieldError> : null}
            </Field>
          )}

          <KelolaFoto kontenId={kontenId} foto={foto} setFoto={setFoto} maks={maksFoto} jenis={jenis} galat={galat.media} />
        </div>

        <aside className="mt-8 flex flex-col gap-4 lg:sticky lg:top-24 lg:mt-0 lg:self-start" aria-label="Penerbitan">
          <section aria-labelledby={`${uid}-terbit`} className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 id={`${uid}-terbit`} className="text-base font-semibold text-foreground">
                Penerbitan
              </h2>
              <StatusBadge domain="konten" status={status} />
            </div>
            <p className="text-sm leading-6 text-muted-foreground">{ketStatus}</p>
            <fieldset className="flex flex-col gap-3" aria-describedby={`${uid}-tgl-ket`}>
              <legend className="mb-2 text-sm font-medium text-label">Tanggal di {label}</legend>
              <RadioGroup
                value={modeTanggal}
                onValueChange={(v) => {
                  const m = v === "pilih" ? "pilih" : "sekarang";
                  setModeTanggal(m);
                  if (m === "pilih" && !tanggal) setTanggal(dateKeWaktuWib(new Date()));
                }}
                className="gap-1"
              >
                <label htmlFor={`${uid}-tgl-sekarang`} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-1 text-sm text-foreground">
                  <RadioGroupItem value="sekarang" id={`${uid}-tgl-sekarang`} />
                  {status === "terbit" ? "Tetap seperti sekarang" : "Saat diterbitkan"}
                </label>
                <label htmlFor={`${uid}-tgl-pilih`} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-1 text-sm text-foreground">
                  <RadioGroupItem value="pilih" id={`${uid}-tgl-pilih`} />
                  Pilih tanggal dan jam
                </label>
              </RadioGroup>
              {modeTanggal === "pilih" ? (
                <Field data-invalid={galat.terbitPada ? true : undefined}>
                  <FieldLabel htmlFor={`${uid}-tgl`}>Tanggal dan jam (WIB)</FieldLabel>
                  <Input
                    id={`${uid}-tgl`}
                    type="datetime-local"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="h-12"
                    aria-invalid={galat.terbitPada ? true : undefined}
                  />
                  <FieldDescription>Tanggal lampau untuk laporan kegiatan yang sudah lewat. Tanggal mendatang untuk menjadwalkan.</FieldDescription>
                  {galat.terbitPada ? <FieldError>{galat.terbitPada}</FieldError> : null}
                </Field>
              ) : null}
              <p id={`${uid}-tgl-ket`} className="rounded-lg bg-muted px-3 py-2 text-sm leading-6 text-label">
                {keteranganTerbit}
              </p>
            </fieldset>
            <div className="hidden flex-col gap-2 lg:flex">
              {tombolSimpan("utama")}
              {tombolSimpan("sekunder")}
              <p className="text-xs leading-5 text-muted-foreground" aria-live="polite">
                {statusLokal}
              </p>
            </div>
          </section>

          {jenis === "berita" ? (
            <details className="group rounded-xl border border-border bg-surface p-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-md text-sm font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                Pengaturan lanjutan
                <span aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-90">
                  ›
                </span>
              </summary>
              <Field className="mt-3" data-invalid={galat.slug ? true : undefined}>
                <FieldLabel htmlFor={`${uid}-slug`}>Alamat halaman berita</FieldLabel>
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <span className="shrink-0">/kegiatan/</span>
                  <Input
                    id={`${uid}-slug`}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
                    placeholder={awal.baru && !slugTersimpan ? slugOtomatis : slugTersimpan}
                    maxLength={90}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={galat.slug ? true : undefined}
                  />
                </div>
                <FieldDescription>
                  {slugTerkunci
                    ? "Alamat ini sudah terkunci karena berita pernah tampil dan mungkin sudah dibagikan. Bila diubah, alamat lama tetap mengarah ke alamat baru."
                    : "Biarkan kosong: alamat dibuat otomatis dari judul dan terkunci setelah berita tampil."}
                </FieldDescription>
                {galat.slug ? <FieldError>{galat.slug}</FieldError> : null}
              </Field>
            </details>
          ) : null}
        </aside>
      </div>

      {/* Bilah aksi ponsel: selalu terjangkau ibu jari. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-raised lg:hidden">
        <p className="mb-2 truncate text-xs text-muted-foreground" aria-live="polite">
          {statusLokal}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {tombolSimpan("sekunder")}
          {tombolSimpan("utama")}
        </div>
      </div>

      <Dialog open={konfirmasiTarik} onOpenChange={setKonfirmasiTarik}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tarik {label} dari situs?</DialogTitle>
            <DialogDescription>Pengunjung tidak bisa melihatnya lagi sampai Anda menerbitkannya kembali. Isi dan fotonya tetap tersimpan sebagai draf.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2">
            <Button type="button" variant="outline" onClick={() => setKonfirmasiTarik(false)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setKonfirmasiTarik(false);
                void simpan("tarik");
              }}
            >
              Tarik dari situs
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <KonfirmasiAksi
        open={konfirmasiTerbit}
        onOpenChange={setKonfirmasiTerbit}
        judul={`Terbitkan ${label} sekarang?`}
        deskripsi={`${label === "berita" ? "Berita" : "Album"} ini langsung tampil di situs umum dan bisa dilihat semua pengunjung. Anda bisa menariknya lagi kapan saja. Periksa dulu lewat Pratinjau bila belum yakin.`}
        labelKonfirmasi={`Ya, terbitkan ${label}`}
        onKonfirmasi={() => {
          void simpan("terbit");
        }}
      />

      <DialogPrimitive.Root open={pratinjau} onOpenChange={setPratinjau}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Content className="fixed inset-0 z-50 overflow-y-auto bg-accent-subtle outline-none" aria-describedby={undefined}>
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-kencana-300 bg-warning-subtle px-4 py-2 text-warning-text">
              <DialogPrimitive.Title className="text-sm font-semibold">Pratinjau: begini tampilannya di situs</DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="outline" size="sm">
                  <X data-icon="inline-start" aria-hidden="true" />
                  Tutup
                </Button>
              </DialogPrimitive.Close>
            </div>
            {pratinjau ? (
              jenis === "berita" ? (
                <ArtikelBerita
                  kembali={false}
                  data={{
                    judul,
                    terbitPada: (tanggalDipilih ?? (status === "terbit" && awal.terbitPada ? waktuWibKeDate(awal.terbitPada) : null) ?? new Date()).toISOString(),
                    isiHtml: bersihkanHtml(isi),
                    gambar: fotoPratinjau,
                  }}
                />
              ) : (
                <div className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">
                  <AlbumGaleri
                    album={{
                      id: kontenId,
                      judul: judul || "Judul album",
                      slug: slugTersimpan,
                      deskripsi: isi,
                      terbitPada: (tanggalDipilih ?? new Date()).toISOString(),
                      foto: fotoPratinjau.map((f) => ({ ...f, nama: f.keterangan })),
                    }}
                  />
                </div>
              )
            ) : null}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
