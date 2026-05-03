export type AnalysisPayload = {
  emotion: string;
  intensity: number;
  failure_type: string;
  suggested_action: string;
};

export type AdjustmentKind = "REDUCE" | "CHANGE_TIME" | "INCREASE" | "KEEP";

export type AnalysisSource = "openai" | "fallback";
