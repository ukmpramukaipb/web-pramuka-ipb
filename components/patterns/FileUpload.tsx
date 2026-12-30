"use client";

import { CircleAlert, CircleCheck, FileUp, LoaderCircle, RotateCcw, X } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export type FileUploadState =
  | { status: "idle" }
  | { status: "siap"; file: File }
  | { status: "progress"; file: File; percent: number }
  | { status: "sukses"; file: File }
  | { status: "gagal"; file: File; message: string }
  | { status: "terlalu-besar"; file: File }
  | { status: "tipe-salah"; file: File };

interface FileUploadProps {
  label: string;
  /** Daftar MIME/ekstensi yang diizinkan, mis. ["image/png", "image/jpeg", ".pdf"]. */
  accept: readonly string[];
  /** Batas ukuran dalam byte. */
  maxSizeBytes: number;
  /** Nama field bila dipakai di dalam <form> biasa (tanpa onUpload). */
  name?: string;
  description?: string;
  required?: boolean;
  disabled?: boolean;
  /**
   * Unggah langsung (mis. ke Supabase Storage). Panggil `onProgress(0–100)`.
   * Tanpa prop ini, berkas hanya divalidasi lalu dikirim bersama form.
   */
  onUpload?: (file: File, onProgress: (percent: number) => void) => Promise<void>;
  /** Dipanggil saat berkas yang sudah dipilih dibuang: tombol hapus, atau berkas pengganti ditolak. */
  onClear?: () => void;
  /** Teks setelah `onUpload` berhasil. */
  successText?: string;
  className?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString("id-ID", { maximumFractionDigits: 0 })} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;
}

function matchesAccept(file: File, accept: readonly string[]): boolean {
  const name = file.name.toLowerCase();
  return accept.some((rule) => {
    const r = rule.trim().toLowerCase();
    if (r.startsWith(".")) return name.endsWith(r);
    if (r.endsWith("/*")) return file.type.startsWith(r.slice(0, -1));
    return file.type === r;
  });
}

function acceptLabel(accept: readonly string[]): string {
  return accept
    .map((a) => (a.startsWith(".") ? a.slice(1) : a.split("/")[1] ?? a).replace("*", "semua").toUpperCase())
    .join(", ");
}

/** Validasi murni — diekspor untuk uji unit. */
export function validateFile(
  file: File,
  accept: readonly string[],
  maxSizeBytes: number
): "tipe-salah" | "terlalu-besar" | null {
  if (!matchesAccept(file, accept)) return "tipe-salah";
  if (file.size > maxSizeBytes) return "terlalu-besar";
  return null;
}

export function FileUpload({
  label,
  accept,
  maxSizeBytes,
  name,
  description,
  required,
  disabled,
  onUpload,
  onClear,
  successText = "Berkas berhasil diunggah.",
  className,
}: FileUploadProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<FileUploadState>({ status: "idle" });
  const [dragging, setDragging] = useState(false);

  const hint = `${acceptLabel(accept)} · maks. ${formatBytes(maxSizeBytes)}`;

  async function handleFile(file: File) {
    const invalid = validateFile(file, accept, maxSizeBytes);
    if (invalid) {
      setState({ status: invalid, file });
      if (inputRef.current) inputRef.current.value = "";
      onClear?.();
      return;
    }
    if (!onUpload) {
      setState({ status: "siap", file });
      return;
    }
    setState({ status: "progress", file, percent: 0 });
    try {
      await onUpload(file, (percent) => setState({ status: "progress", file, percent }));
      setState({ status: "sukses", file });
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "Unggahan gagal. Periksa koneksi lalu coba lagi.";
      setState({ status: "gagal", file, message });
    }
  }

  function reset() {
    setState({ status: "idle" });
    if (inputRef.current) inputRef.current.value = "";
    onClear?.();
  }

  function onInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) void handleFile(file);
  }

  function onDrop(event: React.DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    // Sinkronkan ke input agar form biasa tetap mengirim berkasnya.
    if (inputRef.current && !onUpload) {
      const dt = new DataTransfer();
      dt.items.add(file);
      inputRef.current.files = dt.files;
    }
    void handleFile(file);
  }

  const isError = state.status === "gagal" || state.status === "terlalu-besar" || state.status === "tipe-salah";
  const busy = state.status === "progress";

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <span id={`${id}-label`} className="text-sm font-medium text-label">
        {label}
        {required ? <span className="text-danger-text"> *</span> : null}
      </span>

      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        data-dragging={dragging || undefined}
        data-invalid={isError || undefined}
        className={cn(
          "flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-input bg-input-bg px-4 py-5 text-center transition-colors duration-150",
          "hover:border-primary hover:bg-primary-subtle has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
          "data-dragging:border-primary data-dragging:bg-primary-subtle data-invalid:border-danger",
          (disabled || busy) && "pointer-events-none opacity-60"
        )}
      >
        <FileUp className="size-5 text-primary" aria-hidden="true" />
        <span className="text-sm font-semibold text-foreground">
          Pilih berkas <span className="font-normal text-muted-foreground">atau seret ke sini</span>
        </span>
        <span className="nums text-xs text-muted-foreground">{hint}</span>
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="file"
          accept={accept.join(",")}
          required={required}
          disabled={disabled || busy}
          onChange={onInputChange}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-status`}
          aria-invalid={isError || undefined}
          className="sr-only"
        />
      </label>

      {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}

      <div id={`${id}-status`} aria-live="polite" className="empty:hidden">
        {state.status === "idle" ? null : (
          <div className="flex items-start gap-3 rounded-lg border border-border bg-surface px-3 py-2.5">
            <span className="mt-0.5">
              {busy ? (
                <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden="true" />
              ) : isError ? (
                <CircleAlert className="size-4 text-danger" aria-hidden="true" />
              ) : (
                <CircleCheck className="size-4 text-success" aria-hidden="true" />
              )}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="truncate text-sm font-medium text-foreground">
                {state.file.name} <span className="nums font-normal text-muted-foreground">· {formatBytes(state.file.size)}</span>
              </p>
              {state.status === "progress" ? (
                <div className="flex items-center gap-2">
                  <Progress value={state.percent} className="h-1.5" aria-label="Kemajuan unggahan" />
                  <span className="nums w-10 text-right text-xs text-muted-foreground">{Math.round(state.percent)}%</span>
                </div>
              ) : null}
              {state.status === "siap" ? <p className="text-xs text-muted-foreground">Siap dikirim bersama formulir.</p> : null}
              {state.status === "sukses" ? <p className="text-xs text-success-text">{successText}</p> : null}
              {state.status === "terlalu-besar" ? (
                <p className="text-xs text-danger-text">
                  Ukuran berkas melebihi batas {formatBytes(maxSizeBytes)}. Kompres atau pilih berkas lain.
                </p>
              ) : null}
              {state.status === "tipe-salah" ? (
                <p className="text-xs text-danger-text">Jenis berkas tidak didukung. Gunakan {acceptLabel(accept)}.</p>
              ) : null}
              {state.status === "gagal" ? <p className="text-xs text-danger-text">{state.message}</p> : null}
            </div>
            {state.status === "gagal" ? (
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => void handleFile(state.file)} aria-label="Coba unggah lagi">
                <RotateCcw />
              </Button>
            ) : null}
            {!busy ? (
              <Button type="button" variant="ghost" size="icon-sm" onClick={reset} aria-label="Hapus berkas">
                <X />
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
