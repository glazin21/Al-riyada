import { Link, createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { gradeQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, schoolApiPost } from "@/lib/quick-api";
import { langOf, seo } from "@/lib/seo";
import { EmptyState, PageHeader, PillArrow } from "@/components/site/ui";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/grades/$grade")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(gradeQuery(params.grade)),
  head: ({ params, loaderData }) => {
    if (!loaderData) return { meta: [{ title: "—" }, { name: "robots", content: "noindex" }] };
    const ar = langOf(params.lang) === "ar";
    const name = ar ? loaderData.name_ar : loaderData.name_en || loaderData.name_ar;
    return seo(
      params.lang,
      name,
      ar
        ? `شعب ${name} ومواد كل شعبة في ثانوية الريادة للمتفوقين.`
        : `Classes in ${name} and the subjects in each class at Al-Riyada.`,
    );
  },
  component: GradePage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function GradePage() {
  const { grade: slug } = Route.useParams();
  const { data: grade } = useSuspenseQuery(gradeQuery(slug));
  const { t, tr, lang, n } = useI18n();
  const { session } = useSession();
  const { data: me } = useMe();
  const queryClient = useQueryClient();

  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [className, setClassName] = useState("");
  const [sectionCode, setSectionCode] = useState("");
  const [desc, setDesc] = useState("");

  if (!grade) {
    return (
      <div className="container-page py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-navy">
          {lang === "ar" ? "الصف الدراسي غير موجود" : "Grade not found"}
        </h1>
        <Link
          to="/$lang/grades"
          params={{ lang }}
          className="inline-flex rounded-full bg-navy px-5 py-2 text-sm font-bold text-gold"
        >
          {t("grades.title")}
        </Link>
      </div>
    );
  }

  const roles = me?.roles || [];
  const canManageClasses = Boolean(
    session &&
    (roles.includes("developer" as any) ||
      roles.includes("deputy" as any) ||
      roles.includes("principal" as any) ||
      roles.includes("homeroom_teacher" as any) ||
      roles.includes("teacher" as any) ||
      me?.fullTier === 5),
  );

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        {
          action: "create_class",
          gradeId: grade.id,
          gradeSlug: grade.slug,
          sectionCode: sectionCode.trim() || className.trim(),
          nameAr: className.trim(),
          nameEn: className.trim(),
          descriptionAr: desc.trim(),
          descriptionEn: desc.trim(),
        },
        token,
      );
      toast.success(lang === "ar" ? "تمت إضافة الشعبة بنجاح" : "Class added");
      setClassName("");
      setSectionCode("");
      setDesc("");
      setShowAdd(false);
      await queryClient.invalidateQueries({ queryKey: ["grade", slug] });
      await queryClient.invalidateQueries({ queryKey: ["grades"] });
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل الحفظ" : "Save failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClass = async (classId: string) => {
    if (!window.confirm(lang === "ar" ? "هل تريد حذف هذه الشعبة نهائياً؟" : "Delete this class?"))
      return;
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost({ action: "delete_class", classId }, token);
      toast.success(lang === "ar" ? "تم حذف الشعبة" : "Class deleted");
      await queryClient.invalidateQueries({ queryKey: ["grade", slug] });
      await queryClient.invalidateQueries({ queryKey: ["grades"] });
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل الحذف" : "Delete failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={tr(grade, "name")} intro={tr(grade, "description")}>
        <Link
          to="/$lang/grades"
          params={{ lang }}
          className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline"
        >
          <ArrowLeft className="h-4 w-4 flip-rtl" aria-hidden /> {t("grades.title")}
        </Link>
      </PageHeader>
      <div className="container-page py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h2 className="gold-underline text-xl">{t("grades.classes")}</h2>
          {canManageClasses && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-bold text-gold hover:bg-deep"
            >
              <Plus className="h-4 w-4" />
              {lang === "ar" ? "إضافة شعبة" : "Add Class"}
            </button>
          )}
        </div>
        {canManageClasses && showAdd && (
          <form
            onSubmit={handleAddClass}
            className="mb-6 grid gap-3 rounded-2xl border-2 border-gold/50 bg-off-white p-4 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder={lang === "ar" ? "اسم الشعبة (مثلاً: شعبة ب)" : "Section name"}
              className="rounded-xl border bg-background px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={sectionCode}
              onChange={(e) => setSectionCode(e.target.value)}
              placeholder={lang === "ar" ? "رمز الرابط (مثلاً: b)" : "URL code (e.g. b)"}
              className="rounded-xl border bg-background px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder={lang === "ar" ? "القاعة / ملاحظات" : "Room / notes"}
              className="rounded-xl border bg-background px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gold px-4 py-2 text-sm font-bold text-navy hover:opacity-90 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {lang === "ar" ? "حفظ الشعبة" : "Save Class"}
            </button>
          </form>
        )}
        {grade.classes.length === 0 ? (
          <EmptyState>{t("grades.noClasses")}</EmptyState>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {grade.classes.map((c) => (
              <li key={c.id} className="relative">
                {canManageClasses && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteClass(c.id)}
                    aria-label={lang === "ar" ? "حذف الشعبة" : "Delete class"}
                    className="absolute end-3 top-3 z-10 rounded-full bg-destructive/10 p-1.5 text-destructive hover:bg-destructive hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <Link
                  to={
                    c.slug.startsWith(`${grade.slug}-`)
                      ? "/$lang/classes/$grade/$section"
                      : "/$lang/classes/$class"
                  }
                  params={
                    c.slug.startsWith(`${grade.slug}-`)
                      ? { lang, grade: grade.slug, section: c.slug.slice(grade.slug.length + 1) }
                      : ({ lang, class: c.slug } as any)
                  }
                  className="group flex h-full flex-col rounded-2xl border bg-card p-6 shadow-soft transition-colors hover:border-navy"
                >
                  {c.branch && (
                    <span className="mb-3 self-start rounded-full bg-light-gold px-3 py-0.5 text-xs font-semibold text-navy">
                      {c.branch === "literary" ? t("branch.literary") : t("branch.scientific")}
                    </span>
                  )}
                  <h3 className="text-xl">{tr(c, "name")}</h3>
                  {tr(c, "description") && (
                    <p className="mt-2 flex-1 text-sm">{tr(c, "description")}</p>
                  )}
                  <div className="mt-5 flex items-center justify-between">
                    <span className="text-sm font-semibold text-navy">
                      {n(c.subjects.length)} {t("grade.subjectsCount")}
                    </span>
                    <PillArrow />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
