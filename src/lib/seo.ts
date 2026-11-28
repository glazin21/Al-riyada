import { normalizeLang, type Lang } from "./i18n/lang";
import { dict } from "./i18n/dict";
import { extra } from "./i18n/extra";
import { getSiteUrl } from "./site-url";

type Bi = { ar: string; en: string };

const SCHOOL: Bi = {
  ar: "ثانوية الريادة للمتفوقين",
  en: "Al-Riyada Secondary School for the Gifted",
};

/** Shared metadata for public routes, including routes without published content. */
export function pageSeo(ctx: { params: { lang?: string } }, page: string) {
  const lang = langOf(ctx.params.lang);
  const labels: Record<string, string> = { ...dict[lang], ...extra[lang] };
  const title =
    labels[`nav.${page}`] ??
    labels[`${page}.title`] ??
    (page === "auth" ? labels["nav.signin"] : undefined) ??
    SCHOOL[lang];
  return seo(lang, title, `${title} | ${SCHOOL[lang]}`);
}

export function langOf(param: string | undefined): Lang {
  return normalizeLang(param) ?? "ar";
}

/** Per-page head metadata in the page's language. */
export function seo(langParam: string | undefined, title: Bi | string, description: Bi | string) {
  const lang = langOf(langParam);
  const tt = typeof title === "string" ? title : title[lang];
  const d = typeof description === "string" ? description : description[lang];
  const full = `${tt} | ${SCHOOL[lang]}`;
  const siteUrl = getSiteUrl();
  return {
    meta: [
      { title: full },
      { name: "description", content: d },
      { property: "og:title", content: full },
      { property: "og:description", content: d },
      { property: "og:type", content: "website" },
      { property: "og:url", content: siteUrl },
      { property: "og:image", content: `${siteUrl}/og-image.png` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:locale", content: lang === "ar" ? "ar_IQ" : "en_GB" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: full },
      { name: "twitter:description", content: d },
      { name: "twitter:image", content: `${siteUrl}/og-image.png` },
    ],
    links: [
      { rel: "icon", href: `${siteUrl}/favicon.png`, type: "image/png" },
      { rel: "icon", href: `${siteUrl}/favicon.ico`, sizes: "any" },
      { rel: "apple-touch-icon", href: `${siteUrl}/apple-touch-icon.png` },
    ],
  };
}
