/**
 * KonfirmasiAksi: dialog "Yakin?" terbuka dari pemicu, fokus pertama di Batal, Batal tidak menjalankan aksi,
 * tombol konfirmasi menjalankan aksi (fungsi klien atau Server Action lewat <form>) lalu dialog tertutup.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KonfirmasiAksi } from "@/components/patterns/KonfirmasiAksi";

afterEach(cleanup);

function Pemicu({ onKonfirmasi }: { onKonfirmasi: () => void | Promise<void> }) {
  return (
    <KonfirmasiAksi
      trigger={<button type="button">Hapus</button>}
      judul="Hapus berita ini?"
      deskripsi="Berita dihapus permanen dan tidak bisa dikembalikan."
      labelKonfirmasi="Ya, hapus berita"
      varian="destructive"
      onKonfirmasi={onKonfirmasi}
    />
  );
}

describe("KonfirmasiAksi", () => {
  it("terbuka dari pemicu dengan judul, deskripsi, dan fokus pertama di Batal", async () => {
    render(<Pemicu onKonfirmasi={vi.fn()} />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Hapus" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Hapus berita ini?" });
    expect(dialog.textContent).toContain("Berita dihapus permanen dan tidak bisa dikembalikan.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Batal" })));
  });

  it("Batal menutup dialog tanpa menjalankan aksi", async () => {
    const aksi = vi.fn();
    render(<Pemicu onKonfirmasi={aksi} />);
    fireEvent.click(screen.getByRole("button", { name: "Hapus" }));
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(aksi).not.toHaveBeenCalled();
  });

  it("tombol konfirmasi menjalankan aksi sekali lalu menutup dialog", async () => {
    let selesai!: () => void;
    const aksi = vi.fn(() => new Promise<void>((r) => (selesai = r)));
    render(<Pemicu onKonfirmasi={aksi} />);
    fireEvent.click(screen.getByRole("button", { name: "Hapus" }));
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "Ya, hapus berita" }));
    expect(aksi).toHaveBeenCalledTimes(1);
    // Selama aksi berjalan dialog tetap terbuka dan tombol nonaktif.
    await waitFor(() => expect(screen.getByRole("button", { name: /Memproses/ }).hasAttribute("disabled")).toBe(true));
    await act(async () => selesai());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("Server Action biasa (aksiForm) menerima nilai tersembunyi", async () => {
    const aksi = vi.fn<(fd: FormData) => Promise<void>>(async () => {});
    render(
      <KonfirmasiAksi trigger={<button type="button">Keluar</button>} judul="Keluar dari akun?" labelKonfirmasi="Ya, keluar" aksiForm={aksi} hidden={{ alasan: "uji" }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Keluar" }));
    await screen.findByRole("alertdialog", { name: "Keluar dari akun?" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ya, keluar" })));
    await waitFor(() => expect(aksi).toHaveBeenCalledTimes(1));
    expect(aksi.mock.calls[0]![0].get("alasan")).toBe("uji");
  });

  it("bisa dikendalikan dari luar (open/onOpenChange), mis. dari item menu", async () => {
    const aksi = vi.fn();
    function Luar() {
      const [buka, setBuka] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setBuka(true)}>
            Menu keluar
          </button>
          <span data-testid="status">{buka ? "buka" : "tutup"}</span>
          <KonfirmasiAksi open={buka} onOpenChange={setBuka} judul="Keluar dari akun?" labelKonfirmasi="Ya, keluar" onKonfirmasi={aksi} />
        </>
      );
    }
    render(<Luar />);
    fireEvent.click(screen.getByRole("button", { name: "Menu keluar" }));
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("tutup"));
    expect(aksi).not.toHaveBeenCalled();
  });
});
