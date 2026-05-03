import {
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createAdminClient } from "./supabase_admin.ts";

Deno.test("createAdminClient throws when env missing", () => {
  const prevUrl = Deno.env.get("SUPABASE_URL");
  const prevKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  try {
    Deno.env.delete("SUPABASE_URL");
    Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
    assertThrows(
      () => createAdminClient(),
      Error,
      "missing_supabase_env",
    );
  } finally {
    if (prevUrl !== undefined) Deno.env.set("SUPABASE_URL", prevUrl);
    else Deno.env.delete("SUPABASE_URL");
    if (prevKey !== undefined) {
      Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", prevKey);
    } else Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
  }
});
