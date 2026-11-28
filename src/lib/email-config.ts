import { getSiteUrl } from "./site-url";

/**
 * Single centralized configuration for school outgoing email branding.
 * Change senderName or defaultSenderEmail here (or via env vars) in one place.
 * Never place SMTP passwords or API secrets in this file — use Cloudflare/Supabase secrets only.
 */

export const EMAIL_BRANDING = {
  /** Display name shown in recipients' inboxes — change in this one place if desired */
  senderName: "Al-Riyada Education",
  /** Recommended sender address on the school's own domain (configured in Supabase Custom SMTP) */
  defaultSenderEmail: "no-reply@alriyada.edu.iq",
  /** Production Cloudflare Workers site URL (resolved from env when set) */
  get siteUrl(): string {
    return getSiteUrl();
  },
  /** Absolute HTTPS URL of the official school logo */
  get logoUrl(): string {
    return `${getSiteUrl()}/images/logo.jpg`;
  },
  /** School palette (Navy, Gold, White only) */
  colors: {
    navy: "#0F2544",
    gold: "#D4AF37",
    white: "#FFFFFF",
    paper: "#F7F8FA",
    ink: "#1E293B",
    muted: "#64748B",
  },
} as const;

export function formatEmailFrom(envSenderEmail?: string, envSenderName?: string): string {
  const name = (envSenderName || EMAIL_BRANDING.senderName).trim();
  const email = (envSenderEmail || EMAIL_BRANDING.defaultSenderEmail).trim();
  return `${name} <${email}>`;
}
