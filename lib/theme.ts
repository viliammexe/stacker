export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = "THEME";
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const DEFAULT_THEME: Theme = "system";

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/**
 * Class for `<html>`. "system" resolves to no class, letting the
 * `prefers-color-scheme` block in globals.css decide.
 *
 * Rendering this server-side is the point: a client-side theme script has to
 * run after paint, which is what causes the white flash on a dark-themed app.
 */
export function themeClass(theme: Theme): string {
  return theme === "system" ? "" : theme;
}
