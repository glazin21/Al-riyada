import crypto from "node:crypto";
import {
  getSiteDataStore,
  getEnv,
  recordRoleRevocation,
  supabaseServer,
  syncUserPrimaryRole,
  verifyServerRole,
  type ServerVerifiedUser,
} from "../../src/lib/server-auth";
import {
  canAssignRole,
  canManageTargetRole,
  hasPermission,
  hasSupervisionAddon,
  isAdminOrAbove,
  isStaffRoleName,
  normalizePrimaryRole,
} from "../../src/lib/permissions";
import { formatEmailFrom } from "../../src/lib/email-config";
import {
  DEFAULT_ACADEMIC_YEAR,
  normalizeStructure,
  validateMark,
  type SubjectStructure,
  type TermGroup,
  type TermLockMap,
} from "../../src/lib/gradebook";

function isPrinOrDev(v: ServerVerifiedUser): boolean {
  return Boolean(v.role && isAdminOrAbove(v.role) && v.status !== "banned");
}

function isStaffRole(v: ServerVerifiedUser): boolean {
  return Boolean(
    v.role && v.status !== "banned" && (isAdminOrAbove(v.role) || v.role === "teacher"),
  );
}

function canViewPendingAccounts(v: ServerVerifiedUser): boolean {
  return hasPermission(v, "pending.students") || hasPermission(v, "pending.staff");
}

function canViewGradebookBootstrap(v: ServerVerifiedUser): boolean {
  return hasPermission(v, "students.view") || hasPermission(v, "grades.edit");
}

function normalizeName(s: string): string {
  return String(s || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

async function getTeacherAllowedClassIds(
  sb: ReturnType<typeof supabaseServer>,
  store: any,
  verified: ServerVerifiedUser,
  allClasses: any[],
): Promise<string[]> {
  if (isPrinOrDev(verified) || verified.role === "counselor" || hasSupervisionAddon(verified)) {
    return allClasses.map((c) => c.id);
  }
  if (verified.role !== "teacher") return [];

  const allowed: string[] = [];
  for (const c of allClasses) {
    if (c.owner_id && verified.userId && c.owner_id === verified.userId) {
      allowed.push(c.id);
      continue;
    }
    const meta = (await store.get(`class_meta:${c.id}`, {
      type: "json",
      consistency: "strong",
    })) as { teacher_ids?: string[]; teacher_emails?: string[] } | null;
    const ids = Array.isArray(meta?.teacher_ids) ? meta!.teacher_ids : [];
    const emails = Array.isArray(meta?.teacher_emails) ? meta!.teacher_emails : [];
    if (
      (verified.userId && ids.includes(verified.userId)) ||
      (verified.email && emails.includes(verified.email.toLowerCase()))
    ) {
      allowed.push(c.id);
    }
  }
  return allowed;
}

async function canTeacherManageClassId(
  sb: ReturnType<typeof supabaseServer>,
  store: any,
  classId: string,
  verified: ServerVerifiedUser,
): Promise<boolean> {
  if (!verified.role || verified.status === "banned" || verified.status === "pending") {
    return false;
  }
  if (isPrinOrDev(verified)) return true;
  if (verified.role !== "teacher" || !classId) {
    return false;
  }

  const { data: cls } = await sb
    .from("classes")
    .select("id, owner_id")
    .eq("id", classId)
    .maybeSingle();

  if (cls?.owner_id && verified.userId && cls.owner_id === verified.userId) {
    return true;
  }
  const meta = (await store.get(`class_meta:${classId}`, {
    type: "json",
    consistency: "strong",
  })) as { teacher_ids?: string[]; teacher_emails?: string[] } | null;
  const ids = Array.isArray(meta?.teacher_ids) ? meta!.teacher_ids : [];
  const emails = Array.isArray(meta?.teacher_emails) ? meta!.teacher_emails : [];
  if (verified.userId && ids.includes(verified.userId)) return true;
  if (verified.email && emails.includes(verified.email.toLowerCase())) return true;
  return false;
}

async function appendAuditLog(
  store: any,
  verified: ServerVerifiedUser,
  action: string,
  summary: string,
  meta?: Record<string, any>,
) {
  let logs =
    ((await store.get("audit_logs_list", { type: "json", consistency: "strong" })) as any[]) || [];
  logs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    actor_label: verified.fullName || verified.email || verified.role || "Staff",
    actor_id: verified.userId || null,
    summary,
    ...(meta ? { meta } : {}),
    created_at: new Date().toISOString(),
  });
  if (logs.length > 300) logs = logs.slice(0, 300);
  await store.setJSON("audit_logs_list", logs);
}

async function optionalNotifyEmail(to: string, subject: string, html: string) {
  const apiKey = getEnv("RESEND_API_KEY");
  const from = formatEmailFrom(
    getEnv("EMAIL_SENDER_ADDRESS") || getEnv("NOTIFY_FROM_EMAIL") || undefined,
    getEnv("EMAIL_SENDER_NAME") || undefined,
  );
  if (!apiKey || !to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function getGradebookSettings(store: any) {
  const raw = (await store.get("gradebook_settings", {
    type: "json",
    consistency: "strong",
  })) as {
    academicYears?: string[];
    activeAcademicYear?: string;
    studentsCanViewMarks?: boolean;
  } | null;

  const academicYears =
    Array.isArray(raw?.academicYears) && raw!.academicYears.length > 0
      ? raw!.academicYears
      : [DEFAULT_ACADEMIC_YEAR];
  const activeAcademicYear = raw?.activeAcademicYear || academicYears[0];
  const studentsCanViewMarks = Boolean(raw?.studentsCanViewMarks);

  return { academicYears, activeAcademicYear, studentsCanViewMarks };
}

function matchPendingClassIds(
  profile: any,
  meta: Record<string, any>,
  allClasses: any[],
  classMetas: Map<string, any>,
): string[] {
  const matched = new Set<string>();
  if (profile?.class_id) matched.add(profile.class_id);
  const metaClassId = String(meta?.class_id || "").trim();
  if (metaClassId) matched.add(metaClassId);

  const reqGradeId = profile?.grade_id || meta?.grade_id || null;
  const reqSec = normalizeName(
    String(meta?.requested_section || meta?.section || "")
      .replace(/^شعبة\s+/i, "")
      .replace(/^section\s+/i, ""),
  );

  if (reqSec) {
    for (const c of allClasses) {
      if (reqGradeId && c.grade_id !== reqGradeId) continue;
      const cm = classMetas.get(c.id);
      const secCode = normalizeName(cm?.section_code || "");
      const nameArClean = normalizeName(c.name_ar || "").replace(/^شعبة\s+/i, "");
      const nameEnClean = normalizeName(c.name_en || "").replace(/^section\s+/i, "");
      if (
        c.id === reqSec ||
        normalizeName(c.slug) === reqSec ||
        (secCode && secCode === reqSec) ||
        nameArClean === reqSec ||
        nameEnClean === reqSec
      ) {
        matched.add(c.id);
      }
    }
  }
  return Array.from(matched);
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const store = getSiteDataStore();
  const sb = supabaseServer();

  // ==================== GET ====================
  if (req.method === "GET") {
    const resource = url.searchParams.get("resource") || "";
    const verified = await verifyServerRole(req);

    try {
      // 1. Pending Accounts List (Part 1)
      if (resource === "pending") {
        if (
          !verified.role ||
          verified.status === "pending" ||
          verified.status === "banned" ||
          !canViewPendingAccounts(verified)
        ) {
          return Response.json(
            {
              error: "غير مصرح لك بالوصول إلى قائمة الحسابات قيد المراجعة.",
              error_en: "Unauthorized to view pending accounts.",
            },
            { status: 403 },
          );
        }

        const [
          authUsersRes,
          profilesRes,
          rolesRes,
          gradesRes,
          classesRes,
          studentsListRaw,
          rejectedRaw,
        ] = await Promise.all([
          sb.auth.admin.listUsers({ perPage: 200 }),
          sb
            .from("profiles")
            .select(
              "id, first_name, last_name, status, requested_role, grade_id, class_id, created_at",
            ),
          sb.from("user_roles").select("user_id, role"),
          sb.from("grades").select("id, slug, name_ar, name_en").order("sort"),
          sb.from("classes").select("id, slug, name_ar, name_en, grade_id, owner_id").order("sort"),
          store.get("student_records", { type: "json", consistency: "strong" }),
          store.get("rejected_accounts", { type: "json", consistency: "strong" }),
        ]);

        const authUsers = authUsersRes?.data?.users || [];
        const profilesMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
        const rolesMap = new Map<string, string[]>();
        for (const r of rolesRes.data || []) {
          const arr = rolesMap.get(r.user_id) || [];
          arr.push(r.role);
          rolesMap.set(r.user_id, arr);
        }
        const gradesMap = new Map((gradesRes.data || []).map((g: any) => [g.id, g]));
        const allClasses = classesRes.data || [];
        const classMap = new Map(allClasses.map((c: any) => [c.id, c]));

        const classMetas = new Map<string, any>();
        await Promise.all(
          allClasses.map(async (c: any) => {
            const m = await store.get(`class_meta:${c.id}`, {
              type: "json",
              consistency: "strong",
            });
            if (m) classMetas.set(c.id, m);
          }),
        );

        const allowedClassIds = await getTeacherAllowedClassIds(sb, store, verified, allClasses);
        const existingStudents: any[] = Array.isArray(studentsListRaw) ? studentsListRaw : [];
        const rejectedList: any[] = Array.isArray(rejectedRaw) ? rejectedRaw : [];

        // Build all pending entries first so duplicate detection compares across them
        const rawPending: any[] = [];
        for (const u of authUsers) {
          const prof = profilesMap.get(u.id);
          const uRoles = rolesMap.get(u.id) || [];
          // Skip approved, banned/rejected, or users with elevated assigned roles
          const status = prof?.status || "pending";
          if (status !== "pending" || uRoles.length > 0) continue;

          const meta = u.user_metadata || {};
          const fullName =
            String(
              meta.full_name_three_part ||
                [prof?.first_name || meta.first_name, prof?.last_name || meta.last_name]
                  .filter(Boolean)
                  .join(" "),
            ).trim() ||
            u.email ||
            "";
          const reqRole = String(prof?.requested_role || meta.requested_role || "student");
          const reqGradeId = prof?.grade_id || meta.grade_id || null;
          const matchedClassIds = matchPendingClassIds(prof, meta, allClasses, classMetas);
          const resolvedClassId = prof?.class_id || matchedClassIds[0] || null;
          const resolvedClass = resolvedClassId ? classMap.get(resolvedClassId) : null;
          const resolvedGrade = reqGradeId ? gradesMap.get(reqGradeId) : null;

          rawPending.push({
            userId: u.id,
            email: u.email || "",
            emailConfirmed: Boolean(u.email_confirmed_at),
            createdAt: u.created_at || prof?.created_at || "",
            fullName,
            requestedRole: reqRole,
            requestedGradeId: reqGradeId,
            requestedGradeNameAr: resolvedGrade?.name_ar || "",
            requestedGradeNameEn: resolvedGrade?.name_en || "",
            requestedClassId: resolvedClassId,
            requestedSection: meta.requested_section || resolvedClass?.name_ar || "",
            matchedClassIds,
            guardianName: String(meta.guardian_name || "").trim(),
            guardianPhone: String(meta.guardian_phone || "").trim(),
          });
        }

        // Attach possible duplicates (matches student_records or another pending account)
        const withDupes = rawPending.map((item) => {
          const dupes: Array<{ type: string; id: string; label: string; email?: string }> = [];
          const normItemName = normalizeName(item.fullName);
          const normItemEmail = (item.email || "").toLowerCase();

          for (const st of existingStudents) {
            const nameMatch = normItemName && normalizeName(st.full_name) === normItemName;
            const emailMatch =
              normItemEmail && st.email && st.email.toLowerCase() === normItemEmail;
            if (nameMatch || emailMatch) {
              dupes.push({
                type: "student",
                id: st.id,
                label: st.full_name,
                email: st.email || undefined,
              });
            }
          }
          for (const other of rawPending) {
            if (other.userId === item.userId) continue;
            if (normItemName && normalizeName(other.fullName) === normItemName) {
              dupes.push({
                type: "pending",
                id: other.userId,
                label: other.fullName,
                email: other.email,
              });
            }
          }
          return { ...item, possibleDuplicates: dupes };
        });

        const pendingStudentsAll = withDupes.filter(
          (p) => p.requestedRole === "student" || p.requestedRole === "parent",
        );
        const pendingStaffAll = withDupes.filter((p) => isStaffRoleName(p.requestedRole));

        const pendingStudents =
          isPrinOrDev(verified) || hasSupervisionAddon(verified)
            ? pendingStudentsAll
            : pendingStudentsAll.filter((p) =>
                p.matchedClassIds.some((cid: string) => allowedClassIds.includes(cid)),
              );

        const pendingStaff = isPrinOrDev(verified)
          ? pendingStaffAll.filter((p) => canManageTargetRole(verified.role, p.requestedRole))
          : [];

        return Response.json({
          pendingStudents,
          pendingStaff,
          rejected:
            isPrinOrDev(verified) || hasSupervisionAddon(verified) ? rejectedList.slice(0, 50) : [],
          allowedClassIds,
          grades: gradesRes.data || [],
          classes: allClasses,
        });
      }

      // 2. Gradebook Bootstrap (Parts 2–4)
      if (resource === "gradebook_bootstrap") {
        if (
          !verified.role ||
          verified.status === "pending" ||
          verified.status === "banned" ||
          !canViewGradebookBootstrap(verified)
        ) {
          return Response.json({ error: "Unauthorized" }, { status: 403 });
        }

        const [
          settings,
          gradesRes,
          classesRes,
          subjectsRes,
          structuresRaw,
          locksRaw,
          studentsRaw,
          rejectedRaw,
        ] = await Promise.all([
          getGradebookSettings(store),
          sb.from("grades").select("id, slug, name_ar, name_en, stage, sort").order("sort"),
          sb.from("classes").select("id, slug, name_ar, name_en, grade_id, owner_id").order("sort"),
          sb
            .from("subjects")
            .select("id, class_id, name_ar, name_en, teacher_name_ar, teacher_name_en")
            .order("sort"),
          store.get("gradebook_structures", { type: "json", consistency: "strong" }),
          store.get("gradebook_locks", { type: "json", consistency: "strong" }),
          store.get("student_records", { type: "json", consistency: "strong" }),
          store.get("rejected_accounts", { type: "json", consistency: "strong" }),
        ]);

        const allClasses = classesRes.data || [];
        const allowedClassIds = await getTeacherAllowedClassIds(sb, store, verified, allClasses);
        const allStudents: any[] = Array.isArray(studentsRaw) ? studentsRaw : [];
        const visibleStudents =
          isPrinOrDev(verified) || verified.role === "counselor" || hasSupervisionAddon(verified)
            ? allStudents
            : allStudents.filter((s) => s.class_id && allowedClassIds.includes(s.class_id));

        return Response.json({
          ...settings,
          grades: gradesRes.data || [],
          classes: allClasses,
          subjects: subjectsRes.data || [],
          structures: (structuresRaw as Record<string, SubjectStructure>) || {},
          termLocks: (locksRaw as TermLockMap) || {},
          allowedClassIds,
          students: visibleStudents,
          rejectedCount: Array.isArray(rejectedRaw) ? rejectedRaw.length : 0,
        });
      }

      // 3. Single Student Marks & Grade History (Part 2 & Part 3)
      if (resource === "student_marks") {
        const studentId = url.searchParams.get("studentId") || "";
        if (!studentId) return Response.json({ error: "studentId required" }, { status: 400 });
        if (!verified.role || verified.status === "pending" || verified.status === "banned") {
          return Response.json({ error: "Unauthorized" }, { status: 403 });
        }

        const [studentsRaw, settings] = await Promise.all([
          store.get("student_records", { type: "json", consistency: "strong" }),
          getGradebookSettings(store),
        ]);
        const students: any[] = Array.isArray(studentsRaw) ? studentsRaw : [];
        const student = students.find((s) => s.id === studentId);
        if (!student) return Response.json({ error: "Student not found" }, { status: 404 });

        if (!isPrinOrDev(verified)) {
          if (verified.role === "teacher") {
            const ok =
              student.class_id &&
              (await canTeacherManageClassId(sb, store, student.class_id, verified));
            if (!ok) {
              return Response.json(
                { error: "غير مصرح لك بعرض درجات طالب خارج شعبك المكلف بها." },
                { status: 403 },
              );
            }
          } else {
            // Student / Parent self read
            if (
              !settings.studentsCanViewMarks ||
              !verified.userId ||
              student.user_id !== verified.userId
            ) {
              return Response.json({ error: "Unauthorized" }, { status: 403 });
            }
          }
        }

        const marksByYear =
          ((await store.get(`gradebook_marks:${studentId}`, {
            type: "json",
            consistency: "strong",
          })) as Record<string, any>) || {};

        return Response.json({
          student,
          marksByYear,
          gradeHistory: Array.isArray(student.grade_history) ? student.grade_history : [],
        });
      }

      // 4. Class Subject Marks Bulk Read (Part 4 Class View)
      if (resource === "class_marks") {
        const classId = url.searchParams.get("classId") || "";
        const subjectId = url.searchParams.get("subjectId") || "";
        const academicYear = url.searchParams.get("academicYear") || DEFAULT_ACADEMIC_YEAR;
        if (!classId || !subjectId) {
          return Response.json({ error: "classId and subjectId required" }, { status: 400 });
        }
        if (!(await canTeacherManageClassId(sb, store, classId, verified))) {
          return Response.json({ error: "Unauthorized for this class" }, { status: 403 });
        }

        const [studentsRaw, structuresRaw, locksRaw, gradesRes, classesRes] = await Promise.all([
          store.get("student_records", { type: "json", consistency: "strong" }),
          store.get("gradebook_structures", { type: "json", consistency: "strong" }),
          store.get("gradebook_locks", { type: "json", consistency: "strong" }),
          sb.from("grades").select("id, name_ar, name_en"),
          sb
            .from("classes")
            .select("id, grade_id, name_ar, name_en")
            .eq("id", classId)
            .maybeSingle(),
        ]);

        const cls = classesRes.data;
        const students: any[] = (Array.isArray(studentsRaw) ? studentsRaw : []).filter(
          (s) =>
            s.class_id === classId ||
            (cls &&
              !s.class_id &&
              s.section === cls.name_ar &&
              (gradesRes.data || []).some(
                (g: any) => g.id === cls.grade_id && g.name_ar === s.grade,
              )),
        );

        const marksByStudent: Record<string, any> = {};
        const gradeKey = cls?.grade_id || "";
        await Promise.all(
          students.map(async (st) => {
            const m = (await store.get(`gradebook_marks:${st.id}`, {
              type: "json",
              consistency: "strong",
            })) as Record<string, any> | null;
            const yearBucket = m?.[academicYear] || {};
            const gKey = st.grade_id || gradeKey;
            marksByStudent[st.id] = yearBucket?.[gKey]?.[subjectId] || {};
          }),
        );

        const structures = (structuresRaw as Record<string, SubjectStructure>) || {};
        const structure = normalizeStructure(structures[`${classId}:${subjectId}`]);
        const locks = ((locksRaw as TermLockMap) || {})?.[academicYear]?.[classId] || {};

        return Response.json({
          students,
          structure,
          locks,
          marksByStudent,
        });
      }

      // 5. Student Self Marks View (Part 3 Read-Only Portal)
      if (resource === "my_marks") {
        if (!verified.role || verified.status === "pending" || verified.status === "banned") {
          return Response.json(
            { error: "يرجى تسجيل الدخول بحساب معتمد.", error_en: "Verified account required." },
            { status: 403 },
          );
        }

        const settings = await getGradebookSettings(store);
        if (!settings.studentsCanViewMarks && !isPrinOrDev(verified)) {
          return Response.json({
            enabled: false,
            student: null,
          });
        }

        const [studentsRaw, subjectsRes, structuresRaw, classesRes, gradesRes] = await Promise.all([
          store.get("student_records", { type: "json", consistency: "strong" }),
          sb.from("subjects").select("id, class_id, name_ar, name_en").order("sort"),
          store.get("gradebook_structures", { type: "json", consistency: "strong" }),
          sb.from("classes").select("id, slug, name_ar, name_en, grade_id"),
          sb.from("grades").select("id, slug, name_ar, name_en"),
        ]);

        const students: any[] = Array.isArray(studentsRaw) ? studentsRaw : [];
        const student =
          students.find((s) => verified.userId && s.user_id === verified.userId) ||
          students.find(
            (s) =>
              verified.email && s.email && s.email.toLowerCase() === verified.email.toLowerCase(),
          ) ||
          null;

        if (!student) {
          return Response.json({
            enabled: true,
            student: null,
            ...settings,
            marksByYear: {},
          });
        }

        const marksByYear =
          ((await store.get(`gradebook_marks:${student.id}`, {
            type: "json",
            consistency: "strong",
          })) as Record<string, any>) || {};

        return Response.json({
          enabled: true,
          student,
          ...settings,
          subjects: subjectsRes.data || [],
          classes: classesRes.data || [],
          grades: gradesRes.data || [],
          structures: (structuresRaw as Record<string, SubjectStructure>) || {},
          marksByYear,
        });
      }

      return Response.json({ error: "Unknown resource" }, { status: 400 });
    } catch (err: any) {
      return Response.json({ error: err?.message || "Server error" }, { status: 500 });
    }
  }

  // ==================== POST ====================
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const verified = await verifyServerRole(req, body);
    const { action } = body;

    if (!verified.role || verified.status === "pending" || verified.status === "banned") {
      return Response.json(
        { error: "غير مصرح لك بتنفيذ هذا الإجراء.", error_en: "Unauthorized." },
        { status: 403 },
      );
    }

    // Helpers shared across approve/reject/bulk
    const processApprove = async (userId: string, overrides: Record<string, any> = {}) => {
      const [{ data: uData }, { data: prof }, allClassesRes, allGradesRes] = await Promise.all([
        sb.auth.admin.getUserById(userId),
        sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
        sb.from("classes").select("id, slug, name_ar, name_en, grade_id, owner_id"),
        sb.from("grades").select("id, slug, name_ar, name_en"),
      ]);

      const u = uData?.user;
      if (!u) throw new Error("User not found");

      const allClasses = allClassesRes.data || [];
      const allGrades = allGradesRes.data || [];
      const classMetas = new Map<string, any>();
      await Promise.all(
        allClasses.map(async (c: any) => {
          const m = await store.get(`class_meta:${c.id}`, { type: "json", consistency: "strong" });
          if (m) classMetas.set(c.id, m);
        }),
      );

      const meta = u.user_metadata || {};
      const requestedRole =
        normalizePrimaryRole(String(prof?.requested_role || meta.requested_role || "student")) ||
        "student";
      if (overrides.role && normalizePrimaryRole(String(overrides.role)) !== requestedRole) {
        return {
          ok: false as const,
          status: 403,
          error: "تغيير الرتب مسموح فقط من خلال قسم «ترقية الحسابات» في لوحة الأدوار.",
        };
      }
      const targetRole = requestedRole;

      if (isStaffRoleName(targetRole)) {
        if (!isPrinOrDev(verified) || !canAssignRole(verified.role, targetRole)) {
          return {
            ok: false as const,
            status: 403,
            error: "لا تملك صلاحية اعتماد هذه الرتبة.",
          };
        }
      } else if (!canViewPendingAccounts(verified)) {
        return {
          ok: false as const,
          status: 403,
          error: "غير مصرح لك باعتماد حسابات الطلبة.",
        };
      }

      const matched = matchPendingClassIds(prof, meta, allClasses, classMetas);
      const chosenClassId =
        overrides.classId !== undefined
          ? overrides.classId || null
          : prof?.class_id || matched[0] || null;
      const chosenClass = chosenClassId
        ? allClasses.find((c: any) => c.id === chosenClassId)
        : null;
      const chosenGradeId =
        overrides.gradeId !== undefined
          ? overrides.gradeId || null
          : chosenClass?.grade_id || prof?.grade_id || meta.grade_id || null;
      const chosenGrade = chosenGradeId ? allGrades.find((g: any) => g.id === chosenGradeId) : null;

      if (!isPrinOrDev(verified) && !hasSupervisionAddon(verified)) {
        const allowedClassIds = await getTeacherAllowedClassIds(sb, store, verified, allClasses);
        const targetCid = chosenClassId || matched[0];
        if (!targetCid || !allowedClassIds.includes(targetCid)) {
          return {
            ok: false as const,
            status: 403,
            error: "لا يمكنك اعتماد طالب لا ينتمي إلى شعبك المكلف بها.",
          };
        }
      }

      const fullName = String(
        overrides.fullName ||
          meta.full_name_three_part ||
          [prof?.first_name || meta.first_name, prof?.last_name || meta.last_name]
            .filter(Boolean)
            .join(" ") ||
          u.email,
      ).trim();

      const parts = fullName.split(/\s+/);
      const firstName = parts.slice(0, Math.max(1, parts.length - 1)).join(" ");
      const lastName = parts.length > 1 ? parts[parts.length - 1] : "";

      const validDbRole = targetRole;

      await sb
        .from("profiles")
        .update({
          status: "approved",
          first_name: firstName,
          last_name: lastName,
          grade_id: chosenGradeId,
          class_id: chosenClassId,
        })
        .eq("id", userId);

      await syncUserPrimaryRole(
        sb,
        store,
        { userId, email: u.email || null },
        validDbRole,
        "approved",
      );

      let linkedStudent: any = null;
      if (validDbRole === "student") {
        const students: any[] =
          ((await store.get("student_records", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        const secLabel =
          overrides.section ||
          chosenClass?.name_ar ||
          String(meta.requested_section || "A").trim() ||
          "A";
        const gradeLabel = chosenGrade?.name_ar || "الأول المتوسط";

        const existingIdx = students.findIndex(
          (s) =>
            s.user_id === userId ||
            (u.email && s.email && s.email.toLowerCase() === u.email.toLowerCase()),
        );

        if (existingIdx >= 0) {
          students[existingIdx] = {
            ...students[existingIdx],
            user_id: userId,
            email: u.email || students[existingIdx].email || "",
            full_name: fullName,
            grade_id: chosenGradeId,
            grade: gradeLabel,
            class_id: chosenClassId,
            section: secLabel,
            guardian_name: students[existingIdx].guardian_name || meta.guardian_name || "",
            guardian_phone: students[existingIdx].guardian_phone || meta.guardian_phone || "",
            updated_at: new Date().toISOString(),
          };
          linkedStudent = students[existingIdx];
        } else {
          linkedStudent = {
            id: `stu_${crypto.randomUUID().slice(0, 12)}`,
            user_id: userId,
            email: u.email || "",
            full_name: fullName,
            grade_id: chosenGradeId,
            grade: gradeLabel,
            class_id: chosenClassId,
            section: secLabel,
            guardian_name: String(meta.guardian_name || "").trim(),
            guardian_phone: String(meta.guardian_phone || "").trim(),
            subject_marks: {},
            absence_days: 0,
            excused_leaves: [],
            notes: "",
            grade_history: [],
            created_at: new Date().toISOString(),
          };
          students.push(linkedStudent);
        }
        await store.setJSON("student_records", students);
      }

      await appendAuditLog(
        store,
        verified,
        "approve_pending",
        `اعتماد حساب (${validDbRole}): ${fullName} (${u.email || userId}) — ${chosenGrade?.name_ar || ""} ${chosenClass?.name_ar || ""}`.trim(),
        { targetUserId: userId, role: validDbRole, gradeId: chosenGradeId, classId: chosenClassId },
      );

      if (body.sendEmail && u.email) {
        await optionalNotifyEmail(
          u.email,
          "تم اعتماد حسابك في ثانوية الريادة للمتفوقين / Account Approved",
          `<p>مرحباً ${fullName}، تم اعتماد حسابك (${validDbRole}) في منصة ثانوية الريادة للمتفوقين.</p>`,
        );
      }

      return { ok: true as const, student: linkedStudent };
    };

    const processReject = async (userId: string, reason = "") => {
      const [{ data: uData }, { data: prof }, allClassesRes] = await Promise.all([
        sb.auth.admin.getUserById(userId),
        sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
        sb.from("classes").select("id, slug, name_ar, name_en, grade_id, owner_id"),
      ]);

      const u = uData?.user;
      if (!u) throw new Error("User not found");
      const meta = u.user_metadata || {};
      const requestedRole = String(prof?.requested_role || meta.requested_role || "student");
      const allClasses = allClassesRes.data || [];
      const classMetas = new Map<string, any>();
      await Promise.all(
        allClasses.map(async (c: any) => {
          const m = await store.get(`class_meta:${c.id}`, { type: "json", consistency: "strong" });
          if (m) classMetas.set(c.id, m);
        }),
      );

      if (!isPrinOrDev(verified)) {
        if (isStaffRoleName(requestedRole)) {
          return { ok: false as const, status: 403, error: "Unauthorized" };
        }
        if (!hasSupervisionAddon(verified)) {
          const allowedClassIds = await getTeacherAllowedClassIds(sb, store, verified, allClasses);
          const matched = matchPendingClassIds(prof, meta, allClasses, classMetas);
          if (!matched.some((cid) => allowedClassIds.includes(cid))) {
            return { ok: false as const, status: 403, error: "Unauthorized for this class" };
          }
        }
      } else if (
        isStaffRoleName(requestedRole) &&
        !canManageTargetRole(verified.role, requestedRole)
      ) {
        return {
          ok: false as const,
          status: 403,
          error: "لا تملك صلاحية رفض طلب هذه الرتبة حسب التسلسل الهرمي.",
        };
      }

      const fullName = String(
        meta.full_name_three_part ||
          [prof?.first_name || meta.first_name, prof?.last_name || meta.last_name]
            .filter(Boolean)
            .join(" ") ||
          u.email,
      ).trim();

      // Always strip all roles and immediately revoke any active role tokens
      await sb.from("user_roles").delete().eq("user_id", userId);
      await recordRoleRevocation(store, {
        userId,
        email: u.email || null,
        deletedRole: true,
      });

      const isElevatedRequest =
        requestedRole === "principal" ||
        requestedRole === "developer" ||
        requestedRole === "teacher";

      if (isElevatedRequest) {
        // Refusing a Principal/staff request permanently DELETES the request so it cannot linger or be abused
        await sb.from("profiles").delete().eq("id", userId);
        const { error: delErr } = await sb.auth.admin.deleteUser(userId);
        if (delErr) {
          // Fallback if user has FK constraints: scrub requested_role and block access
          await sb
            .from("profiles")
            .update({ status: "banned", requested_role: "student" as any })
            .eq("id", userId);
          await sb.auth.admin
            .updateUserById(userId, { user_metadata: { ...meta, requested_role: null } })
            .catch(() => null);
        }

        // Remove from rejected_accounts & school_users_list so the refused request is completely gone
        const existingRej: any[] =
          ((await store.get("rejected_accounts", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        const cleanedRej = existingRej.filter(
          (r) =>
            r.userId !== userId && (!u.email || r.email?.toLowerCase() !== u.email.toLowerCase()),
        );
        if (cleanedRej.length !== existingRej.length) {
          await store.setJSON("rejected_accounts", cleanedRej);
        }

        const schoolUsers: any[] =
          ((await store.get("school_users_list", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        const cleanedUsers = schoolUsers.filter(
          (su) =>
            su.id !== userId && (!u.email || su.email?.toLowerCase() !== u.email.toLowerCase()),
        );
        if (cleanedUsers.length !== schoolUsers.length) {
          await store.setJSON("school_users_list", cleanedUsers);
        }

        await appendAuditLog(
          store,
          verified,
          "reject_and_delete_pending",
          `رفض وحذف طلب (${requestedRole}): ${fullName} (${u.email || userId})${reason ? ` — السبب: ${reason}` : ""}`,
          { targetUserId: userId, requestedRole, deleted: true, reason },
        );
      } else {
        await sb
          .from("profiles")
          .update({ status: "banned", requested_role: "student" as any })
          .eq("id", userId);

        const rejected: any[] =
          ((await store.get("rejected_accounts", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        rejected.unshift({
          id: `rej_${Date.now()}`,
          userId,
          email: u.email || "",
          fullName,
          requestedRole,
          reason: String(reason || "").trim(),
          rejectedBy: verified.email || verified.role,
          rejectedAt: new Date().toISOString(),
        });
        await store.setJSON("rejected_accounts", rejected.slice(0, 200));

        await appendAuditLog(
          store,
          verified,
          "reject_pending",
          `رفض حساب: ${fullName} (${u.email || userId})${reason ? ` — السبب: ${reason}` : ""}`,
          { targetUserId: userId, reason },
        );
      }

      if (body.sendEmail && u.email) {
        await optionalNotifyEmail(
          u.email,
          "تحديث حول طلب التسجيل / Registration Update",
          `<p>مرحباً ${fullName}، تعذر اعتماد طلب تسجيلك في منصة ثانوية الريادة.${reason ? `<br/>السبب: ${reason}` : ""}</p>`,
        );
      }

      return { ok: true as const };
    };

    // ---------- 1. PENDING ACCOUNTS ACTIONS ----------
    if (action === "approve_pending") {
      if (!canViewPendingAccounts(verified) || !body.userId) {
        return Response.json({ error: "Unauthorized or userId required" }, { status: 403 });
      }
      const res = await processApprove(body.userId, body.overrides || {});
      if (!res.ok) return Response.json({ error: res.error }, { status: res.status });
      return Response.json({ success: true, student: res.student });
    }

    if (action === "reject_pending") {
      if (!canViewPendingAccounts(verified) || !body.userId) {
        return Response.json({ error: "Unauthorized or userId required" }, { status: 403 });
      }
      const res = await processReject(body.userId, body.reason || "");
      if (!res.ok) return Response.json({ error: res.error }, { status: res.status });
      return Response.json({ success: true });
    }

    if (action === "bulk_pending") {
      if (!canViewPendingAccounts(verified) || !Array.isArray(body.items)) {
        return Response.json({ error: "Unauthorized or items required" }, { status: 403 });
      }
      let processed = 0;
      const errors: string[] = [];
      for (const item of body.items) {
        if (!item?.userId) continue;
        const res =
          item.decision === "reject"
            ? await processReject(item.userId, item.reason || body.reason || "")
            : await processApprove(item.userId, item.overrides || {});
        if (res.ok) processed++;
        else errors.push(res.error);
      }
      if (processed === 0 && errors.length > 0) {
        return Response.json({ error: errors[0], errors }, { status: 403 });
      }
      return Response.json({ success: true, processed, errors });
    }

    // ---------- 2. CHANGE STUDENT GRADE / CLASS (NEVER DELETES MARKS) ----------
    if (action === "change_student_grade") {
      if (!isStaffRole(verified)) return Response.json({ error: "Unauthorized" }, { status: 403 });
      const { studentId, newGradeId, newClassId, newGradeName, newSectionName, academicYear } =
        body;
      if (!studentId || (!newGradeId && !newGradeName)) {
        return Response.json({ error: "studentId and target grade required" }, { status: 400 });
      }

      const students: any[] =
        ((await store.get("student_records", { type: "json", consistency: "strong" })) as any[]) ||
        [];
      const idx = students.findIndex((s) => s.id === studentId);
      if (idx === -1) return Response.json({ error: "Student not found" }, { status: 404 });

      const st = students[idx];
      if (!isPrinOrDev(verified)) {
        const oldOk =
          !st.class_id || (await canTeacherManageClassId(sb, store, st.class_id, verified));
        const newOk =
          newClassId && (await canTeacherManageClassId(sb, store, newClassId, verified));
        if (!oldOk || !newOk) {
          return Response.json(
            { error: "غير مصرح لك بنقل طالب بين شعب لا تشرف عليها." },
            { status: 403 },
          );
        }
      }

      const history = Array.isArray(st.grade_history) ? [...st.grade_history] : [];
      if (st.grade_id || st.grade) {
        history.unshift({
          grade_id: st.grade_id || null,
          grade: st.grade,
          class_id: st.class_id || null,
          section: st.section,
          academic_year: academicYear || DEFAULT_ACADEMIC_YEAR,
          switched_at: new Date().toISOString(),
          switched_by: verified.fullName || verified.email || verified.role,
        });
      }

      const oldSummary = `${st.grade || ""} - ${st.section || ""}`;
      students[idx] = {
        ...st,
        grade_id: newGradeId || null,
        grade: newGradeName || st.grade,
        class_id: newClassId || null,
        section: newSectionName || st.section,
        grade_history: history.slice(0, 30),
        updated_at: new Date().toISOString(),
      };
      await store.setJSON("student_records", students);

      if (st.user_id) {
        await sb
          .from("profiles")
          .update({
            grade_id: newGradeId || null,
            class_id: newClassId || null,
          })
          .eq("id", st.user_id);
      }

      await appendAuditLog(
        store,
        verified,
        "change_student_grade",
        `نقل الطالب ${st.full_name} من (${oldSummary}) إلى (${students[idx].grade} - ${students[idx].section}) مع حفظ الدرجات السابقة`,
        { studentId, from: oldSummary, to: `${students[idx].grade} - ${students[idx].section}` },
      );

      return Response.json({ success: true, student: students[idx] });
    }

    // ---------- 3. SAVE SINGLE MARK CELL (WITH LOCK + BOUNDS + AUDIT) ----------
    if (action === "save_mark") {
      if (!isStaffRole(verified)) return Response.json({ error: "Unauthorized" }, { status: 403 });
      const { studentId, academicYear, gradeId, classId, subjectId, periodId, value, crossedOut } =
        body;
      if (!studentId || !gradeId || !subjectId || !periodId) {
        return Response.json(
          { error: "studentId, gradeId, subjectId, and periodId required" },
          { status: 400 },
        );
      }
      const yr = String(academicYear || DEFAULT_ACADEMIC_YEAR).trim();

      const students: any[] =
        ((await store.get("student_records", { type: "json", consistency: "strong" })) as any[]) ||
        [];
      const student = students.find((s) => s.id === studentId);
      if (!student) return Response.json({ error: "Student not found" }, { status: 404 });

      const effectiveClassId = String(classId || student.class_id || "").trim();
      if (
        !effectiveClassId ||
        !(await canTeacherManageClassId(sb, store, effectiveClassId, verified))
      ) {
        return Response.json(
          {
            error: "غير مصرح لك بتعديل درجات هذه الشعبة.",
            error_en: "Unauthorized to edit marks for this class.",
          },
          { status: 403 },
        );
      }

      const [structuresRaw, locksRaw, subRes] = await Promise.all([
        store.get("gradebook_structures", { type: "json", consistency: "strong" }),
        store.get("gradebook_locks", { type: "json", consistency: "strong" }),
        sb.from("subjects").select("id, name_ar").eq("id", subjectId).maybeSingle(),
      ]);

      const structure = normalizeStructure(
        (structuresRaw as Record<string, SubjectStructure> | null)?.[
          `${effectiveClassId}:${subjectId}`
        ],
      );
      const period = structure.periods.find((p) => p.id === periodId);
      const periodGroup: TermGroup =
        period?.group ||
        (periodId.startsWith("half") ? "half_year" : periodId.startsWith("t2") ? "term2" : "term1");

      const locks = ((locksRaw as TermLockMap) || {})?.[yr]?.[effectiveClassId] || {};
      if (locks[periodGroup]) {
        return Response.json(
          {
            error: "هذا الفصل مقفل من قبل الإدارة ولا يمكن تعديل الدرجات.",
            error_en: "This term is locked by administration.",
          },
          { status: 403 },
        );
      }

      const validation = validateMark(value, structure.maxMark);
      if (!validation.valid) {
        return Response.json(
          {
            error: `يجب أن تكون الدرجة بين 0 و ${structure.maxMark}`,
            error_en: validation.error,
          },
          { status: 400 },
        );
      }

      const marksKey = `gradebook_marks:${studentId}`;
      const allMarks =
        ((await store.get(marksKey, { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};

      if (!allMarks[yr]) allMarks[yr] = {};
      if (!allMarks[yr][gradeId]) allMarks[yr][gradeId] = {};
      if (!allMarks[yr][gradeId][subjectId]) allMarks[yr][gradeId][subjectId] = {};

      const oldCell = allMarks[yr][gradeId][subjectId][periodId] || {
        value: null,
        crossedOut: false,
      };
      const newCell = {
        value: validation.parsed,
        crossedOut: Boolean(crossedOut),
      };
      allMarks[yr][gradeId][subjectId][periodId] = newCell;
      await store.setJSON(marksKey, allMarks);

      const oldDesc = oldCell.crossedOut
        ? "مشطوبة"
        : oldCell.value === null
          ? "فارغ"
          : oldCell.value;
      const newDesc = newCell.crossedOut
        ? "مشطوبة"
        : newCell.value === null
          ? "فارغ"
          : newCell.value;
      await appendAuditLog(
        store,
        verified,
        "edit_mark",
        `درجة ${student.full_name} — ${subRes.data?.name_ar || subjectId} (${period?.label_ar || periodId}) [${yr}]: ${oldDesc} -> ${newDesc}`,
        { studentId, academicYear: yr, gradeId, subjectId, periodId, oldCell, newCell },
      );

      return Response.json({
        success: true,
        cell: newCell,
        marksByYear: allMarks,
      });
    }

    // ---------- 4. SAVE CLASS-WIDE SUBJECT STRUCTURE (PART 3) ----------
    if (action === "save_subject_structure") {
      if (!isStaffRole(verified)) return Response.json({ error: "Unauthorized" }, { status: 403 });
      const { classId, subjectId, structure: rawStruct } = body;
      if (!classId || !subjectId) {
        return Response.json({ error: "classId and subjectId required" }, { status: 400 });
      }
      if (!(await canTeacherManageClassId(sb, store, classId, verified))) {
        return Response.json({ error: "Unauthorized for this class" }, { status: 403 });
      }

      const normalized = normalizeStructure(rawStruct);
      const structures =
        ((await store.get("gradebook_structures", {
          type: "json",
          consistency: "strong",
        })) as Record<string, SubjectStructure>) || {};
      structures[`${classId}:${subjectId}`] = normalized;
      await store.setJSON("gradebook_structures", structures);

      await appendAuditLog(
        store,
        verified,
        "save_subject_structure",
        `تحديث هيكل الفترات للمادة (${subjectId}) للشعبة (${classId}): max=${normalized.maxMark}, pass=${normalized.passMark}, periods=${normalized.periods.length}`,
      );

      return Response.json({ success: true, structure: normalized });
    }

    // ---------- 5. LOCK / UNLOCK TERM GRADES (PRINCIPAL / DEV ONLY — PART 4) ----------
    if (action === "toggle_term_lock") {
      if (!isPrinOrDev(verified)) {
        return Response.json(
          {
            error: "صلاحية المدير أو المطور مطلوبة لقفل الدرجات.",
            error_en: "Principal or Developer required to lock grades.",
          },
          { status: 403 },
        );
      }
      const { academicYear, classId, termGroup, locked } = body;
      if (!classId || !["term1", "half_year", "term2"].includes(termGroup)) {
        return Response.json({ error: "classId and valid termGroup required" }, { status: 400 });
      }
      const yr = String(academicYear || DEFAULT_ACADEMIC_YEAR).trim();
      const locks =
        ((await store.get("gradebook_locks", {
          type: "json",
          consistency: "strong",
        })) as TermLockMap) || {};
      if (!locks[yr]) locks[yr] = {};
      if (!locks[yr][classId]) locks[yr][classId] = {};
      locks[yr][classId][termGroup as TermGroup] = Boolean(locked);
      await store.setJSON("gradebook_locks", locks);

      await appendAuditLog(
        store,
        verified,
        "toggle_term_lock",
        `${locked ? "قفل" : "فتح"} درجات ${termGroup} للشعبة (${classId}) للعام ${yr}`,
      );

      return Response.json({ success: true, termLocks: locks });
    }

    // ---------- 6. GRADEBOOK SETTINGS (ACADEMIC YEARS & STUDENT VIEW — PRIN/DEV) ----------
    if (action === "update_gradebook_settings") {
      if (!isPrinOrDev(verified)) {
        return Response.json({ error: "Principal or Developer required" }, { status: 403 });
      }
      const current = await getGradebookSettings(store);
      const nextYears = [...current.academicYears];
      if (body.addAcademicYear) {
        const y = String(body.addAcademicYear).trim().slice(0, 30);
        if (y && !nextYears.includes(y)) nextYears.unshift(y);
      }
      const nextSettings = {
        academicYears: nextYears,
        activeAcademicYear: body.activeAcademicYear
          ? String(body.activeAcademicYear).trim()
          : body.addAcademicYear
            ? String(body.addAcademicYear).trim()
            : current.activeAcademicYear,
        studentsCanViewMarks:
          typeof body.studentsCanViewMarks === "boolean"
            ? body.studentsCanViewMarks
            : current.studentsCanViewMarks,
      };
      await store.setJSON("gradebook_settings", nextSettings);
      await appendAuditLog(
        store,
        verified,
        "update_gradebook_settings",
        `تحديث إعدادات الدرجات: العام النشط=${nextSettings.activeAcademicYear}, عرض الدرجات للطلبة=${nextSettings.studentsCanViewMarks}`,
      );
      return Response.json({ success: true, ...nextSettings });
    }

    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    return Response.json({ error: err?.message || "Server error" }, { status: 500 });
  }
};
