/**
 * Aturan unggah berkas (murni, dipakai klien untuk umpan balik dini dan server untuk penegakan).
 * - bukti   : Bukti_Transaksi / bukti izin / bukti iuran — JPG, PNG, PDF ≤ 5 MB (Req 17.7)
 * - dokumen : arsip dokumen — PDF, DOCX, XLSX, PPTX, JPG, PNG ≤ 25 MB (Req 26.6)
 * - desain  : versi desain Huminfo — JPG, PNG, PDF ≤ 25 MB
 *
 * Server memverifikasi tipe dari *magic bytes*, bukan dari MIME/ekstensi kiriman klien.
 */
const MB = 1024 * 1024;

export type FileKind = "pdf" | "png" | "jpg" | "docx" | "xlsx" | "pptx";

export const MIME_BY_KIND: Record<FileKind, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export const UPLOAD_RULES = {
  bukti: { bucket: "bukti", maxBytes: 5 * MB, kinds: ["jpg", "png", "pdf"] },
  dokumen: { bucket: "dokumen", maxBytes: 25 * MB, kinds: ["pdf", "docx", "xlsx", "pptx", "jpg", "png"] },
  desain: { bucket: "desain", maxBytes: 25 * MB, kinds: ["jpg", "png", "pdf"] },
  /** Foto barang inventaris (Req 27.1): disimpan di bucket `dokumen` pada awalan `inventaris/`. */
  inventaris: { bucket: "dokumen", maxBytes: 5 * MB, kinds: ["jpg", "png"] },
} as const satisfies Record<string, { bucket: string; maxBytes: number; kinds: readonly FileKind[] }>;

export type UploadCategory = keyof typeof UPLOAD_RULES;

/** Atribut `accept` untuk <input type="file">. */
export function acceptAttribute(category: UploadCategory): string {
  return UPLOAD_RULES[category].kinds.map((k) => `.${k === "jpg" ? "jpg,.jpeg" : k}`).join(",");
}

const EXT_TO_KIND: Record<string, FileKind> = { pdf: "pdf", png: "png", jpg: "jpg", jpeg: "jpg", docx: "docx", xlsx: "xlsx", pptx: "pptx" };

export function kindFromFilename(name: string): FileKind | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return EXT_TO_KIND[ext] ?? null;
}

/**
 * Tebak tipe dari byte awal. OOXML (docx/xlsx/pptx) adalah ZIP; jenis persisnya diambil dari
 * ekstensi hanya bila tanda tangan ZIP cocok.
 */
export function sniffKind(head: Uint8Array, filename: string): FileKind | null {
  const startsWith = (sig: number[]) => sig.every((b, i) => head[i] === b);
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // %PDF-
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith([0xff, 0xd8, 0xff])) return "jpg";
  if (startsWith([0x50, 0x4b, 0x03, 0x04])) {
    const byExt = kindFromFilename(filename);
    return byExt === "docx" || byExt === "xlsx" || byExt === "pptx" ? byExt : null;
  }
  return null;
}

export type UploadCheck = { ok: true; kind: FileKind; mime: string } | { ok: false; message: string };

function formatMb(bytes: number): string {
  return `${Math.round(bytes / MB)} MB`;
}

function allowedLabel(category: UploadCategory): string {
  return UPLOAD_RULES[category].kinds.map((k) => k.toUpperCase()).join(", ");
}

/** Validasi ukuran dan tipe. `head` = minimal 8 byte pertama berkas. */
export function validateUpload(category: UploadCategory, file: { name: string; size: number }, head: Uint8Array): UploadCheck {
  const rule = UPLOAD_RULES[category];
  if (file.size <= 0) return { ok: false, message: "Berkas kosong. Pilih berkas lain." };
  if (file.size > rule.maxBytes) {
    return { ok: false, message: `Berkas terlalu besar. Ukuran maksimal ${formatMb(rule.maxBytes)}.` };
  }
  const kind = sniffKind(head, file.name);
  const allowed: readonly FileKind[] = rule.kinds;
  if (!kind || !allowed.includes(kind) || kindFromFilename(file.name) !== kind) {
    return { ok: false, message: `Tipe berkas tidak didukung. Gunakan ${allowedLabel(category)}.` };
  }
  return { ok: true, kind, mime: MIME_BY_KIND[kind] };
}
