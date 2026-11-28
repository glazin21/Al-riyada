import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Award, GraduationCap, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { honorQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, saveQuickEdits, uploadQuickImage } from "@/lib/quick-api";
import { QuickImageButton } from "@/components/site/QuickImageButton";
import { pageSeo } from "@/lib/seo";
import { EmptyState, PageHeader } from "@/components/site/ui";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { isRealImage } from "@/lib/site";

export const Route = createFileRoute("/$lang/honor")({
  loader: ({ context }) => context.queryClient.ensureQueryData(honorQuery),
  head: (ctx) => pageSeo(ctx, "honor"),
  component: HonorPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const CIRCLES = ["bg-gold", "bg-light-gold", "bg-navy"];

function HonorPage() {
  const { data } = useSuspenseQuery(honorQuery);
  const { t, tr, lang } = useI18n();
  const { session } = useSession();
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const photoRef = useRef<HTMLInputElement>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [gradeLabel, setGradeLabel] = useState("");
  const [achievement, setAchievement] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const roles = me?.roles || [];
  const canManageHonor = Boolean(
    session &&
    (roles.includes("developer" as any) ||
      roles.includes("deputy" as any) ||
      roles.includes("principal" as any) ||
      roles.includes("homeroom_teacher" as any) ||
      roles.includes("teacher" as any) ||
      me?.fullTier === 5),
  );

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      toast.error(lang === "ar" ? "يرجى إدخال اسم الطالب" : "Student name is required");
      return;
    }
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      let photoUrl: string | null = null;
      if (photoFile) {
        photoUrl = await uploadQuickImage(photoFile, token);
      }
      const newEntry = {
        id: `hon_${Date.now()}`,
        first_name_ar: studentName.trim(),
        first_name_en: studentName.trim(),
        grade_label_ar: gradeLabel.trim() || "طالب متفوق",
        grade_label_en: gradeLabel.trim() || "Honor Student",
        achievement_ar: achievement.trim() || "تفوق دراسي",
        achievement_en: achievement.trim() || "Academic Excellence",
        photo_url: photoUrl,
        sort: data.length + 1,
      };
      await saveQuickEdits({ honorEdits: [newEntry, ...data] }, token);
      toast.success(
        lang === "ar" ? "تمت إضافة الطالب إلى لوحة الشرف" : "Student added to Honor Board",
      );
      setStudentName("");
      setGradeLabel("");
      setAchievement("");
      setPhotoFile(null);
      if (photoRef.current) photoRef.current.value = "";
      setShowAdd(false);
      await queryClient.invalidateQueries({ queryKey: ["honor"] });
      await queryClient.invalidateQueries({ queryKey: ["home"] });
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل الحفظ" : "Save failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    if (
      !window.confirm(
        lang === "ar" ? "هل تريد إزالة هذا الطالب من لوحة الشرف؟" : "Remove this student?",
      )
    )
      return;
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      await saveQuickEdits({ honorEdits: data.filter((item) => item.id !== id) }, token);
      toast.success(lang === "ar" ? "تمت إزالة الطالب" : "Student removed");
      await queryClient.invalidateQueries({ queryKey: ["honor"] });
      await queryClient.invalidateQueries({ queryKey: ["home"] });
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل الحذف" : "Delete failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={t("honor.title")} intro={t("honor.intro")} />
      <div className="container-page py-10">
        {canManageHonor && (
          <div className="mb-8 rounded-2xl border-2 border-gold/50 bg-off-white p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-navy">
                  {lang === "ar"
                    ? "إدارة لوحة الشرف (المعلمين والإدارة)"
                    : "Manage Honor Board (Teachers & Admins)"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {lang === "ar"
                    ? "أضف الطلبة المتفوقين مباشرة ليظهروا في لوحة الشرف والصفحة الرئيسية."
                    : "Quickly add or update honor students to appear here and on the home page."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-bold text-gold hover:bg-deep"
              >
                <Plus className="h-4 w-4" />
                {lang === "ar" ? "إضافة طالب متفوق" : "Add Honor Student"}
              </button>
            </div>
            {showAdd && (
              <form
                onSubmit={handleAddStudent}
                className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t pt-4"
              >
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder={lang === "ar" ? "اسم الطالب الثلاثي" : "Student full name"}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={gradeLabel}
                  onChange={(e) => setGradeLabel(e.target.value)}
                  placeholder={
                    lang === "ar"
                      ? "الصف (مثلاً: السادس الإعدادي)"
                      : "Grade (e.g. Sixth Preparatory)"
                  }
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={achievement}
                  onChange={(e) => setAchievement(e.target.value)}
                  placeholder={lang === "ar" ? "الإنجاز / المعدل" : "Achievement"}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <div className="flex items-center gap-2">
                  <input
                    ref={photoRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                    className="w-full text-xs"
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
        {data.length === 0 ? (
          <EmptyState>{t("honor.empty")}</EmptyState>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.map((h) => (
              <li
                key={h.id}
                className="relative rounded-2xl border bg-card p-6 text-center shadow-soft"
              >
                <Award className="absolute end-4 top-4 h-5 w-5 text-gold" aria-hidden />
                {canManageHonor && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteStudent(h.id)}
                    aria-label={lang === "ar" ? "حذف" : "Delete"}
                    className="absolute start-3 top-3 rounded-full bg-destructive/10 p-1.5 text-destructive hover:bg-destructive hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="mx-auto flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 border-gold bg-navy text-gold">
                  {isRealImage(h.photo_url) ? (
                    <img
                      src={h.photo_url!}
                      alt={tr(h, "alt") || tr(h, "first_name")}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <GraduationCap className="h-12 w-12 text-gold" aria-hidden />
                  )}
                </div>
                {canManageHonor && (
                  <div className="mt-2 flex justify-center">
                    <QuickImageButton
                      allowTeacher
                      labelAr="تغيير الصورة"
                      labelEn="Photo"
                      onUploaded={async (url) => {
                        const token = resolveAuthToken(session);
                        const next = data.map((item) =>
                          item.id === h.id ? { ...item, photo_url: url } : item,
                        );
                        await saveQuickEdits({ honorEdits: next }, token);
                        await queryClient.invalidateQueries({ queryKey: ["honor"] });
                        await queryClient.invalidateQueries({ queryKey: ["home"] });
                      }}
                    />
                  </div>
                )}
                <h2 className="mt-4 text-xl">{tr(h, "first_name")}</h2>
                <p className="text-sm font-semibold text-navy">{tr(h, "grade_label")}</p>
                <p className="mt-2 text-sm">{tr(h, "achievement")}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
