"use client";

import { ChevronsUpDown, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface OpsiOrang {
  id: string;
  nama: string;
  /** Baris kedua, mis. NIM atau email. */
  keterangan?: string | null;
  /** Lencana kecil, mis. "Belum punya akun". */
  tanda?: string | null;
}

function DaftarOrang({
  opsi,
  terpilih,
  onPilih,
  placeholder = "Ketik nama atau NIM",
}: {
  opsi: readonly OpsiOrang[];
  terpilih: readonly string[];
  onPilih: (id: string) => void;
  placeholder?: string;
}) {
  return (
    <Command>
      <CommandInput placeholder={placeholder} className="h-9 text-base sm:text-sm" />
      <CommandList>
        <CommandEmpty>Tidak ada nama yang cocok.</CommandEmpty>
        <CommandGroup>
          {opsi.map((o) => (
            <CommandItem
              key={o.id}
              value={o.id}
              keywords={[o.nama, o.keterangan ?? ""]}
              onSelect={() => onPilih(o.id)}
              data-checked={terpilih.includes(o.id)}
              className="min-h-11"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{o.nama}</span>
                {o.keterangan || o.tanda ? (
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {o.keterangan ? <span className="nums truncate">{o.keterangan}</span> : null}
                    {o.tanda ? <span className="font-medium text-warning-text">{o.tanda}</span> : null}
                  </span>
                ) : null}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

/** Pilih satu orang dengan pencarian nama/NIM. `value` null = belum dipilih. */
export function PilihOrang({
  id,
  opsi,
  value,
  onChange,
  placeholder = "Pilih orang",
  labelAria,
  invalid,
  className,
}: {
  id?: string;
  opsi: readonly OpsiOrang[];
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
  /** Nama aksesibel bila tidak ada <label htmlFor>. */
  labelAria?: string;
  invalid?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const pilihan = opsi.find((o) => o.id === value) ?? null;
  return (
    <div className={cn("flex min-w-0 items-center gap-1.5", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label={labelAria ? `${labelAria}: ${pilihan?.nama ?? "belum dipilih"}` : undefined}
            aria-invalid={invalid || undefined}
            className="min-w-0 flex-1 justify-between font-normal"
          >
            <span className={cn("truncate", !pilihan && "text-muted-foreground")}>{pilihan?.nama ?? placeholder}</span>
            {pilihan?.tanda ? <span className="hidden shrink-0 text-xs font-medium text-warning-text sm:inline">{pilihan.tanda}</span> : null}
            <ChevronsUpDown data-icon="inline-end" aria-hidden="true" className="opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
          <DaftarOrang
            opsi={opsi}
            terpilih={value ? [value] : []}
            onPilih={(v) => {
              onChange(v === value ? null : v);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {pilihan ? (
        <Button type="button" variant="ghost" size="icon" aria-label={`Kosongkan ${labelAria ?? "pilihan"}`} onClick={() => onChange(null)}>
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

/** Pilih banyak orang (mis. staf bidang): lencana yang bisa dihapus + tombol tambah dengan pencarian. */
export function PilihBanyakOrang({
  opsi,
  value,
  onChange,
  labelAria,
  tombol = "Tambah staf",
}: {
  opsi: readonly OpsiOrang[];
  value: readonly string[];
  onChange: (ids: string[]) => void;
  labelAria: string;
  tombol?: string;
}) {
  const [open, setOpen] = useState(false);
  const peta = new Map(opsi.map((o) => [o.id, o]));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((id) => {
        const o = peta.get(id);
        return (
          <Badge key={id} variant="neutral" className="h-8 gap-1 pr-0.5 text-sm font-medium">
            <span className="max-w-48 truncate">{o?.nama ?? "Anggota tidak aktif"}</span>
            <Button type="button" variant="ghost" size="icon-xs" className="rounded-full" aria-label={`Hapus ${o?.nama ?? "orang ini"} dari ${labelAria}`} onClick={() => onChange(value.filter((x) => x !== id))}>
              <X aria-hidden="true" />
            </Button>
          </Badge>
        );
      })}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="sm" aria-label={`${tombol} ${labelAria}`}>
            <UserPlus data-icon="inline-start" aria-hidden="true" />
            {tombol}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-0" align="start">
          <DaftarOrang opsi={opsi} terpilih={value} onPilih={(id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
