/**
 * FileUploadLangsung: berkas tidak ikut terkirim sebagai File; tiket muncul sebagai input tersembunyi setelah unggah,
 * penanda muncul selama unggah atau setelah gagal, dan tiket hilang saat berkas dihapus, diganti berkas yang
 * ditolak, atau formulir dipasang ulang setelah sukses.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";

const unggah = vi.fn<(kategori: string, file: File, onProgress?: (p: number) => void, opsi?: { signal?: AbortSignal }) => Promise<string>>();
vi.mock("@/lib/unggah/klien", () => ({ unggahLangsung: (...a: Parameters<typeof unggah>) => unggah(...a) }));

afterEach(cleanup);
beforeEach(() => unggah.mockReset());

function tertunda<T>() {
  let selesai!: (v: T) => void;
  let gagal!: (e: unknown) => void;
  const janji = new Promise<T>((a, b) => {
    selesai = a;
    gagal = b;
  });
  return { janji, selesai, gagal };
}

function Form({ kunci = 0 }: { kunci?: number }) {
  return (
    <form key={kunci} data-testid="form">
      <FileUploadLangsung kategori="bukti" name="bukti" label="Bukti" accept={[".png", ".pdf"]} maxSizeBytes={5 * 1024 * 1024} />
    </form>
  );
}

const isiForm = () => [...new FormData(screen.getByTestId("form") as HTMLFormElement).entries()].map(([k, v]) => [k, typeof v === "string" ? v : `File:${v.name}`]);
const pilih = (file: File) => fireEvent.change(screen.getByLabelText("Bukti"), { target: { files: [file] } });

describe("FileUploadLangsung", () => {
  it("selama unggah hanya penanda yang terkirim; setelah selesai tiket menggantikan berkas", async () => {
    const t = tertunda<string>();
    unggah.mockReturnValueOnce(t.janji);
    render(<Form />);
    const file = new File([new Uint8Array(10)], "nota.png", { type: "image/png" });
    await act(async () => pilih(file));
    expect(unggah).toHaveBeenCalledWith("bukti", file, expect.any(Function), { signal: expect.any(AbortSignal) });
    expect(isiForm()).toEqual([["__unggahBerjalan", "1"]]);
    await act(async () => t.selesai("TIKET-1"));
    expect(isiForm()).toEqual([["bukti", "TIKET-1"]]);
    expect(screen.getByText("Berkas sudah terunggah. Simpan formulir ini untuk menyelesaikan.")).toBeTruthy();

    // Hapus berkas → tiket ikut hilang.
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Hapus berkas" })));
    expect(isiForm()).toEqual([]);
  });

  it("gagal → penanda gagal dan pesan; berkas pengganti yang ditolak juga mengosongkan tiket", async () => {
    unggah.mockRejectedValueOnce(new Error("Unggahan terputus. Periksa koneksi lalu coba lagi."));
    render(<Form />);
    await act(async () => pilih(new File([new Uint8Array(10)], "nota.png", { type: "image/png" })));
    expect(isiForm()).toEqual([["__unggahGagal", "1"]]);
    expect(screen.getByText("Unggahan terputus. Periksa koneksi lalu coba lagi.")).toBeTruthy();

    unggah.mockResolvedValueOnce("TIKET-2");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Coba unggah lagi" })));
    expect(isiForm()).toEqual([["bukti", "TIKET-2"]]);

    await act(async () => pilih(new File([new Uint8Array(10)], "skrip.exe", { type: "application/x-msdownload" })));
    expect(isiForm()).toEqual([]);
    expect(unggah).toHaveBeenCalledTimes(2);
  });

  it("formulir yang dipasang ulang setelah sukses tidak membawa tiket lama; unggahan berjalan dibatalkan saat dilepas", async () => {
    unggah.mockResolvedValueOnce("TIKET-3");
    const { rerender, unmount } = render(<Form kunci={0} />);
    await act(async () => pilih(new File([new Uint8Array(10)], "nota.pdf", { type: "application/pdf" })));
    expect(isiForm()).toEqual([["bukti", "TIKET-3"]]);
    rerender(<Form kunci={1} />);
    expect(isiForm()).toEqual([]);

    const t = tertunda<string>();
    unggah.mockReturnValueOnce(t.janji);
    await act(async () => pilih(new File([new Uint8Array(10)], "nota.png", { type: "image/png" })));
    const sinyal = unggah.mock.calls.at(-1)![3]!.signal!;
    expect(sinyal.aborted).toBe(false);
    unmount();
    expect(sinyal.aborted).toBe(true);
  });
});
