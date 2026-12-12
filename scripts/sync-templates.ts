/**
 * Idempotent template catalog synchronization script.
 * Loads `.env.local` / `.env` when present, validates every template in `UPLOADED_FLYER_TEMPLATES`,
 * and upserts them into `public.templates` via `syncTemplates()`.
 *
 * Usage:
 *   pnpm templates:sync            # Upsert catalog into the linked Supabase project
 *   pnpm templates:sync --dry-run  # Validate & sync into an isolated in-memory store
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createCoreDataStoreState } from "@/server/db/client";
import { syncTemplates } from "@/server/templates";

/**
 * Loads key=value pairs from `.env.local` and `.env` without overwriting already-exported
 * shell environment variables, mirroring Next.js CLI env precedence.
 */
function loadLocalEnvFiles(): void {
  for (const filename of [".env.local", ".env"]) {
    const filePath = resolve(process.cwd(), filename);
    if (!existsSync(filePath)) continue;

    const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIndex = line.indexOf("=");
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      if (!key || process.env[key] !== undefined) continue;
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith("\"") && value.endsWith("\"")) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  if (!dryRun) {
    loadLocalEnvFiles();
  }

  const result = await syncTemplates(
    dryRun ? { state: createCoreDataStoreState() } : undefined,
  );

  if (!result.ok) {
    console.error(`[templates:sync] Failed (${result.error.code}): ${result.error.message}`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `[templates:sync] ${dryRun ? "Dry-run validated" : "Synced"} ${result.value.length} template(s) successfully.`,
  );
}

void main();
