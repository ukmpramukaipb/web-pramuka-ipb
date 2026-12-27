import { KanbanBoard, type KanbanKolom } from "@/components/patterns/KanbanBoard";
import { getStatusMeta } from "@/lib/design/status";
import type { papanAntrean } from "@/lib/services/desain";
import { KartuRequest } from "./KartuRequest";

const KOSONG: Record<string, string> = {
  Diajukan: "Belum ada request baru",
  Dalam_Antrean: "Antrean kosong",
  Dikerjakan: "Tidak ada yang sedang dikerjakan",
  Menunggu_Review: "Tidak ada yang menunggu review",
  Revisi: "Tidak ada revisi",
  Disetujui: "Belum ada yang disetujui",
  Ditolak: "Tidak ada yang ditolak",
  Selesai: "Belum ada yang selesai",
};

type Data = Awaited<ReturnType<typeof papanAntrean>>;

/** Papan Huminfo: kolom per Status_Request, kartu terurut Mendesak lalu tenggat (Req 23.3). */
export function PapanAntrean({ data }: { data: Data }) {
  const pengerja = data.beban.map((b) => ({ id: b.id, nama: b.nama, aktif: b.aktif }));
  const kolom: KanbanKolom[] = data.kolom.map((k) => {
    const meta = getStatusMeta("request_desain", k.status);
    const tersisa = k.total - k.items.length;
    return {
      id: k.status,
      title: meta.label,
      tone: meta.tone,
      total: k.total,
      emptyText: KOSONG[k.status],
      footer: tersisa > 0 ? `${tersisa} request lebih lama tidak ditampilkan` : undefined,
      cards: k.items.map((item) => ({
        id: item.id,
        node: <KartuRequest item={item} href={`/pengurus/huminfo/request/${item.id}`} kepala={data.kepala} anggotaId={data.anggotaId} pengerja={pengerja} />,
      })),
    };
  });
  return <KanbanBoard columns={kolom} label="Papan antrean Request Desain" />;
}
