/**
 * Bentuk hasil Server Action untuk `useActionState`. Modul murni (aman diimpor Client Component).
 */
export interface ActionState<D = undefined> {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  data?: D;
  /** Berubah setiap kali aksi selesai; dipakai klien untuk mereset formulir/menutup dialog. */
  at?: number;
}

export const IDLE: ActionState<never> = { status: "idle" };
