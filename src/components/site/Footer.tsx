import { Link } from "@tanstack/react-router";
import { Clock, Mail, MapPin } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { Crest } from "./Crest";
import { SiteLink } from "./SiteLink";
import { MORE_LINKS } from "./Header";

const SOCIAL_LABELS = {
  telegram: "Telegram",
  instagram: "Instagram",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  youtube: "YouTube",
} as const;

export function Footer() {
  const { lang, t, tr, site, schoolName, n } = useI18n();
  const g = site.general;
  const socials = (Object.keys(SOCIAL_LABELS) as (keyof typeof SOCIAL_LABELS)[]).filter((k) => {
    const v = site.social[k];
    return typeof v === "string" && /^https:\/\//.test(v);
  });

  return (
    <footer className="border-t-2 border-t-gold bg-navy text-primary-foreground">
      <div className="container-page grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <Link to="/$lang" params={{ lang }} className="flex items-center gap-3">
            <span className="rounded-xl bg-background p-1.5">
              <Crest className="h-10 w-10" />
            </span>
            <span className="font-serif text-lg font-bold">{schoolName}</span>
          </Link>
          <p className="mt-4 text-sm text-primary-foreground/80">{t("footer.ministry")}</p>
        </div>

        <div>
          <h2 className="mb-4 font-serif text-base text-primary-foreground">{t("footer.quick")}</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm lg:grid-cols-1">
            {site.nav.slice(0, 6).map((item) => (
              <li key={item.to}>
                <SiteLink to={item.to} className="text-primary-foreground/80 hover:text-light-gold">
                  {tr(item, "label")}
                </SiteLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="mb-4 font-serif text-base text-primary-foreground">{t("nav.more")}</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm lg:grid-cols-1">
            {MORE_LINKS.map((l) => (
              <li key={l.to}>
                <SiteLink to={l.to} className="text-primary-foreground/80 hover:text-light-gold">
                  {t(l.key)}
                </SiteLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="mb-4 font-serif text-base text-primary-foreground">
            {t("footer.contact")}
          </h2>
          <ul className="space-y-3 text-sm text-primary-foreground/80">
            {g.email && (
              <li className="flex items-start gap-2">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden />
                <a href={`mailto:${g.email}`} className="hover:text-light-gold" dir="ltr">
                  {g.email}
                </a>
              </li>
            )}
            {tr(g, "hours") && (
              <li className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden />
                {n(tr(g, "hours"))}
              </li>
            )}
            {tr(g, "address") && (
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden />
                {tr(g, "address")}
              </li>
            )}
          </ul>
          {socials.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-2 text-sm font-semibold text-primary-foreground">
                {t("footer.follow")}
              </h3>
              <ul className="flex flex-wrap gap-2">
                {socials.map((k) => (
                  <li key={k}>
                    <a
                      href={site.social[k]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block rounded-full border border-primary-foreground/25 px-3 py-1 text-xs hover:border-gold hover:bg-gold hover:text-gold-foreground"
                    >
                      {SOCIAL_LABELS[k]}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-primary-foreground/15">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-primary-foreground/70 sm:flex-row sm:justify-between">
          <span>
            © {n(new Date().getFullYear())} {schoolName}. {t("footer.rights")}.
          </span>
          <SiteLink to="/privacy" className="hover:text-light-gold">
            {t("nav.privacy")}
          </SiteLink>
        </div>
      </div>
    </footer>
  );
}
