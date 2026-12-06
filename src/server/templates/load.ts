import { createAppError, type AppError } from "@/lib/errors";
import {
  createUploadedFlyerTemplate,
  getUploadedFlyerTemplate,
  getUploadedFlyerTemplateEntry,
} from "@/lib/uploaded-flyer-catalog";
import { err, ok, type Result } from "@/types/result";
import type { Template } from "@/schemas/template";

export type LoadedTemplate = {
  template: Template;
};

export async function loadTemplate(
  templateId: string,
  requestedVersion?: number,
): Promise<Result<LoadedTemplate, AppError>> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(templateId)) {
    return err(createAppError("VALIDATION_FAILED", `Template id ${templateId} is invalid.`));
  }

  const uploadedEntry = getUploadedFlyerTemplateEntry(templateId);
  if (!uploadedEntry) {
    return err(createAppError("NOT_FOUND", `Template ${templateId} was not found in the uploaded flyer catalog.`));
  }

  const uploadedTemplate = getUploadedFlyerTemplate(templateId) ?? createUploadedFlyerTemplate(uploadedEntry);
  if (requestedVersion !== undefined && requestedVersion !== uploadedTemplate.meta.version) {
    return err(
      createAppError(
        "NOT_FOUND",
        `Template ${templateId} version ${requestedVersion} was not found.`,
      ),
    );
  }

  return ok({ template: uploadedTemplate });
}
