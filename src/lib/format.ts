import type { Lang } from "./i18n/lang";

export type DigitStyle = "western" | "arabic";

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function localizeDigits(input: string | number, lang: Lang, digits: DigitStyle): string {
  const s = String(input);
  if (lang !== "ar" || digits !== "arabic") return s;
  return s.replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)] ?? d);
}

function locale(lang: Lang, digits: DigitStyle, calendar?: string) {
  const nu = lang === "ar" && digits === "arabic" ? "arab" : "latn";
  const base = lang === "ar" ? "ar-IQ" : "en-GB";
  return `${base}-u-nu-${nu}${calendar ? `-ca-${calendar}` : ""}`;
}

export function formatDate(
  value: string | Date | null | undefined,
  lang: Lang,
  digits: DigitStyle,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" },
): string {
  if (!value) return "";
  const d =
    typeof value === "string" ? new Date(value.length === 10 ? `${value}T12:00:00` : value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale(lang, digits), {
    timeZone: "Asia/Baghdad",
    ...opts,
  }).format(d);
}

export function formatHijri(
  value: string | Date | null | undefined,
  lang: Lang,
  digits: DigitStyle,
): string {
  if (!value) return "";
  const d =
    typeof value === "string" ? new Date(value.length === 10 ? `${value}T12:00:00` : value) : value;
  if (Number.isNaN(d.getTime())) return "";
  const base = lang === "ar" ? "ar-SA" : "en-US";
  const nu = lang === "ar" && digits === "arabic" ? "arab" : "latn";
  return new Intl.DateTimeFormat(`${base}-u-ca-islamic-umalqura-nu-${nu}`, {
    timeZone: "Asia/Baghdad",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** "08:45:00" -> "8:45" with localized digits. */
export function formatTime(t: string | null | undefined, lang: Lang, digits: DigitStyle): string {
  if (!t) return "";
  const [h, m] = t.split(":");
  return localizeDigits(`${Number(h)}:${m}`, lang, digits);
}
