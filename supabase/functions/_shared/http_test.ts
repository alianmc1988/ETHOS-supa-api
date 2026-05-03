import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { corsHeaders, jsonResponse } from "./http.ts";

Deno.test("jsonResponse sets status and JSON body", async () => {
  const res = jsonResponse(201, { ok: true, n: 2 });
  assertEquals(res.status, 201);
  assertEquals(res.headers.get("Content-Type"), "application/json");
  assertEquals(res.headers.get("Access-Control-Allow-Origin"), corsHeaders["Access-Control-Allow-Origin"]);
  assertEquals(await res.json(), { ok: true, n: 2 });
});
