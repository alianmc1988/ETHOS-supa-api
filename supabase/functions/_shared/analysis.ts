import type { AnalysisPayload } from "./types.ts";

export function parseAnalysisPayload (raw: unknown): AnalysisPayload | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const emotion = obj.emotion;
  const intensity = obj.intensity;
  const failure_type = obj.failure_type;
  const suggested_action = obj.suggested_action;
  if (typeof emotion !== "string" || emotion.trim().length === 0) return null;
  if (typeof failure_type !== "string" || failure_type.trim().length === 0) {
    return null;
  }
  if (
    typeof suggested_action !== "string" ||
    suggested_action.trim().length === 0
  ) {
    return null;
  }
  if (typeof intensity !== "number" || Number.isNaN(intensity)) return null;
  if (intensity < 0 || intensity > 1) return null;
  return {
    emotion: emotion.trim(),
    intensity,
    failure_type: failure_type.trim(),
    suggested_action: suggested_action.trim(),
  };
}

export function fallbackAnalysis (): AnalysisPayload {
  return {
    emotion: "neutral",
    intensity: 0.5,
    failure_type: "UNKNOWN",
    suggested_action: "Take one small step for fifteen minutes",
  };
}
