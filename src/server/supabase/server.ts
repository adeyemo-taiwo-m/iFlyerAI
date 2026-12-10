import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { readServerEnv } from "@/lib/env";

export async function getSupabaseServerClient() {
  const env = readServerEnv();
  const cookieStore = await cookies();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server components cannot always mutate cookies; route handlers can.
        }
      },
    },
  });
}
