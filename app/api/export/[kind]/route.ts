import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { dataPribadi, eksporAnggota, templatCsv } from "@/lib/services/anggota";
import { TidakDitemukanError } from "@/lib/services/errors";
import { hariIni } from "@/lib/services/organisasi/types";
import { bukaBukti, eksporLaporanKegiatan, eksporLaporanKeuangan } from "@/lib/services/keuangan/ekspor";
import { eksporTagihanCsv } from "@/lib/services/keuangan/tagihan";
import { eksporRekap } from "@/lib/services/rapat/rekap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unduhan(isi: string | Uint8Array, nama: string, tipe: string, disposisi: "attachment" | "inline" = "attachment"): NextResponse {
  return new NextResponse(isi as BodyInit, {
    headers: {
      "Content-Type": tipe,
      "Content-Disposition": `${disposisi}; filename="${nama.replace(/["\r\n\\]/g, "_")}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "anggota";

/**
 * Unduhan berkas:
 *  - `anggota`         : CSV buku induk (Sekretaris, Req 4.4)
 *  - `templat-anggota` : CSV header templat impor (Req 4.1)
 *  - `data-pribadi`    : JSON data pribadi Anggota yang login (Req 30.6)
 *  - `laporan-keuangan`/`laporan-kegiatan`: PDF atau XLSX (`?format=`) berangka sama dengan layar (Req 21.2, 21.3)
 *  - `bukti-transaksi`/`bukti-iuran`/`bukti-tagihan`: bukti (`?id=`), URL bertanda tangan atau isi berkas demo
 *  - `tagihan`         : CSV status pembayaran satu tagihan (`?id=`)
 * Otorisasi + Log_Audit ditegakkan di service.
 */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
  const { kind } = await params;
  try {
    switch (kind) {
      case "anggota":
        return unduhan(await eksporAnggota(user), `buku-induk-anggota-${hariIni()}.csv`, "text/csv; charset=utf-8");
      case "templat-anggota":
        return unduhan(await templatCsv(user), "templat-impor-anggota.csv", "text/csv; charset=utf-8");
      case "rekap-presensi": {
        const q = new URL(request.url).searchParams;
        const format = q.get("format") === "pdf" ? "pdf" : "csv";
        const berkas = await eksporRekap(user, { bulan: q.get("bulan") ?? undefined, periodeId: q.get("periode") ?? undefined, bidangId: q.get("bidang") ?? undefined, grup: q.get("grup") ?? undefined }, format);
        return unduhan(berkas.isi, berkas.nama, berkas.tipe);
      }
      case "laporan-keuangan":
      case "laporan-kegiatan": {
        const q = new URL(request.url).searchParams;
        const format = q.get("format") === "xlsx" ? "xlsx" : "pdf";
        const berkas =
          kind === "laporan-keuangan"
            ? await eksporLaporanKeuangan(user, { dari: q.get("dari") ?? "", sampai: q.get("sampai") ?? "", buku: q.get("buku") ?? "" }, format)
            : await eksporLaporanKegiatan(user, { kegiatan: q.get("kegiatan") ?? "" }, format);
        return unduhan(berkas.isi, berkas.nama, berkas.tipe);
      }
      case "tagihan": {
        const id = new URL(request.url).searchParams.get("id") ?? "";
        if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Tagihan tidak ditemukan." }, { status: 404 });
        const berkas = await eksporTagihanCsv(user, id);
        return unduhan(berkas.isi, berkas.nama, "text/csv; charset=utf-8");
      }
      case "bukti-transaksi":
      case "bukti-iuran":
      case "bukti-tagihan": {
        const id = new URL(request.url).searchParams.get("id") ?? "";
        if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Bukti tidak ditemukan." }, { status: 404 });
        const hasil = await bukaBukti(user, kind === "bukti-iuran" ? "iuran" : kind === "bukti-tagihan" ? "tagihan" : "transaksi", id);
        if (!hasil) return NextResponse.json({ error: "Bukti belum diunggah." }, { status: 404 });
        if (hasil.jenis === "alihkan") return NextResponse.redirect(hasil.url, 302);
        return unduhan(hasil.isi, hasil.nama, hasil.tipe, "inline");
      }
      case "data-pribadi": {
        const data = await dataPribadi(user);
        return unduhan(JSON.stringify(data, null, 2), `data-pribadi-${slug(data.profil.nama)}-${hariIni()}.json`, "application/json; charset=utf-8");
      }
      default:
        return NextResponse.json({ error: "Jenis ekspor tidak dikenal." }, { status: 404 });
    }
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ error: "Anda tidak memiliki izin untuk unduhan ini." }, { status: 403 });
    if (error instanceof TidakDitemukanError) return NextResponse.json({ error: error.message }, { status: 404 });
    console.error("[export] gagal", error);
    return NextResponse.json({ error: "Berkas gagal dibuat. Coba lagi." }, { status: 500 });
  }
}
