import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Lock } from "lucide-react";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, schoolApiGet } from "@/lib/quick-api";
import { useI18n } from "@/lib/i18n/context";
import { pageSeo } from "@/lib/seo";
import { isRealImage } from "@/lib/site";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/news/$id")({
  head: (ctx) => pageSeo(ctx, "news"),
  component: PostPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function PostPage() {
  const { id } = Route.useParams();
  const { t, tr, date, hijri, lang } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const { data: me } = useMe();

  const roles = me?.roles || [];
  const isVerified = Boolean(session && (me?.status === "approved" || (roles && roles.length > 0)));
  const token = resolveAuthToken(session);

  const { data: res, isLoading } = useQuery({
    queryKey: ["school-news-item", id, session?.user?.id || "guest", token],
    enabled: Boolean(session && isVerified),
    staleTime: 0,
    queryFn: () => schoolApiGet("news", { id }, token),
  });

  if (!session || !isVerified) {
    return (
      <div className="container-page max-w-2xl py-14 text-center">
        <div className="rounded-3xl border-2 border-gold/60 bg-off-white p-8 shadow-soft">
          <Lock className="mx-auto mb-3 h-8 w-8 text-navy" aria-hidden />
          <h1 className="font-serif text-xl font-bold text-navy">
            {ar ? "أخبار المدرسة للأعضاء المعتمدين فقط" : "Verified Members Only"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {!session
              ? ar
                ? "يرجى تسجيل الدخول بحساب معتمد لمشاهدة هذا الخبر."
                : "Please sign in with an approved account to view this post."
              : ar
                ? "حسابك قيد المراجعة والاعتماد."
                : "Your account is awaiting approval."}
          </p>
          {!session && (
            <Link
              to="/$lang/auth"
              params={{ lang }}
              search={{ mode: "signin" }}
              className="mt-5 inline-flex items-center rounded-full bg-navy px-6 py-2.5 text-sm font-bold text-gold"
            >
              {t("auth.signin")}
            </Link>
          )}
        </div>
      </div>
    );
  }

  const p = res?.authorized ? res.post : null;

  if (isLoading) {
    return (
      <div className="container-page max-w-3xl py-14 text-center text-sm text-muted-foreground">
        {ar ? "جارٍ التحميل..." : "Loading..."}
      </div>
    );
  }

  if (!p) {
    return (
      <div className="container-page max-w-3xl py-14 text-center">
        <p className="font-serif text-xl font-bold text-navy">
          {ar ? "الخبر غير موجود" : "Post not found"}
        </p>
        <Link
          to="/$lang/news"
          params={{ lang }}
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline"
        >
          <ArrowLeft className="h-4 w-4 flip-rtl" aria-hidden /> {t("news.title")}
        </Link>
      </div>
    );
  }

  const photos: string[] = Array.isArray(p.photos) ? p.photos.filter(isRealImage) : [];

  return (
    <article className="container-page max-w-3xl py-10 md:py-14">
      <Link
        to="/$lang/news"
        params={{ lang }}
        className="inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline"
      >
        <ArrowLeft className="h-4 w-4 flip-rtl" aria-hidden /> {t("news.title")}
      </Link>
      <p className="mt-6 flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
          {p.kind === "announcement" ? t("news.announcement") : t("news.news")}
        </span>
        <time dateTime={p.published_at}>{date(p.published_at)}</time>
        {hijri(p.published_at) && <span>· {hijri(p.published_at)}</span>}
        {p.author_name && <span className="text-muted-foreground">· {p.author_name}</span>}
      </p>
      <h1 className="gold-underline mt-4 text-3xl md:text-4xl">{tr(p, "title")}</h1>
      <div className="mt-6 whitespace-pre-wrap text-base leading-relaxed text-navy">
        {tr(p, "body")}
      </div>
      {photos.length > 0 && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {photos.map((url, idx) => (
            <img
              key={url + idx}
              src={url}
              alt={tr(p, "title")}
              className="w-full rounded-2xl border-2 border-gold/40 object-cover shadow-soft"
            />
          ))}
        </div>
      )}
    </article>
  );
}
