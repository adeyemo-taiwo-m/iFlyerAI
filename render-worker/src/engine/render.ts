import sharp from "sharp";

import { getUploadedFlyerAsset } from "../../../src/lib/uploaded-flyer-catalog";
import { FlyerContentSchema } from "../../../src/schemas/flyer";
import { loadTemplate } from "../../../src/server/templates/load";
import type { RenderIssue, RenderRequest } from "../../../src/types/render";
import { validateLayout } from "../validate/output";
import { composeFlyerImage } from "./compose";
import { buildLayoutDocument, decodeAssetDataUrl } from "./layout";

export type WorkerRenderResult = {
  ok: boolean;
  outputBuffer?: Buffer;
  warnings: RenderIssue[];
  errors: RenderIssue[];
  metrics: {
    durationMs: number;
    minFontSizeUsed: number;
  };
};

export type RenderOptions = {
  output?: "png" | "jpg";
};

function renderIssue(code: string, message: string): RenderIssue {
  return { code, message, severity: "error" };
}

export async function renderFlyer(
  request: RenderRequest,
  options: RenderOptions = {},
): Promise<WorkerRenderResult> {
  const started = Date.now();
  const warnings: RenderIssue[] = [];
  const errors: RenderIssue[] = [];
  const loaded = await loadTemplate(request.templateId, request.templateVersion);

  if (!loaded.ok) {
    return {
      ok: false,
      warnings,
      errors: [renderIssue(loaded.error.code, loaded.error.message)],
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  }

  const parsedContent = FlyerContentSchema.safeParse(request.content);
  if (!parsedContent.success) {
    return {
      ok: false,
      warnings,
      errors: [
        renderIssue(
          "INVALID_CONTENT",
          parsedContent.error.issues[0]?.message ?? "Flyer content is invalid.",
        ),
      ],
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  }

  if (parsedContent.data.format !== request.format) {
    return {
      ok: false,
      warnings,
      errors: [renderIssue("FORMAT_MISMATCH", "Flyer content and render format must match.")],
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  }

  const template = loaded.value.template;
  const format = template.formats[request.format];
  if (!format) {
    return {
      ok: false,
      warnings,
      errors: [renderIssue("FORMAT_UNSUPPORTED", `${request.format} is not available in this design.`)],
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  }

  const uploadedAsset = getUploadedFlyerAsset(request.templateId);
  if (!request.assets.renderedImageUrl && !uploadedAsset) {
    return {
      ok: false,
      warnings,
      errors: [
        renderIssue(
          "TEMPLATE_ASSET_UNAVAILABLE",
          `Design ${request.templateId} is not in the uploaded flyer catalog.`,
        ),
      ],
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  }

  try {
    // 1. Always execute deterministic text fitting, image inspection, and output validation (FR-006)
    const built = await buildLayoutDocument({
      template,
      format: request.format,
      content: parsedContent.data,
      assets: request.assets,
      themeId: request.themeId,
      brandColors: request.brandColors,
      revision: request.revision,
      revisionPrompt: request.revisionPrompt,
    });

    const validated = validateLayout(built.layout, template, parsedContent.data);
    warnings.push(...validated.warnings);
    errors.push(...validated.errors);

    if (errors.length > 0) {
      return {
        ok: false,
        warnings,
        errors,
        metrics: {
          durationMs: Date.now() - started,
          minFontSizeUsed: built.minFontSizeUsed,
        },
      };
    }

    const output = options.output ?? request.fileType ?? "png";
    const width = format.width * request.scale;
    const height = format.height * request.scale;

    // 2. If a pre-rendered image override is supplied (e.g. exporting an already-composed preview),
    // preserve it without double-stamping text on top.
    if (request.assets.renderedImageUrl) {
      const decoded = decodeAssetDataUrl(request.assets.renderedImageUrl);
      if (!decoded) {
        return {
          ok: false,
          warnings,
          errors: [
            renderIssue("TEMPLATE_ASSET_UNAVAILABLE", "Rendered flyer image could not be decoded."),
          ],
          metrics: {
            durationMs: Date.now() - started,
            minFontSizeUsed: built.minFontSizeUsed,
          },
        };
      }

      const meta = await sharp(decoded).metadata();
      if (
        output === "png" &&
        meta.format === "png" &&
        meta.width === width &&
        meta.height === height
      ) {
        return {
          ok: true,
          outputBuffer: decoded,
          warnings,
          errors,
          metrics: {
            durationMs: Date.now() - started,
            minFontSizeUsed: built.minFontSizeUsed,
          },
        };
      }

      const resized = sharp(decoded).resize({
        width,
        height,
        fit: "cover",
        position: "centre",
      });
      const outputBuffer =
        output === "jpg"
          ? await resized.jpeg({ quality: 92 }).toBuffer()
          : await resized.png().toBuffer();

      return {
        ok: true,
        outputBuffer,
        warnings,
        errors,
        metrics: {
          durationMs: Date.now() - started,
          minFontSizeUsed: built.minFontSizeUsed,
        },
      };
    }

    // 3. Compose the personalized flyer from structured content, brand colors, assets, and template regions
    const outputBuffer = await composeFlyerImage({
      layout: built.layout,
      template,
      entry: uploadedAsset!,
      content: parsedContent.data,
      resolvedImages: built.resolvedImages,
      scale: request.scale,
      output,
      revision: request.revision,
    });

    return {
      ok: true,
      outputBuffer,
      warnings,
      errors,
      metrics: {
        durationMs: Date.now() - started,
        minFontSizeUsed: built.minFontSizeUsed,
      },
    };
  } catch (error) {
    return {
      ok: false,
      warnings,
      errors: [
        renderIssue(
          "TEMPLATE_ASSET_UNAVAILABLE",
          error instanceof Error
            ? `${uploadedAsset?.title ?? "Flyer artwork"} could not be rendered: ${error.message}`
            : `${uploadedAsset?.title ?? "Flyer artwork"} could not be loaded.`,
        ),
      ],
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  }
}
