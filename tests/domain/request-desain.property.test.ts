// Feature: web-pramuka-ipb, Property 14: Legalitas transisi state Request Desain — untuk semua urutan aksi pada sebuah Request_Desain, setiap perubahan Status_Request yang diterima hanya yang legal menurut alur, dan aksi yang melanggar alur selalu ditolak sehingga status akhir hanya yang dapat dicapai lewat alur tersebut.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { IllegalTransitionError, ValidasiDomainError } from "@/lib/domain/errors";
import {
  hitungRevisi,
  requestBaru,
  STATUS_REQUEST,
  statusTujuan,
  tandaiMendesak,
  terapkanTransisi,
  transisiBoleh,
  type AksiRequest,
  type RequestDesain,
  type StatusRequest,
} from "@/lib/domain/request-desain";
import { NUM_RUNS } from "./arbitraries";

/** Salinan independen alur Req 23.7. */
const ALUR: ReadonlyArray<readonly [StatusRequest, StatusRequest]> = [
  ["Diajukan", "Dalam_Antrean"],
  ["Diajukan", "Ditolak"],
  ["Dalam_Antrean", "Dikerjakan"],
  ["Dikerjakan", "Menunggu_Review"],
  ["Menunggu_Review", "Revisi"],
  ["Menunggu_Review", "Disetujui"],
  ["Revisi", "Menunggu_Review"],
  ["Disetujui", "Selesai"],
];
const legal = (a: StatusRequest, b: StatusRequest) => ALUR.some(([x, y]) => x === a && y === b);

const teksArb = fc.oneof(fc.constant(""), fc.constant("  "), fc.string({ minLength: 1, maxLength: 10 }));
const aksiArb: fc.Arbitrary<AksiRequest> = fc.oneof(
  fc.record({ jenis: fc.constant("terima" as const), pengerjaId: teksArb }),
  fc.record({ jenis: fc.constant("tolak" as const), alasan: teksArb }),
  fc.constant({ jenis: "mulai" as const }),
  fc.constant({ jenis: "unggah" as const }),
  fc.record({ jenis: fc.constant("minta_revisi" as const), catatan: teksArb }),
  fc.constant({ jenis: "setujui" as const }),
  fc.constant({ jenis: "selesaikan" as const }),
);

describe("Property 14: legalitas transisi Request_Desain (Req 23.7, 23.8)", () => {
  it("transisiBoleh sama persis dengan alur", () => {
    for (const a of STATUS_REQUEST) for (const b of STATUS_REQUEST) expect(transisiBoleh(a, b)).toBe(legal(a, b));
  });

  it("setiap urutan aksi hanya menghasilkan perpindahan legal; aksi ilegal ditolak tanpa mengubah state", () => {
    fc.assert(
      fc.property(fc.array(aksiArb, { maxLength: 40 }), (aksiList) => {
        let state: RequestDesain = requestBaru();
        const riwayat: { dari: StatusRequest; ke: StatusRequest }[] = [];
        for (const aksi of aksiList) {
          const ke = statusTujuan(aksi);
          const sebelum = state;
          try {
            state = terapkanTransisi(state, aksi);
            expect(legal(sebelum.status, state.status)).toBe(true);
            expect(state.status).toBe(ke);
            riwayat.push({ dari: sebelum.status, ke });
          } catch (e) {
            if (!legal(sebelum.status, ke)) expect(e).toBeInstanceOf(IllegalTransitionError);
            else expect(e).toBeInstanceOf(ValidasiDomainError); // data wajib aksi kosong
            expect(state).toBe(sebelum);
          }
        }
        // Status akhir dapat dicapai dari Diajukan lewat rantai riwayat yang seluruhnya legal.
        let s: StatusRequest = "Diajukan";
        for (const r of riwayat) {
          expect(r.dari).toBe(s);
          s = r.ke;
        }
        expect(state.status).toBe(s);
        expect(state.jumlahRevisi).toBe(hitungRevisi(riwayat));
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("Mendesak ⇔ tenggat < 3 hari kerja (Senin–Jumat WIB) sejak pengajuan", () => {
    // Senin 5 Jan 2026 10:00 WIB
    const senin = new Date("2026-01-05T03:00:00Z");
    const hari = (n: number) => new Date(senin.getTime() + n * 86_400_000);
    expect(tandaiMendesak(senin, hari(2))).toBe(true); // Rabu: Sel, Rab = 2
    expect(tandaiMendesak(senin, hari(3))).toBe(false); // Kamis: 3
    expect(tandaiMendesak(hari(4), hari(7))).toBe(true); // Jumat → Senin: 1
    expect(tandaiMendesak(hari(4), hari(9))).toBe(false); // Jumat → Rabu: 3
    expect(tandaiMendesak(senin, hari(3), ["2026-01-07"])).toBe(true); // Rabu libur
  });
});
