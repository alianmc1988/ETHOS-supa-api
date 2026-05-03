import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

export async function claimIdempotencyKey (
  admin: SupabaseClient,
  userId: string,
  scope: string,
  idempotencyKey: string,
): Promise<{ ok: true } | { ok: false; duplicate: true } | { ok: false; error: string }> {
  const { error } = await admin.from("idempotency_keys").insert({
    user_id: userId,
    scope,
    idempotency_key: idempotencyKey,
  });
  if (error?.code === "23505") return { ok: false, duplicate: true };
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
