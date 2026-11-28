import { createContext, useContext, useMemo, type ReactNode } from "react";
import { dict } from "./dict";
import { extra } from "./extra";
import type { Lang } from "./lang";
import { formatDate, formatHijri, formatTime, localizeDigits } from "../format";
import {
  DEFAULT_GENERAL,
  type GeneralSettings,
  type NavItem,
  type SocialSettings,
  type TextOverrides,
} from "../site";

export type TKey = keyof (typeof dict)["ar"] | keyof (typeof extra)["ar"];

export interface SiteData {
  general: GeneralSettings;
  social: SocialSettings;
  nav: NavItem[];
  texts: TextOverrides;
  themeCss: string;
  grades: {
    id: string;
    slug: string;
    name_ar: string;
    name_en: string;
    stage: string;
    icon: string;
  }[];
  elementEdits?: Record<string, any>;
}

const Ctx = createContext<{ lang: Lang; site: SiteData } | null>(null);

export function I18nProvider({
  lang,
  site,
  children,
}: {
  lang: Lang;
  site: SiteData;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ lang, site }), [lang, site]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const EMPTY_SITE: SiteData = {
  general: DEFAULT_GENERAL,
  social: {},
  nav: [],
  texts: {},
  themeCss: "",
  grades: [],
};

function lookup(lang: Lang, key: string): string | undefined {
  const d = dict[lang] as Record<string, string>;
  const e = extra[lang] as Record<string, string>;
  return d[key] ?? e[key];
}

export function useI18n() {
  const ctx = useContext(Ctx);
  const lang: Lang = ctx?.lang ?? "ar";
  const site = ctx?.site ?? EMPTY_SITE;
  const other: Lang = lang === "ar" ? "en" : "ar";
  const digits = site.general.digits ?? "western";

  return useMemo(() => {
    const t = (key: TKey): string =>
      site.texts[key]?.[lang] ||
      lookup(lang, key) ||
      site.texts[key]?.[other] ||
      lookup(other, key) ||
      key;
    /** Bilingual field: row.title_ar / row.title_en, falling back to the other language. */
    const tr = (row: object | null | undefined, field: string): string => {
      if (!row) return "";
      const r = row as Record<string, unknown>;
      const v = r[`${field}_${lang}`];
      const f = r[`${field}_${other}`];
      return typeof v === "string" && v.trim() ? v : typeof f === "string" ? f : "";
    };
    return {
      lang,
      other,
      dir: lang === "ar" ? ("rtl" as const) : ("ltr" as const),
      site,
      t,
      tr,
      n: (v: string | number) => localizeDigits(v, lang, digits),
      date: (v: string | Date | null | undefined, opts?: Intl.DateTimeFormatOptions) =>
        formatDate(v, lang, digits, opts),
      hijri: (v: string | Date | null | undefined) =>
        site.general.show_hijri ? formatHijri(v, lang, digits) : "",
      time: (v: string | null | undefined) => formatTime(v, lang, digits),
      schoolName:
        lang === "ar" ? site.general.name_ar : site.general.name_en || site.general.name_ar,
      shortName:
        lang === "ar" ? site.general.short_ar : site.general.short_en || site.general.short_ar,
    };
  }, [lang, other, site, digits]);
}
