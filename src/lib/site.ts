import type { Lang } from "./i18n/lang";
import type { DigitStyle } from "./format";

export interface GeneralSettings {
  name_ar: string;
  name_en: string;
  short_ar: string;
  short_en: string;
  email: string;
  phone: string;
  hours_ar: string;
  hours_en: string;
  address_ar: string;
  address_en: string;
  logo_url: string;
  digits: DigitStyle;
  show_hijri: boolean;
  results_enabled: boolean;
}

export interface NavItem {
  to: string;
  label_ar: string;
  label_en: string;
}

export type SocialSettings = Partial<
  Record<"telegram" | "instagram" | "facebook" | "whatsapp" | "youtube", string>
>;
export type ThemeSettings = Partial<
  Record<"navy" | "deep" | "gold" | "light_gold" | "white" | "off_white" | "gray", string>
>;
export type TextOverrides = Record<string, Partial<Record<Lang, string>>>;

export interface HomeSection {
  id: "hero" | "grades" | "principal" | "resources" | "honor" | "news" | "signup";
  visible: boolean;
  title_ar: string;
  title_en: string;
}

export interface HomeSettings {
  hero: Record<string, string>;
  stats: { value: string; label_ar: string; label_en: string }[];
  principal: Record<string, string>;
  sections: HomeSection[];
}

export const DEFAULT_GENERAL: GeneralSettings = {
  name_ar: "ثانوية الريادة للمتفوقين",
  name_en: "Al-Riyada Secondary School for the Gifted",
  short_ar: "الريادة",
  short_en: "Al-Riyada",
  email: "",
  phone: "",
  hours_ar: "",
  hours_en: "",
  address_ar: "",
  address_en: "",
  logo_url: "/images/logo.jpg",
  digits: "western",
  show_hijri: true,
  results_enabled: false,
};

/** Only plain hex colors may reach the inline theme style. */
export function themeCss(theme: ThemeSettings): string {
  const map: Record<string, string> = {
    navy: "--navy",
    deep: "--deep",
    gold: "--gold",
    light_gold: "--light-gold",
    white: "--white",
    off_white: "--off-white",
    gray: "--gray",
  };
  const rules = Object.entries(theme)
    .filter(([k, v]) => map[k] && typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v))
    .map(([k, v]) => `${map[k]}:${v}`);
  return rules.length ? `:root{${rules.join(";")}}` : "";
}

/** Paths inside the site start with "/"; anything else is treated as external. */
export function isInternalPath(to: string): boolean {
  return to.startsWith("/") && !to.startsWith("//");
}

/** True only for real uploaded/school pictures — filters out SVG avatar/photo placeholders. */
export function isRealImage(url: string | undefined | null): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.includes("/images/placeholders/")) return false;
  if (trimmed === "/favicon.svg" || trimmed === "/og-image.svg") return false;
  return true;
}
