import { CreateFlyerPage } from "@/components/sharpflyer/create-flyer-page";
import { listTemplates } from "@/server/templates";

export default async function CreateIndexPage() {
  const templatesRes = await listTemplates();
  const templates = templatesRes.ok ? templatesRes.value : [];

  return <CreateFlyerPage templates={templates} />;
}
