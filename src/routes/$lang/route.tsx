import { Outlet, createFileRoute, redirect, useLocation, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { I18nProvider, useI18n } from "@/lib/i18n/context";
import { normalizeLang, readLangCookie, writeLangCookie } from "@/lib/i18n/lang";
import { siteQuery } from "@/lib/queries";
import { useSession, useMe } from "@/lib/auth";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { CookieNotice } from "@/components/site/CookieNotice";
import { WebsiteEditor } from "@/components/site/WebsiteEditor";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { GoldSpinner } from "@/components/site/LoadingUI";
import { applyLowPerfDetection, applyNavDirection, type NavDirection } from "@/lib/tab-direction";
import { Lock } from "lucide-react";

export const Route = createFileRoute("/$lang")({
  beforeLoad: ({ params, location }) => {
    // Paths without a language prefix (e.g. /about) get the remembered language added.
    const lang = normalizeLang(params.lang);
    if (!lang) {
      throw redirect({
        href: `/${readLangCookie() ?? "ar"}${location.pathname}${location.searchStr ?? ""}`,
      });
    }
    if (
      location.pathname === `/${lang}/forums` ||
      location.pathname.startsWith(`/${lang}/forums/`)
    ) {
      throw redirect({ href: `/${lang}/forum${location.searchStr ?? ""}` });
    }
    if (location.pathname === `/${lang}/reset-password`) {
      throw redirect({ href: `/${lang}/auth?mode=reset` });
    }
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(siteQuery),
  component: LangLayout,
  notFoundComponent: RouteNotFound,
  errorComponent: RouteError,
});

function LangLayout() {
  const lang = normalizeLang(Route.useParams().lang) ?? "ar";
  const { data: site } = useSuspenseQuery(siteQuery);
  const { session, ready } = useSession();
  const { data: me } = useMe();
  const loc = useLocation();
  const prevPathRef = useRef<string>(loc.pathname);
  const [navDir, setNavDir] = useState<NavDirection>("fade");

  useEffect(() => writeLangCookie(lang), [lang]);

  useEffect(() => {
    applyLowPerfDetection();
  }, []);

  useEffect(() => {
    const prev = prevPathRef.current;
    if (prev !== loc.pathname) {
      const dir = applyNavDirection(prev, loc.pathname);
      prevPathRef.current = loc.pathname;
      setNavDir(dir);
    }
  }, [loc.pathname]);

  // Public paths that unauthenticated visitors can view
  const isPublicPath =
    loc.pathname === `/${lang}` ||
    loc.pathname === `/${lang}/` ||
    loc.pathname.startsWith(`/${lang}/auth`) ||
    loc.pathname.startsWith(`/${lang}/about`) ||
    loc.pathname.startsWith(`/${lang}/rules`) ||
    loc.pathname.startsWith(`/${lang}/contact`) ||
    loc.pathname.startsWith(`/${lang}/privacy`) ||
    loc.pathname.startsWith(`/${lang}/honor`) ||
    loc.pathname.startsWith(`/${lang}/account`) ||
    loc.pathname.startsWith(`/${lang}/dev-portal`) ||
    loc.pathname.startsWith(`/${lang}/grades`) ||
    loc.pathname.startsWith(`/${lang}/classes`) ||
    loc.pathname.startsWith(`/${lang}/subjects`) ||
    loc.pathname.startsWith(`/${lang}/news`) ||
    loc.pathname.startsWith(`/${lang}/events`) ||
    loc.pathname.startsWith(`/${lang}/exams`) ||
    loc.pathname.startsWith(`/${lang}/gallery`) ||
    loc.pathname.startsWith(`/${lang}/staff`) ||
    loc.pathname.startsWith(`/${lang}/safety`) ||
    loc.pathname.startsWith(`/${lang}/concern`) ||
    loc.pathname.startsWith(`/${lang}/forum`);

  // Protected paths require signed-in, approved account with valid role (Teacher, Principal, or Developer)
  const isAuthorized =
    Boolean(session) &&
    me?.status === "approved" &&
    (me.roles.includes("teacher" as any) ||
      me.roles.includes("principal" as any) ||
      me.roles.includes("vice_principal" as any) ||
      me.roles.includes("developer" as any) ||
      me.roles.includes("admin" as any));

  return (
    <I18nProvider lang={lang} site={site}>
      {site.themeCss && <style>{site.themeCss}</style>}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-navy focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        {lang === "ar" ? "تخطَّ إلى المحتوى" : "Skip to content"}
      </a>
      <div className="flex min-h-screen flex-col">
        <WebsiteEditor />
        <Header />
        <main id="main" className="page-content-vt flex-1 overflow-x-clip">
          <div key={loc.pathname} className={`page-stage-${navDir}`}>
            {isPublicPath || isAuthorized ? (
              <Outlet />
            ) : (
              <ProtectedGate lang={lang} session={session} ready={ready} me={me} />
            )}
          </div>
        </main>
        <Footer />
      </div>
      <CookieNotice />
    </I18nProvider>
  );
}

function ProtectedGate({
  lang,
  session,
  ready,
  me,
}: {
  lang: string;
  session: any;
  ready: boolean;
  me: any;
}) {
  if (!ready) {
    return (
      <div className="container-page flex min-h-[45vh] items-center justify-center py-20 text-center">
        <GoldSpinner size="lg" label={lang === "ar" ? "جارٍ التحقق…" : "Checking access…"} />
      </div>
    );
  }

  const ar = lang === "ar";

  return (
    <div className="container-page flex min-h-[50vh] flex-col items-center justify-center py-16 text-center">
      <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-off-white text-navy shadow-soft">
        <Lock className="h-8 w-8 text-gold" />
      </div>
      <h1 className="font-serif text-3xl font-bold text-navy">
        {ar ? "محتوى محمي" : "Protected Content"}
      </h1>
      <p className="mt-3 max-w-md text-gray-text">
        {!session
          ? ar
            ? "يرجى تسجيل الدخول بحساب معتمد (مدرّس، مدير، أو مطور) لعرض هذا القسم."
            : "Please sign in with an approved account (Teacher, Principal, or Developer) to access this page."
          : me?.status === "pending"
            ? ar
              ? "حسابك قيد المراجعة والاعتماد من قبل الإدارة. يرجى الانتظار أو إدخال رمز التحقق."
              : "Your account is pending verification. Please wait for administrator approval or verify with a role code."
            : ar
              ? "هذا القسم متاح فقط للمدرّسين، الإدارة، والمطورين."
              : "This section is restricted to Teachers, Principals, and Developers."}
      </p>
      <div className="mt-8 flex flex-wrap gap-4 justify-center">
        {!session ? (
          <Link
            to="/$lang/auth"
            params={{ lang }}
            search={{ mode: "signin" }}
            className="rounded-full bg-navy px-6 py-2.5 font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground transition-colors"
          >
            {ar ? "تسجيل الدخول" : "Sign In"}
          </Link>
        ) : (
          <Link
            to="/$lang/auth"
            params={{ lang }}
            search={{ mode: "verify" as any }}
            className="rounded-full bg-navy px-6 py-2.5 font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground transition-colors"
          >
            {ar ? "إدخال رمز التحقق" : "Enter Verification Code"}
          </Link>
        )}
      </div>
    </div>
  );
}
