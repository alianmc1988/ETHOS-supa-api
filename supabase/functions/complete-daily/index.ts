import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { claimIdempotencyKey } from "../_shared/idempotency.ts";
import { corsHeaders, jsonResponse } from "../_shared/http.ts";
import { logError } from "../_shared/logger.ts";
import { createAdminClient } from "../_shared/supabase_admin.ts";
import { isUuid } from "../_shared/uuid.ts";

function utcDateString (d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function resolveUserId (
  admin: SupabaseClient,
  req: Request,
): Promise<{ ok: true; userId: string } | { ok: false; status: number }> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return { ok: false, status: 401 };
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user?.id) return { ok: false, status: 401 };
  return { ok: true, userId: data.user.id };
}

type IncomingBody = {
  micro_step_id?: string | null;
  scheduled_for?: string | null;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "method_not_allowed" });
  }
  let admin: SupabaseClient;
  try {
    admin = createAdminClient();
  } catch (err) {
    logError("admin_client", err);
    return jsonResponse(500, { error: "server_misconfigured" });
  }
  const user = await resolveUserId(admin, req);
  if (!user.ok) return jsonResponse(user.status, { error: "unauthorized" });
  let body: IncomingBody = {};
  try {
    const raw = await req.text();
    if (raw.length > 0) body = JSON.parse(raw) as IncomingBody;
  } catch (err) {
    logError("parse_body", err);
    return jsonResponse(400, { error: "invalid_json" });
  }
  const today = utcDateString(new Date());
  const scheduledRaw =
    typeof body.scheduled_for === "string" && body.scheduled_for.length > 0
      ? body.scheduled_for
      : today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledRaw)) {
    return jsonResponse(400, { error: "invalid_scheduled_for" });
  }
  let microStepId: string | null =
    typeof body.micro_step_id === "string" ? body.micro_step_id : null;
  if (microStepId !== null && !isUuid(microStepId)) {
    return jsonResponse(400, { error: "invalid_micro_step_id" });
  }
  if (!microStepId) {
    const { data: row, error: lookupError } = await admin
      .from("micro_steps")
      .select("id")
      .eq("user_id", user.userId)
      .eq("scheduled_for", scheduledRaw)
      .maybeSingle();
    if (lookupError) {
      logError("lookup_micro_step", lookupError);
      return jsonResponse(500, { error: "lookup_failed" });
    }
    if (!row?.id) return jsonResponse(404, { error: "micro_step_not_found" });
    microStepId = row.id as string;
  }
  const { data: owned, error: ownedError } = await admin
    .from("micro_steps")
    .select("id,user_id,completed_at")
    .eq("id", microStepId)
    .maybeSingle();
  if (ownedError) {
    logError("verify_micro_step", ownedError);
    return jsonResponse(500, { error: "verify_failed" });
  }
  if (!owned || owned.user_id !== user.userId) {
    return jsonResponse(404, { error: "micro_step_not_found" });
  }
  if (owned.completed_at) {
    return jsonResponse(200, { status: "already_completed", micro_step_id: microStepId });
  }
  const idemHeader = req.headers.get("idempotency-key")?.trim();
  const idemKey = idemHeader && idemHeader.length > 0
    ? idemHeader
    : `complete_daily:${user.userId}:${scheduledRaw}:${microStepId}`;
  const idem = await claimIdempotencyKey(
    admin,
    user.userId,
    "complete_daily",
    idemKey,
  );
  if ("duplicate" in idem && idem.duplicate) {
    return jsonResponse(200, { status: "duplicate" });
  }
  if (!idem.ok) {
    return jsonResponse(500, { error: "idempotency_failed", detail: idem.error });
  }
  const { data: updated, error: updateError } = await admin
    .from("micro_steps")
    .update({ completed_at: new Date().toISOString() })
    .eq("id", microStepId)
    .eq("user_id", user.userId)
    .is("completed_at", null)
    .select("id,completed_at")
    .maybeSingle();
  if (updateError) {
    logError("complete_micro_step", updateError);
    return jsonResponse(500, { error: "update_failed" });
  }
  if (!updated?.id) {
    return jsonResponse(409, { error: "completion_race" });
  }
  return jsonResponse(200, {
    status: "completed",
    micro_step_id: microStepId,
    completed_at: updated.completed_at,
  });
});
