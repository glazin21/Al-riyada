import { Link, useLocation } from "@tanstack/react-router";
import { ChevronDown, Menu, UserRound } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useI18n, type TKey } from "@/lib/i18n/context";
import { writeLangCookie } from "@/lib/i18n/lang";
import { useSession, useMe } from "@/lib/auth";
import { hasPermission, hasSupervisionAddon, isAdminOrAbove } from "@/lib/permissions";
import { Crest } from "./Crest";
import { SiteLink } from "./SiteLink";

export const MORE_LINKS: { to: string; key: TKey }[] = [
  { to: "/forum", key: "nav.forums" },
  { to: "/rules", key: "nav.rules" },
  { to: "/safety", key: "nav.safety" },
  { to: "/exams", key: "nav.exams" },
  { to: "/gallery", key: "nav.gallery" },
  { to: "/staff", key: "nav.staff" },
  { to: "/concern", key: "nav.concern" },
  { to: "/privacy", key: "nav.privacy" },
];

function useOtherLangHref() {
  const { lang, other } = useI18n();
  const loc = useLocation();
  const rest = loc.pathname.replace(new RegExp(`^/${lang}(?=/|$)`), "");
  return `/${other}${rest}${loc.searchStr ?? ""}`;
}

function isActive(pathname: string, lang: string, to: string) {
  if (to === "/") {
    return pathname === `/${lang}` || pathname === `/${lang}/`;
  }
  const full = `/${lang}${to}`;
  if (to === "/grades") {
    return (
      pathname === full ||
      pathname.startsWith(`${full}/`) ||
      pathname.startsWith(`/${lang}/classes`) ||
      pathname.startsWith(`/${lang}/subjects`)
    );
  }
  return pathname === full || pathname.startsWith(`${full}/`);
}

const DEFAULT_HEADER_NAV = [
  { to: "/", label_ar: "الرئيسية", label_en: "Home" },
  { to: "/about", label_ar: "عن المدرسة", label_en: "About" },
  { to: "/grades", label_ar: "الصفوف", label_en: "Grades" },
  { to: "/news", label_ar: "الأخبار", label_en: "News" },
  { to: "/events", label_ar: "الفعاليات", label_en: "Events" },
  { to: "/honor", label_ar: "لوحة الشرف", label_en: "Honor Board" },
  { to: "/forum", label_ar: "المنتدى", label_en: "Forum" },
  { to: "/contact", label_ar: "تواصل معنا", label_en: "Contact" },
];

export function Header() {
  const { lang, other, t, tr, site, shortName, schoolName } = useI18n();
  const navItems = site.nav?.length ? site.nav : DEFAULT_HEADER_NAV;
  const { session } = useSession();
  const { data: me } = useMe();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const otherHref = useOtherLangHref();

  const isDeveloperOnly = Boolean(
    session &&
    (me?.role === "developer" || me?.roles?.includes("developer" as any) || me?.fullTier === 5),
  );
  const isAdminOnly = Boolean(
    session && (isDeveloperOnly || isAdminOrAbove(me?.role) || (me?.tier ?? 0) >= 4),
  );
  const isStudentRecordsAllowed = Boolean(
    session &&
    (isAdminOnly ||
      hasPermission(me, "students.view") ||
      hasSupervisionAddon(me) ||
      (me?.tier ?? 0) >= 2),
  );

  const navRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });

  const isMoreActive =
    MORE_LINKS.some((l) => isActive(loc.pathname, lang, l.to)) ||
    isActive(loc.pathname, lang, "/students");

  const measureIndicator = () => {
    const nav = navRef.current;
    if (!nav) return;
    const activeEl = nav.querySelector<HTMLElement>('[data-nav-active="true"]');
    if (!activeEl) {
      setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    const inset = 12;
    setIndicator({
      left: elRect.left - navRect.left + inset,
      width: Math.max(16, elRect.width - inset * 2),
      visible: true,
    });
  };

  useLayoutEffect(() => {
    measureIndicator();
  }, [loc.pathname, lang, navItems.length]);

  useEffect(() => {
    const onResize = () => measureIndicator();
    window.addEventListener("resize", onResize);
    if (document.fonts?.ready) {
      void document.fonts.ready.then(measureIndicator);
    }
    return () => window.removeEventListener("resize", onResize);
  }, [loc.pathname, lang]);

  const navCls = (to: string) =>
    `relative rounded-full px-3 py-2 text-sm font-semibold transition-colors hover:bg-off-white ${
      isActive(loc.pathname, lang, to) ? "text-navy" : "text-navy/80"
    }`;

  return (
    <header className="frosted-header site-header-vt sticky top-0 z-40 border-b border-b-gold/70 shadow-soft">
      <div className="container-page flex h-16 items-center gap-3 md:h-20">
        <Link
          to="/$lang"
          params={{ lang }}
          className="flex min-w-0 items-center gap-3"
          aria-label={schoolName}
        >
          <Crest />
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-serif text-lg font-bold text-navy md:text-xl">
              {shortName}
            </span>
            <span className="hidden truncate text-xs text-gray-text sm:block">{schoolName}</span>
          </span>
        </Link>

        <nav
          ref={navRef}
          className="relative ms-auto hidden items-center gap-0.5 lg:flex"
          aria-label={t("nav.menu")}
        >
          <span
            aria-hidden="true"
            className="nav-tab-indicator pointer-events-none absolute -bottom-0.5 left-0 h-0.5 rounded-full bg-gold"
            style={{
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, 0, 0)`,
              opacity: indicator.visible ? 1 : 0,
            }}
          />
          {navItems.map((item) => (
            <SiteLink
              key={item.to}
              to={item.to}
              data-nav-active={isActive(loc.pathname, lang, item.to) ? "true" : undefined}
              className={navCls(item.to)}
            >
              {tr(item, "label")}
            </SiteLink>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger
              data-nav-active={
                isMoreActive && !navItems.some((item) => isActive(loc.pathname, lang, item.to))
                  ? "true"
                  : undefined
              }
              className={`inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold hover:bg-off-white ${
                isMoreActive ? "text-navy" : "text-navy/80"
              }`}
            >
              {t("nav.more")} <ChevronDown className="h-4 w-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {MORE_LINKS.map((l) => (
                <DropdownMenuItem key={l.to} asChild>
                  <SiteLink to={l.to} className="cursor-pointer">
                    {t(l.key)}
                  </SiteLink>
                </DropdownMenuItem>
              ))}
              {isStudentRecordsAllowed && (
                <>
                  <div className="my-1 border-t" />
                  <DropdownMenuItem asChild>
                    <SiteLink to="/students" className="cursor-pointer font-bold text-navy">
                      {t("nav.students")}
                    </SiteLink>
                  </DropdownMenuItem>
                </>
              )}
              {isDeveloperOnly && (
                <DropdownMenuItem asChild>
                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent("toggle-website-editor"));
                    }}
                    className="w-full text-start px-2 py-1.5 text-sm font-bold text-destructive hover:bg-destructive/10 rounded-md cursor-pointer flex items-center justify-between"
                  >
                    {lang === "ar" ? "تعديل الموقع" : "Edit Website"}
                    <span className="h-2 w-2 rounded-full bg-destructive" />
                  </button>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        <div className="ms-auto flex items-center gap-2 lg:ms-2">
          <a
            href={otherHref}
            onClick={() => writeLangCookie(other)}
            hrefLang={other}
            lang={other}
            aria-label={t("lang.label")}
            className="rounded-full border px-3 py-1.5 text-sm font-semibold text-navy hover:border-navy"
          >
            {t("lang.switch")}
          </a>
          {isDeveloperOnly && (
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent("toggle-website-editor"));
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive hover:bg-destructive hover:text-white transition-colors border border-destructive/30"
            >
              <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
              {lang === "ar" ? "تعديل الموقع" : "Edit Website"}
            </button>
          )}
          {session ? (
            <Link
              to="/$lang/account"
              params={{ lang }}
              className="hidden items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground sm:inline-flex"
            >
              <UserRound className="h-4 w-4" aria-hidden /> {t("nav.dashboard")}
            </Link>
          ) : (
            <Link
              to="/$lang/auth"
              params={{ lang }}
              search={{ mode: "signin" }}
              className="hidden rounded-full bg-navy px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground sm:inline-flex"
            >
              {t("nav.signin")}
            </Link>
          )}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border text-navy lg:hidden"
              aria-label={t("nav.menu")}
            >
              <Menu className="h-5 w-5" aria-hidden />
            </SheetTrigger>
            <SheetContent
              side={lang === "ar" ? "right" : "left"}
              className="w-[85vw] max-w-sm overflow-y-auto"
              dir={lang === "ar" ? "rtl" : "ltr"}
            >
              <SheetHeader>
                <SheetTitle className="flex items-center gap-3 text-start">
                  <Crest className="h-9 w-9" /> {shortName}
                </SheetTitle>
              </SheetHeader>
              <nav className="mt-4 flex flex-col gap-1 px-4 pb-6" aria-label={t("nav.menu")}>
                <SiteLink
                  to="/"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2.5 font-semibold text-navy hover:bg-off-white"
                >
                  {t("nav.home")}
                </SiteLink>
                {site.nav.map((item) => (
                  <SiteLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className="rounded-xl px-3 py-2.5 font-semibold text-navy hover:bg-off-white"
                  >
                    {tr(item, "label")}
                  </SiteLink>
                ))}
                <div className="my-2 border-t" />
                {MORE_LINKS.map((l) => (
                  <SiteLink
                    key={l.to}
                    to={l.to}
                    onClick={() => setOpen(false)}
                    className="rounded-xl px-3 py-2 text-sm text-gray-text hover:bg-off-white"
                  >
                    {t(l.key)}
                  </SiteLink>
                ))}
                {isStudentRecordsAllowed && (
                  <SiteLink
                    to="/students"
                    onClick={() => setOpen(false)}
                    className="rounded-xl px-3 py-2 text-sm font-bold text-navy hover:bg-off-white"
                  >
                    {t("nav.students")}
                  </SiteLink>
                )}
                {isDeveloperOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      window.dispatchEvent(new CustomEvent("toggle-website-editor"));
                    }}
                    className="rounded-xl px-3 py-2 text-sm font-bold text-destructive hover:bg-destructive/10 text-start"
                  >
                    {lang === "ar" ? "تعديل الموقع" : "Edit Website"}
                  </button>
                )}
                <div className="my-2 border-t" />
                <SiteLink
                  to={session ? "/account" : "/auth"}
                  onClick={() => setOpen(false)}
                  className="rounded-full bg-navy px-4 py-3 text-center font-semibold text-primary-foreground"
                >
                  {session ? t("nav.dashboard") : t("nav.signin")}
                </SiteLink>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      {isStudentRecordsAllowed && (
        <div className="border-t border-gold/30 bg-navy text-primary-foreground">
          <div className="container-page flex flex-wrap items-center gap-2 py-1.5 text-xs">
            <span className="font-bold text-gold me-1">
              {isDeveloperOnly
                ? lang === "ar"
                  ? "وصول المطور:"
                  : "Developer:"
                : isAdminOnly
                  ? lang === "ar"
                    ? "إدارة سريعة:"
                    : "Admin:"
                  : lang === "ar"
                    ? "وصول المعلم:"
                    : "Teacher:"}
            </span>
            <SiteLink
              to="/students"
              className="rounded-full bg-white/10 px-2.5 py-1 font-semibold hover:bg-gold hover:text-navy transition-colors"
            >
              {lang === "ar" ? "سجلات الطلبة والغياب" : "Student Records"}
            </SiteLink>
            <SiteLink
              to="/honor"
              className="rounded-full bg-white/10 px-2.5 py-1 font-semibold hover:bg-gold hover:text-navy transition-colors"
            >
              {lang === "ar" ? "+ لوحة الشرف" : "+ Honor Board"}
            </SiteLink>
            <SiteLink
              to="/grades"
              className="rounded-full bg-white/10 px-2.5 py-1 font-semibold hover:bg-gold hover:text-navy transition-colors"
            >
              {lang === "ar" ? "+ الصفوف والشعب" : "+ Classes"}
            </SiteLink>
            <SiteLink
              to="/forum"
              className="rounded-full bg-white/10 px-2.5 py-1 font-semibold hover:bg-gold hover:text-navy transition-colors"
            >
              {lang === "ar" ? "المنتدى" : "Forum"}
            </SiteLink>
            {isAdminOnly && (
              <>
                <SiteLink
                  to="/gallery"
                  className="rounded-full bg-white/10 px-2.5 py-1 font-semibold hover:bg-gold hover:text-navy transition-colors"
                >
                  {lang === "ar" ? "+ صور المعرض" : "+ Gallery"}
                </SiteLink>
                <SiteLink
                  to="/rules"
                  className="rounded-full bg-white/10 px-2.5 py-1 font-semibold hover:bg-gold hover:text-navy transition-colors"
                >
                  {lang === "ar" ? "تعديل اللوائح" : "Edit Rules"}
                </SiteLink>
              </>
            )}
            {isDeveloperOnly && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("toggle-website-editor"))}
                className="ms-auto rounded-full bg-gold px-3 py-1 font-bold text-navy hover:opacity-90 transition-opacity"
              >
                {lang === "ar" ? "محرر الموقع الكامل" : "Full Site Editor"}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
