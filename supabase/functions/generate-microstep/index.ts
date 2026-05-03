import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { claimIdempotencyKey } from "../_shared/idempotency.ts";
import { corsHeaders, jsonResponse } from "../_shared/http.ts";
import { logError, logInfo } from "../_shared/logger.ts";
import {
  clampDuration,
  decideAdjustment,
  extractMinutesFromText,
  nextDuration,
} from "../_shared/microstep_planning.ts";
import { createAdminClient } from "../_shared/supabase_admin.ts";
import { isUuid } from "../_shared/uuid.ts";

function utcDateString (d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addUtcDays (d: Date, delta: number): Date {
  const copy = new Date(d.getTime());
  copy.setUTCDate(copy.getUTCDate() + delta);
  return copy;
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

type LatestAnalysis = {
  failure_type: string;
  intensity: number;
  suggested_action: string;
};

async function fetchLatestAnalysis (
  admin: SupabaseClient,
  userId: string,
): Promise<(LatestAnalysis & { id: string }) | null> {
  const { data, error } = await admin
    .from("ai_analysis")
    .select("id,failure_type,intensity,suggested_action")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logError("fetch_latest_analysis", error);
    return null;
  }
  if (!data) return null;
  return {
    id: String(data.id),
    failure_type: String(data.failure_type),
    intensity: Number(data.intensity),
    suggested_action: String(data.suggested_action),
  };
}

async function fetchCompletionStats (
  admin: SupabaseClient,
  userId: string,
  start: string,
  end: string,
): Promise<{ total: number; completed: number }> {
  const { data, error } = await admin
    .from("micro_steps")
    .select("completed_at")
    .eq("user_id", userId)
    .gte("scheduled_for", start)
    .lte("scheduled_for", end);
  if (error) {
    logError("fetch_completion_stats", error);
    return { total: 0, completed: 0 };
  }
  const rows = Array.isArray(data) ? data : [];
  const total = rows.length;
  const completed = rows.filter((row) => row.completed_at !== null).length;
  return { total, completed };
}

type IncomingBody = {
  goal_id?: string | null;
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
  const today = new Date();
  const scheduledRaw =
    typeof body.scheduled_for === "string" && body.scheduled_for.length > 0
      ? body.scheduled_for
      : utcDateString(today);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledRaw)) {
    return jsonResponse(400, { error: "invalid_scheduled_for" });
  }
  let goalId: string | null = null;
  if (body.goal_id !== undefined && body.goal_id !== null) {
    if (typeof body.goal_id !== "string" || !isUuid(body.goal_id)) {
      return jsonResponse(400, { error: "invalid_goal_id" });
    }
    goalId = body.goal_id;
    const { data: goal, error: goalError } = await admin
      .from("goals")
      .select("id")
      .eq("id", goalId)
      .eq("user_id", user.userId)
      .maybeSingle();
    if (goalError) {
      logError("verify_goal", goalError);
      return jsonResponse(500, { error: "goal_lookup_failed" });
    }
    if (!goal) return jsonResponse(404, { error: "goal_not_found" });
  }
  const { data: existing, error: existingError } = await admin
    .from("micro_steps")
    .select("id")
    .eq("user_id", user.userId)
    .eq("scheduled_for", scheduledRaw)
    .maybeSingle();
  if (existingError) {
    logError("lookup_existing_micro_step", existingError);
    return jsonResponse(500, { error: "lookup_failed" });
  }
  if (existing?.id) {
    return jsonResponse(409, { error: "micro_step_already_exists" });
  }
  const idemHeader = req.headers.get("idempotency-key")?.trim();
  const idemKey = idemHeader && idemHeader.length > 0
    ? idemHeader
    : `micro_step:${user.userId}:${scheduledRaw}:${goalId ?? "none"}`;
  const idem = await claimIdempotencyKey(
    admin,
    user.userId,
    "generate_microstep",
    idemKey,
  );
  if ("duplicate" in idem && idem.duplicate) {
    return jsonResponse(409, { error: "duplicate_request" });
  }
  if (!idem.ok) {
    return jsonResponse(500, { error: "idempotency_failed", detail: idem.error });
  }
  const { data: raceExisting, error: raceError } = await admin
    .from("micro_steps")
    .select("id")
    .eq("user_id", user.userId)
    .eq("scheduled_for", scheduledRaw)
    .maybeSingle();
  if (raceError) {
    logError("race_lookup_micro_step", raceError);
    return jsonResponse(500, { error: "lookup_failed" });
  }
  if (raceExisting?.id) {
    return jsonResponse(409, { error: "micro_step_already_exists" });
  }
  const windowEnd = utcDateString(today);
  const windowStart = utcDateString(addUtcDays(today, -2));
  const stats = await fetchCompletionStats(admin, user.userId, windowStart, windowEnd);
  const completionRate = stats.total === 0 ? 0 : stats.completed / stats.total;
  const latest = await fetchLatestAnalysis(admin, user.userId);
  const analysisId = latest?.id ?? null;
  const failureType = latest?.failure_type ?? "UNKNOWN";
  const intensity = Number.isFinite(latest?.intensity) ? latest!.intensity : 0.5;
  const suggested = latest?.suggested_action ?? "Focus on one concrete task";
  const extracted = extractMinutesFromText(suggested);
  const baseDuration = extracted === null ? 15 : clampDuration(extracted);
  const kind = decideAdjustment(completionRate, failureType, intensity);
  const { prev, next } = nextDuration(kind, baseDuration);
  const content = `Do task for ${next} minutes`;
  const { data: inserted, error: insertError } = await admin
    .from("micro_steps")
    .insert({
      user_id: user.userId,
      goal_id: goalId,
      scheduled_for: scheduledRaw,
      content,
      duration_minutes: next,
    })
    .select("id")
    .maybeSingle();
  if (insertError) {
    logError("insert_micro_step", insertError);
    return jsonResponse(500, { error: "insert_failed" });
  }
  if (!inserted?.id) return jsonResponse(500, { error: "insert_missing_id" });
  const { error: adjError } = await admin.from("adjustments").insert({
    user_id: user.userId,
    ai_analysis_id: analysisId,
    micro_step_id: inserted.id as string,
    adjustment_kind: kind,
    previous_duration_minutes: prev,
    next_duration_minutes: next,
    completion_rate: completionRate,
    metadata: {
      failure_type: failureType,
      intensity,
      window_start: windowStart,
      window_end: windowEnd,
      stats_total: stats.total,
      stats_completed: stats.completed,
    },
  });
  if (adjError) logError("insert_adjustment", adjError);
  logInfo("micro_step_created", {
    user_id: user.userId,
    micro_step_id: inserted.id as string,
  });
  return jsonResponse(200, {
    micro_step_id: inserted.id,
    scheduled_for: scheduledRaw,
    duration_minutes: next,
    adjustment_kind: kind,
    completion_rate: completionRate,
    content,
  });
});
