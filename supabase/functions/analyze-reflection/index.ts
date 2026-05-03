import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import {
  fallbackAnalysis,
  parseAnalysisPayload,
} from "../_shared/analysis.ts";
import { corsHeaders, jsonResponse } from "../_shared/http.ts";
import { logError, logInfo } from "../_shared/logger.ts";
import { createAdminClient } from "../_shared/supabase_admin.ts";
import type { AnalysisPayload, AnalysisSource } from "../_shared/types.ts";
import { isUuid } from "../_shared/uuid.ts";

type IncomingBody = {
  reflection_id?: string;
  user_id?: string;
  micro_step_id?: string | null;
  content?: string;
};

function readInternalSecret (req: Request): string | null {
  return req.headers.get("x-internal-secret");
}

async function loadReflection (
  admin: SupabaseClient,
  reflectionId: string,
): Promise<
  | {
      ok: true;
      row: {
        id: string;
        user_id: string;
        micro_step_id: string | null;
        content: string;
      };
    }
  | { ok: false; status: number }
> {
  const { data, error } = await admin
    .from("reflections")
    .select("id,user_id,micro_step_id,content")
    .eq("id", reflectionId)
    .maybeSingle();
  if (error) {
    logError("load_reflection", error);
    return { ok: false, status: 500 };
  }
  if (!data) return { ok: false, status: 404 };
  return {
    ok: true,
    row: {
      id: data.id as string,
      user_id: data.user_id as string,
      micro_step_id: (data.micro_step_id as string | null) ?? null,
      content: data.content as string,
    },
  };
}

async function loadExistingAnalysis (
  admin: SupabaseClient,
  reflectionId: string,
): Promise<Record<string, unknown> | null> {
  const { data, error } = await admin
    .from("ai_analysis")
    .select("*")
    .eq("reflection_id", reflectionId)
    .maybeSingle();
  if (error) {
    logError("load_existing_analysis", error);
    return null;
  }
  return data as Record<string, unknown> | null;
}

async function callOpenAi (reflectionText: string): Promise<unknown | null> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return null;
  const model = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
  const system =
    "Return only JSON with keys emotion (string), intensity (number from 0 to 1), failure_type (short string), suggested_action (string). No markdown.";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: reflectionText,
        },
      ],
    }),
  });
  if (!res.ok) {
    logError("openai_http", await res.text());
    return null;
  }
  const payload = (await res.json()) as Record<string, unknown>;
  const choices = payload.choices as unknown;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as Record<string, unknown>;
  const message = first.message as Record<string, unknown> | undefined;
  const content = message?.content;
  if (typeof content !== "string") return null;
  try {
    return JSON.parse(content) as unknown;
  } catch (err) {
    logError("openai_json_parse", err);
    return null;
  }
}

async function persistAnalysis (
  admin: SupabaseClient,
  params: {
    userId: string;
    reflectionId: string;
    analysis: AnalysisPayload;
    source: AnalysisSource;
    model: string | null;
  },
): Promise<{ ok: true; id: string } | { ok: false; status: number }> {
  const { data, error } = await admin
    .from("ai_analysis")
    .insert({
      user_id: params.userId,
      reflection_id: params.reflectionId,
      emotion: params.analysis.emotion,
      intensity: params.analysis.intensity,
      failure_type: params.analysis.failure_type,
      suggested_action: params.analysis.suggested_action,
      analysis_source: params.source,
      model: params.model,
    })
    .select("id")
    .maybeSingle();
  if (error?.code === "23505") {
    const existing = await loadExistingAnalysis(admin, params.reflectionId);
    if (existing?.id) return { ok: true, id: existing.id as string };
    return { ok: false, status: 409 };
  }
  if (error) {
    logError("persist_analysis", error);
    return { ok: false, status: 500 };
  }
  if (!data?.id) return { ok: false, status: 500 };
  return { ok: true, id: data.id as string };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "method_not_allowed" });
  }
  const envSecret = Deno.env.get("INTERNAL_TRIGGER_SECRET");
  const headerSecret = readInternalSecret(req);
  if (!envSecret || headerSecret !== envSecret) {
    return jsonResponse(401, { error: "unauthorized" });
  }
  let body: IncomingBody;
  try {
    body = (await req.json()) as IncomingBody;
  } catch (err) {
    logError("parse_body", err);
    return jsonResponse(400, { error: "invalid_json" });
  }
  const reflectionId = body.reflection_id;
  if (typeof reflectionId !== "string" || !isUuid(reflectionId)) {
    return jsonResponse(400, { error: "invalid_reflection_id" });
  }
  let admin: SupabaseClient;
  try {
    admin = createAdminClient();
  } catch (err) {
    logError("admin_client", err);
    return jsonResponse(500, { error: "server_misconfigured" });
  }
  const loaded = await loadReflection(admin, reflectionId);
  if (!loaded.ok) return jsonResponse(loaded.status, { error: "reflection_not_found" });
  if (
    typeof body.user_id === "string" &&
    body.user_id !== loaded.row.user_id
  ) {
    return jsonResponse(400, { error: "user_mismatch" });
  }
  const preexisting = await loadExistingAnalysis(admin, reflectionId);
  if (preexisting?.id) {
    return jsonResponse(200, {
      status: "duplicate",
      ai_analysis_id: preexisting.id,
    });
  }
  const reflectionText =
    typeof body.content === "string" && body.content.trim().length > 0
      ? body.content.trim()
      : loaded.row.content;
  let source: AnalysisSource = "openai";
  let model: string | null = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
  let analysis: AnalysisPayload | null = null;
  try {
    const raw = await callOpenAi(reflectionText);
    analysis = raw === null ? null : parseAnalysisPayload(raw);
  } catch (err) {
    logError("openai_call", err);
    analysis = null;
  }
  if (!analysis) {
    analysis = fallbackAnalysis();
    source = "fallback";
    model = null;
    logInfo("analysis_fallback", { reflection_id: reflectionId });
  }
  const saved = await persistAnalysis(admin, {
    userId: loaded.row.user_id,
    reflectionId,
    analysis,
    source,
    model: source === "openai" ? model : null,
  });
  if (!saved.ok) return jsonResponse(saved.status, { error: "persist_failed" });
  return jsonResponse(200, {
    status: "created",
    ai_analysis_id: saved.id,
    analysis,
    analysis_source: source,
  });
});
