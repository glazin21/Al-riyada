import { useI18n } from "@/lib/i18n/context";

/** School crest placeholder: a flat navy shield with a gold book. Replaced by the uploaded logo when set. */
export function Crest({ className = "h-11 w-11" }: { className?: string }) {
  const { site, t } = useI18n();
  const rawLogo = site?.general?.logo_url;
  const logo =
    rawLogo &&
    rawLogo !== "/favicon.svg" &&
    rawLogo !== "/og-image.svg" &&
    !rawLogo.includes("placeholder")
      ? rawLogo
      : "/images/logo.jpg";
  return (
    <img
      src={logo}
      alt={t("nav.crestAlt")}
      className={`${className} object-contain rounded-full shadow-xs`}
    />
  );
}
