"use server";

/** Server Action halaman /pasang (Admin Sistem pertama). Tanpa sesi; dibatasi SETUP_TOKEN dan laju per IP. */
import { headers } from "next/headers";
import type { ActionState } from "@/lib/services/action-state";
import { type HasilPasang, pasangAdminPertama } from "@/lib/services/organisasi/pasang";
import { formToObject, runPublicAction } from "@/lib/services/run-action";

async function alamatIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "tak-dikenal";
}

export async function aksiPasangAdmin(_: ActionState<HasilPasang>, fd: FormData): Promise<ActionState<HasilPasang>> {
  return runPublicAction(async () => {
    const r = await pasangAdminPertama(formToObject(fd), { ip: await alamatIp() });
    return { message: "Admin Sistem pertama sudah dibuat.", data: r };
  });
}
