import {
  BadgePercent,
  BriefcaseBusiness,
  CalendarDays,
  LayoutTemplate,
  Sparkles,
  Tag,
  Utensils,
  type LucideIcon,
} from "lucide-react";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  sales: BadgePercent,
  events: CalendarDays,
  food: Utensils,
  beauty: Sparkles,
  business: BriefcaseBusiness,
};

export function getTemplateCategoryIcon(category: string): LucideIcon {
  const normalized = category.trim().toLowerCase();
  if (normalized === "all") return LayoutTemplate;
  return CATEGORY_ICONS[normalized] ?? Tag;
}
