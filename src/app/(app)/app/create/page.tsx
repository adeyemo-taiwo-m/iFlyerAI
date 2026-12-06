import { CreateFlyerPage } from "@/components/sharpflyer/create-flyer-page";
import { listTemplates } from "@/server/templates";

export default async function CreateIndexPage() {
  const templatesRes = await listTemplates();

  return (
    <CreateFlyerPage
      templates={templatesRes.ok ? templatesRes.value : []}
      templatesError={templatesRes.ok ? null : templatesRes.error.message}
    />
  );
}
