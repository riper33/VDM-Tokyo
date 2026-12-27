import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getPublicSupabaseEnv, getServerSupabaseSecretKey } from "@/lib/env";

/**
 * Server-only privileged Supabase client for sync engine, cron jobs, and webhooks.
 * NEVER import this file inside client components.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient hanya boleh digunakan di server.");
  }

  const { url } = getPublicSupabaseEnv();
  const secretKey = getServerSupabaseSecretKey();

  if (!secretKey) {
    throw new Error(
      "SUPABASE_SECRET_KEY belum dikonfigurasi di environment server."
    );
  }

  return createSupabaseClient<Database>(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
