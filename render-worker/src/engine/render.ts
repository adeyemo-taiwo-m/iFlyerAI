import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";

import sharp from "sharp";

import { FlyerContentSchema } from "../../../src/schemas/flyer";
import { getUploadedFlyerAsset } from "../../../src/lib/uploaded-flyer-catalog";
import { loadTemplate } from "../../../src/server/templates/load";
import type { RenderIssue, RenderRequest } from "../../../src/types/render";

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

const DATA_IMAGE_URL_PATTERN = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

function decodeDataImageUrl(value: string): Buffer | null {
  const match = DATA_IMAGE_URL_PATTERN.exec(value);
  if (!match?.[1]) return null;
  const buffer = Buffer.from(match[1], "base64");
  return buffer.length > 0 ? buffer : null;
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
      errors: [renderIssue("INVALID_CONTENT", parsedContent.error.issues[0]?.message ?? "Flyer content is invalid.")],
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

  const format = loaded.value.template.formats[request.format];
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
      errors: [renderIssue("TEMPLATE_ASSET_UNAVAILABLE", `Design ${request.templateId} is not in the uploaded flyer catalog.`)],
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  }

  try {
    let source: Buffer;
    if (request.assets.renderedImageUrl) {
      const decoded = decodeDataImageUrl(request.assets.renderedImageUrl);
      if (!decoded) {
        return {
          ok: false,
          warnings,
          errors: [renderIssue("TEMPLATE_ASSET_UNAVAILABLE", "Rendered flyer image could not be decoded.")],
          metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
        };
      }
      source = decoded;
    } else {
      const assetPath = join(process.cwd(), "public", "flyers-images", basename(uploadedAsset!.assetPath));
      source = await readFile(assetPath);
    }

    const width = format.width * request.scale;
    const height = format.height * request.scale;
    const resized = sharp(source).resize({
      width,
      height,
      fit: "cover",
      position: "centre",
    });
    const output = options.output ?? request.fileType ?? "png";
    const outputBuffer = output === "jpg"
      ? await resized.jpeg({ quality: 92 }).toBuffer()
      : await resized.png().toBuffer();

    return {
      ok: true,
      outputBuffer,
      warnings,
      errors,
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  } catch {
    return {
      ok: false,
      warnings,
      errors: [renderIssue("TEMPLATE_ASSET_UNAVAILABLE", `${uploadedAsset?.title ?? "Flyer artwork"} could not be loaded.`)],
      metrics: { durationMs: Date.now() - started, minFontSizeUsed: 0 },
    };
  }
}
