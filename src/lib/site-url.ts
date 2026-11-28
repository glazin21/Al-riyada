/**
 * Centralized public site URL resolver.
 * Reads from environment variables (VITE_SITE_URL / SITE_URL) so the production
 * Cloudflare URL is never hardcoded across auth redirects, metadata, or emails.
 */

const DEFAULT_PRODUCTION_URL = "https://alriyadahigh.alriyadahigh.workers.dev";

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function getSiteUrl(options?: { allowLocalOrigin?: boolean }): string {
  const viteUrl =
    typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_SITE_URL
      ? String((import.meta as any).env.VITE_SITE_URL).trim()
      : "";
  if (viteUrl) return stripTrailingSlash(viteUrl);

  const cfEnv = (globalThis as any).__CF_ENV__ as Record<string, string | undefined> | undefined;
  const cfUrl = (cfEnv?.SITE_URL || cfEnv?.VITE_SITE_URL || "").trim();
  if (cfUrl) return stripTrailingSlash(cfUrl);

  const procEnv =
    typeof process !== "undefined" && process.env
      ? (process.env.SITE_URL || process.env.VITE_SITE_URL || "").trim()
      : "";
  if (procEnv) return stripTrailingSlash(procEnv);

  if (typeof window !== "undefined" && window.location?.origin) {
    const origin = stripTrailingSlash(window.location.origin);
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
    if (!isLocal || options?.allowLocalOrigin) {
      return origin;
    }
  }

  return DEFAULT_PRODUCTION_URL;
}
