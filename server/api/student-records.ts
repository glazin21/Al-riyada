import {
  getAllExtendedRoles,
  getSiteDataStore,
  supabaseServer,
  verifyServerRole,
} from "../../src/lib/server-auth";
import {
  hasPermission,
  hasSupervisionAddon,
  isAdminOrAbove,
  normalizePrimaryRole,
} from "../../src/lib/permissions";

export default async (req: Request) => {
  const url = new URL(req.url);
  const store = getSiteDataStore();

  // Verify role on EVERY read and write — Student data must NEVER be exposed to unauthenticated/student/parent callers
  const verifiedOnGet = req.method === "GET" ? await verifyServerRole(req) : null;

  if (req.method === "GET") {
    const canReadRecords =
      hasPermission(verifiedOnGet, "students.view") || hasSupervisionAddon(verifiedOnGet);
    if (!verifiedOnGet?.role || !canReadRecords) {
      return Response.json(
        {
          error: "غير مصرح لك بالوصول إلى سجلات الطلبة الخاصة.",
          error_en: "Unauthorized. Student records are restricted to authorized school staff.",
        },
        { status: 403 },
      );
    }

    try {
      const teacherGrade = url.searchParams.get("grade") || "";
      const teacherSection = url.searchParams.get("section") || "";

      let students =
        ((await store.get("student_records", { type: "json", consistency: "strong" })) as any[]) ||
        [];
      const auditLogs =
        ((await store.get("audit_logs_list", { type: "json", consistency: "strong" })) as any[]) ||
        [];
      const users =
        ((await store.get("school_users_list", {
          type: "json",
          consistency: "strong",
        })) as any[]) || [];
      const customSections = ((await store.get("student_custom_sections", {
        type: "json",
        consistency: "strong",
      })) as string[]) || ["A", "B", "C"];

      if (teacherGrade) {
        students = students.filter((s: any) => s.grade === teacherGrade);
      }
      if (teacherSection) {
        students = students.filter((s: any) => s.section === teacherSection);
      }

      // Real counts only (never generated)
      const totalStudents = students.length;
      let totalAbsences = 0;
      let totalExcused = 0;
      const gradeCounts: Record<string, number> = {};
      const sectionCounts: Record<string, number> = {};

      for (const st of students) {
        totalAbsences += Number(st.absence_days || 0);
        totalExcused += Array.isArray(st.excused_leaves) ? st.excused_leaves.length : 0;
        if (st.grade) {
          gradeCounts[st.grade] = (gradeCounts[st.grade] || 0) + 1;
        }
        if (st.section) {
          const key = `${st.grade || ""} - ${st.section}`;
          sectionCounts[key] = (sectionCounts[key] || 0) + 1;
        }
      }

      const isDev = verifiedOnGet.role === "developer";
      const isAdmin = isAdminOrAbove(verifiedOnGet.role);

      let mergedUsers: any[] | undefined = undefined;
      if (isAdmin) {
        const byKey = new Map<string, any>();
        for (const u of users) {
          const k = String(u.id || u.email || "").toLowerCase();
          if (k) byKey.set(k, { ...u });
        }
        try {
          const sb = supabaseServer();
          const [{ data: roleRows }, { data: profRows }, listed, extMap] = await Promise.all([
            sb.from("user_roles").select("user_id, role"),
            sb.from("profiles").select("id, first_name, last_name, status, class_id, grade_id"),
            sb.auth.admin.listUsers({ perPage: 200 }).catch(() => null),
            getAllExtendedRoles(store),
          ]);
          const profMap = new Map<string, any>();
          for (const p of profRows || []) profMap.set(p.id, p);
          const authMap = new Map<string, any>();
          for (const au of listed?.data?.users || []) authMap.set(au.id, au);
          const dbRoleMap = new Map<string, string>();
          for (const rr of roleRows || []) dbRoleMap.set(rr.user_id, rr.role);

          const allIds = new Set<string>([
            ...Array.from(dbRoleMap.keys()),
            ...Array.from(profMap.keys()),
          ]);

          for (const uid of allIds) {
            const au = authMap.get(uid);
            const pf = profMap.get(uid);
            const email = au?.email || "";
            const ext = extMap[uid] || (email ? extMap[email.toLowerCase()] : undefined);
            const resolvedRole =
              ext?.primaryRole ||
              normalizePrimaryRole(dbRoleMap.get(uid)) ||
              (pf?.status === "approved" ? "student" : null);
            if (!resolvedRole && !dbRoleMap.has(uid)) continue;

            const fullName = [pf?.first_name, pf?.last_name].filter(Boolean).join(" ").trim();
            const existing =
              byKey.get(uid.toLowerCase()) || (email ? byKey.get(email.toLowerCase()) : undefined);
            const entry = {
              ...(existing || {}),
              id: uid,
              email: email || existing?.email || uid,
              fullName: fullName || existing?.fullName || "",
              role: resolvedRole || "student",
              addons: ext?.addons || [],
              classRoles: ext?.classRoles || [],
              classId: pf?.class_id ?? null,
              gradeId: pf?.grade_id ?? null,
              status: pf?.status || existing?.status || "approved",
            };
            if (email) byKey.delete(email.toLowerCase());
            byKey.set(uid.toLowerCase(), entry);
          }
        } catch {
          // fallback to store users list if service role unavailable
        }
        mergedUsers = Array.from(byKey.values());
      }

      return Response.json({
        students,
        customSections,
        stats: {
          totalStudents,
          totalAbsences,
          totalExcused,
          gradeCounts,
          sectionCounts,
        },
        canViewCounselingNotes: hasPermission(verifiedOnGet, "counseling.notes"),
        canEditRecords: hasPermission(verifiedOnGet, "students.edit_records"),
        canEditGrades: hasPermission(verifiedOnGet, "grades.edit"),
        auditLogs: isDev ? auditLogs : undefined,
        users: mergedUsers,
      });
    } catch (err: any) {
      return Response.json({ error: err?.message || "Server error" }, { status: 500 });
    }
  }

  if (req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const verified = await verifyServerRole(req, body);

      const isDev = verified.role === "developer";
      const isPrin = isAdminOrAbove(verified.role);
      const canEditRecs = hasPermission(verified, "students.edit_records");

      if (!verified.role || verified.status === "banned" || (!isPrin && !canEditRecs)) {
        return Response.json(
          {
            error: "غير مصرح لك بتعديل سجلات الطلبة.",
            error_en: "Unauthorized to modify student records.",
          },
          { status: 403 },
        );
      }

      const { action, student, studentId, studentsList, sectionName } = body;

      let students =
        ((await store.get("student_records", { type: "json", consistency: "strong" })) as any[]) ||
        [];
      let auditLogs =
        ((await store.get("audit_logs_list", { type: "json", consistency: "strong" })) as any[]) ||
        [];

      const logAction = async (act: string, summary: string) => {
        auditLogs.unshift({
          id: "log_" + Date.now(),
          action: act,
          actor_label: verified.email || verified.role || "Admin",
          summary,
          created_at: new Date().toISOString(),
        });
        if (auditLogs.length > 200) auditLogs = auditLogs.slice(0, 200);
        await store.setJSON("audit_logs_list", auditLogs);
      };

      // Add configurable section (A / B / C / D...)
      if (action === "add_section" && (isDev || isPrin)) {
        const cleanSec = String(sectionName || "")
          .trim()
          .toUpperCase();
        if (!cleanSec) {
          return Response.json({ error: "اسم الشعبة مطلوب." }, { status: 400 });
        }
        const customSections = ((await store.get("student_custom_sections", {
          type: "json",
          consistency: "strong",
        })) as string[]) || ["A", "B", "C"];
        if (!customSections.includes(cleanSec)) {
          customSections.push(cleanSec);
          await store.setJSON("student_custom_sections", customSections);
        }
        await logAction("add_section", `إضافة شعبة جديدة: ${cleanSec}`);
        return Response.json({ success: true, customSections });
      }

      // 1. Add Single Student
      if (action === "add") {
        const fullName = String(student?.full_name || "").trim();
        if (!fullName || fullName.split(/\s+/).length < 3) {
          return Response.json(
            {
              error: "يرجى إدخال الاسم الثلاثي الكامل للطالب (ثلاثة أسماء على الأقل).",
              error_en: "Full three-part student name is required.",
            },
            { status: 400 },
          );
        }
        const newStudent = {
          id: "stu_" + Date.now(),
          full_name: fullName,
          grade: student.grade || "الأول المتوسط",
          section: student.section || "A",
          subject_marks: student.subject_marks || {},
          absence_days: Number(student.absence_days || 0),
          excused_leaves: Array.isArray(student.excused_leaves) ? student.excused_leaves : [],
          notes: student.notes || "",
          created_at: new Date().toISOString(),
        };
        students.push(newStudent);
        await store.setJSON("student_records", students);
        await logAction("add_student", `إضافة الطالب: ${newStudent.full_name}`);
        return Response.json({ success: true, student: newStudent });
      }

      // 2. Edit Student
      if (action === "edit") {
        const idx = students.findIndex((s: any) => s.id === studentId);
        if (idx === -1) {
          return Response.json({ error: "سجل الطالب غير موجود." }, { status: 404 });
        }
        students[idx] = {
          ...students[idx],
          ...student,
          updated_at: new Date().toISOString(),
        };
        await store.setJSON("student_records", students);
        await logAction("edit_student", `تعديل بيانات الطالب: ${students[idx].full_name}`);
        return Response.json({ success: true, student: students[idx] });
      }

      // 3. Delete Student (Principal / Developer only)
      if (action === "delete") {
        if (!isDev && !isPrin) {
          return Response.json({ error: "صلاحية المدير أو المطور مطلوبة للحذف." }, { status: 403 });
        }
        const target = students.find((s: any) => s.id === studentId);
        students = students.filter((s: any) => s.id !== studentId);
        await store.setJSON("student_records", students);
        await logAction("delete_student", `حذف سجل الطالب: ${target?.full_name || studentId}`);
        return Response.json({ success: true });
      }

      // 4. Bulk CSV Import
      if (action === "bulk_import" && Array.isArray(studentsList)) {
        if (!isDev && !isPrin) {
          return Response.json(
            { error: "صلاحية المدير أو المطور مطلوبة للاستيراد." },
            { status: 403 },
          );
        }
        const imported = studentsList
          .map((st: any) => ({
            id: "stu_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7),
            full_name: String(st.full_name || "").trim(),
            grade: String(st.grade || "الأول المتوسط").trim(),
            section: String(st.section || "A").trim(),
            subject_marks: st.subject_marks || {},
            absence_days: Number(st.absence_days || 0),
            excused_leaves: Array.isArray(st.excused_leaves) ? st.excused_leaves : [],
            notes: st.notes || "",
            created_at: new Date().toISOString(),
          }))
          .filter((s: any) => s.full_name.length > 0);

        students = [...students, ...imported];
        await store.setJSON("student_records", students);
        await logAction("bulk_import", `استيراد ${imported.length} طالب عبر ملف CSV`);
        return Response.json({ success: true, count: imported.length });
      }

      // 5 & 6. Legacy direct role-change endpoints are permanently disabled.
      // All role changes MUST go through the Roles panel (admin-security-api -> upgrade_account_roles).
      if (action === "update_user_role" || action === "delete_user_role") {
        return Response.json(
          {
            error: "تغيير أو حذف الرتب مسموح فقط من خلال قسم «ترقية الحسابات» في لوحة الأدوار.",
            error_en: "Role changes are only permitted through the Roles panel (Upgrade accounts).",
          },
          { status: 403 },
        );
      }

      return Response.json({ error: "Unknown action" }, { status: 400 });
    } catch (err: any) {
      return Response.json({ error: err?.message || "Server error" }, { status: 500 });
    }
  }

  return Response.json({ error: "Method not allowed" }, { status: 405 });
};
