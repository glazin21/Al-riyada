import { Link, createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { gradesQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, schoolApiPost } from "@/lib/quick-api";
import { pageSeo } from "@/lib/seo";
import { PageHeader, PillArrow } from "@/components/site/ui";
import { iconFor } from "@/components/site/icons";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/grades/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(gradesQuery),
  head: (ctx) => pageSeo(ctx, "grades"),
  component: GradesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function GradesPage() {
  const { data: grades } = useSuspenseQuery(gradesQuery);
  const { t, tr, lang, n } = useI18n();
  const { session } = useSession();
  const { data: me } = useMe();
  const queryClient = useQueryClient();

  const [showAdd, setShowAdd] = useState(false);
  const [showAddGrade, setShowAddGrade] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gradeSlug, setGradeSlug] = useState(grades[0]?.slug || "grade-7");
  const [className, setClassName] = useState("");
  const [sectionCode, setSectionCode] = useState("");
  const [branch, setBranch] = useState<"" | "scientific" | "literary">("");
  const [desc, setDesc] = useState("");

  const [newGradeName, setNewGradeName] = useState("");
  const [newGradeNameEn, setNewGradeNameEn] = useState("");
  const [newGradeStage, setNewGradeStage] = useState<"intermediate" | "preparatory">(
    "intermediate",
  );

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
    if (!className.trim()) {
      toast.error(lang === "ar" ? "اسم الصف / الشعبة مطلوب" : "Class name is required");
      return;
    }
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      const targetGrade = grades.find((g) => g.slug === gradeSlug) || grades[0];
      await schoolApiPost(
        {
          action: "create_class",
          gradeId: targetGrade?.id || "",
          gradeSlug: targetGrade?.slug || gradeSlug,
          sectionCode: sectionCode.trim() || className.trim(),
          nameAr: className.trim(),
          nameEn: className.trim(),
          branch: branch || null,
          descriptionAr: desc.trim(),
          descriptionEn: desc.trim(),
        },
        token,
      );
      toast.success(
        lang === "ar" ? "تمت إضافة الشعبة وحفظها في قاعدة البيانات" : "Class saved to database",
      );
      setClassName("");
      setSectionCode("");
      setDesc("");
      setShowAdd(false);
      await queryClient.invalidateQueries({ queryKey: ["grades"] });
      await queryClient.invalidateQueries({ queryKey: ["grade"] });
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل الحفظ" : "Save failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleAddGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGradeName.trim()) return;
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        {
          action: "create_grade",
          nameAr: newGradeName.trim(),
          nameEn: newGradeNameEn.trim() || newGradeName.trim(),
          stage: newGradeStage,
        },
        token,
      );
      toast.success(lang === "ar" ? "تمت إضافة الصف الدراسي" : "Grade added");
      setNewGradeName("");
      setNewGradeNameEn("");
      setShowAddGrade(false);
      await queryClient.invalidateQueries({ queryKey: ["grades"] });
      await queryClient.invalidateQueries({ queryKey: ["site"] });
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل الحفظ" : "Save failed"));
    } finally {
      setBusy(false);
    }
  };

  const stages = [
    { id: "intermediate", title: t("grades.intermediate") },
    { id: "preparatory", title: t("grades.preparatory") },
  ];
  return (
    <>
      <PageHeader title={t("grades.title")} intro={t("grades.intro")} />
      <div className="container-page space-y-12 py-10">
        {canManageClasses && (
          <div className="rounded-2xl border-2 border-gold/50 bg-off-white p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-navy">
                  {lang === "ar"
                    ? "إدارة الصفوف والشعب (المعلمين والإدارة)"
                    : "Quick Add Class (Teachers & Admins)"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {lang === "ar"
                    ? "أضف شعبة جديدة لأي صف دراسي بضغطة زر."
                    : "Quickly add a new class section to any grade."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddGrade((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-navy px-4 py-2 text-xs font-bold text-navy hover:bg-navy hover:text-gold"
                >
                  <Plus className="h-4 w-4" />
                  {lang === "ar" ? "إضافة صف دراسي" : "Add Grade"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdd((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-bold text-gold hover:bg-deep"
                >
                  <Plus className="h-4 w-4" />
                  {lang === "ar" ? "إضافة شعبة" : "Add Section"}
                </button>
              </div>
            </div>
            {showAddGrade && (
              <form
                onSubmit={handleAddGrade}
                className="mt-4 grid gap-3 sm:grid-cols-4 border-t pt-4"
              >
                <input
                  type="text"
                  required
                  value={newGradeName}
                  onChange={(e) => setNewGradeName(e.target.value)}
                  placeholder={lang === "ar" ? "اسم الصف بالعربية" : "Grade name (AR)"}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={newGradeNameEn}
                  onChange={(e) => setNewGradeNameEn(e.target.value)}
                  placeholder={lang === "ar" ? "اسم الصف بالإنجليزية" : "Grade name (EN)"}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <select
                  value={newGradeStage}
                  onChange={(e) => setNewGradeStage(e.target.value as any)}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                >
                  <option value="intermediate">{t("grades.intermediate")}</option>
                  <option value="preparatory">{t("grades.preparatory")}</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-gold px-4 py-2 text-sm font-bold text-navy"
                >
                  {lang === "ar" ? "حفظ الصف" : "Save Grade"}
                </button>
              </form>
            )}
            {showAdd && (
              <form
                onSubmit={handleAddClass}
                className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 border-t pt-4"
              >
                <select
                  value={gradeSlug}
                  onChange={(e) => setGradeSlug(e.target.value)}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                >
                  {grades.map((g) => (
                    <option key={g.slug} value={g.slug}>
                      {tr(g, "name")}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder={
                    lang === "ar" ? "اسم الشعبة (مثلاً: شعبة ب)" : "Section name (e.g. Section B)"
                  }
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={sectionCode}
                  onChange={(e) => setSectionCode(e.target.value)}
                  placeholder={lang === "ar" ? "رمز الرابط (مثلاً: b)" : "URL code (e.g. b)"}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value as any)}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                >
                  <option value="">{lang === "ar" ? "بدون فرع" : "No branch"}</option>
                  <option value="scientific">{t("branch.scientific")}</option>
                  <option value="literary">{t("branch.literary")}</option>
                </select>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    placeholder={lang === "ar" ? "القاعة / ملاحظات" : "Room / notes"}
                    className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gold px-4 py-2 text-sm font-bold text-navy hover:opacity-90 disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    {lang === "ar" ? "حفظ" : "Save"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
        {stages.map((stage) => {
          const list = grades.filter((g) => g.stage === stage.id);
          if (!list.length) return null;
          return (
            <section key={stage.id}>
              <h2 className="gold-underline mb-6 text-xl">{stage.title}</h2>
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((g) => {
                  const Icon = iconFor(g.icon);
                  return (
                    <li key={g.id}>
                      <Link
                        to="/$lang/grades/$grade"
                        params={{ lang, grade: g.slug }}
                        className="group flex h-full flex-col rounded-2xl border bg-card p-6 shadow-soft transition-colors hover:border-navy"
                      >
                        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-navy text-gold">
                          <Icon className="h-6 w-6" aria-hidden />
                        </span>
                        <h3 className="mt-4 text-xl">{tr(g, "name")}</h3>
                        {tr(g, "description") && (
                          <p className="mt-2 flex-1 text-sm">{tr(g, "description")}</p>
                        )}
                        <div className="mt-5 flex items-center justify-between">
                          <span className="text-sm font-semibold text-navy">
                            {n(g.classes.length)} {t("grades.classes")}
                          </span>
                          <PillArrow />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
