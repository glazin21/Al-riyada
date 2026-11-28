import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, saveQuickEdits, schoolApiGet } from "@/lib/quick-api";
import { QuickImageButton } from "@/components/site/QuickImageButton";
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  Globe,
  Lock,
  MapPin,
  Pencil,
  Quote,
  Star,
  Image as ImageIcon,
} from "lucide-react";
import { Fragment, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { homeQuery } from "@/lib/queries";
import type { getHome } from "@/lib/public.functions";
import { useI18n } from "@/lib/i18n/context";
import { seo } from "@/lib/seo";
import { isRealImage, type HomeSection } from "@/lib/site";
import { SiteLink } from "@/components/site/SiteLink";
import { PillArrow, SectionTitle, pillClass } from "@/components/site/ui";
import { iconFor } from "@/components/site/icons";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(homeQuery),
  head: ({ params }) =>
    seo(
      params.lang,
      { ar: "الرئيسية", en: "Home" },
      {
        ar: "ثانوية الريادة للمتفوقين: مدرسة حكومية للطلبة المتفوقين من الأول المتوسط إلى السادس الإعدادي، بمختبرات أسبوعية ونوادٍ علمية.",
        en: "Al-Riyada Secondary School for the Gifted: a government school for high-achieving boys from First Intermediate to Sixth Preparatory.",
      },
    ),
  component: Home,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type HomeData = Awaited<ReturnType<typeof getHome>>;

const DEFAULT_SECTIONS: HomeSection[] = [
  "hero",
  "grades",
  "principal",
  "honor",
  "news",
  "signup",
].map((id) => ({
  id: id as HomeSection["id"],
  visible: true,
  title_ar: "",
  title_en: "",
}));

function Home() {
  const { data } = useSuspenseQuery(homeQuery);
  const { lang } = useI18n();
  const sections = data.home?.sections?.length ? data.home.sections : DEFAULT_SECTIONS;
  const customSections: any[] = Array.isArray((data.home as any)?.customSections)
    ? (data.home as any).customSections
    : [];

  return (
    <div id="home-sections-container">
      {sections
        .filter((s) => s.visible && s.id !== ("resources" as any))
        .map((s) => {
          switch (s.id) {
            case "hero":
              return <Hero key={s.id} data={data} />;
            case "grades":
              return <GradesBar key={s.id} section={s} />;
            case "principal":
              return <Principal key={s.id} data={data} section={s} />;
            case "honor":
              return <Honor key={s.id} data={data} section={s} />;
            case "news":
              return (
                <Fragment key={s.id}>
                  <News section={s} />
                  <UpcomingEvents data={data} />
                </Fragment>
              );
            case "signup":
              return <Signup key={s.id} section={s} />;
            default:
              return null;
          }
        })}

      {customSections
        .filter((cs) => cs && cs.visible !== false)
        .map((cs) => (
          <section
            key={cs.id}
            data-section-id={cs.id}
            data-editable-type="section"
            className="py-12 md:py-16 border-t border-gold/20 bg-background"
          >
            <div className="container-page">
              <SectionTitle>
                {lang === "ar" ? cs.title_ar || cs.title_en : cs.title_en || cs.title_ar}
              </SectionTitle>
              <p className="mt-4 max-w-3xl text-base leading-relaxed text-navy whitespace-pre-wrap">
                {lang === "ar" ? cs.body_ar || cs.body_en : cs.body_en || cs.body_ar}
              </p>
              {isRealImage(cs.image_url) && (
                <figure className="mt-6 max-w-2xl overflow-hidden rounded-3xl border-2 border-gold shadow-card">
                  <img
                    src={cs.image_url}
                    alt={lang === "ar" ? cs.title_ar : cs.title_en}
                    className="w-full object-cover max-h-96"
                  />
                </figure>
              )}
            </div>
          </section>
        ))}
    </div>
  );
}

function useTitle(section: HomeSection, fallback: string) {
  const { tr } = useI18n();
  return tr(section, "title") || fallback;
}

function Hero({ data }: { data: HomeData }) {
  const { tr, n, t, lang } = useI18n();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const hero = data.home?.hero ?? {};
  const rawStats = (data.home?.stats ?? []).filter((s) => s && String(s.value || "").trim() !== "");
  const stats =
    rawStats.length > 0
      ? rawStats
      : [
          {
            value: "—",
            label_ar: "يمكن إضافة إحصائية المدرسة هنا (مثلاً: عدد الطلبة)",
            label_en: "Text/stat can be added here (e.g. students count)",
          },
          {
            value: "—",
            label_ar: "يمكن إضافة إحصائية المدرسة هنا (مثلاً: الكادر التدريسي)",
            label_en: "Text/stat can be added here (e.g. teaching staff)",
          },
          {
            value: "—",
            label_ar: "يمكن إضافة إحصائية المدرسة هنا (مثلاً: الصفوف الدراسية)",
            label_en: "Text/stat can be added here (e.g. grade levels)",
          },
        ];
  const rawBanners: any[] = Array.isArray((data.home as any)?.banners)
    ? (data.home as any).banners
    : [];

  const defaultHeroTitle =
    lang === "ar" ? "ثانوية الريادة للمتفوقين" : "Al-Riyada Secondary School for the Gifted";
  const defaultHeroTagline =
    lang === "ar"
      ? "بغداد — مدرسة حكومية للطلبة المتفوقين"
      : "Baghdad — Government School for Gifted Students";
  const defaultHeroBody =
    lang === "ar"
      ? "ثانوية الريادة للمتفوقين مؤسسة تربوية حكومية تُعنى باحتضان الطلبة المتفوقين والمتميزين علمياً من الصف الأول المتوسط وحتى السادس الإعدادي، وتوفّر بيئة دراسية رصينة ومختبرات علمية وأنشطة إثرائية لتنمية مهارات التفكير والبحث والريادة."
      : "Al-Riyada Secondary School for the Gifted is a public educational institution dedicated to nurturing high-achieving students from First Intermediate through Sixth Preparatory in a rigorous academic environment with science laboratories and enrichment programs.";

  const activeBanners =
    rawBanners.length > 0
      ? rawBanners.filter((b) => b && b.visible !== false)
      : [
          {
            id: "hero-1",
            title_ar: hero.title_ar || "ثانوية الريادة للمتفوقين",
            title_en: hero.title_en || "Al-Riyada Secondary School for the Gifted",
            subtitle_ar:
              hero.body_ar ||
              "ثانوية الريادة للمتفوقين مؤسسة تربوية حكومية تُعنى باحتضان الطلبة المتفوقين والمتميزين علمياً من الصف الأول المتوسط وحتى السادس الإعدادي، وتوفّر بيئة دراسية رصينة ومختبرات علمية وأنشطة إثرائية لتنمية مهارات التفكير والبحث والريادة.",
            subtitle_en:
              hero.body_en ||
              "Al-Riyada Secondary School for the Gifted is a public educational institution dedicated to nurturing high-achieving students from First Intermediate through Sixth Preparatory in a rigorous academic environment with science laboratories and enrichment programs.",
            tagline_ar: hero.tagline_ar || "بغداد — مدرسة حكومية للطلبة المتفوقين",
            tagline_en: hero.tagline_en || "Baghdad — Government School for Gifted Students",
            cta_text_ar: hero.cta_ar || "",
            cta_text_en: hero.cta_en || "",
            cta_url: hero.cta_to || "/grades",
            image_url: isRealImage(hero.image1) ? hero.image1 : "",
            visible: true,
            layer_order: "front",
            position: "center",
          },
        ];

  return (
    <section
      data-section-id="hero"
      data-editable-type="banner-section"
      className="relative overflow-hidden bg-background"
    >
      <BookOpen className="doodle start-[4%] top-10 h-14 w-14" aria-hidden />
      <Pencil className="doodle start-[44%] top-24 h-10 w-10 rotate-12" aria-hidden />
      <Star className="doodle bottom-16 start-[8%] h-9 w-9" aria-hidden />
      <GraduationCap className="doodle end-[6%] bottom-10 h-14 w-14" aria-hidden />
      <Globe className="doodle end-[40%] bottom-24 h-10 w-10" aria-hidden />

      <div className="divide-y divide-gold/20">
        {activeBanners.map((b, bIdx) => {
          const bTitle =
            (lang === "ar" ? b.title_ar || b.title_en : b.title_en || b.title_ar) ||
            tr(hero, "title") ||
            defaultHeroTitle;
          const bBody =
            (lang === "ar" ? b.subtitle_ar || b.subtitle_en : b.subtitle_en || b.subtitle_ar) ||
            tr(hero, "body") ||
            defaultHeroBody;
          const bTagline =
            (lang === "ar" ? b.tagline_ar || b.tagline_en : b.tagline_en || b.tagline_ar) ||
            tr(hero, "tagline") ||
            defaultHeroTagline;
          const bCta =
            (lang === "ar" ? b.cta_text_ar || b.cta_text_en : b.cta_text_en || b.cta_text_ar) ||
            tr(hero, "cta") ||
            t("common.learnMore");
          const bUrl = b.cta_url || hero.cta_to || "/grades";
          const hasImg = isRealImage(b.image_url);
          const imageBehindText = b.layer_order === "back";

          return (
            <div
              key={b.id || bIdx}
              data-banner-id={b.id || `hero-${bIdx + 1}`}
              data-banner-index={bIdx}
              data-editable-type="banner"
              className={`container-page relative grid items-center gap-12 py-12 md:py-20 ${
                imageBehindText ? "lg:grid-cols-1" : "lg:grid-cols-[1.1fr_1fr]"
              }`}
            >
              <div
                className={`animate-fade-up ${
                  imageBehindText
                    ? "relative z-20 rounded-3xl bg-navy/90 p-8 text-primary-foreground shadow-card"
                    : "relative z-10"
                }`}
              >
                {bTagline && (
                  <p
                    data-editable-field={`banner.${bIdx}.tagline`}
                    className="mb-4 inline-flex items-center gap-2 rounded-full bg-off-white px-4 py-1.5 text-sm font-semibold text-navy"
                  >
                    <span className="h-2 w-2 rounded-full bg-gold" aria-hidden />
                    {bTagline}
                  </p>
                )}
                <h1
                  data-editable-field={`banner.${bIdx}.title`}
                  className={`text-4xl leading-tight md:text-5xl lg:text-6xl ${
                    imageBehindText ? "text-primary-foreground" : ""
                  }`}
                >
                  {bTitle}
                </h1>
                <p
                  data-editable-field={`banner.${bIdx}.subtitle`}
                  className={`mt-5 max-w-xl text-lg ${
                    imageBehindText ? "text-primary-foreground/90" : ""
                  }`}
                >
                  {bBody}
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <SiteLink
                    to={bUrl}
                    data-editable-field={`banner.${bIdx}.cta`}
                    className={pillClass}
                  >
                    {bCta}
                    <PillArrow />
                  </SiteLink>
                  <Link
                    to="/$lang/about"
                    params={{ lang }}
                    className={`font-semibold underline decoration-gold decoration-2 underline-offset-8 hover:decoration-navy ${
                      imageBehindText ? "text-gold" : "text-navy"
                    }`}
                  >
                    {t("home.principalRead")}
                  </Link>
                </div>
              </div>

              <div
                className={`relative mx-auto w-full ${
                  imageBehindText ? "z-0 -mt-24 max-w-4xl opacity-90" : "z-10 max-w-md"
                }`}
              >
                <div className="absolute end-3 top-3 z-30">
                  <QuickImageButton
                    onUploaded={async (url) => {
                      const token = resolveAuthToken(session);
                      if (rawBanners.length > 0) {
                        const updated = rawBanners.map((item, idx) =>
                          idx === bIdx ? { ...item, image_url: url } : item,
                        );
                        await saveQuickEdits(
                          { settingEdits: [{ key: "home", value: { banners: updated } }] },
                          token,
                        );
                      } else {
                        await saveQuickEdits(
                          {
                            settingEdits: [
                              { key: "home", value: { hero: { ...hero, image1: url } } },
                            ],
                          },
                          token,
                        );
                      }
                      await queryClient.invalidateQueries({ queryKey: ["home"] });
                    }}
                  />
                </div>
                {hasImg ? (
                  <figure
                    data-editable-field={`banner.${bIdx}.image`}
                    data-editable-type="image"
                    className="overflow-hidden rounded-3xl border-2 border-gold shadow-card aspect-[4/3]"
                  >
                    <img src={b.image_url} alt={bTitle} className="h-full w-full object-cover" />
                  </figure>
                ) : (
                  <div
                    data-editable-field={`banner.${bIdx}.image`}
                    data-editable-type="image"
                    className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-3xl border-2 border-dashed border-gold bg-navy p-8 text-center text-primary-foreground shadow-soft"
                  >
                    <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold bg-deep text-gold">
                      <ImageIcon className="h-8 w-8" />
                    </div>
                    <p className="font-serif text-lg font-bold text-gold">
                      {lang === "ar" ? "لا توجد صورة بعد" : "No image yet"}
                    </p>
                    <p className="mt-1 text-xs text-primary-foreground/80 max-w-xs">
                      {lang === "ar"
                        ? "اضغط هنا في وضع التعديل لرفع صورة البانر الحقيقية الخاصة بالمدرسة."
                        : "Click here in Developer Edit Mode to upload the school's real banner picture."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {stats.length > 0 && (
        <div
          data-section-id="stats"
          data-editable-type="stats"
          className="container-page relative pb-14"
        >
          <h2 className="sr-only">{t("home.statsLabel")}</h2>
          <dl className="grid gap-4 rounded-3xl border bg-background p-6 shadow-soft sm:grid-cols-3 md:p-8">
            {stats.map((s, i) => (
              <div
                key={i}
                data-stat-index={i}
                className="flex items-center gap-4 sm:flex-col sm:items-start md:flex-row md:items-center"
              >
                <dt className="sr-only">{tr(s, "label")}</dt>
                <dd
                  data-editable-field={`stat.${i}.value`}
                  className="font-serif text-4xl font-bold text-navy md:text-5xl"
                >
                  {n(s.value)}
                </dd>
                <dd
                  data-editable-field={`stat.${i}.label`}
                  className="border-s-2 border-gold ps-3 text-sm leading-snug"
                >
                  {tr(s, "label")}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

function GradesBar({ section }: { section: HomeSection }) {
  const { site, tr, t, lang } = useI18n();
  const title = useTitle(section, t("grades.title"));
  return (
    <section
      data-section-id="grades"
      data-editable-type="section"
      className="bg-deep py-14 md:py-20"
    >
      <div className="container-page">
        <h2
          data-editable-field="section.grades.title"
          className="gold-underline-center text-center text-2xl text-primary-foreground md:text-3xl"
        >
          {title}
        </h2>
        <p
          data-editable-field="text.home.grades.intro"
          className="mx-auto mt-4 max-w-xl text-center text-primary-foreground/80"
        >
          {t("home.grades.intro")}
        </p>
        <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
          {site.grades.map((g) => {
            const Icon = iconFor(g.icon);
            return (
              <li key={g.id}>
                <Link
                  to="/$lang/grades/$grade"
                  params={{ lang, grade: g.slug }}
                  className="group on-gold flex h-full flex-col items-center gap-3 rounded-2xl border border-primary-foreground/15 px-3 py-6 text-center text-primary-foreground transition-colors hover:border-gold hover:bg-gold hover:text-gold-foreground"
                >
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary-foreground/10 text-gold transition-colors group-hover:bg-navy group-hover:text-gold">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <span className="font-semibold leading-snug">{tr(g, "name")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Principal({ data, section }: { data: HomeData; section: HomeSection }) {
  const { tr, t, lang } = useI18n();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const p = data.home?.principal ?? {
    photo: "",
    name_ar: "",
    name_en: "",
    role_ar: "",
    role_en: "",
    message_ar: "",
    message_en: "",
  };
  const title = useTitle(section, lang === "ar" ? "كلمة مدير المدرسة" : "Principal's Word");
  const hasPhoto = isRealImage(p.photo);
  const messageText = tr(p, "message");
  const nameText = tr(p, "name");
  const roleText = tr(p, "role");

  return (
    <section
      data-section-id="principal"
      data-editable-type="section"
      className="bg-off-white py-14 md:py-20"
    >
      <div className="container-page grid items-center gap-10 md:grid-cols-[auto_1fr]">
        <div className="relative mx-auto">
          <div className="absolute -bottom-2 start-1/2 -translate-x-1/2 z-20 whitespace-nowrap">
            <QuickImageButton
              onUploaded={async (url) => {
                const token = resolveAuthToken(session);
                await saveQuickEdits(
                  {
                    settingEdits: [
                      {
                        key: "home",
                        value: { principal: { ...p, photo: url } },
                      },
                    ],
                  },
                  token,
                );
                await queryClient.invalidateQueries({ queryKey: ["home"] });
              }}
            />
          </div>
          <figure
            data-editable-field="principal.photo"
            data-editable-type="image"
            className="mx-auto flex h-48 w-48 flex-col items-center justify-center overflow-hidden rounded-full border-4 border-gold bg-navy text-gold md:h-60 md:w-60"
          >
            {hasPhoto ? (
              <img
                src={p.photo}
                alt={nameText || title}
                loading="lazy"
                width={240}
                height={240}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="p-4 text-center">
                <ImageIcon className="mx-auto h-8 w-8 text-gold mb-1" />
                <span className="text-xs font-bold text-gold block">
                  {lang === "ar" ? "لا توجد صورة بعد" : "No image yet"}
                </span>
              </div>
            )}
          </figure>
        </div>
        <div>
          {title && (
            <SectionTitle data-editable-field="section.principal.title">{title}</SectionTitle>
          )}
          <blockquote className="relative mt-6">
            <Quote className="absolute -top-2 start-0 h-8 w-8 text-gold" aria-hidden />
            <p
              data-editable-field="principal.message"
              className="ps-12 text-lg leading-relaxed text-navy md:text-xl"
            >
              {messageText ||
                (lang === "ar"
                  ? "سيتم إضافة كلمة مدير المدرسة هنا..."
                  : "Principal's message will be added here...")}
            </p>
          </blockquote>
          <p
            data-editable-field="principal.name"
            className="mt-6 ps-12 font-serif text-lg font-bold text-navy"
          >
            {nameText || (lang === "ar" ? "إدارة المدرسة" : "School Administration")}
          </p>
          <p data-editable-field="principal.role" className="ps-12 text-sm text-muted-foreground">
            {roleText || (lang === "ar" ? "مدير ثانوية الريادة للمتفوقين" : "Principal")}
          </p>
          <span className="sr-only">{t("home.principalRead")}</span>
        </div>
      </div>
    </section>
  );
}

function Honor({ data, section }: { data: HomeData; section: HomeSection }) {
  const { tr, t, lang } = useI18n();
  const title = useTitle(section, t("honor.title"));
  return (
    <section
      data-section-id="honor"
      data-editable-type="section"
      className="bg-off-white py-14 md:py-20 border-t border-gold/15"
    >
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <SectionTitle data-editable-field="section.honor.title">{title}</SectionTitle>
            <p data-editable-field="text.home.honor.intro" className="mt-4 max-w-xl">
              {t("home.honor.intro")}
            </p>
          </div>
          <Link
            to="/$lang/honor"
            params={{ lang }}
            className="font-semibold text-navy underline decoration-gold decoration-2 underline-offset-8"
          >
            {t("common.seeAll")}
          </Link>
        </div>
        {data.honor.length > 0 ? (
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.honor.map((h) => (
              <li key={h.id} className="rounded-2xl border bg-card p-6 text-center shadow-soft">
                <div className="mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-gold bg-navy text-gold">
                  {isRealImage(h.photo_url) ? (
                    <img
                      src={h.photo_url!}
                      alt={tr(h, "alt") || tr(h, "first_name")}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <GraduationCap className="h-10 w-10 text-gold" />
                  )}
                </div>
                <h3 className="mt-4 text-xl">{tr(h, "first_name")}</h3>
                <p className="text-sm font-semibold text-navy">{tr(h, "grade_label")}</p>
                <p className="mt-2 text-sm">{tr(h, "achievement")}</p>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-10 rounded-2xl border-2 border-dashed border-gold/60 bg-card p-8 text-center shadow-soft">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border-2 border-gold bg-navy text-gold">
              <GraduationCap className="h-7 w-7" />
            </div>
            <p className="font-serif text-lg font-bold text-navy">
              {lang === "ar" ? "لوحة الشرف جاهزة للتحديث" : "Honor Board Ready"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {lang === "ar"
                ? "سيتم عرض أسماء الطلبة المتفوقين هنا فور إضافتهم."
                : "Top-achieving students will appear here once added."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function News({ section }: { section: HomeSection }) {
  const { tr, t, lang, date } = useI18n();
  const { session } = useSession();
  const { data: me } = useMe();
  const title = useTitle(section, t("home.latest"));
  const ar = lang === "ar";
  const isVerified = Boolean(
    session && (me?.status === "approved" || (me?.roles && me.roles.length > 0)),
  );
  const token = resolveAuthToken(session);

  const { data: newsRes, isFetching } = useQuery({
    queryKey: ["school-news", session?.user?.id || "guest", token],
    enabled: Boolean(session && isVerified),
    staleTime: 0,
    queryFn: () => schoolApiGet("news", {}, token),
  });

  const posts: any[] =
    isVerified && newsRes?.authorized && Array.isArray(newsRes.posts)
      ? newsRes.posts.slice(0, 6)
      : [];

  return (
    <section data-section-id="news" data-editable-type="section" className="py-14 md:py-20">
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionTitle data-editable-field="section.news.title">{title}</SectionTitle>
          <Link
            to="/$lang/news"
            params={{ lang }}
            className="font-semibold text-navy underline decoration-gold decoration-2 underline-offset-8"
          >
            {t("common.seeAll")}
          </Link>
        </div>

        {!session || !isVerified ? (
          <div className="mt-10 rounded-2xl border-2 border-gold/50 bg-off-white p-8 text-center shadow-soft">
            <Lock className="mx-auto mb-3 h-7 w-7 text-navy" aria-hidden />
            <p className="font-serif text-lg font-bold text-navy">
              {ar
                ? "الأخبار والإعلانات المدرسية متاحة للأعضاء المعتمدين"
                : "School news is available for verified signed-in members"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {!session
                ? ar
                  ? "يرجى تسجيل الدخول بحساب معتمد لمشاهدة آخر الأخبار."
                  : "Please sign in with an approved account to view latest news."
                : ar
                  ? "حسابك قيد المراجعة والاعتماد من قبل إدارة المدرسة."
                  : "Your account is awaiting approval from school administration."}
            </p>
            {!session && (
              <Link
                to="/$lang/auth"
                params={{ lang }}
                search={{ mode: "signin" }}
                className="mt-4 inline-flex items-center rounded-full bg-navy px-5 py-2 text-sm font-bold text-gold hover:bg-deep"
              >
                {t("auth.signin")}
              </Link>
            )}
          </div>
        ) : isFetching && posts.length === 0 ? (
          <div className="mt-10 rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
            {ar ? "جارٍ تحميل الأخبار..." : "Loading news..."}
          </div>
        ) : posts.length > 0 ? (
          <ul className="mt-10 grid gap-5 md:grid-cols-3">
            {posts.map((p) => {
              const firstPhoto = Array.isArray(p.photos) ? p.photos.find(isRealImage) : null;
              return (
                <li key={p.id}>
                  <Link
                    to="/$lang/news/$id"
                    params={{ lang, id: p.id }}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card shadow-soft hover:shadow-card"
                  >
                    {firstPhoto && (
                      <img
                        src={firstPhoto}
                        alt={tr(p, "title")}
                        loading="lazy"
                        className="h-44 w-full object-cover"
                      />
                    )}
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-navy px-2.5 py-0.5 font-semibold text-primary-foreground">
                          {p.kind === "announcement" ? t("news.announcement") : t("news.news")}
                        </span>
                        <time dateTime={p.published_at}>{date(p.published_at)}</time>
                        {p.author_name && (
                          <span className="text-muted-foreground">· {p.author_name}</span>
                        )}
                      </div>
                      <h3 className="mt-4 text-lg group-hover:underline group-hover:decoration-gold">
                        {tr(p, "title")}
                      </h3>
                      <p className="mt-2 line-clamp-3 flex-1 text-sm text-navy/80">
                        {tr(p, "body")}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-10 rounded-2xl border-2 border-dashed border-gold/60 bg-card p-8 text-center shadow-soft">
            <p className="font-serif text-lg font-bold text-navy">
              {ar ? "لا توجد أخبار بعد" : "No news yet"}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function UpcomingEvents({ data }: { data: HomeData }) {
  const { tr, t, lang, date } = useI18n();
  const ar = lang === "ar";
  const events: any[] = Array.isArray((data as any).upcomingEvents)
    ? (data as any).upcomingEvents
    : [];

  return (
    <section
      data-section-id="events"
      data-editable-type="section"
      className="border-t border-gold/20 bg-off-white py-14 md:py-16"
    >
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionTitle>{ar ? "الفعاليات القادمة" : "Upcoming Events"}</SectionTitle>
          <Link
            to="/$lang/events"
            params={{ lang }}
            className="font-semibold text-navy underline decoration-gold decoration-2 underline-offset-8"
          >
            {t("common.seeAll")}
          </Link>
        </div>

        {events.length === 0 ? (
          <div className="mt-8 rounded-2xl border-2 border-dashed border-gold/60 bg-card p-8 text-center shadow-soft">
            <p className="font-serif text-lg font-bold text-navy">
              {ar ? "لا توجد فعاليات قادمة حالياً" : "No upcoming events"}
            </p>
          </div>
        ) : (
          <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {events.map((ev) => (
              <li key={ev.id}>
                <Link
                  to="/$lang/events"
                  params={{ lang }}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card shadow-soft hover:shadow-card"
                >
                  {isRealImage(ev.photo_url) && (
                    <img
                      src={ev.photo_url}
                      alt={tr(ev, "title")}
                      loading="lazy"
                      className="h-36 w-full object-cover"
                    />
                  )}
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-gold">
                      <Calendar className="h-4 w-4 text-navy" aria-hidden />
                      <time dateTime={ev.starts_on}>{date(ev.starts_on)}</time>
                    </div>
                    <h3 className="mt-2 font-serif text-base font-bold text-navy group-hover:underline group-hover:decoration-gold">
                      {tr(ev, "title")}
                    </h3>
                    {ev.event_time && (
                      <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5 text-gold" aria-hidden />
                        {ev.event_time}
                      </p>
                    )}
                    {tr(ev, "location") && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 text-gold" aria-hidden />
                        {tr(ev, "location")}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Signup({ section }: { section: HomeSection }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const title = useTitle(section, t("auth.signup"));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void navigate({
      to: "/$lang/auth",
      params: { lang },
      search: { mode: "signup", email: email.trim().slice(0, 200) || undefined },
    });
  };
  return (
    <section data-section-id="signup" data-editable-type="section" className="container-page pb-16">
      <div className="on-gold relative overflow-hidden rounded-3xl bg-gold px-6 py-12 text-gold-foreground md:px-14">
        <GraduationCap
          className="absolute -bottom-6 end-6 h-40 w-40 text-navy opacity-10"
          aria-hidden
        />
        <div className="relative grid items-center gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl md:text-3xl">{title}</h2>
            <p className="mt-3 text-navy">{t("home.signup.body")}</p>
          </div>
          <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="signup-email">
              {t("home.signup.email")}
            </label>
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("home.signup.email")}
              dir="ltr"
              className="h-12 flex-1 rounded-full border-2 border-navy bg-background px-5 text-navy placeholder:text-gray-text"
            />
            <button
              type="submit"
              className="h-12 rounded-full bg-navy px-6 font-semibold text-primary-foreground hover:bg-deep"
            >
              {t("home.signup.cta")}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
