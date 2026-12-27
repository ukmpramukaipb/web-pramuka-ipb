// Feature: web-pramuka-ipb, Property 3: Round-trip validasi Kode Presensi — untuk semua identitas Rapat dan waktu pembuatan, memvalidasi Kode_Presensi dalam masa berlaku 60 detiknya mengembalikan identitas Rapat yang sama, dan memvalidasinya setelah kedaluwarsa atau untuk Rapat lain selalu ditolak.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buatKodePresensi, SLOT_KODE_MS, validasiKode } from "@/lib/domain/presensi";
import { NUM_RUNS } from "./arbitraries";

const SECRET = "rahasia-presensi-uji-minimal-32-karakter!!";
const rapatIdArb = fc.oneof(fc.uuid(), fc.string({ minLength: 1, maxLength: 30, unit: "grapheme" }));
const waktuArb = fc.integer({ min: 0, max: 4_102_444_800_000 }); // s.d. 2100

describe("Property 3: round-trip Kode_Presensi (Req 6.1, 6.4, 6.6)", () => {
  it("valid di dalam masa berlaku dan mengembalikan rapatId yang sama", () => {
    fc.assert(
      fc.property(rapatIdArb, waktuArb, fc.integer({ min: 0, max: SLOT_KODE_MS - 1 }), (rapatId, t, dt) => {
        const k = buatKodePresensi(rapatId, new Date(t), SECRET);
        expect(k.berlakuSampai.getTime() - k.berlakuMulai.getTime()).toBe(SLOT_KODE_MS);
        expect(k.kode).toMatch(/^[A-Z2-9]{6}$/);
        const saat = new Date(k.berlakuMulai.getTime() + dt);
        for (const hasil of [
          validasiKode(k.tokenQr, saat, SECRET),
          validasiKode(k.tokenQr, saat, SECRET, rapatId),
          validasiKode(k.kode, saat, SECRET, rapatId),
          validasiKode(k.kode.toLowerCase(), saat, SECRET, rapatId),
        ]) {
          expect(hasil).toMatchObject({ valid: true, rapatId });
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("ditolak setelah kedaluwarsa atau sebelum berlaku", () => {
    fc.assert(
      fc.property(rapatIdArb, waktuArb, fc.integer({ min: 0, max: 10 * 86_400_000 }), (rapatId, t, lewat) => {
        const k = buatKodePresensi(rapatId, new Date(t), SECRET);
        const setelah = new Date(k.berlakuSampai.getTime() + lewat);
        const sebelum = new Date(k.berlakuMulai.getTime() - 1 - lewat);
        for (const saat of [setelah, sebelum]) {
          expect(validasiKode(k.tokenQr, saat, SECRET).valid).toBe(false);
          expect(validasiKode(k.tokenQr, saat, SECRET, rapatId).valid).toBe(false);
          // Kode pendek: peluang tabrakan 2^-30 per slot, praktis nol pada 200 iterasi.
          if (Math.floor(saat.getTime() / SLOT_KODE_MS) !== Math.floor(k.berlakuMulai.getTime() / SLOT_KODE_MS)) {
            expect(validasiKode(k.kode, saat, SECRET, rapatId).valid).toBe(false);
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("ditolak untuk Rapat lain, secret lain, atau token yang diubah", () => {
    fc.assert(
      fc.property(rapatIdArb, rapatIdArb, waktuArb, (rapatId, lain, t) => {
        fc.pre(rapatId !== lain);
        const now = new Date(t);
        const k = buatKodePresensi(rapatId, now, SECRET);
        expect(validasiKode(k.tokenQr, now, SECRET, lain)).toEqual({ valid: false, alasan: "rapat_lain" });
        expect(validasiKode(k.kode, now, SECRET, lain).valid).toBe(false);
        expect(validasiKode(k.tokenQr, now, `${SECRET}x`).valid).toBe(false);
        // Ganti rapatId di dalam token tanpa tanda tangan baru → tanda tangan tidak cocok.
        const [p, , slot, sig] = k.tokenQr.split(".");
        const palsu = [p, Buffer.from(lain, "utf8").toString("base64url"), slot, sig].join(".");
        expect(validasiKode(palsu, now, SECRET).valid).toBe(false);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
