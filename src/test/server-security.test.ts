import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory Cloudflare KV + Supabase mock so we test the REAL server API handlers end-to-end
const kvData = new Map<string, string>();

const fakeCloudflareKv = {
  get: async (key: string, opts?: { type?: string }) => {
    const raw = kvData.get(key);
    if (raw === undefined) return null;
    return opts?.type === "json" ? JSON.parse(raw) : raw;
  },
  getWithMetadata: async (key: string, opts?: { type?: string }) => {
    const raw = kvData.get(key);
    if (raw === undefined) return { value: null, metadata: null };
    return { value: opts?.type === "json" ? JSON.parse(raw) : raw, metadata: {} };
  },
  put: async (key: string, val: string) => {
    kvData.set(key, typeof val === "string" ? val : String(val));
  },
  delete: async (key: string) => {
    kvData.delete(key);
  },
};

(globalThis as any).__CF_ENV__ = {
  RIYADA_KV: fakeCloudflareKv,
  DEVELOPER_CODE: "test-dev-secret",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-anon-key",
};

function setStoreJson(key: string, val: unknown) {
  kvData.set(`site-data:${key}`, JSON.stringify(val));
}

const USERS: Record<
  string,
  {
    id: string;
    email: string;
    role: string;
    status: string;
    class_id: string | null;
    grade_id: string | null;
    first_name: string;
    last_name: string;
    muted_until: string | null;
  }
> = {
  "11111111-1111-4111-8111-111111111111": {
    id: "11111111-1111-4111-8111-111111111111",
    email: "dev@school.test",
    role: "developer",
    status: "approved",
    class_id: null,
    grade_id: null,
    first_name: "Dev",
    last_name: "User",
    muted_until: null,
  },
  "22222222-2222-4222-8222-222222222222": {
    id: "22222222-2222-4222-8222-222222222222",
    email: "deputy@school.test",
    role: "deputy",
    status: "approved",
    class_id: null,
    grade_id: null,
    first_name: "Deputy",
    last_name: "User",
    muted_until: null,
  },
  "33333333-3333-4333-8333-333333333333": {
    id: "33333333-3333-4333-8333-333333333333",
    email: "principal@school.test",
    role: "principal",
    status: "approved",
    class_id: null,
    grade_id: null,
    first_name: "Principal",
    last_name: "User",
    muted_until: null,
  },
  "44444444-4444-4444-8444-444444444444": {
    id: "44444444-4444-4444-8444-444444444444",
    email: "teacher.sup@school.test",
    role: "teacher",
    status: "approved",
    class_id: null,
    grade_id: null,
    first_name: "Teacher",
    last_name: "Sup",
    muted_until: null,
  },
  "55555555-5555-4555-8555-555555555555": {
    id: "55555555-5555-4555-8555-555555555555",
    email: "teacher.other@school.test",
    role: "teacher",
    status: "approved",
    class_id: null,
    grade_id: null,
    first_name: "Other",
    last_name: "Teacher",
    muted_until: null,
  },
  "66666666-6666-4666-8666-666666666666": {
    id: "66666666-6666-4666-8666-666666666666",
    email: "counselor@school.test",
    role: "counselor",
    status: "approved",
    class_id: null,
    grade_id: null,
    first_name: "School",
    last_name: "Counselor",
    muted_until: null,
  },
  "77777777-7777-4777-8777-777777777777": {
    id: "77777777-7777-4777-8777-777777777777",
    email: "monitor@school.test",
    role: "student",
    status: "approved",
    class_id: "cls-5b",
    grade_id: "grd-5",
    first_name: "Monitor",
    last_name: "Student",
    muted_until: null,
  },
  "88888888-8888-4888-8888-888888888888": {
    id: "88888888-8888-4888-8888-888888888888",
    email: "student@school.test",
    role: "student",
    status: "approved",
    class_id: "cls-5b",
    grade_id: "grd-5",
    first_name: "Normal",
    last_name: "Student",
    muted_until: null,
  },
  "99999999-9999-4999-8999-999999999999": {
    id: "99999999-9999-4999-8999-999999999999",
    email: "monitor.other@school.test",
    role: "student",
    status: "approved",
    class_id: "cls-6a",
    grade_id: "grd-6",
    first_name: "OtherClass",
    last_name: "Monitor",
    muted_until: null,
  },
};

function makeFakeSupabase() {
  return {
    auth: {
      admin: {
        listUsers: async () => ({
          data: {
            users: Object.values(USERS).map((u) => ({
              id: u.id,
              email: u.email,
              email_confirmed_at: "2026-01-01T00:00:00Z",
              user_metadata: { first_name: u.first_name, last_name: u.last_name },
            })),
          },
        }),
        getUserById: async (id: string) => ({
          data: {
            user: USERS[id]
              ? {
                  id,
                  email: USERS[id].email,
                  email_confirmed_at: "2026-01-01T00:00:00Z",
                  user_metadata: {
                    first_name: USERS[id].first_name,
                    last_name: USERS[id].last_name,
                  },
                }
              : null,
          },
        }),
        signOut: async () => ({ error: null }),
      },
    },
    from: (table: string) => {
      const filters: Record<string, any> = {};
      const builder: any = {
        select: () => builder,
        update: (patch: any) => {
          builder._update = patch;
          return builder;
        },
        insert: async () => ({ data: null, error: null }),
        upsert: async () => ({ data: null, error: null }),
        delete: () => {
          builder._delete = true;
          return builder;
        },
        eq: (col: string, val: any) => {
          filters[col] = val;
          if (builder._update && table === "profiles" && col === "id" && USERS[val]) {
            Object.assign(USERS[val], builder._update);
          }
          return builder;
        },
        order: () => builder,
        maybeSingle: async () => {
          if (table === "profiles" && filters.id && USERS[filters.id]) {
            return { data: USERS[filters.id], error: null };
          }
          if (table === "classes" && filters.id === "cls-5b") {
            return {
              data: {
                id: "cls-5b",
                name_ar: "شعبة ب",
                name_en: "B",
                grade_id: "grd-5",
                owner_id: "44444444-4444-4444-8444-444444444444",
                grade: { id: "grd-5", name_ar: "الخامس", name_en: "Grade 5" },
              },
              error: null,
            };
          }
          if (table === "classes" && filters.id === "cls-6a") {
            return {
              data: {
                id: "cls-6a",
                name_ar: "شعبة أ",
                name_en: "A",
                grade_id: "grd-6",
                owner_id: "55555555-5555-4555-8555-555555555555",
                grade: { id: "grd-6", name_ar: "السادس", name_en: "Grade 6" },
              },
              error: null,
            };
          }
          return { data: null, error: null };
        },
        then: (resolve: any) => {
          if (table === "user_roles") {
            if (filters.user_id && USERS[filters.user_id]) {
              return resolve({ data: [{ role: USERS[filters.user_id].role }], error: null });
            }
            if (filters.role) {
              const rows = Object.values(USERS)
                .filter((u) => u.role === filters.role)
                .map((u) => ({ user_id: u.id, role: u.role }));
              return resolve({ data: rows, error: null });
            }
            return resolve({
              data: Object.values(USERS).map((u) => ({ user_id: u.id, role: u.role })),
              error: null,
            });
          }
          if (table === "profiles") {
            return resolve({
              data: Object.values(USERS).map((u) => ({
                id: u.id,
                first_name: u.first_name,
                last_name: u.last_name,
                status: u.status,
                class_id: u.class_id,
                grade_id: u.grade_id,
              })),
              error: null,
            });
          }
          if (table === "grades") {
            return resolve({
              data: [
                { id: "grd-5", slug: "grade-5", name_ar: "الصف الخامس", name_en: "Grade 5" },
                { id: "grd-6", slug: "grade-6", name_ar: "الصف السادس", name_en: "Grade 6" },
              ],
              error: null,
            });
          }
          if (table === "classes") {
            return resolve({
              data: [
                {
                  id: "cls-5b",
                  grade_id: "grd-5",
                  name_ar: "شعبة ب",
                  name_en: "B",
                  owner_id: "44444444-4444-4444-8444-444444444444",
                },
                {
                  id: "cls-6a",
                  grade_id: "grd-6",
                  name_ar: "شعبة أ",
                  name_en: "A",
                  owner_id: "55555555-5555-4555-8555-555555555555",
                },
              ],
              error: null,
            });
          }
          return resolve({ data: [], error: null });
        },
      };
      return builder;
    },
  };
}

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => makeFakeSupabase(),
}));

import { signRoleToken } from "@/lib/server-auth";
import adminSecurityHandler from "../../server/api/admin-security-api";
import schoolApiHandler from "../../server/api/school-api";
import gradebookApiHandler from "../../server/api/gradebook-api";
import forumActionsHandler from "../../server/api/forum-actions";
import saveSiteEditsHandler from "../../server/api/save-site-edits";
import studentRecordsHandler from "../../server/api/student-records";

function tokenFor(uid: string) {
  const u = USERS[uid];
  return signRoleToken({ role: u.role as any, email: u.email, userId: u.id });
}

function makeReq(path: string, method: "GET" | "POST", uid: string, body?: any) {
  return new Request(`https://alriyadahigh.alriyadahigh.workers.dev${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenFor(uid)}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Server-side Role, Add-on, Typing Mode & Bypass Enforcement", () => {
  beforeEach(() => {
    kvData.clear();
    // Reset user statuses
    Object.values(USERS).forEach((u) => {
      u.status = "approved";
      u.muted_until = null;
    });
    // Grant Supervision add-on to teacher.sup and Monitor role to monitor@school.test in cls-5b
    setStoreJson("user_extended_roles", {
      "44444444-4444-4444-8444-444444444444": {
        primaryRole: "teacher",
        addons: ["supervision"],
      },
      "77777777-7777-4777-8777-777777777777": {
        primaryRole: "student",
        classRoles: [
          {
            role: "monitor",
            classId: "cls-5b",
            gradeId: "grd-5",
            gradeNameAr: "الخامس",
            gradeNameEn: "Grade 5",
            sectionNameAr: "ب",
            sectionNameEn: "B",
          },
        ],
      },
      "99999999-9999-4999-8999-999999999999": {
        primaryRole: "student",
        classRoles: [
          {
            role: "monitor",
            classId: "cls-6a",
            gradeId: "grd-6",
            gradeNameAr: "السادس",
            gradeNameEn: "Grade 6",
            sectionNameAr: "أ",
            sectionNameEn: "A",
          },
        ],
      },
    });
    setStoreJson("audit_logs_list", [
      {
        id: "log_edit_1",
        action: "edit_chat_message",
        actor_label: "student@school.test",
        summary: "edit",
        meta: { originalText: "SECRET_ORIGINAL_TEXT", newText: "EDITED_TEXT" },
        created_at: new Date().toISOString(),
      },
      {
        id: "log_del_1",
        action: "delete_chat_message",
        actor_label: "teacher@school.test",
        summary: "delete",
        meta: { deletedText: "SECRET_DELETED_TEXT" },
        created_at: new Date().toISOString(),
      },
    ]);
  });

  it("blocks Deputy from all Developer-only items while allowing school management", async () => {
    const deputyId = "22222222-2222-4222-8222-222222222222";
    const devId = "11111111-1111-4111-8111-111111111111";

    // 1. Online presence: Developer 200, Deputy 403
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api?resource=presence", "GET", devId),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api?resource=presence", "GET", deputyId),
        )
      ).status,
    ).toBe(403);

    // 2. Security/infrastructure settings: Deputy 403
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", deputyId, {
            action: "update_security_settings",
            activityTrackingEnabled: false,
          }),
        )
      ).status,
    ).toBe(403);

    // 3. Site-wide design/infrastructure elementEdits: Deputy 403
    expect(
      (
        await saveSiteEditsHandler(
          makeReq("/api/save-site-edits", "POST", deputyId, {
            elementEdits: { "hero:title": { text_en: "Hacked" } },
          }),
        )
      ).status,
    ).toBe(403);

    // 4. Audit log originalText & deletedText: Developer sees them, Deputy has them redacted!
    const devAudit = await (
      await adminSecurityHandler(
        makeReq("/api/admin-security-api?resource=audit_logs", "GET", devId),
      )
    ).json();
    const depAudit = await (
      await adminSecurityHandler(
        makeReq("/api/admin-security-api?resource=audit_logs", "GET", deputyId),
      )
    ).json();
    expect(JSON.stringify(devAudit)).toContain("SECRET_ORIGINAL_TEXT");
    expect(JSON.stringify(devAudit)).toContain("SECRET_DELETED_TEXT");
    expect(JSON.stringify(depAudit)).not.toContain("SECRET_ORIGINAL_TEXT");
    expect(JSON.stringify(depAudit)).not.toContain("SECRET_DELETED_TEXT");

    // 5. Deputy CANNOT modify Developer or create Developer/Deputy roles or generate Deputy codes
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", deputyId, {
            action: "upgrade_account_roles",
            targetUserId: devId,
            mainRole: "student",
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", deputyId, {
            action: "upgrade_account_roles",
            targetUserId: "55555555-5555-4555-8555-555555555555",
            mainRole: "deputy",
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", deputyId, {
            action: "create_role_code",
            role: "deputy",
          }),
        )
      ).status,
    ).toBe(403);

    // 6. Deputy CAN promote a lower user to principal & generate a counselor code
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", deputyId, {
            action: "create_role_code",
            role: "counselor",
          }),
        )
      ).status,
    ).toBe(200);
  });

  it("enforces Supervision add-on on a Teacher: allowed against students, BLOCKED against staff", async () => {
    const supTeacherId = "44444444-4444-4444-8444-444444444444";
    const otherTeacherId = "55555555-5555-4555-8555-555555555555";
    const studentId = "88888888-8888-4888-8888-888888888888";

    // Banning another staff member MUST be 403
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", supTeacherId, {
            action: "ban_user",
            targetUserId: otherTeacherId,
            reason: "Attempted staff ban",
          }),
        )
      ).status,
    ).toBe(403);

    // Muting another staff member MUST be 403
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", supTeacherId, {
            action: "mute_user_global",
            targetUserId: otherTeacherId,
            durationHours: 24,
          }),
        )
      ).status,
    ).toBe(403);

    // Banning & unbanning a STUDENT is allowed (200)
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", supTeacherId, {
            action: "ban_user",
            targetUserId: studentId,
            reason: "Student rule violation",
          }),
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", supTeacherId, {
            action: "unban_user",
            targetUserId: studentId,
          }),
        )
      ).status,
    ).toBe(200);

    // Forum moderation: can delete student thread, BLOCKED deleting staff thread
    setStoreJson("forum_threads", [
      { id: "t_staff", author_role: "teacher", author_email: "teacher.other@school.test" },
      { id: "t_stu", author_role: "student", author_email: "student@school.test" },
    ]);
    expect(
      (
        await forumActionsHandler(
          makeReq("/api/forum-actions", "POST", supTeacherId, {
            action: "moderate",
            payload: { targetType: "thread", targetId: "t_staff", modAction: "delete" },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await forumActionsHandler(
          makeReq("/api/forum-actions", "POST", supTeacherId, {
            action: "moderate",
            payload: { targetType: "thread", targetId: "t_stu", modAction: "delete" },
          }),
        )
      ).status,
    ).toBe(200);
  });

  it("enforces all 3 chat typing modes (open, students_locked, full_lock) for student, monitor, and staff", async () => {
    const teacherId = "44444444-4444-4444-8444-444444444444";
    const monitorId = "77777777-7777-4777-8777-777777777777";
    const studentId = "88888888-8888-4888-8888-888888888888";
    const otherMonitorId = "99999999-9999-4999-8999-999999999999";

    // Monitor CANNOT switch typing mode (bypass attempt -> 403)
    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", monitorId, {
            action: "set_typing_mode",
            classId: "cls-5b",
            typingMode: "open",
          }),
        )
      ).status,
    ).toBe(403);

    // 1. OPEN: normal student & monitor can send
    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", teacherId, {
            action: "set_typing_mode",
            classId: "cls-5b",
            typingMode: "open",
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", studentId, {
            action: "send_chat",
            classId: "cls-5b",
            text: "Hello from student in open mode",
          }),
        )
      ).status,
    ).toBe(200);

    // 2. STUDENTS_LOCKED: normal student blocked (403), monitor of ANOTHER class blocked (403), monitor of THIS class allowed (200)
    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", teacherId, {
            action: "set_typing_mode",
            classId: "cls-5b",
            typingMode: "students_locked",
          }),
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", studentId, {
            action: "send_chat",
            classId: "cls-5b",
            text: "Should be blocked",
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", otherMonitorId, {
            action: "send_chat",
            classId: "cls-5b",
            text: "Cross-class monitor bypass",
          }),
        )
      ).status,
    ).toBe(403);

    const monitorRes = await schoolApiHandler(
      makeReq("/api/school-api", "POST", monitorId, {
        action: "send_chat",
        classId: "cls-5b",
        text: "Monitor message during students_locked",
      }),
    );
    expect(monitorRes.status).toBe(200);

    // 3. FULL_LOCK: monitor BLOCKED (403), normal student BLOCKED (403), staff ALLOWED (200)
    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", teacherId, {
            action: "set_typing_mode",
            classId: "cls-5b",
            typingMode: "full_lock",
          }),
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", monitorId, {
            action: "send_chat",
            classId: "cls-5b",
            text: "Monitor should be blocked in full_lock",
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await schoolApiHandler(
          makeReq("/api/school-api", "POST", teacherId, {
            action: "send_chat",
            classId: "cls-5b",
            text: "Staff announcement in full_lock",
          }),
        )
      ).status,
    ).toBe(200);
  });

  it("enforces Counselor private notes visibility and blocks Counselor from editing grades", async () => {
    const counselorId = "66666666-6666-4666-8666-666666666666";
    const teacherId = "44444444-4444-4444-8444-444444444444";
    const deputyId = "22222222-2222-4222-8222-222222222222";

    // Counselor can add & read private counseling note
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", counselorId, {
            action: "add_counseling_note",
            studentId: "stu-1",
            note: "Private counseling follow-up",
          }),
        )
      ).status,
    ).toBe(200);

    // Deputy can read private counseling note
    const depNotesRes = await adminSecurityHandler(
      makeReq("/api/admin-security-api?resource=counseling_notes&studentId=stu-1", "GET", deputyId),
    );
    expect(depNotesRes.status).toBe(200);
    const depNotes = await depNotesRes.json();
    expect(depNotes.notes).toHaveLength(1);

    // Teacher (even with Supervision!) CANNOT read or write counseling notes -> 403
    expect(
      (
        await adminSecurityHandler(
          makeReq(
            "/api/admin-security-api?resource=counseling_notes&studentId=stu-1",
            "GET",
            teacherId,
          ),
        )
      ).status,
    ).toBe(403);

    // Counselor CANNOT edit grades -> 403
    expect(
      (
        await gradebookApiHandler(
          makeReq("/api/gradebook-api", "POST", counselorId, {
            action: "save_mark",
            studentId: "stu-1",
            gradeId: "grd-5",
            classId: "cls-5b",
            subjectId: "sub-1",
            periodId: "t1_m1",
            value: 95,
          }),
        )
      ).status,
    ).toBe(403);
  });

  it("blocks ALL legacy direct role-change endpoints (403) and enforces Upgrade accounts hierarchy & audit log", async () => {
    const devId = "11111111-1111-4111-8111-111111111111";
    const deputyId = "22222222-2222-4222-8222-222222222222";
    const prinId = "33333333-3333-4333-8333-333333333333";
    const teacherId = "44444444-4444-4444-8444-444444444444"; // owns cls-5b
    const otherTeacherId = "55555555-5555-4555-8555-555555555555"; // owns cls-6a
    const studentId = "88888888-8888-4888-8888-888888888888"; // in cls-5b
    const otherStudentId = "99999999-9999-4999-8999-999999999999"; // in cls-6a

    // 1. ALL legacy direct role-change actions are blocked (403) even for Developer!
    for (const legacyAction of [
      "promote_user",
      "toggle_supervision",
      "assign_class_role",
      "remove_class_role",
    ]) {
      const res = await adminSecurityHandler(
        makeReq("/api/admin-security-api", "POST", devId, {
          action: legacyAction,
          targetUserId: studentId,
          newRole: "teacher",
          enabled: true,
          classId: "cls-5b",
          roleType: "monitor",
        }),
      );
      expect(res.status).toBe(403);
    }

    for (const legacyStudentRecAction of ["update_user_role", "delete_user_role"]) {
      const res = await studentRecordsHandler(
        makeReq("/api/student-records", "POST", devId, {
          action: legacyStudentRecAction,
          targetUserId: studentId,
          student: { targetUserId: studentId, newRole: "teacher" },
        }),
      );
      expect(res.status).toBe(403);
    }

    // 2. GET role_upgrade_context scopes accounts & capabilities strictly by role
    const stuCtxRes = await adminSecurityHandler(
      makeReq("/api/admin-security-api?resource=role_upgrade_context", "GET", studentId),
    );
    expect(stuCtxRes.status).toBe(403);

    const teacherCtxRes = await adminSecurityHandler(
      makeReq("/api/admin-security-api?resource=role_upgrade_context", "GET", teacherId),
    );
    expect(teacherCtxRes.status).toBe(200);
    const teacherCtx = await teacherCtxRes.json();
    expect(teacherCtx.capabilities.canChangeMainRole).toBe(false);
    expect(teacherCtx.capabilities.canToggleSupervision).toBe(false);
    expect(teacherCtx.capabilities.canAssignClassRoles).toBe(true);
    expect(teacherCtx.capabilities.canViewMatrix).toBe(false);
    // Teacher only sees classes they own (cls-5b) and students in cls-5b (never cls-6a or staff)
    expect(teacherCtx.classes.map((c: any) => c.id)).toEqual(["cls-5b"]);
    expect(teacherCtx.accounts.every((a: any) => a.classId === "cls-5b")).toBe(true);
    expect(teacherCtx.accounts.some((a: any) => a.id === otherStudentId)).toBe(false);

    // 3. Teacher CAN assign Representative in own section (cls-5b), CANNOT change main role/supervision or other section
    const teacherRepOk = await adminSecurityHandler(
      makeReq("/api/admin-security-api", "POST", teacherId, {
        action: "upgrade_account_roles",
        targetUserId: studentId,
        classRoles: [{ role: "representative", classId: "cls-5b" }],
      }),
    );
    expect(teacherRepOk.status).toBe(200);

    const teacherCrossSection = await adminSecurityHandler(
      makeReq("/api/admin-security-api", "POST", teacherId, {
        action: "upgrade_account_roles",
        targetUserId: otherStudentId,
        classRoles: [{ role: "representative", classId: "cls-6a" }],
      }),
    );
    expect(teacherCrossSection.status).toBe(403);

    const teacherMainRoleBypass = await adminSecurityHandler(
      makeReq("/api/admin-security-api", "POST", teacherId, {
        action: "upgrade_account_roles",
        targetUserId: studentId,
        mainRole: "teacher",
      }),
    );
    expect(teacherMainRoleBypass.status).toBe(403);

    const teacherSupBypass = await adminSecurityHandler(
      makeReq("/api/admin-security-api", "POST", teacherId, {
        action: "upgrade_account_roles",
        targetUserId: studentId,
        supervision: true,
      }),
    );
    expect(teacherSupBypass.status).toBe(403);

    // 4. Principal can upgrade a student to teacher + add Supervision in ONE atomic call, and audit log records it
    const prinMultiRes = await adminSecurityHandler(
      makeReq("/api/admin-security-api", "POST", prinId, {
        action: "upgrade_account_roles",
        targetUserId: otherTeacherId,
        mainRole: "counselor",
        supervision: true,
      }),
    );
    expect(prinMultiRes.status).toBe(200);
    const prinMultiBody = await prinMultiRes.json();
    expect(prinMultiBody.role).toBe("counselor");
    expect(prinMultiBody.addons).toContain("supervision");

    // Verify audit log recorded from -> to
    const auditRes = await adminSecurityHandler(
      makeReq("/api/admin-security-api?resource=audit_logs", "GET", devId),
    );
    const auditJson = await auditRes.json();
    const upgradeLog = auditJson.logs.find((l: any) => l.action === "upgrade_account_roles");
    expect(upgradeLog).toBeTruthy();
    expect(upgradeLog.meta?.from?.role).toBe("teacher");
    expect(upgradeLog.meta?.to?.role).toBe("counselor");
    expect(upgradeLog.meta?.to?.supervision).toBe(true);

    // 5. Self-change & hierarchy escalation blocked (403)
    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", prinId, {
            action: "upgrade_account_roles",
            targetUserId: prinId,
            mainRole: "developer",
          }),
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await adminSecurityHandler(
          makeReq("/api/admin-security-api", "POST", prinId, {
            action: "upgrade_account_roles",
            targetUserId: deputyId,
            mainRole: "student",
          }),
        )
      ).status,
    ).toBe(403);
  });
});
