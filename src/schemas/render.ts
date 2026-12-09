import { z } from "zod";

import { FlyerContentSchema } from "@/schemas/flyer";
import { FormatSchema } from "@/schemas/format";

const NonBlankString = z.string().min(1);

export const RenderRevisionSchema = z.object({
  emphasis: z
    .object({
      headline: z.enum(["low", "medium", "high"]).optional(),
      price: z.enum(["low", "medium", "high"]).optional(),
      body: z.enum(["low", "medium", "high"]).optional(),
      businessName: z.enum(["low", "medium", "high"]).optional(),
      phone: z.enum(["low", "medium", "high"]).optional(),
    })
    .optional(),
  backdropTone: z.enum(["default", "darker", "lighter"]).optional(),
  density: z.enum(["default", "minimal"]).optional(),
});

export type RenderRevision = z.infer<typeof RenderRevisionSchema>;

export const RenderRequestSchema = z.object({
  jobId: NonBlankString.max(200),
  correlationId: NonBlankString.max(200).optional(),
  templateId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  templateVersion: z.number().int().positive(),
  format: FormatSchema,
  scale: z.union([z.literal(1), z.literal(2)]),
  content: FlyerContentSchema,
  assets: z.object({
    logoUrl: z.string().min(1).optional(),
    productImageUrls: z.array(z.string().min(1)).max(8),
    renderedImageUrl: z.string().min(1).optional(),
  }),
  themeId: NonBlankString.max(120),
  brandColors: z.object({
    primary: z.string().regex(/^#[0-9a-fA-F]{3,8}$/, "Use a valid hexadecimal color.").optional(),
    secondary: z.string().regex(/^#[0-9a-fA-F]{3,8}$/, "Use a valid hexadecimal color.").optional(),
  }).optional(),
  revisionPrompt: z.string().trim().max(300).optional(),
  revision: RenderRevisionSchema.optional(),
  purpose: z.enum(["preview", "export"]),
  fileType: z.enum(["png", "jpg"]).default("png").optional(),
});

export const RenderIssueSchema = z.object({
  code: NonBlankString,
  message: NonBlankString,
  field: NonBlankString.optional(),
  severity: z.enum(["warning", "error"]).optional(),
});

export const RenderMetricsSchema = z.object({
  durationMs: z.number().nonnegative(),
  minFontSizeUsed: z.number().nonnegative(),
});

export const RenderWorkerResponseSchema = z.object({
  ok: z.boolean(),
  jobId: NonBlankString.optional(),
  outputBase64: z.string().min(1).optional(),
  warnings: z.array(RenderIssueSchema),
  errors: z.array(RenderIssueSchema),
  metrics: RenderMetricsSchema,
});

export type RenderRequestInput = z.infer<typeof RenderRequestSchema>;
