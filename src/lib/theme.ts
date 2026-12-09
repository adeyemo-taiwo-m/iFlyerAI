export type ThemeChoice = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "sharpflyer-theme";

export function isThemeChoice(value: string | null): value is ThemeChoice {
  return value === "light" || value === "dark" || value === "system";
}

export function resolveTheme(choice: ThemeChoice): "light" | "dark" {
  if (choice !== "system") return choice;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyThemeChoice(choice: ThemeChoice, persist = true): void {
  const resolved = resolveTheme(choice);
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.dataset.theme = choice;
  if (persist) window.localStorage.setItem(THEME_STORAGE_KEY, choice);
}
