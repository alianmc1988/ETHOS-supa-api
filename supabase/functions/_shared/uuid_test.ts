import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { isUuid } from "./uuid.ts";

Deno.test("isUuid true for RFC4122-shaped ids", () => {
  assertEquals(isUuid("550e8400-e29b-41d4-a716-446655440000"), true);
  assertEquals(isUuid("6ba7b810-9dad-11d1-80b4-00c04fd430c8"), true);
});

Deno.test("isUuid false for invalid", () => {
  assertEquals(isUuid(""), false);
  assertEquals(isUuid("not-a-uuid"), false);
  assertEquals(isUuid("550e8400-e29b-71d4-a716-446655440000"), false);
  assertEquals(isUuid("550e8400-e29b-41d4-g716-446655440000"), false);
});
