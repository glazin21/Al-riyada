import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Edit2,
  List as ListIcon,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, schoolApiGet, schoolApiPost } from "@/lib/quick-api";
import { useI18n } from "@/lib/i18n/context";
import { pageSeo } from "@/lib/seo";
import { EmptyState, PageHeader } from "@/components/site/ui";
import { CardGridSkeleton, LoadErrorState } from "@/components/site/LoadingUI";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/exams")({
  validateSearch: (s: Record<string, unknown>): { grade?: string } => ({
    grade: typeof s.grade === "string" && /^[a-z0-9-]{1,80}$/.test(s.grade) ? s.grade : undefined,
  }),
  head: (ctx) => pageSeo(ctx, "exams"),
  component: ExamsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function baghdadMonth(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" })
    .format(new Date())
    .slice(0, 7);
}

function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function ExamsPage() {
  const { grade } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const { t, tr, date, time, site, lang, n } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const { data: me } = useMe();

  const roles = me?.roles || [];
  const isVerified = Boolean(session && (me?.status === "approved" || roles.length > 0));
  const isPrinOrDev = Boolean(
    roles.includes("developer" as any) ||
    roles.includes("deputy" as any) ||
    roles.includes("principal" as any),
  );
  const canManageAny = Boolean(
    isVerified &&
    (isPrinOrDev || roles.includes("teacher" as any) || roles.includes("homeroom_teacher" as any)),
  );
  const token = resolveAuthToken(session);

  const {
    data: examsRes,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["school-exams"],
    staleTime: 0,
    queryFn: () => schoolApiGet("exams"),
  });

  const { data: classesRes } = useQuery({
    queryKey: ["teacher-classes", session?.user?.id || ""],
    enabled: canManageAny,
    staleTime: 0,
    queryFn: () => schoolApiGet("teacher_classes", {}, token),
  });

  const exams: any[] = Array.isArray(examsRes?.exams) ? examsRes.exams : [];
  const teacherClasses: any[] = Array.isArray(classesRes?.classes) ? classesRes.classes : [];
  const allowedClassIds = new Set(teacherClasses.map((c) => c.id));

  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [calMonth, setCalMonth] = useState(baghdadMonth());
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [classId, setClassId] = useState("");
  const [subjectAr, setSubjectAr] = useState("");
  const [subjectEn, setSubjectEn] = useState("");
  const [examDate, setExamDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [room, setRoom] = useState("");
  const [notesAr, setNotesAr] = useState("");
  const [notesEn, setNotesEn] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedGrade = site.grades.find((g) => g.slug === grade);
  const filteredRows = selectedGrade
    ? exams.filter((e) => (e.grade_id || e.class_info?.grade_id) === selectedGrade.id)
    : exams;

  const canModifyExam = (ex: any) => {
    if (!canManageAny) return false;
    if (isPrinOrDev) return true;
    return Boolean(ex.class_id && allowedClassIds.has(ex.class_id));
  };

  const resetForm = () => {
    setEditingId(null);
    setClassId(teacherClasses[0]?.id || "");
    setSubjectAr("");
    setSubjectEn("");
    setExamDate("");
    setStartTime("");
    setEndTime("");
    setRoom("");
    setNotesAr("");
    setNotesEn("");
    setFormOpen(false);
  };

  const openAdd = () => {
    setEditingId(null);
    setClassId(teacherClasses[0]?.id || "");
    setSubjectAr("");
    setSubjectEn("");
    setExamDate("");
    setStartTime("");
    setEndTime("");
    setRoom("");
    setNotesAr("");
    setNotesEn("");
    setFormOpen(true);
  };

  const openEdit = (ex: any) => {
    setEditingId(ex.id);
    setClassId(ex.class_id || teacherClasses[0]?.id || "");
    setSubjectAr(ex.subject_ar || "");
    setSubjectEn(ex.subject_en || "");
    setExamDate(ex.exam_date || "");
    setStartTime(ex.start_time || "");
    setEndTime(ex.end_time || "");
    setRoom(ex.room || "");
    setNotesAr(ex.notes_ar || "");
    setNotesEn(ex.notes_en || "");
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!classId || !subjectAr.trim() || !examDate) return;
    const selectedCls = teacherClasses.find((c) => c.id === classId);
    setSaving(true);
    try {
      await schoolApiPost(
        {
          action: "save_exam",
          id: editingId || undefined,
          classId,
          gradeId: selectedCls?.grade_id || undefined,
          subjectAr: subjectAr.trim(),
          subjectEn: subjectEn.trim() || subjectAr.trim(),
          examDate,
          startTime: startTime || null,
          endTime: endTime || null,
          room: room.trim(),
          notesAr: notesAr.trim(),
          notesEn: notesEn.trim() || notesAr.trim(),
        },
        token,
      );
      toast.success(ar ? "تم حفظ الامتحان بنجاح" : "Exam saved");
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ["school-exams"] });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ الامتحان" : "Failed to save exam"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (examId: string) => {
    setSaving(true);
    try {
      await schoolApiPost({ action: "delete_exam", examId }, token);
      toast.success(ar ? "تم حذف الامتحان" : "Exam deleted");
      setConfirmDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ["school-exams"] });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حذف الامتحان" : "Failed to delete exam"));
    } finally {
      setSaving(false);
    }
  };

  // Group exams by Class & Section cleanly
  const gradeById = new Map(site.grades.map((g) => [g.id, g]));
  const classGroupsMap = new Map<string, { title: string; rows: any[] }>();
  for (const ex of filteredRows) {
    const cls = ex.class_info;
    const gInfo = cls?.grade || (ex.grade_id ? gradeById.get(ex.grade_id) : null);
    const key = ex.class_id || ex.grade_id || "general";
    const groupTitle = cls
      ? `${gInfo ? (ar ? gInfo.name_ar : gInfo.name_en) + " — " : ""}${ar ? cls.name_ar : cls.name_en}`
      : gInfo
        ? ar
          ? gInfo.name_ar
          : gInfo.name_en
        : t("exams.allGrades");
    if (!classGroupsMap.has(key)) {
      classGroupsMap.set(key, { title: groupTitle, rows: [] });
    }
    classGroupsMap.get(key)!.rows.push(ex);
  }
  const classGroups = Array.from(classGroupsMap.entries()).map(([key, val]) => ({
    key,
    title: val.title,
    rows: val.rows,
  }));

  // Calendar grid computation
  const [cy, cm] = calMonth.split("-").map(Number);
  const calFirst = new Date(Date.UTC(cy, cm - 1, 1));
  const daysInMonth = new Date(Date.UTC(cy, cm, 0)).getUTCDate();
  const lead = calFirst.getUTCDay();
  const cells: (string | null)[] = [
    ...Array(lead).fill(null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => `${calMonth}-${String(i + 1).padStart(2, "0")}`,
    ),
  ];
  while (cells.length % 7) cells.push(null);
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    date(new Date(Date.UTC(2024, 0, 7 + i, 12)), { weekday: "short" }),
  );

  return (
    <>
      <PageHeader title={t("exams.title")} intro={t("exams.intro")} />
      <div className="container-page py-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex max-w-xs flex-col gap-1.5 text-sm font-semibold text-navy">
              {t("exams.grade")}
              <select
                value={grade ?? ""}
                onChange={(e) => void navigate({ search: { grade: e.target.value || undefined } })}
                className="h-11 rounded-full border-2 border-navy bg-background px-4 font-normal"
              >
                <option value="">{t("exams.allGrades")}</option>
                {site.grades.map((g) => (
                  <option key={g.id} value={g.slug}>
                    {tr(g, "name")}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex rounded-full border-2 border-navy bg-background p-1">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${viewMode === "list" ? "bg-navy text-gold" : "text-navy"}`}
              >
                <ListIcon className="h-3.5 w-3.5" />
                {ar ? "عرض القائمة" : "List View"}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${viewMode === "calendar" ? "bg-navy text-gold" : "text-navy"}`}
              >
                <CalendarIcon className="h-3.5 w-3.5" />
                {ar ? "عرض التقويم" : "Calendar View"}
              </button>
            </div>
          </div>

          {canManageAny && (
            <button
              type="button"
              onClick={() => (formOpen ? resetForm() : openAdd())}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-bold text-gold hover:bg-deep"
            >
              {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {formOpen ? (ar ? "إلغاء" : "Cancel") : ar ? "+ إضافة امتحان" : "+ Add Exam"}
            </button>
          )}
        </div>

        {formOpen && canManageAny && (
          <form
            onSubmit={handleSave}
            className="mb-10 space-y-4 rounded-3xl border-2 border-gold/60 bg-off-white p-6 shadow-soft"
          >
            <h2 className="font-serif text-xl font-bold text-navy">
              {editingId
                ? ar
                  ? "تعديل موعد الامتحان"
                  : "Edit Exam"
                : ar
                  ? "إضافة امتحان جديد"
                  : "Add Exam"}
            </h2>

            {teacherClasses.length === 0 ? (
              <p className="rounded-xl bg-card p-4 text-sm text-navy">
                {ar
                  ? "لم يتم تكليفك بأي شعبة بعد. يجب إنشاء شعبة أو تكليفك بشعبة لإضافة الامتحانات."
                  : "No assigned classes found. Please create or get assigned to a class first."}
              </p>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "الصف والشعبة *" : "Class & Section *"}
                    </label>
                    <select
                      required
                      value={classId}
                      onChange={(e) => setClassId(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    >
                      {teacherClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.grade ? `${ar ? c.grade.name_ar : c.grade.name_en} — ` : ""}
                          {ar ? c.name_ar : c.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "المادة الدراسية (عربي) *" : "Subject (Arabic) *"}
                    </label>
                    <input
                      type="text"
                      required
                      value={subjectAr}
                      onChange={(e) => setSubjectAr(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "المادة (إنجليزي - اختياري)" : "Subject (English - optional)"}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={subjectEn}
                      onChange={(e) => setSubjectEn(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "تاريخ الامتحان *" : "Exam Date *"}
                    </label>
                    <input
                      type="date"
                      required
                      value={examDate}
                      onChange={(e) => setExamDate(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "وقت البدء" : "Start Time"}
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "وقت الانتهاء" : "End Time"}
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "القاعة" : "Room"}
                    </label>
                    <input
                      type="text"
                      value={room}
                      onChange={(e) => setRoom(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "ملاحظات (عربي)" : "Notes (Arabic)"}
                    </label>
                    <input
                      type="text"
                      value={notesAr}
                      onChange={(e) => setNotesAr(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "ملاحظات (إنجليزي)" : "Notes (English)"}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={notesEn}
                      onChange={(e) => setNotesEn(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border px-4 py-2 text-sm font-semibold text-navy"
                  >
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-navy px-6 py-2 text-sm font-bold text-gold hover:bg-deep disabled:opacity-50"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {ar ? "حفظ الامتحان" : "Save Exam"}
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {isLoading && exams.length === 0 ? (
          <CardGridSkeleton count={3} columns={2} />
        ) : isError ? (
          <LoadErrorState ar={ar} onRetry={() => void refetch()} />
        ) : filteredRows.length === 0 ? (
          <EmptyState>{ar ? "لا توجد امتحانات مجدولة بعد" : "No exams scheduled yet"}</EmptyState>
        ) : viewMode === "calendar" ? (
          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCalMonth((m) => shiftMonth(m, -1))}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-navy text-navy hover:bg-navy hover:text-primary-foreground"
                aria-label={t("events.prevMonth")}
              >
                <ChevronRight className="h-5 w-5 rotate-180 flip-rtl" aria-hidden />
              </button>
              <h2 className="text-xl font-bold text-navy">
                {date(calFirst, { month: "long", year: "numeric" })}
              </h2>
              <button
                type="button"
                onClick={() => setCalMonth((m) => shiftMonth(m, 1))}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-navy text-gold"
                aria-label={t("events.nextMonth")}
              >
                <ChevronLeft className="h-5 w-5 rotate-180 flip-rtl" aria-hidden />
              </button>
            </div>
            <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
              <div className="grid grid-cols-7 bg-navy text-center text-xs font-semibold text-primary-foreground">
                {weekdays.map((w) => (
                  <div key={w} className="py-2">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {cells.map((d, i) => {
                  const dayExams = d ? filteredRows.filter((e) => e.exam_date === d) : [];
                  return (
                    <div
                      key={i}
                      className={`min-h-20 border-b border-e p-1.5 text-xs md:min-h-28 ${d ? "" : "bg-off-white"} ${(i + 1) % 7 === 0 ? "border-e-0" : ""}`}
                    >
                      {d && (
                        <>
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full font-semibold text-navy">
                            {n(Number(d.slice(8)))}
                          </span>
                          <div className="mt-1 space-y-1">
                            {dayExams.map((ex) => (
                              <div
                                key={ex.id}
                                className="rounded bg-light-gold px-1.5 py-0.5 text-[11px] font-semibold text-navy"
                                title={`${tr(ex, "subject")}${ex.room ? ` (${ex.room})` : ""}`}
                              >
                                <div className="truncate">{tr(ex, "subject")}</div>
                                {ex.class_info && (
                                  <div className="truncate text-[10px] opacity-80">
                                    {ar ? ex.class_info.name_ar : ex.class_info.name_en}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-10">
            {classGroups.map((g) => (
              <section key={g.key}>
                <h2 className="gold-underline mb-5 text-xl">{g.title}</h2>
                <div className="overflow-x-auto rounded-2xl border bg-card shadow-soft">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="bg-navy text-primary-foreground">
                      <tr>
                        <th className="px-4 py-3 text-start font-semibold">{t("exams.date")}</th>
                        <th className="px-4 py-3 text-start font-semibold">{t("exams.subject")}</th>
                        <th className="px-4 py-3 text-start font-semibold">{t("exams.time")}</th>
                        <th className="px-4 py-3 text-start font-semibold">
                          {ar ? "القاعة" : "Room"}
                        </th>
                        <th className="px-4 py-3 text-start font-semibold">{t("exams.notes")}</th>
                        {canManageAny && (
                          <th className="px-4 py-3 text-end font-semibold">
                            {ar ? "إجراءات" : "Actions"}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((e) => (
                        <tr key={e.id} className="border-t odd:bg-background even:bg-off-white">
                          <td className="px-4 py-3 font-semibold text-navy">
                            <time dateTime={e.exam_date}>
                              {date(e.exam_date, {
                                weekday: "long",
                                day: "numeric",
                                month: "long",
                              })}
                            </time>
                          </td>
                          <td className="px-4 py-3 font-medium">{tr(e, "subject")}</td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {e.start_time
                              ? `${time(e.start_time)}${e.end_time ? ` – ${time(e.end_time)}` : ""}`
                              : "—"}
                          </td>
                          <td className="px-4 py-3">{e.room || "—"}</td>
                          <td className="px-4 py-3">{tr(e, "notes") || "—"}</td>
                          {canManageAny && (
                            <td className="px-4 py-3 text-end">
                              {canModifyExam(e) ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEdit(e)}
                                    className="rounded-lg border p-1.5 text-navy hover:bg-card"
                                    aria-label={ar ? "تعديل" : "Edit"}
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </button>
                                  {confirmDeleteId === e.id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => void handleDelete(e.id)}
                                        className="rounded-lg bg-destructive px-2 py-1 text-[11px] font-bold text-white"
                                      >
                                        {ar ? "تأكيد" : "Confirm"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="rounded-lg border px-2 py-1 text-[11px]"
                                      >
                                        {ar ? "لا" : "No"}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(e.id)}
                                      className="rounded-lg border p-1.5 text-destructive hover:bg-destructive/10"
                                      aria-label={ar ? "حذف" : "Delete"}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
