import { writeAccessDenied } from "@/lib/audit";
import { type AuthzSubject, can, ForbiddenError } from "./can";
import type { Permission } from "./permissions";
import type { Scope, SessionUser } from "./types";

/**
 * Gerbang otorisasi untuk Server Action / Route Handler: bila ditolak, catat ke Log_Audit
 * lalu lempar ForbiddenError (dipetakan ke 403). Panggil SEBELUM efek tulis apa pun.
 */
export async function authorize(
  user: (AuthzSubject & Pick<SessionUser, "id">) | null | undefined,
  permission: Permission,
  scope?: Scope,
): Promise<void> {
  if (can(user, permission, scope)) return;
  await writeAccessDenied({ pelakuId: user?.id ?? null, permission, scope });
  throw new ForbiddenError(permission, scope);
}
