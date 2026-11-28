import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

export type Lang = "ar" | "en";
export const LANG_COOKIE = "lang";

export function normalizeLang(v: unknown): Lang | undefined {
  return v === "ar" || v === "en" ? v : undefined;
}

/** Reads the remembered language: cookie on the server, document.cookie in the browser. */
export const readLangCookie = createIsomorphicFn()
  .server(() => normalizeLang(getCookie(LANG_COOKIE)))
  .client(() => normalizeLang(document.cookie.match(/(?:^|;\s*)lang=(ar|en)/)?.[1]));

export function writeLangCookie(lang: Lang) {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
}
