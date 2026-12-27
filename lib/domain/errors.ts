/**
 * Kesalahan domain bertipe (design: Error Handling). Service memetakan `kode` ke pesan
 * Bahasa Indonesia yang konsisten; jangan mengandalkan isi `message` untuk logika.
 */
export abstract class DomainError extends Error {
  abstract readonly kode: string;
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Input domain tidak memenuhi syarat dasar (mis. alasan wajib kosong, jumlah bukan bilangan bulat positif). */
export class ValidasiDomainError extends DomainError {
  readonly kode = "VALIDASI";
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

/** Bobot Skor_Keaktifan tidak valid: bukan bilangan bulat 0–100 atau total ≠ 100 (Req 12.2). */
export class BobotTidakValidError extends DomainError {
  readonly kode = "BOBOT_TIDAK_VALID";
  constructor(
    readonly total: number,
    message = `Total bobot harus 100%, saat ini ${total}%.`,
  ) {
    super(message);
  }
}

/** Perpindahan Status_Request di luar alur Req 23.7. */
export class IllegalTransitionError extends DomainError {
  readonly kode = "TRANSISI_ILEGAL";
  constructor(
    readonly dari: string,
    readonly ke: string,
  ) {
    super(`Status tidak dapat berpindah dari ${dari} ke ${ke}.`);
  }
}

/** Pengajuan pinjam melebihi jumlah tersedia (Req 27.3). `tersedia` ditampilkan ke pengguna. */
export class StokTidakCukupError extends DomainError {
  readonly kode = "STOK_TIDAK_CUKUP";
  constructor(
    readonly diminta: number,
    readonly tersedia: number,
  ) {
    super(`Jumlah tersedia hanya ${tersedia}, diminta ${diminta}.`);
  }
}

/** Entitas yang dirujuk tidak ada atau berada pada status yang tidak mengizinkan aksi. */
export class EntitasTidakValidError extends DomainError {
  readonly kode = "ENTITAS_TIDAK_VALID";
  constructor(
    readonly entitas: string,
    readonly id: string,
    message: string,
  ) {
    super(message);
  }
}

/** Format penomoran surat dari Admin_Sistem tidak dapat menjamin nomor unik (Req 26.4). */
export class FormatNomorTidakValidError extends DomainError {
  readonly kode = "FORMAT_NOMOR_TIDAK_VALID";
  constructor(
    readonly format: string,
    message: string,
  ) {
    super(message);
  }
}
