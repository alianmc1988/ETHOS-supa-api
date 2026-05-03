import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  clampDuration,
  decideAdjustment,
  extractMinutesFromText,
  nextDuration,
} from "./microstep_planning.ts";

Deno.test("clampDuration bounds", () => {
  assertEquals(clampDuration(2), 5);
  assertEquals(clampDuration(500), 480);
  assertEquals(clampDuration(12.4), 12);
});

Deno.test("extractMinutesFromText", () => {
  assertEquals(extractMinutesFromText("Do task for 25 minutes"), 25);
  assertEquals(extractMinutesFromText("Run 1 minute"), 1);
  assertEquals(extractMinutesFromText("no number"), null);
});

Deno.test("decideAdjustment precedence TIME then intensity then completion", () => {
  assertEquals(decideAdjustment(0, "time", 0.9), "CHANGE_TIME");
  assertEquals(decideAdjustment(0.9, "OTHER", 0.71), "REDUCE");
  assertEquals(decideAdjustment(0.35, "OTHER", 0.5), "REDUCE");
  assertEquals(decideAdjustment(0.85, "OTHER", 0.5), "INCREASE");
  assertEquals(decideAdjustment(0.5, "OTHER", 0.5), "KEEP");
});

Deno.test("nextDuration by kind", () => {
  assertEquals(nextDuration("REDUCE", 20), { prev: 20, next: 14 });
  assertEquals(nextDuration("INCREASE", 20), { prev: 20, next: 24 });
  assertEquals(nextDuration("CHANGE_TIME", 20), { prev: 20, next: 18 });
  assertEquals(nextDuration("KEEP", 20), { prev: 20, next: 20 });
});
