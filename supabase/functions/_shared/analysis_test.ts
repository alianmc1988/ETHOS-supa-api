import {
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { fallbackAnalysis, parseAnalysisPayload } from "./analysis.ts";

Deno.test("parseAnalysisPayload accepts valid object", () => {
  const got = parseAnalysisPayload({
    emotion: " calm ",
    intensity: 0.25,
    failure_type: " TIME ",
    suggested_action: " walk ",
  });
  assertExists(got);
  assertEquals(got.emotion, "calm");
  assertEquals(got.intensity, 0.25);
  assertEquals(got.failure_type, "TIME");
  assertEquals(got.suggested_action, "walk");
});

Deno.test("parseAnalysisPayload rejects invalid intensity", () => {
  assertEquals(parseAnalysisPayload({ emotion: "a", intensity: -0.1, failure_type: "x", suggested_action: "y" }), null);
  assertEquals(parseAnalysisPayload({ emotion: "a", intensity: 1.1, failure_type: "x", suggested_action: "y" }), null);
  assertEquals(parseAnalysisPayload({ emotion: "a", intensity: NaN, failure_type: "x", suggested_action: "y" }), null);
});

Deno.test("parseAnalysisPayload rejects wrong types", () => {
  assertEquals(parseAnalysisPayload(null), null);
  assertEquals(parseAnalysisPayload("x"), null);
  assertEquals(parseAnalysisPayload({ emotion: "", intensity: 0.5, failure_type: "x", suggested_action: "y" }), null);
  assertEquals(parseAnalysisPayload({ emotion: "a", intensity: "0.5", failure_type: "x", suggested_action: "y" }), null);
});

Deno.test("fallbackAnalysis shape", () => {
  const f = fallbackAnalysis();
  assertEquals(f.emotion, "neutral");
  assertEquals(f.intensity, 0.5);
  assertEquals(f.failure_type, "UNKNOWN");
  assertEquals(typeof f.suggested_action, "string");
});
