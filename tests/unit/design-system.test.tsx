/**
 * Unit test sistem desain Racana (tugas 2.4, Req 31): StatusBadge selalu ikon + teks (Req 31.7),
 * pasangan kontras Lampiran C.7 dihitung dengan rumus WCAG, termasuk putih di atas kencana-500 yang harus gagal.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { contrastPairs, racanaPalette, semanticPairs, tokenHex, type RacanaToken } from "@/lib/design/tokens";
import { getStatusMeta, statusMap, type StatusDomain } from "@/lib/design/status";

afterEach(cleanup);

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function rasio(a: RacanaToken, b: RacanaToken): number {
  const [x, y] = [luminance(tokenHex(a)), luminance(tokenHex(b))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe("StatusBadge (Req 31.7)", () => {
  const semua = (Object.keys(statusMap) as StatusDomain[]).flatMap((d) =>
    Object.keys(statusMap[d]).map((s) => ({ d, s })),
  );

  it("setiap status di peta punya label, nada semantik, dan ikon", () => {
    expect(semua.length).toBeGreaterThan(60);
    for (const { d, s } of semua) {
      const m = getStatusMeta(d, s as never);
      expect(m.label.length, `${d}.${s}`).toBeGreaterThan(0);
      expect(["success", "warning", "danger", "info", "neutral"]).toContain(m.tone);
      expect(m.icon).toBeTruthy();
    }
  });

  it("merender ikon SVG dekoratif (aria-hidden) + teks label untuk SETIAP status", () => {
    for (const { d, s } of semua) {
      const { container, unmount } = render(<StatusBadge domain={d} status={s as never} />);
      const badge = container.querySelector("[data-status]");
      expect(badge, `${d}.${s}`).not.toBeNull();
      const svg = badge!.querySelector("svg");
      expect(svg, `ikon ${d}.${s}`).not.toBeNull();
      expect(svg!.getAttribute("aria-hidden")).toBe("true");
      expect(badge!.textContent?.trim(), `teks ${d}.${s}`).toBe(getStatusMeta(d, s as never).label);
      expect(badge!.getAttribute("data-tone")).toBe(getStatusMeta(d, s as never).tone);
      unmount();
    }
  });

  it("label dapat diganti tanpa menghilangkan ikon", () => {
    const { container } = render(<StatusBadge domain="presensi" status="Hadir" label="Sudah hadir" />);
    expect(container.textContent).toContain("Sudah hadir");
    expect(container.querySelector("svg")).not.toBeNull();
  });
});

describe("kontras warna Lampiran C.7 (rumus WCAG 2.x)", () => {
  it("rumus benar pada kasus acuan: hitam di putih = 21, #777 di putih = 4,48", () => {
    expect(luminance("#FFFFFF")).toBeCloseTo(1, 5);
    expect(luminance("#000000")).toBeCloseTo(0, 5);
    const l = luminance("#777777");
    expect((1.05 / (l + 0.05))).toBeCloseTo(4.48, 2);
  });

  it.each(contrastPairs.map((p) => [`${p.fg} di atas ${p.bg}`, p] as const))("%s", (_nama, p) => {
    const r = rasio(p.fg, p.bg);
    if (p.lulus) expect(r).toBeGreaterThanOrEqual(p.min);
    else expect(r).toBeLessThan(p.min);
  });

  it("putih di atas kencana-500 GAGAL (teks wajib gudep-950), gudep-950 di atas kencana-500 lulus", () => {
    expect(rasio("putih", "kencana-500")).toBeLessThan(4.5);
    expect(rasio("gudep-950", "kencana-500")).toBeGreaterThanOrEqual(4.5);
  });

  it("pasangan primer baru: anggrek-600 di atas kencana-50 dan putih lulus 4,5:1", () => {
    expect(rasio("anggrek-600", "kencana-50")).toBeGreaterThanOrEqual(4.5);
    expect(rasio("anggrek-600", "putih")).toBeGreaterThanOrEqual(4.5);
  });

  it("pasangan semantik: teks di atas latar 50 lulus 4,5:1 untuk kelima nada", () => {
    for (const [nada, p] of Object.entries(semanticPairs)) {
      expect(rasio(p.text, p.bg), nada).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("palet memuat sepuluh langkah per skala dan nilai heks valid", () => {
    for (const [skala, nilai] of Object.entries(racanaPalette)) {
      if (typeof nilai === "string") continue;
      for (const hex of Object.values(nilai)) expect(hex, skala).toMatch(/^#[0-9A-F]{6}$/);
    }
    for (const skala of ["anggrek", "kencana", "kirana", "tunas", "tirta", "daun", "abu"] as const) {
      expect(Object.keys(racanaPalette[skala])).toHaveLength(10);
    }
  });
});
