import { createAppError, type AppError } from "@/lib/errors";
import { getUploadedFlyerTemplateEntry } from "@/lib/uploaded-flyer-catalog";
import { RenderRevisionSchema, type RenderRevision } from "@/schemas/render";
import type { Template } from "@/schemas/template";
import type { SessionUser } from "@/server/auth";
import { reviseDesign } from "@/server/ai/design";
import { getDefaultLLMProvider, type LLMProvider } from "@/server/ai/providers";
import { APPROVED_PALETTE_IDS, type DesignSpec } from "@/server/ai/schemas";
import type { CoreDataStoreState } from "@/server/db/client";
import type { FlyerRow } from "@/types/database";
import { err, ok, type Result } from "@/types/result";

export type ResolvedFlyerRevision = {
  themeId: string;
  revision: RenderRevision;
};

type ResolveFlyerRevisionOptions = {
  sessionUser?: SessionUser | null;
  state?: CoreDataStoreState;
  provider?: LLMProvider;
};

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => `${ch}${ch}`)
          .join("")
      : clean.slice(0, 6);
  const r = (Number.parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (Number.parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (Number.parseInt(full.slice(4, 6), 16) || 0) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function pickPaletteByTone(
  template: Template,
  currentThemeId: string,
  tone: "darker" | "lighter",
): string {
  if (template.palettes.length <= 1) return currentThemeId;
  const scored = template.palettes.map((palette) => ({
    id: palette.id,
    lum: palette.roles.bg ? relativeLuminance(palette.roles.bg) : 0,
  }));
  scored.sort((a, b) => (tone === "darker" ? a.lum - b.lum : b.lum - a.lum));
  return scored[0]?.id ?? currentThemeId;
}

function parseDeterministicRevision(
  prompt: string,
  template: Template,
  currentThemeId: string,
): { matched: boolean; themeId: string; revision: RenderRevision } {
  const normalized = prompt.trim().toLowerCase();
  const emphasis: NonNullable<RenderRevision["emphasis"]> = {};
  let backdropTone: RenderRevision["backdropTone"];
  let density: RenderRevision["density"];
  let themeId = currentThemeId;
  let matched = false;

  if (/\b(bigger|larger|bolder|emphasize|boost|stronger|more prominent)\b.*\b(headline|title|heading)\b|\b(headline|title|heading)\b.*\b(bigger|larger|bolder)\b/.test(normalized)) {
    emphasis.headline = "high";
    matched = true;
  } else if (/\b(smaller|subtler|quieter|compact)\b.*\b(headline|title|heading)\b|\b(headline|title|heading)\b.*\b(smaller|subtler)\b/.test(normalized)) {
    emphasis.headline = "low";
    matched = true;
  }

  if (/\b(bigger|larger|bolder|highlight|emphasize|prominent)\b.*\b(price|cost|offer|badge)\b|\b(price|badge)\b.*\b(bigger|larger|bolder)\b/.test(normalized)) {
    emphasis.price = "high";
    matched = true;
  }

  if (/\b(bigger|larger|bolder)\b.*\b(body|copy|details|text)\b|\b(body|details|text)\b.*\b(bigger|larger)\b/.test(normalized)) {
    emphasis.body = "high";
    matched = true;
  }

  if (/\b(bigger|larger|bolder|highlight)\b.*\b(phone|number|contact|business|brand)\b/.test(normalized)) {
    if (/\b(phone|number|contact)\b/.test(normalized)) emphasis.phone = "high";
    if (/\b(business|brand)\b/.test(normalized)) emphasis.businessName = "high";
    matched = true;
  }

  if (/\b(darker|dark\s+background|dark\s+mode|deeper\s+background|moody|night\s+theme|darker\s+theme)\b/.test(normalized)) {
    backdropTone = "darker";
    themeId = pickPaletteByTone(template, currentThemeId, "darker");
    matched = true;
  } else if (/\b(lighter|brighter|light\s+background|light\s+mode|airier|softer\s+background|lighter\s+theme)\b/.test(normalized)) {
    backdropTone = "lighter";
    themeId = pickPaletteByTone(template, currentThemeId, "lighter");
    matched = true;
  }

  if (/\b(more\s+minimal|minimal|minimalist|cleaner|simpler|less\s+clutter|clean\s+layout)\b/.test(normalized)) {
    density = "minimal";
    matched = true;
  }

  const revision: RenderRevision = {};
  if (Object.keys(emphasis).length > 0) revision.emphasis = emphasis;
  if (backdropTone) revision.backdropTone = backdropTone;
  if (density) revision.density = density;

  return { matched, themeId, revision };
}

const LAYOUT_TO_DESIGN_ARCHETYPE: Record<string, DesignSpec["archetype"]> = {
  "hero-product": "hero-product",
  "price-badge": "price-badge",
  "split-photo": "split-photo",
  "bold-type": "bold-type",
  "list-offer": "list-offer",
  "hero-split": "split-photo",
  "editorial-card": "list-offer",
  "celebration-poster": "bold-type",
  "catalog-technical": "hero-product",
};

function buildCurrentDesignSpec(flyer: FlyerRow, template: Template, themeId: string): DesignSpec {
  const entry = getUploadedFlyerTemplateEntry(template.meta.id);
  const archetype: DesignSpec["archetype"] =
    (entry?.archetype && LAYOUT_TO_DESIGN_ARCHETYPE[entry.archetype]) || "hero-product";
  const approvedPalette = (APPROVED_PALETTE_IDS as readonly string[]).includes(themeId)
    ? (themeId as DesignSpec["paletteId"])
    : (APPROVED_PALETTE_IDS[0] ?? "uploaded-default");

  return {
    archetype,
    paletteId: approvedPalette,
    fonts: { heading: "Inter", body: "Inter" },
    regions: [
      { field: "headline", slot: "headline", emphasis: "medium" },
      { field: "phone", slot: "phone", emphasis: "medium" },
    ],
    background: { kind: "solid" },
  };
}

/**
 * Single server-owned revision pipeline:
 * prompt -> validated revision (LLM reviseDesign when configured, or validated deterministic
 * visual directives) -> canonical RenderRevision + themeId.
 * Never alters critical text values (price, phone, businessName, address, headline characters).
 */
export async function resolveFlyerRevision(
  flyer: FlyerRow,
  template: Template,
  currentThemeId: string,
  refinementPrompt: string,
  options: ResolveFlyerRevisionOptions = {},
): Promise<Result<ResolvedFlyerRevision, AppError>> {
  const trimmed = refinementPrompt.trim();
  if (!trimmed) {
    return ok({ themeId: currentThemeId, revision: {} });
  }

  const deterministic = parseDeterministicRevision(trimmed, template, currentThemeId);
  const provider = options.provider ?? getDefaultLLMProvider();

  if (provider.name !== "unconfigured" && provider.generateRevision) {
    const currentSpec = buildCurrentDesignSpec(flyer, template, currentThemeId);
    const aiRes = await reviseDesign(
      {
        flyerId: flyer.id,
        instruction: trimmed,
        currentSpec,
      },
      {
        sessionUser: options.sessionUser,
        state: options.state,
        provider,
      },
    );

    if (aiRes.ok) {
      const mergedEmphasis: NonNullable<RenderRevision["emphasis"]> = {
        ...(deterministic.revision.emphasis ?? {}),
      };
      let nextThemeId = deterministic.themeId;

      for (const change of aiRes.value.patch.changes) {
        if (change.kind === "palette" && template.palettes.some((p) => p.id === change.paletteId)) {
          nextThemeId = change.paletteId;
        } else if (change.kind === "region_emphasis") {
          if (
            change.field === "headline" ||
            change.field === "price" ||
            change.field === "body" ||
            change.field === "businessName" ||
            change.field === "phone"
          ) {
            mergedEmphasis[change.field] = change.emphasis;
          }
        }
      }

      const validated = RenderRevisionSchema.safeParse({
        ...(Object.keys(mergedEmphasis).length > 0 ? { emphasis: mergedEmphasis } : {}),
        ...(deterministic.revision.backdropTone ? { backdropTone: deterministic.revision.backdropTone } : {}),
        ...(deterministic.revision.density ? { density: deterministic.revision.density } : {}),
      });

      if (!validated.success) {
        return err(createAppError("AI_INVALID_OUTPUT", "The revision could not be validated."));
      }

      return ok({
        themeId: nextThemeId,
        revision: validated.data,
      });
    }

    if (!deterministic.matched) {
      return aiRes;
    }
  }

  if (!deterministic.matched) {
    return err(
      createAppError(
        "AI_UNAVAILABLE",
        "Custom natural-language AI revisions need an AI provider configured. Try quick refinements like \"Bigger headline\", \"Darker Background\", or \"More minimal\", or edit the promotion fields directly.",
      ),
    );
  }

  const validated = RenderRevisionSchema.safeParse(deterministic.revision);
  if (!validated.success) {
    return err(createAppError("AI_INVALID_OUTPUT", "The revision could not be validated."));
  }

  return ok({
    themeId: deterministic.themeId,
    revision: validated.data,
  });
}
