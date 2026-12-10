import type { ThemeTokens } from "@/lib/types";

/** Fill missing token fields so older Mongo themes still render. */
export function normalizeTokens(
  tokens: Partial<ThemeTokens> & Pick<ThemeTokens, "primary" | "accent" | "background" | "text" | "onPrimary" | "onAccent" | "radius" | "font">,
): ThemeTokens {
  const font = (["sans", "serif", "display", "rounded", "mono"] as const).includes(tokens.font as ThemeTokens["font"])
    ? (tokens.font as ThemeTokens["font"]) : "sans";
  const cardStyle = (["flat", "bordered", "elevated"] as const).includes(tokens.cardStyle as ThemeTokens["cardStyle"])
    ? (tokens.cardStyle as ThemeTokens["cardStyle"]) : "flat";
  return {
    primary: tokens.primary, accent: tokens.accent, background: tokens.background, text: tokens.text,
    onPrimary: tokens.onPrimary, onAccent: tokens.onAccent,
    surface: tokens.surface || tokens.background || "#FFFFFF",
    muted: tokens.muted || "#6B7280",
    border: tokens.border || "#E5E7EB",
    radius: Math.max(0, Math.min(24, Math.round(Number(tokens.radius) || 0))),
    font, cardStyle,
  };
}
