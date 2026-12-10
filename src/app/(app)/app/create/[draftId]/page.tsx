import { notFound } from "next/navigation";

import { FlyerResultPage } from "@/components/sharpflyer/flyer-result-page";
import { getAccountData } from "@/server/account";
import { getFlyerDraft } from "@/server/flyers";
import { createSupabaseSignedDownloadUrl } from "@/server/storage/supabase";

export default async function FlyerEditorPage({
  params,
}: {
  params: Promise<{ draftId: string }>;
}) {
  const { draftId } = await params;
  const [draftRes, accountRes] = await Promise.all([
    getFlyerDraft(draftId),
    getAccountData(),
  ]);
  if (!draftRes.ok) notFound();

  const { flyer, template, previewUrl, previewAssetId, versions } = draftRes.value;
  const brand = accountRes.ok ? accountRes.value.brand : null;
  const userId = flyer.user_id;

  let brandLogoUrl: string | null = null;
  if (brand?.logo_asset_id) {
    const signedLogo = await createSupabaseSignedDownloadUrl(userId, brand.logo_asset_id);
    if (signedLogo.ok) brandLogoUrl = signedLogo.value.url;
  }

  const initialProductPhotos: Array<{ assetId: string; url: string }> = [];
  for (const assetId of flyer.content.productImageAssetIds) {
    const signed = await createSupabaseSignedDownloadUrl(userId, assetId);
    if (signed.ok) {
      initialProductPhotos.push({ assetId, url: signed.value.url });
    }
  }

  return (
    <FlyerResultPage
      flyer={flyer}
      template={template}
      initialPreviewUrl={previewUrl}
      initialPreviewAssetId={previewAssetId}
      initialVersions={versions}
      brand={brand}
      brandLogoUrl={brandLogoUrl}
      initialProductPhotos={initialProductPhotos}
    />
  );
}
