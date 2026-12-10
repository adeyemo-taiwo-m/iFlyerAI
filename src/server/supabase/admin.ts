import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { readServerEnv } from "@/lib/env";

let adminClient: SupabaseClient | undefined;

/** Creates the server-only Supabase client. */
export function getSupabaseAdminClient(): SupabaseClient {
  if (adminClient) return adminClient;

  const env = readServerEnv();
  adminClient = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  return adminClient;
}

export function resetSupabaseAdminClientForTests(): void {
  adminClient = undefined;
}
