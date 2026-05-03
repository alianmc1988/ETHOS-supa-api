import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { claimIdempotencyKey } from "./idempotency.ts";

function mockClient (
  insertResult: { error: { code?: string; message?: string } | null },
): SupabaseClient {
  return {
    from: (_table: string) => ({
      insert: (_row: unknown) => Promise.resolve(insertResult),
    }),
  } as unknown as SupabaseClient;
}

Deno.test("claimIdempotencyKey returns ok on success", async () => {
  const admin = mockClient({ error: null });
  const result = await claimIdempotencyKey(admin, "u1", "scope", "key1");
  assertEquals(result, { ok: true });
});

Deno.test("claimIdempotencyKey returns duplicate on unique violation", async () => {
  const admin = mockClient({ error: { code: "23505", message: "duplicate" } });
  const result = await claimIdempotencyKey(admin, "u1", "scope", "key1");
  assertEquals(result, { ok: false, duplicate: true });
});

Deno.test("claimIdempotencyKey returns error message otherwise", async () => {
  const admin = mockClient({ error: { message: "boom" } });
  const result = await claimIdempotencyKey(admin, "u1", "scope", "key1");
  assertEquals(result, { ok: false, error: "boom" });
});
