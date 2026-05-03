import type { AdjustmentKind } from "./types.ts";

export function clampDuration (value: number): number {
  const rounded = Math.round(value);
  if (rounded < 5) return 5;
  if (rounded > 480) return 480;
  return rounded;
}

export function extractMinutesFromText (text: string): number | null {
  const match = text.match(/(\d+)\s*minutes?/i);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isFinite(n)) return null;
  return n;
}

export function decideAdjustment (
  completionRate: number,
  failureType: string,
  intensity: number,
): AdjustmentKind {
  if (failureType.toUpperCase() === "TIME") return "CHANGE_TIME";
  if (intensity > 0.7) return "REDUCE";
  if (completionRate < 0.4) return "REDUCE";
  if (completionRate > 0.8) return "INCREASE";
  return "KEEP";
}

export function nextDuration (
  kind: AdjustmentKind,
  base: number,
): { next: number; prev: number } {
  const prev = base;
  if (kind === "REDUCE") return { prev, next: clampDuration(base * 0.7) };
  if (kind === "INCREASE") return { prev, next: clampDuration(base * 1.2) };
  if (kind === "CHANGE_TIME") return { prev, next: clampDuration(base * 0.9) };
  return { prev, next: clampDuration(base) };
}
