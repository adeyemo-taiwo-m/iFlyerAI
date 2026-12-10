import { CoreRepository, type CoreDataStoreState, type DbActor } from "@/server/db/client";
import { SupabaseRepository } from "@/server/db/supabase-repository";

export type RuntimeRepository = CoreRepository | SupabaseRepository;

/** Tests pass explicit state; runtime requests use durable Supabase persistence. */
export function getRuntimeRepository(actor: DbActor, state?: CoreDataStoreState): RuntimeRepository {
  if (state || process.env.NODE_ENV === "test") return new CoreRepository(actor, state);
  return new SupabaseRepository(actor);
}
