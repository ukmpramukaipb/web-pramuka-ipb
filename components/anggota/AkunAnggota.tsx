"use client";

import { CircleAlert, CircleCheck, Link2, MailPlus, Send } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FormNotice } from "@/components/auth/FormNotice";
import { ActionForm, SubmitButton, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { aksiBuatAkunAnggota, aksiBuatAkunMassal } from "@/lib/actions/akun";
import type { ActionState } from "@/lib/services/action-state";
import type { CalonAkun, HasilMassal } from "@/lib/services/anggota/akun";

/** "Buat akun & kirim undangan" di detail Anggota. Meminta email bila buku induk belum punya. */
export function BuatAkunAnggotaDialog({ anggotaId, nama, email, demo }: { anggotaId: string; nama: string; email: string | null; demo: boolean }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm">
          <MailPlus data-icon="inline-start" aria-hidden="true" />
          Buat akun &amp; kirim undangan
        </Button>
      }
      title={`Buat akun untuk ${nama}`}
      description={
        demo
          ? "Mode demo: akun tercatat dengan Peran Anggota, tetapi email tidak dikirim sehingga akun ini tidak bisa dipakai masuk."
          : "Akun mendapat Peran Anggota dan tertaut ke data ini. Undangan dikirim ke email; orangnya membuat kata sandi sendiri."
      }
      action={aksiBuatAkunAnggota}
      submitLabel="Buat akun & kirim undangan"
      pendingText="Membuat akun…"
      hidden={{ anggotaId }}
    >
      {(e) => (
        <TextField
          name="email"
          label="Email"
          type="email"
          inputMode="email"
          required
          defaultValue={email ?? ""}
          placeholder="nama@apps.ipb.ac.id"
          description={email ? "Dari buku induk. Ubah bila salah; email baru ikut disimpan." : "Buku induk belum punya email anggota ini. Email yang Anda ketik ikut disimpan."}
          error={e.email}
        />
      )}
    </FormDialog>
  );
}

const KET: Record<CalonAkun["keadaan"], { label: string; variant: "success" | "info" | "warning" | "danger" }> = {
  siap: { label: "Siap diundang", variant: "success" },
  tautkan: { label: "Akun lama ditautkan", variant: "info" },
  "tanpa-email": { label: "Perlu email", variant: "warning" },
  "email-terpakai": { label: "Email dipakai orang lain", variant: "danger" },
  "email-ganda": { label: "Email ganda", variant: "danger" },
};

const emailValid = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function Ringkasan({ hasil, demo }: { hasil: HasilMassal; demo: boolean }) {
  const bagian: { judul: string; nama: string[]; tone: "success" | "info" | "danger" }[] = [
    { judul: demo ? "Akun dibuat (mode demo, tanpa email)" : "Akun dibuat dan undangan dikirim", nama: hasil.dibuat.map((r) => r.nama), tone: "success" },
    { judul: "Akun lama ditautkan", nama: hasil.ditautkan.map((r) => r.nama), tone: "info" },
    {
      judul: "Akun dibuat, tetapi email gagal (Admin Sistem: Pengguna & Peran, Kelola, lalu Kirim ulang undangan)",
      nama: hasil.emailGagal.map((r) => `${r.nama}: ${r.galat ?? ""}`),
      tone: "danger",
    },
    { judul: "Dilewati", nama: hasil.dilewati.map((d) => `${d.nama}: ${d.alasan}`), tone: "danger" },
    { judul: "Belum diproses (coba lagi nanti)", nama: hasil.belumDiproses, tone: "info" },
  ];
  return (
    <div className="flex flex-col gap-3">
      {bagian
        .filter((b) => b.nama.length)
        .map((b) => (
          <FormNotice key={b.judul} tone={b.tone}>
            <p className="font-semibold">
              {b.judul} ({b.nama.length})
            </p>
            <ul className="mt-1 ml-4 list-disc">
              {b.nama.slice(0, 50).map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </FormNotice>
        ))}
    </div>
  );
}

/**
 * Pembuatan akun massal: pratinjau siapa yang akan diundang, isi email yang kurang, lalu konfirmasi.
 * Anggota yang sudah punya akun tidak muncul (dan dilewati di server).
 */
export function BuatAkunMassal({
  calon,
  sudahPunya,
  demo,
  kembali = { href: "/pengurus/anggota", label: "Ke buku induk" },
}: {
  calon: readonly CalonAkun[];
  sudahPunya: number;
  demo: boolean;
  /** Tujuan tombol Batal/kembali; Admin Sistem tidak bisa membuka buku induk. */
  kembali?: { href: string; label: string };
}) {
  const [pilih, setPilih] = useState<Set<string>>(() => new Set(calon.filter((c) => c.keadaan === "siap" || c.keadaan === "tautkan").map((c) => c.id)));
  const [email, setEmail] = useState<Record<string, string>>({});
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [hasil, setHasil] = useState<HasilMassal | null>(null);

  const bisaDipilih = (c: CalonAkun) => c.keadaan === "siap" || c.keadaan === "tautkan" || (c.keadaan === "tanpa-email" && emailValid(email[c.id] ?? ""));
  const terpilih = calon.filter((c) => pilih.has(c.id) && bisaDipilih(c));
  const undangan = terpilih.filter((c) => c.keadaan !== "tautkan").length;
  const tautan = terpilih.length - undangan;
  const semuaBisa = calon.filter(bisaDipilih);
  const ubah = (id: string, on: boolean) =>
    setPilih((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  if (calon.length === 0) {
    // Setelah semua dibuatkan akun, daftar kosong; ringkasan tetap tampil agar email yang gagal terlihat.
    return (
      <div className="flex flex-col gap-5">
        {hasil ? <Ringkasan hasil={hasil} demo={demo} /> : null}
        <EmptyState
          variant="page"
          icon={CircleCheck}
          title="Semua anggota sudah punya akun"
          description={`${sudahPunya} anggota aktif dan nonaktif sudah bisa masuk. Anggota baru dari impor CSV atau pelantikan akan muncul di sini.`}
          action={
            <Button asChild variant="outline">
              <Link href={kembali.href}>{kembali.label}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <ActionForm<HasilMassal>
      action={aksiBuatAkunMassal as (p: ActionState<HasilMassal>, fd: FormData) => Promise<ActionState<HasilMassal>>}
      errorDisplay="toast"
      onSuccess={(s) => {
        setKonfirmasi(false);
        if (s.data) setHasil(s.data);
      }}
      id="form-buat-akun-massal"
      className="flex flex-col gap-5"
    >
      {(state) => {
        const tampilHasil = hasil ?? (state.status === "success" ? (state.data ?? null) : null);
        return (
          <>
            <input type="hidden" name="pilih" value={terpilih.map((c) => c.id).join(",")} />
            {terpilih
              .filter((c) => c.keadaan === "tanpa-email")
              .map((c) => (
                <input key={c.id} type="hidden" name={`email_${c.id}`} value={email[c.id]?.trim() ?? ""} />
              ))}
            {tampilHasil ? <Ringkasan hasil={tampilHasil} demo={demo} /> : null}
            <div className="flex flex-col gap-3 rounded-lg bg-surface-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="nums text-sm text-label" aria-live="polite">
                <span className="font-semibold text-foreground">{terpilih.length}</span> dari {calon.length} dipilih · {undangan} undangan akan dikirim
                {tautan ? ` · ${tautan} akun lama ditautkan` : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setPilih(new Set(semuaBisa.map((c) => c.id)))}>
                  Pilih semua yang siap
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPilih(new Set())}>
                  Kosongkan pilihan
                </Button>
              </div>
            </div>
            <Table>
              <TableCaption className="sr-only">Anggota yang belum punya akun</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <span className="sr-only">Pilih</span>
                  </TableHead>
                  <TableHead>Nama &amp; NIM</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="hidden md:table-cell">Keterangan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {calon.map((c) => {
                  const k = KET[c.keadaan];
                  const boleh = bisaDipilih(c);
                  return (
                    <TableRow key={c.id} data-state={pilih.has(c.id) && boleh ? "selected" : undefined}>
                      <TableCell>
                        <Checkbox
                          checked={pilih.has(c.id) && boleh}
                          disabled={!boleh}
                          onCheckedChange={(v) => ubah(c.id, v === true)}
                          aria-label={`Pilih ${c.nama}`}
                        />
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">{c.nama}</span>
                          <span className="nums font-mono text-xs text-muted-foreground">{c.nim ?? "Tanpa NIM"}</span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {c.keadaan === "tanpa-email" ? (
                          <Input
                            type="email"
                            inputMode="email"
                            aria-label={`Email ${c.nama}`}
                            placeholder="Ketik email"
                            value={email[c.id] ?? ""}
                            onChange={(ev) => {
                              const v = ev.target.value;
                              setEmail((m) => ({ ...m, [c.id]: v }));
                              if (emailValid(v)) ubah(c.id, true);
                            }}
                            className="min-w-48"
                          />
                        ) : (
                          <span className="text-sm break-all text-label">{c.email}</span>
                        )}
                        <span className="mt-1 flex md:hidden">
                          <Badge variant={k.variant}>{k.label}</Badge>
                        </span>
                      </TableCell>
                      <TableCell className="hidden whitespace-normal md:table-cell">
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={k.variant}>{k.label}</Badge>
                          {c.catatan ? <span className="text-xs text-muted-foreground">{c.catatan}</span> : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button asChild variant="outline">
                <Link href={kembali.href}>Batal</Link>
              </Button>
              <Button type="button" size="lg" disabled={terpilih.length === 0} onClick={() => setKonfirmasi(true)}>
                <Send data-icon="inline-start" aria-hidden="true" />
                Lanjut: periksa {terpilih.length} orang
              </Button>
            </div>
            <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
              <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>Buat {terpilih.length} akun?</DialogTitle>
                  <DialogDescription>
                    {demo
                      ? "Mode demo: akun tercatat dengan Peran Anggota, tetapi tidak ada email yang dikirim."
                      : `${undangan} orang menerima email undangan untuk membuat kata sandi${tautan ? ` dan ${tautan} akun lama ditautkan tanpa email` : ""}. Semuanya mendapat Peran Anggota.`}
                  </DialogDescription>
                </DialogHeader>
                <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto rounded-lg bg-surface-2 px-4 py-3 text-sm">
                  {terpilih.map((c) => (
                    <li key={c.id} className="flex items-center gap-2">
                      {c.keadaan === "tautkan" ? <Link2 className="size-4 shrink-0 text-info-text" aria-hidden="true" /> : <MailPlus className="size-4 shrink-0 text-anggrek-600" aria-hidden="true" />}
                      <span className="font-medium text-foreground">{c.nama}</span>
                      <span className="truncate text-muted-foreground">{c.keadaan === "tanpa-email" ? email[c.id] : c.email}</span>
                    </li>
                  ))}
                </ul>
                {!demo && undangan > 2 ? (
                  <p className="flex gap-2 text-sm text-muted-foreground">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    Bila layanan email membatasi jumlah kiriman, sisanya ditandai Belum diproses dan bisa dikirim lagi nanti dari halaman ini.
                  </p>
                ) : null}
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      Kembali
                    </Button>
                  </DialogClose>
                  {/* Dialog dirender di portal (di luar <form>), jadi tombol dikaitkan lewat atribut form. */}
                  <SubmitButton form="form-buat-akun-massal" pendingText="Membuat akun…" icon={<Send data-icon="inline-start" aria-hidden="true" />}>
                    Ya, buat akun &amp; kirim undangan
                  </SubmitButton>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        );
      }}
    </ActionForm>
  );
}
