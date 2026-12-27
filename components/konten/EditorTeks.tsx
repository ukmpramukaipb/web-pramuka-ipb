"use client";

/**
 * Bidang tulis berita (Tiptap) dengan toolbar sederhana berlabel: Tebal, Miring, Subjudul, Poin, Nomor, Kutipan,
 * Tautan, dan Urungkan. Hanya format yang ada di toolbar yang bisa masuk ke isi (tempelan dari Word/WhatsApp ikut
 * dirapikan), sama dengan allow-list penyaring server.
 */
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Italic, Link2, List, ListOrdered, type LucideIcon, Quote, Undo2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { hrefAman } from "@/lib/services/konten/html";
import { cn } from "@/lib/utils";
import { KELAS_ISI_BERITA } from "./IsiBerita";

/** "ipb.ac.id" → "https://ipb.ac.id"; null bila tidak bisa dijadikan tautan aman. */
export function rapikanTautan(masukan: string): string | null {
  const t = masukan.trim();
  if (!t) return null;
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(t)) return `mailto:${t}`;
  const dengan = /^(https?:\/\/|mailto:|tel:|\/)/i.test(t) ? t : `https://${t}`;
  const aman = hrefAman(dengan);
  if (!aman) return null;
  if (/^https?:\/\//i.test(aman)) {
    try {
      const u = new URL(aman);
      if (!u.hostname.includes(".")) return null;
    } catch {
      return null;
    }
  }
  return aman;
}

interface TombolAlat {
  label: string;
  ikon: LucideIcon;
  aktif?: boolean;
  nonaktif?: boolean;
  onClick: () => void;
  tekan?: boolean;
}

function Alat({ label, ikon: Ikon, aktif, nonaktif, onClick, tekan = true }: TombolAlat) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={nonaktif}
      aria-pressed={tekan ? Boolean(aktif) : undefined}
      // Jangan curi fokus dari bidang tulis saat ditekan dengan mouse.
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[0.6875rem] leading-none font-semibold text-label transition-colors",
        "hover:bg-primary-subtle hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-40",
        "aria-pressed:bg-primary aria-pressed:text-primary-foreground",
      )}
    >
      <Ikon className="size-5" aria-hidden="true" />
      {label}
    </button>
  );
}

function DialogTautan({ buka, onBuka, awal, adaPilihan, onPasang, onHapus }: { buka: boolean; onBuka: (b: boolean) => void; awal: string; adaPilihan: boolean; onPasang: (href: string, teks: string) => void; onHapus: (() => void) | null }) {
  const [alamat, setAlamat] = useState(awal);
  const [teks, setTeks] = useState("");
  const [galat, setGalat] = useState<string | null>(null);
  const id = useId();
  useEffect(() => {
    if (buka) {
      setAlamat(awal);
      setTeks("");
      setGalat(null);
    }
  }, [buka, awal]);
  return (
    <Dialog open={buka} onOpenChange={onBuka}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pasang tautan</DialogTitle>
          <DialogDescription>{adaPilihan ? "Teks yang Anda pilih akan menjadi tautan." : "Tulis teks yang tampil, lalu alamat tujuannya."}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const href = rapikanTautan(alamat);
            if (!href) {
              setGalat("Alamat tautan belum benar. Contoh: https://ipb.ac.id");
              return;
            }
            onPasang(href, teks.trim());
          }}
        >
          <FieldGroup className="gap-4 pb-4">
            {adaPilihan ? null : (
              <Field>
                <FieldLabel htmlFor={`${id}-teks`}>Teks yang tampil</FieldLabel>
                <Input id={`${id}-teks`} value={teks} onChange={(e) => setTeks(e.target.value)} placeholder="Contoh: formulir pendaftaran" autoComplete="off" />
                <FieldDescription>Kosongkan bila ingin menampilkan alamatnya.</FieldDescription>
              </Field>
            )}
            <Field data-invalid={galat ? true : undefined}>
              <FieldLabel htmlFor={`${id}-alamat`}>Alamat tautan</FieldLabel>
              <Input
                id={`${id}-alamat`}
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                type="url"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                placeholder="https://"
                aria-invalid={galat ? true : undefined}
                aria-describedby={galat ? `${id}-galat` : undefined}
                autoFocus
              />
              {galat ? <FieldError id={`${id}-galat`}>{galat}</FieldError> : null}
            </Field>
          </FieldGroup>
          <DialogFooter className="mt-2">
            {onHapus ? (
              <Button type="button" variant="destructive-subtle" onClick={onHapus} className="sm:mr-auto">
                Hapus tautan
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={() => onBuka(false)}>
              Batal
            </Button>
            <Button type="submit">Pasang tautan</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface EditorTeksProps {
  id: string;
  /** HTML awal; ganti `kunciReset` untuk memuat ulang isi (mis. memulihkan draf). */
  nilai: string;
  kunciReset: number;
  onUbah: (html: string) => void;
  invalid?: boolean;
  describedBy?: string;
  labelledBy: string;
}

export function EditorTeks({ id, nilai, kunciReset, onUbah, invalid, describedBy, labelledBy }: EditorTeksProps) {
  const [tautanBuka, setTautanBuka] = useState(false);
  const onUbahRef = useRef(onUbah);
  onUbahRef.current = onUbah;
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: { openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: "https", HTMLAttributes: { rel: "noopener noreferrer nofollow", target: null }, validate: (u) => hrefAman(u) !== null },
      }),
      Placeholder.configure({ placeholder: "Tulis isi berita di sini. Ceritakan apa, kapan, di mana, dan siapa saja yang terlibat." }),
    ],
    content: nilai,
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelledBy,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        ...(invalid ? { "aria-invalid": "true" } : {}),
        class: cn(KELAS_ISI_BERITA, "min-h-[45dvh] px-4 py-4 outline-none sm:px-6", "[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-muted-foreground [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]"),
      },
    },
    onUpdate: ({ editor: e }) => onUbahRef.current(e.isEmpty ? "" : e.getHTML()),
  });

  // Muat ulang isi bila draf dipulihkan dari perangkat.
  const kunciTerakhir = useRef(kunciReset);
  useEffect(() => {
    if (!editor || kunciTerakhir.current === kunciReset) return;
    kunciTerakhir.current = kunciReset;
    editor.commands.setContent(nilai, { emitUpdate: false });
  }, [editor, kunciReset, nilai]);

  // aria-invalid/aria-describedby mengikuti galat terbaru.
  useEffect(() => {
    const el = editor?.view.dom;
    if (!el) return;
    if (invalid) el.setAttribute("aria-invalid", "true");
    else el.removeAttribute("aria-invalid");
    if (describedBy) el.setAttribute("aria-describedby", describedBy);
    else el.removeAttribute("aria-describedby");
  }, [editor, invalid, describedBy]);

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            tebal: e.isActive("bold"),
            miring: e.isActive("italic"),
            subjudul: e.isActive("heading", { level: 2 }) || e.isActive("heading", { level: 3 }),
            poin: e.isActive("bulletList"),
            nomor: e.isActive("orderedList"),
            kutipan: e.isActive("blockquote"),
            tautan: e.isActive("link"),
            bisaUrung: e.can().undo(),
            adaPilihan: !e.state.selection.empty,
            href: (e.getAttributes("link").href as string | undefined) ?? "",
          }
        : null,
  });

  const c = () => editor?.chain().focus();
  return (
    <div className={cn("rounded-lg border bg-surface", invalid ? "border-danger" : "border-input", "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background")}>
      <div role="toolbar" aria-label="Format tulisan" aria-controls={id} className="sticky top-[4.25rem] z-10 grid grid-cols-4 gap-1 rounded-t-lg border-b border-border bg-surface p-1.5 sm:grid-cols-8">
        <Alat label="Tebal" ikon={Bold} aktif={s?.tebal} nonaktif={!editor} onClick={() => c()?.toggleBold().run()} />
        <Alat label="Miring" ikon={Italic} aktif={s?.miring} nonaktif={!editor} onClick={() => c()?.toggleItalic().run()} />
        <Alat label="Subjudul" ikon={Heading2} aktif={s?.subjudul} nonaktif={!editor} onClick={() => c()?.toggleHeading({ level: 2 }).run()} />
        <Alat label="Kutipan" ikon={Quote} aktif={s?.kutipan} nonaktif={!editor} onClick={() => c()?.toggleBlockquote().run()} />
        <Alat label="Poin" ikon={List} aktif={s?.poin} nonaktif={!editor} onClick={() => c()?.toggleBulletList().run()} />
        <Alat label="Nomor" ikon={ListOrdered} aktif={s?.nomor} nonaktif={!editor} onClick={() => c()?.toggleOrderedList().run()} />
        <Alat label="Tautan" ikon={Link2} aktif={s?.tautan} nonaktif={!editor} onClick={() => setTautanBuka(true)} />
        <Alat label="Urungkan" ikon={Undo2} tekan={false} nonaktif={!s?.bisaUrung} onClick={() => c()?.undo().run()} />
      </div>
      <EditorContent editor={editor} />
      {!editor ? <div className="min-h-[45dvh] px-4 py-4 text-muted-foreground sm:px-6">Memuat bidang tulis…</div> : null}
      <DialogTautan
        buka={tautanBuka}
        onBuka={setTautanBuka}
        awal={s?.href ?? ""}
        adaPilihan={Boolean(s?.adaPilihan || s?.tautan)}
        onHapus={
          s?.tautan
            ? () => {
                c()?.extendMarkRange("link").unsetLink().run();
                setTautanBuka(false);
              }
            : null
        }
        onPasang={(href, teks) => {
          if (!editor) return;
          if (s?.adaPilihan || s?.tautan) {
            c()?.extendMarkRange("link").setLink({ href }).run();
          } else {
            const label = teks || href.replace(/^mailto:|^tel:/, "");
            c()
              ?.insertContent({ type: "text", text: label, marks: [{ type: "link", attrs: { href } }] })
              .insertContent(" ")
              .run();
          }
          setTautanBuka(false);
        }}
      />
    </div>
  );
}
