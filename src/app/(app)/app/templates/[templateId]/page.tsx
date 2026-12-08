import { notFound } from "next/navigation";

import { TemplateDetail, type TemplateDetailBrandSummary } from "@/components/sharpflyer/template-detail";
import { getAccountData } from "@/server/account";
import { getTemplate, listTemplates, type TemplateSummary } from "@/server/templates";

const RELATED_LIMIT = 4;

function pickRelatedTemplates(
  allTemplates: TemplateSummary[],
  currentId: string,
  currentCategory: string,
): TemplateSummary[] {
  const normalizedCategory = currentCategory.trim().toLowerCase();
  const candidates = allTemplates.filter((item) => item.id !== currentId);
  const sameCategory = candidates.filter(
    (item) => item.category.trim().toLowerCase() === normalizedCategory,
  );
  const others = candidates.filter(
    (item) => item.category.trim().toLowerCase() !== normalizedCategory,
  );

  return [...sameCategory, ...others].slice(0, RELATED_LIMIT);
}

export default async function TemplateDetailPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const { templateId } = await params;

  const [templateRes, catalogRes, accountRes] = await Promise.all([
    getTemplate(templateId),
    listTemplates(),
    getAccountData().catch(() => null),
  ]);

  if (!templateRes.ok) notFound();

  const template = templateRes.value.template;
  const relatedTemplates = catalogRes.ok
    ? pickRelatedTemplates(catalogRes.value, template.meta.id, template.meta.category)
    : [];

  const brand = accountRes?.ok ? accountRes.value.brand : null;
  const brandSummary: TemplateDetailBrandSummary | null = brand
    ? {
        businessName: brand.business_name,
        primaryColor: brand.primary_color,
        secondaryColor: brand.secondary_color,
        hasLogo: Boolean(brand.logo_asset_id),
      }
    : null;

  return (
    <TemplateDetail
      template={template}
      relatedTemplates={relatedTemplates}
      brandSummary={brandSummary}
    />
  );
}
