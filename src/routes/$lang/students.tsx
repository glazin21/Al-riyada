import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useSession, useMe, getStoredRoleToken } from "@/lib/auth";
import {
  adminSecurityGet,
  gradebookApiGet,
  gradebookApiPost,
  resolveAuthToken,
} from "@/lib/quick-api";
import { pageSeo } from "@/lib/seo";
import { Crest } from "@/components/site/Crest";
import {
  PendingAccountsPanel,
  type PendingAccountItem,
} from "@/components/site/gradebook/PendingAccountsPanel";
import { StudentGradebookModal } from "@/components/site/gradebook/StudentGradebookModal";
import { ClassGradeGridPanel } from "@/components/site/gradebook/ClassGradeGridPanel";
import { AnimatedNumber, SlidingTabs, SmoothSheet } from "@/components/site/MotionUI";
import {
  BansMutesPanel,
  DeveloperPresenceBadge,
  ReportsPanel,
  RoleCodesPanel,
} from "@/components/site/admin/SecurityModerationPanels";
import { CounselingNotesModal } from "@/components/site/admin/CounselingNotesModal";
import {
  RolesPermissionsPanel,
  UpgradeAccountsSection,
} from "@/components/site/admin/RolesPermissionsPanel";
import { RoleBadges } from "@/components/site/RoleBadges";
import {
  hasPermission,
  hasSupervisionAddon,
  isAdminOrAbove,
  type ClassRoleAssignment,
  type RoleAddon,
} from "@/lib/permissions";
import {
  Users,
  GraduationCap,
  Calendar,
  Plus,
  Trash2,
  Edit2,
  Download,
  Upload,
  Search,
  Filter,
  Shield,
  ShieldAlert,
  AlertCircle,
  CheckCircle,
  X,
  History,
  Lock,
  UserCheck,
  Table,
  Award,
  Eye,
  KeyRound,
  Ban,
  BookHeart,
  BookOpenCheck,
} from "lucide-react";

export const Route = createFileRoute("/$lang/students")({
  head: (ctx) => pageSeo(ctx, "students"),
  component: StudentRecordsPage,
});

interface ExcusedLeave {
  id: string;
  date: string;
  reason: string;
}

interface StudentRecord {
  id: string;
  full_name: string;
  grade: string;
  section: string;
  subject_marks: Record<string, number | string>;
  absence_days: number;
  excused_leaves: ExcusedLeave[];
  notes: string;
  created_at: string;
}

interface AuditLogEntry {
  id: string;
  action: string;
  actor_label: string;
  summary: string;
  meta?: Record<string, any>;
  created_at: string;
}

interface ManagedUserEntry {
  id: string;
  email: string;
  fullName?: string;
  role: string;
  addons?: RoleAddon[];
  classRoles?: ClassRoleAssignment[];
  status: string;
  updated_at?: string;
}

const GRADES_LIST = [
  "الأول المتوسط",
  "الثاني المتوسط",
  "الثالث المتوسط",
  "الرابع الإعدادي",
  "الخامس الإعدادي",
  "السادس الإعدادي",
];

function StudentRecordsPage() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const { session, ready } = useSession();
  const { data: me } = useMe();

  const isDev = Boolean(
    session &&
    (me?.role === "developer" || me?.roles?.includes("developer" as any) || me?.fullTier === 5),
  );

  const isPrin = Boolean(
    session &&
    (isAdminOrAbove(me?.role) ||
      me?.roles?.includes("deputy" as any) ||
      me?.roles?.includes("principal" as any) ||
      me?.roles?.includes("admin" as any) ||
      (me?.tier ?? 0) >= 4),
  );

  const hasSupervision = Boolean(session && hasSupervisionAddon(me));
  const canViewRecords = Boolean(session && (hasPermission(me, "students.view") || hasSupervision));
  const canEditRecords = Boolean(session && hasPermission(me, "students.edit_records"));
  const canEditGrades = Boolean(session && hasPermission(me, "grades.edit"));
  const canViewCounseling = Boolean(session && hasPermission(me, "counseling.notes"));
  const canApprovePending = Boolean(
    session && (hasPermission(me, "pending.students") || hasPermission(me, "pending.staff")),
  );
  const canBanStudents = Boolean(session && hasPermission(me, "users.ban_students"));
  const canModerateReports = Boolean(
    session && (hasPermission(me, "chat.moderate") || hasPermission(me, "forum.moderate")),
  );
  const canModerateBansMutes = Boolean(
    session && (canBanStudents || hasPermission(me, "users.mute_students")),
  );
  const canAccessRolesPanel = Boolean(
    session &&
    (hasPermission(me, "users.manage") ||
      hasPermission(me, "users.assign_supervision") ||
      hasPermission(me, "classes.assign_monitors") ||
      isDev),
  );

  const isAuthorized =
    isDev ||
    isPrin ||
    canViewRecords ||
    canApprovePending ||
    canModerateReports ||
    canAccessRolesPanel;

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [sectionsList, setSectionsList] = useState<string[]>(["A", "B", "C"]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [managedUsers, setManagedUsers] = useState<ManagedUserEntry[]>([]);
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalAbsences: 0,
    totalExcused: 0,
    gradeCounts: {} as Record<string, number>,
    sectionCounts: {} as Record<string, number>,
  });

  // Filters
  const [gradeFilter, setGradeFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Modals & Tabs
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [gradebookStudent, setGradebookStudent] = useState<any | null>(null);
  const [counselingStudent, setCounselingStudent] = useState<StudentRecord | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    | "records"
    | "pending"
    | "grid"
    | "codes"
    | "bans"
    | "reports"
    | "users"
    | "audit"
    | "roles_matrix"
  >("records");
  const [userSearch, setUserSearch] = useState("");
  const [presenceMap, setPresenceMap] = useState<
    Record<string, { lastActiveAt: number; online: boolean }>
  >({});

  // Connected Gradebook & Pending State
  const [gbBootstrap, setGbBootstrap] = useState<any>({
    academicYears: ["2026-2027"],
    activeAcademicYear: "2026-2027",
    studentsCanViewMarks: false,
    grades: [],
    classes: [],
    subjects: [],
    structures: {},
    termLocks: {},
    allowedClassIds: [],
  });
  const [pendingStudents, setPendingStudents] = useState<PendingAccountItem[]>([]);
  const [pendingStaff, setPendingStaff] = useState<PendingAccountItem[]>([]);
  const [formGradeId, setFormGradeId] = useState("");
  const [formClassId, setFormClassId] = useState("");
  const [newYearInput, setNewYearInput] = useState("");

  // Student Form
  const [formName, setFormName] = useState("");
  const [formGrade, setFormGrade] = useState(GRADES_LIST[0]);
  const [formSection, setFormSection] = useState("A");
  const [formAbsences, setFormAbsences] = useState(0);
  const [formNotes, setFormNotes] = useState("");
  const [leaveDate, setLeaveDate] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [excusedList, setExcusedList] = useState<ExcusedLeave[]>([]);

  // CSV input
  const [csvText, setCsvText] = useState("");

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState<"success" | "error">("success");

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setMsg(text);
    setMsgType(type);
    setTimeout(() => setMsg(""), 4000);
  };

  const authHeaders = (): Record<string, string> => {
    const token = getStoredRoleToken() || session?.access_token || "";
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadData = async () => {
    const token = resolveAuthToken(session);
    try {
      const [recRes, gbRes, pendRes, secAuditRes, presRes] = await Promise.all([
        fetch("/api/student-records", { headers: authHeaders() }),
        gradebookApiGet("gradebook_bootstrap", {}, token).catch(() => null),
        gradebookApiGet("pending", {}, token).catch(() => null),
        isDev || isPrin ? adminSecurityGet("audit_logs", {}, token).catch(() => null) : null,
        isDev ? adminSecurityGet("presence", {}, token).catch(() => null) : null,
      ]);
      const data = await recRes.json();
      if (gbRes) {
        setGbBootstrap(gbRes);
      }
      if (pendRes) {
        setPendingStudents(pendRes.pendingStudents || []);
        setPendingStaff(pendRes.pendingStaff || []);
      }
      if (recRes.ok) {
        const listToUse =
          gbRes && Array.isArray(gbRes.students) ? gbRes.students : data.students || [];
        setStudents(listToUse);
        if (Array.isArray(data.customSections) && data.customSections.length > 0) {
          setSectionsList(data.customSections);
        }
        if (data.stats) setStats(data.stats);
        if (Array.isArray(secAuditRes?.logs)) setAuditLogs(secAuditRes.logs);
        else if (data.auditLogs) setAuditLogs(data.auditLogs);
        if (data.users) setManagedUsers(data.users);
      }
      if (isDev && presRes?.presence) {
        setPresenceMap(presRes.presence);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      void loadData();
    }
  }, [isAuthorized]);

  const handleAddSection = async () => {
    const sec = window.prompt(
      ar
        ? "أدخل رمز أو اسم الشعبة الجديدة (مثل D أو E أو د):"
        : "Enter new section code (e.g. D, E):",
    );
    if (!sec || !sec.trim()) return;
    try {
      const res = await fetch("/api/student-records", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "add_section",
          sectionName: sec.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.customSections)) {
        setSectionsList(data.customSections);
        showToast(ar ? "تمت إضافة الشعبة بنجاح!" : "Section added!");
      }
    } catch {
      // ignore
    }
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName || trimmedName.split(/\s+/).length < 3) {
      showToast(
        ar
          ? "يرجى إدخال الاسم الثلاثي الكامل للطالب (ثلاثة أسماء على الأقل)."
          : "Please enter the full three-part student name.",
        "error",
      );
      return;
    }

    if (
      editingStudent &&
      (formGrade !== editingStudent.grade || formSection !== editingStudent.section)
    ) {
      const ok = window.confirm(
        ar
          ? "تبقى درجات المرحلة الحالية محفوظة وتعود إذا أعدت التبديل إليها. هل تريد المتابعة؟"
          : "Marks from the current grade stay saved and return if you switch back. Continue?",
      );
      if (!ok) return;
    }

    setLoading(true);

    const resolvedGradeObj = (gbBootstrap.grades || []).find(
      (g: any) => g.id === formGradeId || g.name_ar === formGrade,
    );
    const resolvedClassObj = (gbBootstrap.classes || []).find((c: any) => c.id === formClassId);

    const studentPayload = {
      full_name: trimmedName,
      grade_id: resolvedGradeObj?.id || formGradeId || null,
      grade: resolvedGradeObj?.name_ar || formGrade,
      class_id: resolvedClassObj?.id || formClassId || null,
      section: resolvedClassObj?.name_ar || formSection,
      absence_days: Number(formAbsences) || 0,
      subject_marks: (editingStudent as any)?.subject_marks || {},
      excused_leaves: excusedList,
      notes: formNotes.trim(),
    };

    try {
      const res = await fetch("/api/student-records", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: editingStudent ? "edit" : "add",
          studentId: editingStudent?.id,
          student: studentPayload,
        }),
      });

      const data = await res.json();
      setLoading(false);
      if (res.ok) {
        showToast(
          editingStudent
            ? ar
              ? "تم تعديل بيانات الطالب بنجاح!"
              : "Student updated successfully!"
            : ar
              ? "تم إضافة الطالب بنجاح!"
              : "Student added successfully!",
        );
        setEditModalOpen(false);
        resetForm();
        void loadData();
      } else {
        showToast(data.error || (ar ? "فشل حفظ البيانات" : "Failed to save data"), "error");
      }
    } catch {
      setLoading(false);
      showToast(ar ? "حدث خطأ في الاتصال" : "Network error", "error");
    }
  };

  const handleDeleteStudent = async (id: string, name: string) => {
    const confirmed = window.confirm(
      ar
        ? `هل أنت متأكد من حذف سجل الطالب "${name}" نهائياً؟`
        : `Are you sure you want to permanently delete "${name}"?`,
    );
    if (!confirmed) return;

    try {
      const res = await fetch("/api/student-records", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "delete",
          studentId: id,
        }),
      });
      if (res.ok) {
        showToast(ar ? "تم حذف سجل الطالب بنجاح." : "Student record deleted.");
        void loadData();
      }
    } catch {
      showToast(ar ? "فشل حذف السجل" : "Failed to delete record", "error");
    }
  };

  const handleBulkImport = async () => {
    if (!csvText.trim()) return;
    const lines = csvText.trim().split("\n");
    const list: any[] = [];

    for (const line of lines) {
      const parts = line.split(",").map((p) => p.trim());
      if (parts.length >= 1 && parts[0] && parts[0].toLowerCase() !== "name") {
        list.push({
          full_name: parts[0],
          grade: parts[1] || GRADES_LIST[0],
          section: parts[2] || "A",
          absence_days: Number(parts[3]) || 0,
          notes: parts[4] || "",
        });
      }
    }

    if (list.length === 0) {
      showToast(
        ar ? "لم يتم العثور على بيانات صالحة في ملف CSV" : "No valid CSV data found",
        "error",
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/student-records", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "bulk_import",
          studentsList: list,
        }),
      });

      const data = await res.json();
      setLoading(false);
      if (res.ok) {
        showToast(ar ? `تم استيراد ${data.count} طالب بنجاح!` : `Imported ${data.count} students!`);
        setImportModalOpen(false);
        setCsvText("");
        void loadData();
      } else {
        showToast(data.error || "Import error", "error");
      }
    } catch {
      setLoading(false);
      showToast("Network error", "error");
    }
  };

  const handleExportCsv = () => {
    if (students.length === 0) {
      showToast(ar ? "لا توجد سجلات لتصديرها" : "No records to export", "error");
      return;
    }

    const headers = [
      "الاسم الثلاثي",
      "المرحلة",
      "الشعبة",
      "أيام الغياب",
      "الإجازات الرسمية",
      "ملاحظات",
    ];
    const rows = filteredStudents.map((s) => [
      `"${s.full_name}"`,
      `"${s.grade}"`,
      `"${s.section}"`,
      s.absence_days,
      s.excused_leaves?.length || 0,
      `"${s.notes || ""}"`,
    ]);

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `student_records_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(ar ? "تم تصدير ملف CSV بنجاح!" : "CSV exported successfully!");
  };

  const openAdd = () => {
    resetForm();
    const firstGrade = gbBootstrap.grades?.[0];
    const firstCls = (gbBootstrap.classes || []).find(
      (c: any) =>
        (!firstGrade || c.grade_id === firstGrade.id) &&
        (isDev || isPrin || (gbBootstrap.allowedClassIds || []).includes(c.id)),
    );
    setFormGradeId(firstGrade?.id || "");
    setFormGrade(firstGrade?.name_ar || GRADES_LIST[0]);
    setFormClassId(firstCls?.id || "");
    setFormSection(firstCls?.name_ar || sectionsList[0] || "A");
    setEditingStudent(null);
    setEditModalOpen(true);
  };

  const openEdit = (s: StudentRecord & { grade_id?: string | null; class_id?: string | null }) => {
    setEditingStudent(s);
    setFormName(s.full_name);
    const matchedGrade = (gbBootstrap.grades || []).find(
      (g: any) => g.id === s.grade_id || g.name_ar === s.grade,
    );
    const matchedClass = (gbBootstrap.classes || []).find(
      (c: any) =>
        c.id === s.class_id ||
        (matchedGrade && c.grade_id === matchedGrade.id && c.name_ar === s.section),
    );
    setFormGradeId(s.grade_id || matchedGrade?.id || "");
    setFormClassId(s.class_id || matchedClass?.id || "");
    setFormGrade(s.grade);
    setFormSection(s.section);
    setFormAbsences(s.absence_days || 0);
    setFormNotes(s.notes || "");
    setExcusedList(s.excused_leaves || []);
    setEditModalOpen(true);
  };

  const resetForm = () => {
    setFormName("");
    setFormGrade(GRADES_LIST[0]);
    setFormSection(sectionsList[0] || "A");
    setFormAbsences(0);
    setFormNotes("");
    setLeaveDate("");
    setLeaveReason("");
    setExcusedList([]);
  };

  const addExcusedLeave = () => {
    if (!leaveDate || !leaveReason.trim()) return;
    setExcusedList((prev) => [
      ...prev,
      { id: "leave_" + Date.now(), date: leaveDate, reason: leaveReason.trim() },
    ]);
    setLeaveDate("");
    setLeaveReason("");
  };

  const filteredStudents = students.filter((s) => {
    if (gradeFilter !== "all" && s.grade !== gradeFilter) return false;
    if (sectionFilter !== "all" && s.section !== sectionFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.full_name.toLowerCase().includes(q) || (s.notes && s.notes.toLowerCase().includes(q))
      );
    }
    return true;
  });

  if (!ready) {
    return (
      <div className="container-page py-20 text-center text-navy">
        {ar ? "جارٍ التحقق من الصلاحيات…" : "Checking access…"}
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-navy text-gold shadow-card">
          <Lock className="h-8 w-8" />
        </div>
        <h1 className="font-serif text-3xl font-bold text-navy">
          {ar ? "سجلات الطلبة — قسم خاص بالإدارة" : "Student Records — Confidential"}
        </h1>
        <p className="mt-3 max-w-md text-sm text-gray-text">
          {ar
            ? "هذا القسم سري وخاص بمدير المدرسة والمطور فقط لمتابعة سجلات ودرجات وغيابات الطلبة."
            : "Confidential records restricted to School Principal and Developer."}
        </p>
        <Link
          to="/$lang/auth"
          params={{ lang }}
          search={{ mode: "signin" }}
          className="mt-6 rounded-full bg-navy px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-gold hover:text-navy transition-colors"
        >
          {ar ? "تسجيل الدخول بصلاحية الإدارة" : "Sign In with Authorized Account"}
        </Link>
      </div>
    );
  }

  return (
    <div className="container-page py-10 md:py-14 text-navy">
      {msg && (
        <div
          className={`fixed top-20 start-1/2 -translate-x-1/2 z-50 rounded-2xl px-6 py-3 text-sm font-bold shadow-2xl flex items-center gap-2 ${
            msgType === "success"
              ? "bg-navy text-gold border-2 border-gold"
              : "bg-destructive text-white"
          }`}
        >
          {msgType === "success" ? (
            <CheckCircle className="h-5 w-5" />
          ) : (
            <AlertCircle className="h-5 w-5" />
          )}
          {msg}
        </div>
      )}

      {/* Header */}
      <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between border-b pb-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <Crest className="h-10 w-10" />
            <h1 className="font-serif text-3xl font-bold text-navy">
              {ar ? "سجلات وبيانات الطلبة" : "Student Records Database"}
            </h1>
          </div>
          <p className="text-xs text-gray-text">
            {ar
              ? "نظام إدارة الدرجات والغيابات والإجازات الرسمية — يبدأ فارغاً ويعرض الإحصائيات الحقيقية فقط."
              : "Official student grading, attendance, and leave management system (real counts only)."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SlidingTabs
            activeId={activeTab}
            onChange={(id) => setActiveTab(id)}
            items={[
              { id: "records" as const, label: ar ? "سجلات الطلبة" : "Records" },
              ...(canApprovePending
                ? [
                    {
                      id: "pending" as const,
                      label: (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          {ar ? "بانتظار الاعتماد" : "Pending"} (
                          {pendingStudents.length + (isDev || isPrin ? pendingStaff.length : 0)})
                        </>
                      ),
                    },
                  ]
                : []),
              ...(canEditGrades
                ? [
                    {
                      id: "grid" as const,
                      label: (
                        <>
                          <Table className="h-3.5 w-3.5" />
                          {ar ? "جدول الدرجات" : "Class Grid"}
                        </>
                      ),
                    },
                  ]
                : []),
              ...(canModerateBansMutes
                ? [
                    {
                      id: "bans" as const,
                      label: (
                        <>
                          <Ban className="h-3.5 w-3.5" />
                          {ar ? "الحظر والكتم" : "Bans & Mutes"}
                        </>
                      ),
                    },
                  ]
                : []),
              ...(canModerateReports
                ? [
                    {
                      id: "reports" as const,
                      label: (
                        <>
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {ar ? "البلاغات" : "Reports"}
                        </>
                      ),
                    },
                  ]
                : []),
              ...(isDev || isPrin
                ? [
                    {
                      id: "codes" as const,
                      label: (
                        <>
                          <KeyRound className="h-3.5 w-3.5" />
                          {ar ? "رموز الرتب" : "Role Codes"}
                        </>
                      ),
                    },
                    {
                      id: "users" as const,
                      label: (
                        <>
                          <Shield className="h-3.5 w-3.5" />
                          {ar ? "دليل الحسابات" : "Accounts"}
                        </>
                      ),
                    },
                    {
                      id: "audit" as const,
                      label: (
                        <>
                          <History className="h-3.5 w-3.5" />
                          {ar ? "سجل التدقيق" : "Audit Log"}
                        </>
                      ),
                    },
                  ]
                : []),
              ...(canAccessRolesPanel
                ? [
                    {
                      id: "roles_matrix" as const,
                      label: (
                        <>
                          <BookOpenCheck className="h-3.5 w-3.5" />
                          {ar ? "الأدوار والصلاحيات" : "Roles"}
                        </>
                      ),
                    },
                  ]
                : []),
            ]}
          />

          {(isDev || isPrin) && (
            <button
              type="button"
              onClick={() => void handleAddSection()}
              className="inline-flex items-center gap-1 rounded-full border border-navy/20 px-3 py-2 text-xs font-semibold text-navy hover:bg-off-white"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              {ar ? "+ إضافة شعبة" : "+ Add Section"}
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-full border border-navy/20 px-3.5 py-2 text-xs font-semibold text-navy hover:bg-off-white"
          >
            <Download className="h-4 w-4 text-gold" />
            {ar ? "تصدير CSV" : "Export CSV"}
          </button>

          {(isDev || isPrin) && (
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-gold px-3.5 py-2 text-xs font-semibold text-navy hover:bg-gold/15"
            >
              <Upload className="h-4 w-4 text-gold" />
              {ar ? "استيراد CSV" : "Import CSV"}
            </button>
          )}

          {canEditRecords && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors shadow-soft"
            >
              <Plus className="h-4 w-4" />
              {ar ? "إضافة طالب جديد" : "Add Student"}
            </button>
          )}
        </div>
      </div>

      {(isDev || isPrin) && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/40 bg-off-white px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-navy">
              {ar ? "العام الدراسي النشط:" : "Active Academic Year:"}
            </span>
            <select
              value={gbBootstrap.activeAcademicYear || "2026-2027"}
              onChange={async (e) => {
                try {
                  await gradebookApiPost(
                    { action: "update_gradebook_settings", activeAcademicYear: e.target.value },
                    resolveAuthToken(session),
                  );
                  showToast(ar ? "تم تحديث العام الدراسي النشط" : "Academic year updated");
                  void loadData();
                } catch {
                  showToast(ar ? "فشل التحديث" : "Update failed", "error");
                }
              }}
              className="rounded-xl border bg-card px-3 py-1 font-bold"
            >
              {(gbBootstrap.academicYears || ["2026-2027"]).map((y: string) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newYearInput}
              onChange={(e) => setNewYearInput(e.target.value)}
              placeholder={ar ? "2027-2028" : "Add year e.g. 2027-2028"}
              dir="ltr"
              className="w-28 rounded-xl border bg-card px-2.5 py-1 text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newYearInput.trim()) return;
                try {
                  await gradebookApiPost(
                    { action: "update_gradebook_settings", addAcademicYear: newYearInput.trim() },
                    resolveAuthToken(session),
                  );
                  setNewYearInput("");
                  showToast(
                    ar
                      ? "تمت إضافة عام دراسي جديد دون المساس بالدرجات السابقة"
                      : "Added new academic year",
                  );
                  void loadData();
                } catch {
                  showToast(ar ? "فشل الإضافة" : "Failed", "error");
                }
              }}
              className="rounded-xl bg-navy px-3 py-1 font-bold text-gold"
            >
              {ar ? "+ عام دراسي جديد" : "+ Add Year"}
            </button>
          </div>

          <label className="flex items-center gap-2 font-semibold text-navy cursor-pointer">
            <Eye className="h-4 w-4 text-gold" />
            <input
              type="checkbox"
              checked={Boolean(gbBootstrap.studentsCanViewMarks)}
              onChange={async (e) => {
                try {
                  await gradebookApiPost(
                    { action: "update_gradebook_settings", studentsCanViewMarks: e.target.checked },
                    resolveAuthToken(session),
                  );
                  showToast(
                    e.target.checked
                      ? ar
                        ? "تم تفعيل عرض الدرجات للطلبة"
                        : "Students can now view own marks"
                      : ar
                        ? "تم إخفاء الدرجات عن الطلبة"
                        : "Student marks view disabled",
                  );
                  void loadData();
                } catch {
                  showToast(ar ? "فشل التحديث" : "Failed", "error");
                }
              }}
            />
            {ar ? "السماح للطلبة برؤية درجاتهم" : "Allow students to view own marks"}
          </label>
        </div>
      )}

      {activeTab === "pending" && canApprovePending ? (
        <PendingAccountsPanel
          ar={ar}
          token={resolveAuthToken(session)}
          isPrinOrDev={isDev || isPrin}
          pendingStudents={pendingStudents}
          pendingStaff={pendingStaff}
          grades={gbBootstrap.grades || []}
          classes={gbBootstrap.classes || []}
          onRefresh={loadData}
        />
      ) : activeTab === "grid" && canEditGrades ? (
        <ClassGradeGridPanel
          ar={ar}
          token={resolveAuthToken(session)}
          isPrinOrDev={isDev || isPrin}
          academicYears={gbBootstrap.academicYears || ["2026-2027"]}
          activeAcademicYear={gbBootstrap.activeAcademicYear || "2026-2027"}
          grades={gbBootstrap.grades || []}
          classes={gbBootstrap.classes || []}
          subjects={gbBootstrap.subjects || []}
          allowedClassIds={gbBootstrap.allowedClassIds || []}
          onRefreshBootstrap={loadData}
        />
      ) : activeTab === "codes" && (isDev || isPrin) ? (
        <RoleCodesPanel
          ar={ar}
          token={resolveAuthToken(session)}
          isDev={isDev}
          actorRole={me?.role}
        />
      ) : activeTab === "bans" && canModerateBansMutes ? (
        <BansMutesPanel
          ar={ar}
          token={resolveAuthToken(session)}
          isPrinOrDev={isDev || isPrin}
          canBanStudents={canBanStudents}
        />
      ) : activeTab === "reports" && canModerateReports ? (
        <ReportsPanel ar={ar} token={resolveAuthToken(session)} isPrinOrDev={isDev || isPrin} />
      ) : activeTab === "roles_matrix" && canAccessRolesPanel ? (
        <RolesPermissionsPanel
          ar={ar}
          token={resolveAuthToken(session)}
          isDev={isDev}
          onRolesUpdated={loadData}
        />
      ) : activeTab === "audit" && (isDev || isPrin) ? (
        <div className="rounded-3xl border bg-card p-6 shadow-soft">
          <h2 className="font-serif text-xl font-bold mb-4 flex items-center gap-2">
            <History className="h-5 w-5 text-gold" />
            {ar ? "سجل التدقيق وجميع التعديلات" : "System Audit Log"}
          </h2>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-gray-text">
              {ar ? "لا توجد عمليات مسجلة بعد." : "No audit entries yet."}
            </p>
          ) : (
            <div className="divide-y text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-navy me-2">[{log.action}]</span>
                      <span>{log.summary}</span>
                    </div>
                    <div className="text-gray-text">
                      <span className="me-3 font-semibold text-navy">{log.actor_label}</span>
                      <span>{new Date(log.created_at).toLocaleString(ar ? "ar-IQ" : "en-US")}</span>
                    </div>
                  </div>
                  {log.meta?.originalText && (
                    <div className="rounded-lg bg-off-white px-3 py-1.5 text-[11px] text-navy">
                      <span className="font-bold">{ar ? "النص الأصلي:" : "Original:"}</span>{" "}
                      {log.meta.originalText} →{" "}
                      <span className="font-bold">{ar ? "الجديد:" : "New:"}</span>{" "}
                      {log.meta.newText}
                    </div>
                  )}
                  {isDev && log.meta?.deletedText && (
                    <div className="rounded-lg bg-destructive/10 px-3 py-1.5 text-[11px] text-destructive">
                      <span className="font-bold">{ar ? "النص المحذوف:" : "Deleted text:"}</span>{" "}
                      {log.meta.deletedText}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "users" && (isDev || isPrin) ? (
        <div className="rounded-3xl border bg-card p-6 shadow-soft space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                <Shield className="h-5 w-5 text-gold" />
                {ar ? "إدارة الحسابات والرتب" : "Accounts & Roles"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {ar
                  ? "استخدم شريط الترقية أدناه لاختيار حساب أو كتابة بريده وتعديل رتبه. القائمة بالأسفل للعرض فقط."
                  : "Use the upgrade bar below to pick an account or enter an email and assign roles. The account list below is read-only."}
              </p>
            </div>
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={ar ? "بحث بالبريد أو الاسم…" : "Search by email or name…"}
              className="rounded-full border bg-background px-3.5 py-1.5 text-xs text-navy"
            />
          </div>

          {canAccessRolesPanel && (
            <UpgradeAccountsSection
              ar={ar}
              token={resolveAuthToken(session)}
              isDev={isDev}
              onRolesUpdated={loadData}
              embedded
            />
          )}

          {managedUsers.length === 0 ? (
            <p className="text-xs text-gray-text">
              {ar ? "لا توجد حسابات مسجلة بعد." : "No user accounts yet."}
            </p>
          ) : (
            <div className="divide-y text-xs">
              {managedUsers
                .filter((u) => {
                  const q = userSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    String(u.email || "")
                      .toLowerCase()
                      .includes(q) ||
                    String(u.fullName || "")
                      .toLowerCase()
                      .includes(q) ||
                    String(u.role || "")
                      .toLowerCase()
                      .includes(q)
                  );
                })
                .map((u) => {
                  const presenceEntry = isDev
                    ? presenceMap[u.id] || presenceMap[String(u.email || "").toLowerCase()]
                    : undefined;
                  return (
                    <div
                      key={u.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-navy">{u.email || u.id}</span>
                        {u.fullName ? <span className="text-gray-text">({u.fullName})</span> : null}
                        {isDev && <DeveloperPresenceBadge entry={presenceEntry} ar={ar} />}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <RoleBadges
                          role={u.role}
                          addons={u.addons}
                          classRoles={u.classRoles}
                          ar={ar}
                        />
                        <span className="rounded-full bg-off-white border px-2.5 py-0.5 font-semibold text-navy">
                          {u.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Real Counts Dashboard (Strictly real numbers from stored student records) */}
          <div className="stagger-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card-hover rounded-3xl border-2 border-navy/10 bg-card p-5 shadow-soft">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-text uppercase">
                  {ar ? "إجمالي الطلبة" : "Total Students"}
                </span>
                <Users className="h-5 w-5 text-gold" />
              </div>
              <p className="mt-3 font-serif text-3xl font-bold text-navy">
                <AnimatedNumber value={stats.totalStudents} />
              </p>
              <span className="text-[11px] text-gray-text">
                {ar ? "عدد السجلات الفعلي" : "Actual stored records"}
              </span>
            </div>

            <div className="card-hover rounded-3xl border-2 border-navy/10 bg-card p-5 shadow-soft">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-text uppercase">
                  {ar ? "مجموع أيام الغياب" : "Total Absences"}
                </span>
                <Calendar className="h-5 w-5 text-gold" />
              </div>
              <p className="mt-3 font-serif text-3xl font-bold text-navy">
                <AnimatedNumber value={stats.totalAbsences} />
              </p>
              <span className="text-[11px] text-gray-text">
                {ar ? "إجمالي أيام الغياب المسجلة" : "Total recorded absence days"}
              </span>
            </div>

            <div className="card-hover rounded-3xl border-2 border-navy/10 bg-card p-5 shadow-soft">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-text uppercase">
                  {ar ? "الإجازات الرسمية (إجازة)" : "Excused Leaves"}
                </span>
                <CheckCircle className="h-5 w-5 text-gold" />
              </div>
              <p className="mt-3 font-serif text-3xl font-bold text-navy">
                <AnimatedNumber value={stats.totalExcused} />
              </p>
              <span className="text-[11px] text-gray-text">
                {ar ? "إجازات موثقة بالتاريخ والسبب" : "Documented excused leaves"}
              </span>
            </div>

            <div className="card-hover rounded-3xl border-2 border-navy/10 bg-card p-5 shadow-soft">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-text uppercase">
                  {ar ? "توزيع المراحل والشعب" : "Grades & Sections"}
                </span>
                <GraduationCap className="h-5 w-5 text-gold" />
              </div>
              <p className="mt-3 font-serif text-3xl font-bold text-navy">
                <AnimatedNumber value={Object.keys(stats.sectionCounts || {}).length} />
              </p>
              <span className="text-[11px] text-gray-text">
                {ar ? "شعب تحتوي على سجلات" : "Active sections with students"}
              </span>
            </div>
          </div>

          {/* Per Grade & Section Breakdown (shown only when real students exist) */}
          {Object.keys(stats.sectionCounts || {}).length > 0 && (
            <div className="flex flex-wrap gap-2 rounded-2xl border bg-off-white p-3 text-xs">
              <span className="font-bold text-navy">
                {ar ? "العدد حسب المرحلة والشعبة:" : "Per Grade & Section:"}
              </span>
              {Object.entries(stats.sectionCounts).map(([k, count]) => (
                <span
                  key={k}
                  className="rounded-full bg-card border px-3 py-0.5 font-semibold text-navy"
                >
                  {k}: <strong>{count}</strong>
                </span>
              ))}
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-soft md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-text">
                <Filter className="h-4 w-4" /> {ar ? "تصفية:" : "Filter:"}
              </div>

              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="rounded-xl border bg-background px-3 py-1.5 text-xs text-navy"
              >
                <option value="all">{ar ? "جميع المراحل" : "All Grades"}</option>
                {GRADES_LIST.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="rounded-xl border bg-background px-3 py-1.5 text-xs text-navy"
              >
                <option value="all">{ar ? "جميع الشعب" : "All Sections"}</option>
                {sectionsList.map((s) => (
                  <option key={s} value={s}>
                    {ar ? `شعبة ${s}` : `Section ${s}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full md:w-64">
              <Search className="absolute start-3 top-2.5 h-4 w-4 text-gray-text" />
              <input
                type="text"
                placeholder={ar ? "بحث بالاسم الثلاثي…" : "Search by three-part name..."}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-full border bg-background ps-9 pe-4 py-1.5 text-xs text-navy"
              />
            </div>
          </div>

          {/* Students Table */}
          {filteredStudents.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-navy/20 bg-off-white p-12 text-center">
              <Users className="mx-auto h-12 w-12 text-navy/40 mb-3" />
              <h3 className="font-serif text-lg font-bold text-navy">
                {ar ? "لا توجد سجلات طلبة مضافة بعد" : "No student records yet"}
              </h3>
              <p className="mt-1 text-xs text-gray-text">
                {ar
                  ? "تبدأ قاعدة البيانات فارغة بدون أي أسماء وهمية. اضغط 'إضافة طالب جديد' أو استورد ملف CSV."
                  : "Database starts empty with no fake students. Click 'Add Student' or import CSV."}
              </p>
              <button
                type="button"
                onClick={openAdd}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-navy px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors"
              >
                <Plus className="h-4 w-4" />
                {ar ? "إضافة طالب" : "Add Student"}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-3xl border bg-card shadow-soft">
              <table className="w-full text-start text-xs">
                <thead className="border-b bg-off-white text-navy font-bold uppercase tracking-wider">
                  <tr>
                    <th className="p-4 text-start">{ar ? "الاسم الثلاثي" : "Three-Part Name"}</th>
                    <th className="p-4 text-start">{ar ? "المرحلة والشعبة" : "Grade & Section"}</th>
                    <th className="p-4 text-start">
                      {ar ? "المواد والدرجات" : "Class Subjects & Grades"}
                    </th>
                    <th className="p-4 text-start">{ar ? "أيام الغياب" : "Absences"}</th>
                    <th className="p-4 text-start">{ar ? "الإجازات (إجازة)" : "Excused Leave"}</th>
                    <th className="p-4 text-start">{ar ? "ملاحظات" : "Notes"}</th>
                    <th className="p-4 text-end">{ar ? "إجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy/10">
                  {filteredStudents.map((st: any) => {
                    const stGradeId =
                      st.grade_id ||
                      (gbBootstrap.grades || []).find((g: any) => g.name_ar === st.grade)?.id;
                    const stClassId =
                      st.class_id ||
                      (gbBootstrap.classes || []).find(
                        (c: any) => c.grade_id === stGradeId && c.name_ar === st.section,
                      )?.id;
                    const stSubjects = (gbBootstrap.subjects || []).filter(
                      (sub: any) => sub.class_id === stClassId,
                    );
                    return (
                      <tr key={st.id} className="hover:bg-off-white/50 transition-colors">
                        <td className="p-4 font-bold text-navy">{st.full_name}</td>
                        <td className="p-4">
                          <span className="rounded-full bg-navy/10 px-2.5 py-1 font-semibold text-navy">
                            {st.grade} - {st.section}
                          </span>
                        </td>
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => setGradebookStudent(st)}
                            className="flex flex-wrap items-center gap-1.5 text-start hover:opacity-80"
                          >
                            {stSubjects.length > 0 ? (
                              stSubjects.map((sub: any) => (
                                <span
                                  key={sub.id}
                                  className="rounded bg-off-white px-2 py-0.5 border border-navy/15 font-medium text-navy"
                                >
                                  {ar ? sub.name_ar : sub.name_en || sub.name_ar}
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                {ar ? "لا توجد مواد للشعبة بعد" : "No class subjects yet"}
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="p-4 font-bold text-navy">
                          {st.absence_days || 0} {ar ? "يوم" : "days"}
                        </td>
                        <td className="p-4">
                          <span className="rounded-full bg-light-gold text-navy px-2.5 py-0.5 font-bold">
                            {st.excused_leaves?.length || 0}
                          </span>
                        </td>
                        <td className="p-4 max-w-xs truncate text-gray-text">{st.notes || "—"}</td>
                        <td className="p-4 text-end">
                          <div className="flex items-center justify-end gap-1.5">
                            {canViewCounseling && (
                              <button
                                type="button"
                                onClick={() => setCounselingStudent(st)}
                                className="inline-flex items-center gap-1 rounded-lg border border-gold bg-light-gold/40 px-2.5 py-1 text-[11px] font-bold text-navy hover:bg-gold"
                                title={
                                  ar ? "ملاحظات الإرشاد التربوي الخاصة" : "Private Counseling Notes"
                                }
                              >
                                <BookHeart className="h-3.5 w-3.5" />
                                {ar ? "الإرشاد" : "Counseling"}
                              </button>
                            )}
                            {canEditGrades && (
                              <button
                                type="button"
                                onClick={() => setGradebookStudent(st)}
                                className="inline-flex items-center gap-1 rounded-lg bg-navy px-2.5 py-1 text-[11px] font-bold text-gold hover:bg-deep"
                                title={ar ? "الدرجات والرسوم والتقرير" : "Grades & Report Card"}
                              >
                                <Award className="h-3.5 w-3.5" />
                                {ar ? "الدرجات" : "Grades"}
                              </button>
                            )}
                            {canEditRecords && (
                              <button
                                type="button"
                                onClick={() => openEdit(st)}
                                className="rounded-lg p-1.5 hover:bg-off-white text-navy"
                                title={ar ? "تعديل" : "Edit"}
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                            )}
                            {(isDev || isPrin) && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteStudent(st.id, st.full_name)}
                                className="rounded-lg p-1.5 hover:bg-destructive/10 text-destructive"
                                title={ar ? "حذف" : "Delete"}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Student Modal */}
      <SmoothSheet
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        panelClassName="max-w-2xl"
      >
        <div className="flex max-h-[90vh] w-full flex-col rounded-t-3xl sm:rounded-3xl border-2 border-gold/60 bg-card p-6 shadow-2xl text-navy overflow-hidden">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-xl font-bold">
              {editingStudent
                ? ar
                  ? "تعديل سجل الطالب"
                  : "Edit Student"
                : ar
                  ? "إضافة طالب جديد"
                  : "Add Student"}
            </h2>
            <button type="button" onClick={() => setEditModalOpen(false)}>
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSaveStudent} className="flex-1 overflow-y-auto py-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                {ar ? "الاسم الثلاثي الكامل للطالب *" : "Full Three-Part Name *"}
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "المرحلة الدراسية" : "Grade"}
                </label>
                <select
                  value={formGradeId || formGrade}
                  onChange={(e) => {
                    const val = e.target.value;
                    const gObj = (gbBootstrap.grades || []).find(
                      (g: any) => g.id === val || g.name_ar === val,
                    );
                    setFormGradeId(gObj?.id || "");
                    setFormGrade(gObj?.name_ar || val);
                    const firstCls = (gbBootstrap.classes || []).find(
                      (c: any) =>
                        c.grade_id === (gObj?.id || val) &&
                        (isDev || isPrin || (gbBootstrap.allowedClassIds || []).includes(c.id)),
                    );
                    setFormClassId(firstCls?.id || "");
                    if (firstCls) setFormSection(firstCls.name_ar);
                  }}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                >
                  {(gbBootstrap.grades?.length ? gbBootstrap.grades : GRADES_LIST).map((g: any) => (
                    <option key={g.id || g} value={g.id || g}>
                      {typeof g === "string" ? g : ar ? g.name_ar : g.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "الشعبة" : "Section"}
                </label>
                {(gbBootstrap.classes || []).some(
                  (c: any) => !formGradeId || c.grade_id === formGradeId,
                ) ? (
                  <select
                    value={formClassId}
                    onChange={(e) => {
                      const cObj = (gbBootstrap.classes || []).find(
                        (c: any) => c.id === e.target.value,
                      );
                      setFormClassId(e.target.value);
                      setFormSection(cObj?.name_ar || e.target.value);
                    }}
                    className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                  >
                    <option value="">{ar ? "— اختر الشعبة —" : "— Select section —"}</option>
                    {(gbBootstrap.classes || [])
                      .filter(
                        (c: any) =>
                          (!formGradeId || c.grade_id === formGradeId) &&
                          (isDev || isPrin || (gbBootstrap.allowedClassIds || []).includes(c.id)),
                      )
                      .map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {ar ? c.name_ar : c.name_en}
                        </option>
                      ))}
                  </select>
                ) : (
                  <select
                    value={formSection}
                    onChange={(e) => setFormSection(e.target.value)}
                    className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                  >
                    {sectionsList.map((s) => (
                      <option key={s} value={s}>
                        {ar ? `شعبة ${s}` : `Section ${s}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/40 bg-off-white p-3.5 text-xs">
              <div>
                <span className="block font-bold text-navy">
                  {ar ? "الدرجات والمواد الدراسية" : "Class Subjects & Gradebook"}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {editingStudent
                    ? ar
                      ? "ترتبط المواد والدرجات تلقائياً بمواد الشعبة وبالعام الدراسي والفترات."
                      : "Marks follow the assigned class's subjects, academic year, and periods."
                    : ar
                      ? "بعد حفظ الطالب، اضغط على زر «الدرجات» لإدخال درجات مواد الشعبة حسب الفترات."
                      : "After saving the student, click Grades to enter marks for class subjects."}
                </span>
              </div>
              {editingStudent && (
                <button
                  type="button"
                  onClick={() => {
                    const target = editingStudent;
                    setEditModalOpen(false);
                    setGradebookStudent(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 font-bold text-gold hover:bg-deep"
                >
                  <Award className="h-4 w-4" />
                  {ar ? "فتح جدول الدرجات الكامل للشعبة" : "Open Full Gradebook"}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "أيام الغياب" : "Absence Days"}
                </label>
                <input
                  type="number"
                  min={0}
                  value={formAbsences}
                  onChange={(e) => setFormAbsences(Number(e.target.value))}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "ملاحظات" : "Notes"}
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                />
              </div>
            </div>

            <div className="rounded-2xl border bg-off-white p-3 space-y-3">
              <span className="block text-xs font-bold text-navy">
                {ar ? "سجل الإجازات الرسمية (إجازة)" : "Excused Leave (إجازة)"}
              </span>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={leaveDate}
                  onChange={(e) => setLeaveDate(e.target.value)}
                  className="rounded-lg border bg-card p-1.5 text-xs text-navy"
                />
                <input
                  type="text"
                  placeholder={ar ? "سبب الإجازة" : "Reason"}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  className="flex-1 rounded-lg border bg-card p-1.5 text-xs text-navy"
                />
                <button
                  type="button"
                  onClick={addExcusedLeave}
                  className="rounded-lg bg-navy px-3 py-1 text-xs font-bold text-gold hover:bg-gold hover:text-navy"
                >
                  {ar ? "إضافة إجازة" : "Add"}
                </button>
              </div>

              {excusedList.length > 0 && (
                <div className="divide-y text-xs">
                  {excusedList.map((l) => (
                    <div key={l.id} className="py-1 flex items-center justify-between">
                      <span>
                        {l.date} — {l.reason}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExcusedList((prev) => prev.filter((item) => item.id !== l.id))
                        }
                        className="text-destructive hover:underline text-[11px]"
                      >
                        {ar ? "حذف" : "Remove"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t pt-4">
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="rounded-xl border px-4 py-2 text-sm font-semibold hover:bg-off-white"
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-navy px-5 py-2 text-sm font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
              >
                {loading ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? "حفظ السجل" : "Save Record"}
              </button>
            </div>
          </form>
        </div>
      </SmoothSheet>

      {/* Private Counseling Notes Modal (Counselor / Principal / Deputy / Developer ONLY) */}
      {canViewCounseling && (
        <CounselingNotesModal
          open={Boolean(counselingStudent)}
          onClose={() => setCounselingStudent(null)}
          student={counselingStudent}
          ar={ar}
          token={resolveAuthToken(session)}
        />
      )}

      {/* CSV Bulk Import Modal */}
      <SmoothSheet
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        panelClassName="max-w-lg"
      >
        <div className="w-full rounded-t-3xl sm:rounded-3xl border-2 border-gold/60 bg-card p-6 shadow-2xl text-navy">
          <h2 className="text-xl font-bold border-b pb-3 text-navy">
            {ar ? "استيراد سجلات الطلبة عبر CSV" : "Bulk CSV Import"}
          </h2>

          <div className="mt-4 space-y-3">
            <p className="text-xs text-gray-text leading-relaxed">
              {ar
                ? "الصيغة المطلوبة لكل سطر: الاسم الثلاثي, المرحلة, الشعبة, أيام الغياب, الملاحظات."
                : "Format per line: Three-part Name, Grade, Section, Absences, Notes."}
            </p>
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-xl border bg-background p-3 text-xs font-mono text-navy resize-none"
            />

            <div className="flex justify-end gap-2 border-t pt-4">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-xl border px-4 py-2 text-sm font-semibold hover:bg-off-white"
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => void handleBulkImport()}
                disabled={loading || !csvText.trim()}
                className="rounded-xl bg-navy px-5 py-2 text-sm font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
              >
                {loading ? (ar ? "جارٍ الاستيراد…" : "Importing…") : ar ? "بدء الاستيراد" : "Import"}
              </button>
            </div>
          </div>
        </div>
      </SmoothSheet>
      {/* Student Gradebook & Chart Modal */}
      {gradebookStudent && (
        <StudentGradebookModal
          ar={ar}
          token={resolveAuthToken(session)}
          student={gradebookStudent}
          grades={gbBootstrap.grades || []}
          classes={gbBootstrap.classes || []}
          subjects={gbBootstrap.subjects || []}
          structures={gbBootstrap.structures || {}}
          termLocks={gbBootstrap.termLocks || {}}
          academicYears={gbBootstrap.academicYears || ["2026-2027"]}
          activeAcademicYear={gbBootstrap.activeAcademicYear || "2026-2027"}
          allowedClassIds={gbBootstrap.allowedClassIds || []}
          canEditAny={isDev || isPrin}
          onStudentUpdated={loadData}
          onClose={() => setGradebookStudent(null)}
        />
      )}
    </div>
  );
}
