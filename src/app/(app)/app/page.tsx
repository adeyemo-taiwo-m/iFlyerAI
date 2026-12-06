import { ReturningUserHome } from "@/components/sharpflyer/returning-home";
import { listUserFlyers } from "@/server/flyers";
import { listTemplates } from "@/server/templates";

export default async function AppHomePage() {
  const [flyersRes, templatesRes] = await Promise.all([
    listUserFlyers(),
    listTemplates(),
  ]);

  const flyers = flyersRes.ok ? flyersRes.value : [];
  const templates = templatesRes.ok ? templatesRes.value : [];

  return <ReturningUserHome flyers={flyers} templates={templates} isAuthenticated />;
}
