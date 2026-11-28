import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Award,
  CalendarDays,
  Edit2,
  Image as ImageIcon,
  Loader2,
  Mail,
  Plus,
  Trash2,
  Upload,
  UserCheck,
  UserRound,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import {
  adminSecurityPost,
  resolveAuthToken,
  schoolApiGet,
  schoolApiPost,
  uploadQuickImage,
} from "@/lib/quick-api";
import { isAdminOrAbove, type ClassRoleAssignment } from "@/lib/permissions";
import { RoleBadges } from "@/components/site/RoleBadges";
import { Markdown } from "@/components/site/Markdown";
import { EmptyState, PageHeader } from "@/components/site/ui";
import { iconFor } from "@/components/site/icons";
import { isRealImage } from "@/lib/site";
import { ClassChatBox } from "@/components/site/ClassChatBox";

export function ClassHubView({
  data,
  onRefresh,
}: {
  data: any;
  onRefresh: () => Promise<void> | void;
}) {
  const { t, tr, lang, time, date } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const scheduleInputRef = useRef<HTMLInputElement>(null);

  const cls = data?.cls;
  const periods = data?.periods || [];
  const slots = data?.slots || [];
  const posts = data?.posts || [];
  const initialMeta = data?.classMeta || {};

  const [scheduleUrl, setScheduleUrl] = useState<string>(initialMeta.schedule_image_url || "");
  const [canManage, setCanManage] = useState(false);
  const [canAssignMonitors, setCanAssignMonitors] = useState(false);
  const [monitors, setMonitors] = useState<
    Array<{ userId: string; name: string; role: "monitor"; assignment: ClassRoleAssignment }>
  >([]);
  const [representatives, setRepresentatives] = useState<
    Array<{ userId: string; name: string; role: "representative"; assignment: ClassRoleAssignment }>
  >([]);
  const [maxMonitors, setMaxMonitors] = useState(1);
  const [maxRepresentatives, setMaxRepresentatives] = useState(1);
  const [monitorBusy, setMonitorBusy] = useState(false);
  const [teacherEmails, setTeacherEmails] = useState<string[]>(initialMeta.teacher_emails || []);
  const [studentsInClass, setStudentsInClass] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [showRosterPanel, setShowRosterPanel] = useState(false);

  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [busySchedule, setBusySchedule] = useState(false);

  // Add / Edit Subject state
  const [showSubForm, setShowSubForm] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subNameAr, setSubNameAr] = useState("");
  const [subNameEn, setSubNameEn] = useState("");
  const [subTeacher, setSubTeacher] = useState("");
  const [subRoom, setSubRoom] = useState("");
  const [subHours, setSubHours] = useState("");
  const [subBusy, setSubBusy] = useState(false);

  // Roster inputs
  const [assignTeacherEmail, setAssignTeacherEmail] = useState("");
  const [assignStudentId, setAssignStudentId] = useState("");
  const [rosterBusy, setRosterBusy] = useState(false);

  const isPrinOrDev = Boolean(
    session &&
    (isAdminOrAbove(me?.role) ||
      me?.roles?.includes("developer" as any) ||
      me?.roles?.includes("deputy" as any) ||
      me?.roles?.includes("principal" as any) ||
      me?.roles?.includes("admin" as any) ||
      me?.fullTier === 5 ||
      (me?.tier ?? 0) >= 4),
  );

  const loadMeta = useCallback(async () => {
    if (!cls?.id) return;
    try {
      const token = resolveAuthToken(session);
      const res = await schoolApiGet("class_meta", { classId: cls.id }, token || undefined);
      setScheduleUrl(res.schedule_image_url || "");
      setCanManage(Boolean(res.canManage));
      setCanAssignMonitors(Boolean(res.canAssignMonitors));
      setMonitors(Array.isArray(res.monitors) ? res.monitors : []);
      setRepresentatives(Array.isArray(res.representatives) ? res.representatives : []);
      if (typeof res.maxMonitors === "number") setMaxMonitors(res.maxMonitors);
      if (typeof res.maxRepresentatives === "number") setMaxRepresentatives(res.maxRepresentatives);
      setTeacherEmails(Array.isArray(res.teacher_emails) ? res.teacher_emails : []);
      setStudentsInClass(Array.isArray(res.studentsInClass) ? res.studentsInClass : []);
    } catch {
      // keep initial SSR meta
    }
  }, [cls?.id, session]);

  useEffect(() => {
    setScheduleUrl(initialMeta.schedule_image_url || "");
    void loadMeta();
  }, [loadMeta, initialMeta.schedule_image_url]);

  const loadAllUsers = async () => {
    if (!isPrinOrDev) return;
    try {
      const token = resolveAuthToken(session);
      const res = await schoolApiGet("users_light", {}, token);
      setAllUsers(Array.isArray(res.users) ? res.users : []);
    } catch {
      // ignore
    }
  };

  // Class or Section does not exist -> clean empty message, never raw 404
  if (!cls) {
    return (
      <div className="container-page py-20 text-center max-w-xl space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold bg-navy text-gold">
          <Users className="h-8 w-8" />
        </div>
        <h1 className="text-3xl font-bold text-navy">
          {ar ? "الصف أو الشعبة غير موجودة" : "Class Not Found"}
        </h1>
        <p className="text-muted-foreground">
          {ar
            ? "لم يتم العثور على هذه الشعبة في قاعدة البيانات، ربما تم حذفها أو لم يتم إنشاؤها بعد."
            : "This class or section could not be found. It may have been removed or not created yet."}
        </p>
        <div className="flex justify-center gap-3">
          <Link
            to="/$lang/grades"
            params={{ lang }}
            className="inline-flex items-center gap-2 rounded-full bg-navy px-6 py-2.5 text-sm font-bold text-gold hover:bg-deep"
          >
            <ArrowLeft className="h-4 w-4 flip-rtl" />
            {ar ? "العودة إلى الصفوف والشعب" : "Back to Grades & Classes"}
          </Link>
        </div>
      </div>
    );
  }

  const handleScheduleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusySchedule(true);
    try {
      const token = resolveAuthToken(session);
      const uploadedUrl = await uploadQuickImage(file, token);
      await schoolApiPost(
        { action: "set_schedule_image", classId: cls.id, imageUrl: uploadedUrl },
        token,
      );
      setScheduleUrl(uploadedUrl);
      toast.success(ar ? "تم رفع صورة الجدول وحفظها بنجاح" : "Schedule image saved");
      await queryClient.invalidateQueries({ queryKey: ["class"] });
      await queryClient.invalidateQueries({ queryKey: ["class-gs"] });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل رفع صورة الجدول" : "Failed to upload schedule"));
    } finally {
      setBusySchedule(false);
      if (scheduleInputRef.current) scheduleInputRef.current.value = "";
    }
  };

  const handleDeleteSchedule = async () => {
    if (
      !window.confirm(
        ar ? "هل تريد حذف صورة الجدول الدراسي؟" : "Delete the daily schedule picture?",
      )
    )
      return;
    setBusySchedule(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost({ action: "set_schedule_image", classId: cls.id, imageUrl: "" }, token);
      setScheduleUrl("");
      toast.success(ar ? "تم حذف صورة الجدول" : "Schedule picture deleted");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحذف" : "Delete failed"));
    } finally {
      setBusySchedule(false);
    }
  };

  const handleSaveSubject = async (e: FormEvent) => {
    e.preventDefault();
    if (!subNameAr.trim()) return;
    setSubBusy(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        {
          action: "save_subject",
          id: editingSubjectId || undefined,
          classId: cls.id,
          nameAr: subNameAr.trim(),
          nameEn: subNameEn.trim() || subNameAr.trim(),
          teacherName: subTeacher.trim(),
          room: subRoom.trim(),
          weeklyHours: subHours ? Number(subHours) : undefined,
        },
        token,
      );
      toast.success(ar ? "تم حفظ المادة الدراسية بنجاح" : "Subject saved");
      setEditingSubjectId(null);
      setSubNameAr("");
      setSubNameEn("");
      setSubTeacher("");
      setSubRoom("");
      setSubHours("");
      setShowSubForm(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ المادة" : "Failed to save subject"));
    } finally {
      setSubBusy(false);
    }
  };

  const handleDeleteSubject = async (subjectId: string) => {
    if (!window.confirm(ar ? "هل تريد حذف هذه المادة نهائياً؟" : "Delete this subject permanently?"))
      return;
    setSubBusy(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost({ action: "delete_subject", classId: cls.id, subjectId }, token);
      toast.success(ar ? "تم حذف المادة" : "Subject deleted");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حذف المادة" : "Failed to delete subject"));
    } finally {
      setSubBusy(false);
    }
  };

  const handleAddTeacherEmail = async (e: FormEvent) => {
    e.preventDefault();
    const clean = assignTeacherEmail.trim().toLowerCase();
    if (!clean) return;
    setRosterBusy(true);
    try {
      const token = resolveAuthToken(session);
      const nextEmails = Array.from(new Set([...teacherEmails, clean]));
      const matchingUser = allUsers.find((u) => u.email?.toLowerCase() === clean);
      await schoolApiPost(
        {
          action: "assign_class_members",
          classId: cls.id,
          gradeId: cls.grade?.id,
          teacherEmails: nextEmails,
          ...(matchingUser ? { teacherIds: [matchingUser.id] } : {}),
        },
        token,
      );
      setAssignTeacherEmail("");
      toast.success(ar ? "تم تكليف المدرس بهذه الشعبة" : "Teacher assigned to class");
      await loadMeta();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل التعيين" : "Assign failed"));
    } finally {
      setRosterBusy(false);
    }
  };

  const handleAssignStudent = async () => {
    if (!assignStudentId) return;
    setRosterBusy(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        {
          action: "assign_class_members",
          classId: cls.id,
          gradeId: cls.grade?.id,
          studentIds: [assignStudentId],
        },
        token,
      );
      setAssignStudentId("");
      toast.success(ar ? "تمت إضافة الطالب إلى الشعبة" : "Student assigned to class");
      await loadMeta();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الإضافة" : "Assign failed"));
    } finally {
      setRosterBusy(false);
    }
  };

  const handleRemoveStudent = async (uid: string) => {
    setRosterBusy(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        { action: "assign_class_members", classId: cls.id, removeStudentId: uid },
        token,
      );
      toast.success(ar ? "تمت إزالة الطالب من الشعبة" : "Student removed from class");
      await loadMeta();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الإزالة" : "Remove failed"));
    } finally {
      setRosterBusy(false);
    }
  };

  const handleSaveLeaderLimits = async (e: FormEvent) => {
    e.preventDefault();
    setMonitorBusy(true);
    try {
      const token = resolveAuthToken(session);
      await adminSecurityPost(
        {
          action: "update_class_role_limits",
          classId: cls.id,
          maxMonitors,
          maxRepresentatives,
        },
        token,
      );
      toast.success(ar ? "تم حفظ الحد الأقصى للمراقبين والممثلين" : "Class role limits saved");
      await loadMeta();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحفظ" : "Save failed"));
    } finally {
      setMonitorBusy(false);
    }
  };

  const subjects = cls.subjects || [];
  const subjectById = new Map<string, any>(subjects.map((s: any) => [s.id, s]));
  const days = [0, 1, 2, 3, 4] as const;
  const dayKey = (d: number) => `days.${d}` as "days.0";
  const cell = (day: number, periodId: string) =>
    slots.find((s: any) => s.day === day && s.period_id === periodId);

  return (
    <>
      <PageHeader title={tr(cls, "name")} intro={tr(cls, "description")}>
        {cls.grade && (
          <Link
            to="/$lang/grades/$grade"
            params={{ lang, grade: cls.grade.slug }}
            className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline"
          >
            <ArrowLeft className="h-4 w-4 flip-rtl" aria-hidden /> {tr(cls.grade, "name")}
          </Link>
        )}
      </PageHeader>

      <div className="container-page space-y-12 py-10">
        {/* Principal / Developer Class Members & Teacher Assignment */}
        {isPrinOrDev && (
          <section className="rounded-2xl border-2 border-gold/50 bg-off-white p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-navy flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-gold" />
                  {ar ? "إدارة مدرسي وطلبة الشعبة" : "Manage Class Teachers & Students"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {ar
                    ? "حدّد المدرسين المسؤولين عن هذه الشعبة وأضف الطلبة المعتمدين لقراءة وكتابة محادثتها."
                    : "Assign teachers who can manage subjects/chat and enroll verified students in this section."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowRosterPanel((v) => !v);
                  if (!allUsers.length) void loadAllUsers();
                }}
                className="rounded-full bg-navy px-4 py-2 text-xs font-bold text-gold hover:bg-deep"
              >
                {showRosterPanel
                  ? ar
                    ? "إغلاق"
                    : "Close"
                  : ar
                    ? "تعيين الأعضاء"
                    : "Assign Members"}
              </button>
            </div>

            {showRosterPanel && (
              <div className="mt-4 grid gap-6 border-t pt-4 md:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-navy block">
                    {ar ? "إضافة مدرس مسؤول (عبر البريد الإلكتروني)" : "Assign Teacher by Email"}
                  </label>
                  <form onSubmit={handleAddTeacherEmail} className="flex gap-2">
                    <input
                      type="email"
                      dir="ltr"
                      value={assignTeacherEmail}
                      onChange={(e) => setAssignTeacherEmail(e.target.value)}
                      placeholder="teacher@school.edu.iq"
                      className="flex-1 rounded-xl border bg-background px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={rosterBusy}
                      className="rounded-xl bg-gold px-4 py-2 text-xs font-bold text-navy"
                    >
                      {ar ? "تكليف" : "Assign"}
                    </button>
                  </form>
                  {teacherEmails.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {teacherEmails.map((em) => (
                        <span
                          key={em}
                          className="rounded-full bg-navy/10 px-2.5 py-0.5 text-xs text-navy"
                        >
                          {em}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-navy block">
                    {ar ? "إضافة طالب معتمد للشعبة" : "Assign Student to Class"}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={assignStudentId}
                      onChange={(e) => setAssignStudentId(e.target.value)}
                      className="flex-1 rounded-xl border bg-background px-3 py-2 text-xs"
                    >
                      <option value="">{ar ? "اختر حساباً…" : "Select account…"}</option>
                      {allUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name || u.email} ({u.email})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={rosterBusy || !assignStudentId}
                      onClick={() => void handleAssignStudent()}
                      className="rounded-xl bg-navy px-4 py-2 text-xs font-bold text-gold disabled:opacity-40"
                    >
                      {ar ? "إضافة" : "Add"}
                    </button>
                  </div>
                  {studentsInClass.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {studentsInClass.map((st) => (
                        <span
                          key={st.id}
                          className="inline-flex items-center gap-1 rounded-full bg-background border px-2.5 py-0.5 text-xs text-navy"
                        >
                          {[st.first_name, st.last_name].filter(Boolean).join(" ") ||
                            st.id.slice(0, 6)}
                          <button
                            type="button"
                            onClick={() => void handleRemoveStudent(st.id)}
                            className="text-destructive hover:opacity-70"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Class Monitor & Representative Read-Only Badges + Per-Class Limit Settings */}
        {(monitors.length > 0 || representatives.length > 0 || canAssignMonitors) && (
          <section
            data-testid="class-leaders-section"
            className="rounded-2xl border border-gold/50 bg-card p-5 shadow-soft space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-bold text-navy flex items-center gap-2">
                <Award className="h-5 w-5 text-gold" />
                {ar ? "مراقب وممثل الشعبة" : "Class Monitor & Representative"}
              </h2>
              <span className="text-xs text-muted-foreground">
                {ar
                  ? `الحد الأقصى: ${maxMonitors} مراقب · ${maxRepresentatives} ممثل`
                  : `Limit: ${maxMonitors} monitor · ${maxRepresentatives} representative`}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {[...monitors, ...representatives].length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {ar
                    ? "لم يتم تعيين مراقب أو ممثل لهذه الشعبة بعد."
                    : "No monitor or representative assigned yet."}
                </p>
              ) : (
                [...monitors, ...representatives].map((entry) => (
                  <div
                    key={`${entry.role}-${entry.userId}`}
                    className="inline-flex items-center gap-2 rounded-full border border-gold/60 bg-off-white px-3 py-1.5 text-xs"
                  >
                    <span className="font-bold text-navy">{entry.name}</span>
                    <RoleBadges
                      classRole={{
                        ...entry.assignment,
                        gradeNameAr: entry.assignment.gradeNameAr || cls.grade?.name_ar || "",
                        gradeNameEn: entry.assignment.gradeNameEn || cls.grade?.name_en || "",
                        sectionNameAr: entry.assignment.sectionNameAr || cls.name_ar || "",
                        sectionNameEn: entry.assignment.sectionNameEn || cls.name_en || "",
                      }}
                      ar={ar}
                    />
                  </div>
                ))
              )}
            </div>

            {canAssignMonitors && (
              <div className="flex flex-wrap items-end justify-between gap-4 border-t pt-4">
                <form onSubmit={handleSaveLeaderLimits} className="space-y-2">
                  <label className="text-xs font-bold text-navy block">
                    {ar ? "الحد الأقصى في هذه الشعبة" : "Max per Class Section"}
                  </label>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="flex items-center gap-1.5">
                      <span>{ar ? "مراقبين:" : "Monitors:"}</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={maxMonitors}
                        onChange={(e) => setMaxMonitors(Number(e.target.value) || 1)}
                        className="w-16 rounded-xl border bg-background px-2 py-1.5 text-navy"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span>{ar ? "ممثلين:" : "Reps:"}</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={maxRepresentatives}
                        onChange={(e) => setMaxRepresentatives(Number(e.target.value) || 1)}
                        className="w-16 rounded-xl border bg-background px-2 py-1.5 text-navy"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={monitorBusy}
                      className="rounded-xl border border-gold bg-light-gold/50 px-3 py-1.5 font-bold text-navy hover:bg-gold"
                    >
                      {ar ? "حفظ الحد" : "Save Limit"}
                    </button>
                  </div>
                </form>
                <p className="text-[11px] text-muted-foreground">
                  {ar
                    ? "يتم تعيين أو إزالة مراقب وممثل الشعبة حصراً من لوحة الأدوار (ترقية الحسابات)."
                    : "Assigning or removing monitors and representatives is managed exclusively from the Roles panel (Upgrade accounts)."}
                </p>
              </div>
            )}
          </section>
        )}

        {cls.supervisor && (
          <section className="flex flex-wrap items-center gap-4 rounded-2xl border bg-off-white p-5">
            {isRealImage(cls.supervisor.photo_url) ? (
              <img
                src={cls.supervisor.photo_url!}
                alt=""
                className="h-16 w-16 rounded-full border-2 border-gold bg-navy object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-gold bg-navy text-gold">
                <UserRound className="h-7 w-7" aria-hidden />
              </div>
            )}
            <div className="flex-1">
              <p className="text-xs font-semibold text-gray-text">{t("class.supervisor")}</p>
              <p className="font-serif text-lg font-bold text-navy">{tr(cls.supervisor, "name")}</p>
              <p className="text-sm">{tr(cls.supervisor, "title")}</p>
            </div>
            {cls.supervisor.email && (
              <a
                href={`mailto:${cls.supervisor.email}`}
                dir="ltr"
                className="inline-flex items-center gap-2 rounded-full border-2 border-navy px-4 py-2 text-sm font-semibold text-navy hover:bg-navy hover:text-primary-foreground"
              >
                <Mail className="h-4 w-4" aria-hidden /> {cls.supervisor.email}
              </a>
            )}
          </section>
        )}

        {/* 1. Daily Class Schedule Picture (الجدول الدراسي اليومي) with Zoom */}
        <section>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="gold-underline text-2xl flex items-center gap-2">
              <CalendarDays className="h-6 w-6 text-gold" aria-hidden />
              {ar ? "الجدول الدراسي اليومي" : "Daily Class Schedule"}
            </h2>
            {canManage && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={scheduleInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleScheduleFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={busySchedule}
                  onClick={() => scheduleInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-xs font-bold text-gold hover:bg-deep disabled:opacity-50"
                >
                  {busySchedule ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {scheduleUrl
                    ? ar
                      ? "استبدال صورة الجدول"
                      : "Replace Schedule"
                    : ar
                      ? "رفع صورة الجدول"
                      : "Upload Schedule"}
                </button>
                {scheduleUrl && (
                  <button
                    type="button"
                    disabled={busySchedule}
                    onClick={() => void handleDeleteSchedule()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-destructive/40 px-3 py-2 text-xs font-bold text-destructive hover:bg-destructive hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {ar ? "حذف الصورة" : "Delete"}
                  </button>
                )}
              </div>
            )}
          </div>

          {scheduleUrl ? (
            <div className="overflow-hidden rounded-3xl border-2 border-gold bg-card p-3 shadow-soft">
              <button
                type="button"
                onClick={() => {
                  setZoomScale(1);
                  setZoomOpen(true);
                }}
                className="group relative block w-full overflow-hidden rounded-2xl bg-off-white"
              >
                <img
                  src={scheduleUrl}
                  alt={ar ? "صورة الجدول الدراسي اليومي" : "Daily Class Schedule"}
                  className="mx-auto max-h-[520px] w-full object-contain transition-transform group-hover:scale-[1.01]"
                />
                <span className="absolute bottom-3 end-3 inline-flex items-center gap-1.5 rounded-full bg-navy/90 px-3 py-1.5 text-xs font-bold text-gold shadow">
                  <ZoomIn className="h-4 w-4" />
                  {ar ? "اضغط للتكبير" : "Click to Zoom"}
                </span>
              </button>
            </div>
          ) : (
            <div className="rounded-3xl border-2 border-dashed border-gold/60 bg-navy/95 p-8 text-center text-primary-foreground shadow-soft">
              <ImageIcon className="mx-auto mb-3 h-10 w-10 text-gold" />
              <p className="font-serif text-lg font-bold text-gold">
                {ar ? "لم يتم رفع صورة الجدول الدراسي بعد" : "No Schedule Picture Yet"}
              </p>
              <p className="mt-1 text-xs text-primary-foreground/80">
                {canManage
                  ? ar
                    ? "يمكنك رفع صورة جدول الحصص اليومي ليظهر للطلبة بوضوح."
                    : "Upload the class schedule picture so students can view and zoom it."
                  : ar
                    ? "سيقوم مدرس الشعبة أو الإدارة برفع صورة الجدول قريباً."
                    : "Your teacher or school administration will upload the schedule shortly."}
              </p>
            </div>
          )}

          {/* Optional structured weekly grid if rows exist */}
          {periods.length > 0 && slots.length > 0 && (
            <div className="mt-6 overflow-x-auto rounded-2xl border bg-card shadow-soft">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-navy text-primary-foreground">
                  <tr>
                    <th className="px-3 py-3 text-start font-semibold">{t("class.period")}</th>
                    {days.map((d) => (
                      <th key={d} className="px-3 py-3 text-start font-semibold">
                        {t(dayKey(d))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {periods.map((p: any) => (
                    <tr key={p.id} className="border-t odd:bg-background even:bg-off-white">
                      <td className="px-3 py-3 font-semibold text-navy whitespace-nowrap">
                        <div>{tr(p, "name")}</div>
                        <div className="text-xs font-normal">
                          {time(p.start_time)} – {time(p.end_time)}
                        </div>
                      </td>
                      {days.map((d) => {
                        const slot = cell(d, p.id);
                        const sub = slot ? subjectById.get(slot.subject_id) : undefined;
                        return (
                          <td key={d} className="px-3 py-3">
                            {sub ? (
                              <Link
                                to="/$lang/subjects/$id"
                                params={{ lang, id: sub.id }}
                                className="font-semibold text-navy hover:underline"
                              >
                                {tr(sub, "name")}
                              </Link>
                            ) : (
                              <span>—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 2. Subjects (المواد الدراسية) */}
        <section>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="gold-underline text-2xl">{t("class.subjects")}</h2>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingSubjectId(null);
                  setSubNameAr("");
                  setSubNameEn("");
                  setSubTeacher("");
                  setSubRoom("");
                  setSubHours("");
                  setShowSubForm((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-xs font-bold text-gold hover:bg-deep"
              >
                <Plus className="h-4 w-4" />
                {ar ? "إضافة مادة دراسية" : "Add Subject"}
              </button>
            )}
          </div>

          {canManage && showSubForm && (
            <form
              onSubmit={handleSaveSubject}
              className="mb-6 grid gap-3 rounded-2xl border-2 border-gold/60 bg-off-white p-5 sm:grid-cols-2 lg:grid-cols-5"
            >
              <input
                type="text"
                required
                value={subNameAr}
                onChange={(e) => setSubNameAr(e.target.value)}
                placeholder={ar ? "اسم المادة (مثلاً: الرياضيات)" : "Subject name (Arabic)"}
                className="rounded-xl border bg-background px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={subNameEn}
                onChange={(e) => setSubNameEn(e.target.value)}
                placeholder={ar ? "الاسم بالإنجليزية (اختياري)" : "Subject name (English)"}
                className="rounded-xl border bg-background px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={subTeacher}
                onChange={(e) => setSubTeacher(e.target.value)}
                placeholder={ar ? "اسم مدرس المادة" : "Teacher name"}
                className="rounded-xl border bg-background px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                max={20}
                value={subHours}
                onChange={(e) => setSubHours(e.target.value)}
                placeholder={ar ? "عدد الحصص أسبوعياً" : "Hours/week"}
                className="rounded-xl border bg-background px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={subBusy}
                  className="flex-1 rounded-xl bg-gold px-4 py-2 text-sm font-bold text-navy hover:opacity-90 disabled:opacity-50"
                >
                  {subBusy
                    ? "…"
                    : editingSubjectId
                      ? ar
                        ? "تحديث"
                        : "Update"
                      : ar
                        ? "حفظ"
                        : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSubForm(false)}
                  className="rounded-xl border px-3 py-2 text-xs font-bold text-navy"
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>
              </div>
            </form>
          )}

          {subjects.length === 0 ? (
            <EmptyState>{t("class.noSubjects")}</EmptyState>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {subjects.map((s: any) => {
                const Icon = iconFor(s.icon);
                return (
                  <li key={s.id} className="relative group">
                    {canManage && (
                      <div className="absolute top-2 end-2 z-10 flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubjectId(s.id);
                            setSubNameAr(s.name_ar || "");
                            setSubNameEn(s.name_en || "");
                            setSubTeacher(s.teacher_name_ar || "");
                            setSubRoom(s.room || "");
                            setSubHours(s.weekly_hours ? String(s.weekly_hours) : "");
                            setShowSubForm(true);
                          }}
                          className="rounded-full bg-background/95 p-1.5 text-navy shadow hover:bg-gold"
                          title={ar ? "تعديل المادة" : "Edit subject"}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={subBusy}
                          onClick={() => void handleDeleteSubject(s.id)}
                          className="rounded-full bg-background/95 p-1.5 text-destructive shadow hover:bg-destructive hover:text-white"
                          title={ar ? "حذف المادة" : "Delete subject"}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <Link
                      to="/$lang/subjects/$id"
                      params={{ lang, id: s.id }}
                      className="block h-full overflow-hidden rounded-2xl border bg-card shadow-soft hover:shadow-card"
                    >
                      <div className="flex aspect-[4/3] items-center justify-center bg-off-white">
                        {isRealImage(s.image_url) ? (
                          <img
                            src={s.image_url}
                            alt={tr(s, "alt") || tr(s, "name")}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-navy text-gold">
                            <Icon className="h-8 w-8" aria-hidden />
                          </span>
                        )}
                      </div>
                      <div className="p-5">
                        <h3 className="text-lg group-hover:underline group-hover:decoration-gold">
                          {tr(s, "name")}
                        </h3>
                        <p className="mt-1 text-sm">{tr(s, "teacher_name")}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* 3. Class Chat (محادثة الشعبة) */}
        <ClassChatBox
          classId={cls.id}
          titleAr={`محادثة ${tr(cls, "name")}`}
          titleEn={`${tr(cls, "name")} Chat`}
        />

        {/* 4. Class Announcements */}
        {posts.length > 0 && (
          <section>
            <h2 className="gold-underline mb-6 text-2xl">{t("class.announcements")}</h2>
            <ul className="space-y-4">
              {posts.map((p: any) => (
                <li key={p.id} className="rounded-2xl border bg-card p-6 shadow-soft">
                  <time dateTime={p.published_at} className="text-xs">
                    {date(p.published_at)}
                  </time>
                  <h3 className="mt-1 text-lg">{tr(p, "title")}</h3>
                  <div className="mt-2">
                    <Markdown source={tr(p, "body")} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Zoom Lightbox for Daily Schedule Picture */}
      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="max-w-5xl p-3">
          <DialogTitle className="sr-only">
            {ar ? "تكبير الجدول الدراسي اليومي" : "Zoom Daily Schedule"}
          </DialogTitle>
          <div className="flex items-center justify-between gap-2 pb-2 border-b">
            <span className="text-sm font-bold text-navy">
              {ar ? "الجدول الدراسي اليومي" : "Daily Class Schedule"} ({Math.round(zoomScale * 100)}
              %)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))}
                className="rounded-full border px-2.5 py-1 text-xs font-bold text-navy hover:bg-off-white"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomScale(1)}
                className="rounded-full border px-2.5 py-1 text-xs font-bold text-navy hover:bg-off-white"
              >
                100%
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(3, Number((s + 0.25).toFixed(2))))}
                className="rounded-full bg-navy px-2.5 py-1 text-xs font-bold text-gold hover:bg-deep"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="max-h-[75vh] overflow-auto rounded-xl bg-off-white p-2 text-center">
            <img
              src={scheduleUrl}
              alt={ar ? "الجدول الدراسي" : "Schedule"}
              style={{
                transform: `scale(${zoomScale})`,
                transformOrigin: "top center",
              }}
              className="mx-auto transition-transform duration-150"
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
