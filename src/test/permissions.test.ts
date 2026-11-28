import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  canAssignRole,
  canGenerateRoleCodeFor,
  canManageTargetRole,
  canToggleSupervision,
  formatClassRoleLabel,
  hasPermission,
  isStaffRoleName,
  normalizeChatTypingMode,
} from "@/lib/permissions";
import { EMAIL_BRANDING, formatEmailFrom } from "@/lib/email-config";

describe("Unified Roles, Add-ons, Hierarchy & Permissions", () => {
  it("enforces Deputy exclusions (developer-only infrastructure, presence, edit originals, dev accounts)", () => {
    const dev = { role: "developer", status: "approved" };
    const deputy = { role: "deputy", status: "approved" };

    // Developer-only permissions MUST be false for Deputy
    expect(hasPermission(dev, "infra.settings")).toBe(true);
    expect(hasPermission(deputy, "infra.settings")).toBe(false);

    expect(hasPermission(dev, "dev.presence")).toBe(true);
    expect(hasPermission(deputy, "dev.presence")).toBe(false);

    expect(hasPermission(dev, "dev.audit_originals")).toBe(true);
    expect(hasPermission(deputy, "dev.audit_originals")).toBe(false);

    expect(hasPermission(dev, "dev.entry_code")).toBe(true);
    expect(hasPermission(deputy, "dev.entry_code")).toBe(false);

    expect(hasPermission(dev, "dev.manage_developers")).toBe(true);
    expect(hasPermission(deputy, "dev.manage_developers")).toBe(false);

    expect(hasPermission(dev, "dev.roles_matrix")).toBe(true);
    expect(hasPermission(deputy, "dev.roles_matrix")).toBe(false);

    // Deputy CAN do everything else in school management
    expect(hasPermission(deputy, "users.manage")).toBe(true);
    expect(hasPermission(deputy, "users.assign_supervision")).toBe(true);
    expect(hasPermission(deputy, "classes.manage")).toBe(true);
    expect(hasPermission(deputy, "grades.lock")).toBe(true);
    expect(hasPermission(deputy, "counseling.notes")).toBe(true);
    expect(hasPermission(deputy, "content.manage_pages")).toBe(true);
    expect(hasPermission(deputy, "audit.view")).toBe(true);
  });

  it("enforces strict hierarchy rules across Developer, Deputy, Principal, and lower roles", () => {
    // Nobody can manage same level or above (except developer on non-self developer)
    expect(canManageTargetRole("deputy", "developer")).toBe(false);
    expect(canManageTargetRole("deputy", "deputy")).toBe(false);
    expect(canManageTargetRole("deputy", "principal")).toBe(true);
    expect(canManageTargetRole("deputy", "teacher")).toBe(true);

    expect(canManageTargetRole("principal", "developer")).toBe(false);
    expect(canManageTargetRole("principal", "deputy")).toBe(false);
    expect(canManageTargetRole("principal", "principal")).toBe(false);
    expect(canManageTargetRole("principal", "teacher")).toBe(true);
    expect(canManageTargetRole("principal", "counselor")).toBe(true);
    expect(canManageTargetRole("principal", "student")).toBe(true);

    // Deputy CANNOT create developer or deputy roles; Principal CANNOT create principal/deputy/developer
    expect(canAssignRole("deputy", "developer")).toBe(false);
    expect(canAssignRole("deputy", "deputy")).toBe(false);
    expect(canAssignRole("deputy", "principal")).toBe(true);
    expect(canAssignRole("principal", "principal")).toBe(false);
    expect(canAssignRole("principal", "deputy")).toBe(false);
    expect(canAssignRole("principal", "counselor")).toBe(true);
    expect(canAssignRole("developer", "deputy")).toBe(true);

    // Role code generation follows hierarchy and never generates developer codes
    expect(canGenerateRoleCodeFor("developer", "developer")).toBe(false);
    expect(canGenerateRoleCodeFor("developer", "deputy")).toBe(true);
    expect(canGenerateRoleCodeFor("developer", "counselor")).toBe(true);
    expect(canGenerateRoleCodeFor("deputy", "deputy")).toBe(false);
    expect(canGenerateRoleCodeFor("deputy", "principal")).toBe(true);
    expect(canGenerateRoleCodeFor("principal", "principal")).toBe(false);
    expect(canGenerateRoleCodeFor("principal", "teacher")).toBe(true);
    expect(canGenerateRoleCodeFor("principal", "counselor")).toBe(true);

    // Supervision toggle allowed only for Dev, Deputy, Principal below their own level
    expect(canToggleSupervision("principal", "teacher")).toBe(true);
    expect(canToggleSupervision("principal", "principal")).toBe(false);
    expect(canToggleSupervision("deputy", "principal")).toBe(true);
    expect(canToggleSupervision("deputy", "deputy")).toBe(false);
    expect(canToggleSupervision("teacher", "student")).toBe(false);
  });

  it("layers Supervision add-on for student moderation only without staff ban powers", () => {
    const teacherWithSup = {
      role: "teacher",
      addons: ["supervision" as const],
      status: "approved",
    };
    const plainTeacher = { role: "teacher", addons: [], status: "approved" };

    expect(hasPermission(plainTeacher, "users.ban_students")).toBe(false);
    expect(hasPermission(teacherWithSup, "users.ban_students")).toBe(true);
    expect(hasPermission(teacherWithSup, "users.ban_staff")).toBe(false);
    expect(hasPermission(teacherWithSup, "forum.moderate")).toBe(true);
    expect(hasPermission(teacherWithSup, "counseling.notes")).toBe(false);
    expect(isStaffRoleName("teacher")).toBe(true);
    expect(isStaffRoleName("counselor")).toBe(true);
    expect(isStaffRoleName("student")).toBe(false);
  });

  it("enforces Counselor permissions: views records, private counseling notes, chat moderation, NO grade edits", () => {
    const counselor = { role: "counselor", status: "approved" };
    const teacher = { role: "teacher", status: "approved" };

    expect(hasPermission(counselor, "students.view")).toBe(true);
    expect(hasPermission(counselor, "counseling.notes")).toBe(true);
    expect(hasPermission(counselor, "chat.moderate")).toBe(true);
    expect(hasPermission(counselor, "grades.edit")).toBe(false);
    expect(hasPermission(counselor, "grades.lock")).toBe(false);

    // Teachers cannot see private counseling notes
    expect(hasPermission(teacher, "counseling.notes")).toBe(false);
  });

  it("scopes Class Monitor & Representative strictly to their own class and students_locked mode", () => {
    const monitor = {
      role: "student",
      status: "approved",
      classRoles: [
        {
          role: "monitor" as const,
          classId: "cls-5b",
          gradeNameAr: "الخامس",
          gradeNameEn: "Grade 5",
          sectionNameAr: "ب",
          sectionNameEn: "B",
        },
      ],
    };

    expect(hasPermission(monitor, "chat.type_when_students_locked", { classId: "cls-5b" })).toBe(
      true,
    );
    expect(hasPermission(monitor, "chat.type_when_students_locked", { classId: "cls-other" })).toBe(
      false,
    );
    expect(hasPermission(monitor, "chat.type_when_full_lock", { classId: "cls-5b" })).toBe(false);
    expect(hasPermission(monitor, "chat.moderate", { classId: "cls-5b" })).toBe(false);
    expect(hasPermission(monitor, "grades.edit", { classId: "cls-5b" })).toBe(false);

    expect(formatClassRoleLabel(monitor.classRoles[0], true)).toContain("مراقب");
    expect(formatClassRoleLabel(monitor.classRoles[0], true)).toContain("الخامس");
    expect(formatClassRoleLabel(monitor.classRoles[0], true)).toContain("ب");
    expect(formatClassRoleLabel(monitor.classRoles[0], false)).toBe("Class Monitor, Grade 5 B");

    expect(normalizeChatTypingMode({ typingMode: "full_lock" })).toBe("full_lock");
    expect(normalizeChatTypingMode({ typingMode: "students_locked" })).toBe("students_locked");
    expect(normalizeChatTypingMode({ typingEnabled: false })).toBe("students_locked");
    expect(normalizeChatTypingMode({ typingEnabled: true })).toBe("open");
  });

  it("validates bilingual Supabase email templates and centralized branding config", () => {
    expect(EMAIL_BRANDING.senderName).toBe("Al-Riyada Education");
    expect(formatEmailFrom()).toContain("Al-Riyada Education");
    expect(EMAIL_BRANDING.logoUrl).toBe(
      "https://alriyadahigh.alriyadahigh.workers.dev/images/logo.jpg",
    );

    const dir = path.resolve(process.cwd(), "supabase/email-templates");
    const checks: Array<[string, string[]]> = [
      ["confirm-signup.html", ["{{ .ConfirmationURL }}"]],
      ["invite.html", ["{{ .ConfirmationURL }}"]],
      ["magic-link.html", ["{{ .ConfirmationURL }}"]],
      ["reset-password.html", ["{{ .ConfirmationURL }}"]],
      ["change-email.html", ["{{ .ConfirmationURL }}", "{{ .Email }}", "{{ .NewEmail }}"]],
      ["reauthentication.html", ["{{ .Token }}"]],
    ];

    for (const [file, vars] of checks) {
      const html = fs.readFileSync(path.join(dir, file), "utf8");
      expect(html).toContain('dir="rtl"');
      expect(html).toContain('dir="ltr"');
      expect(html).toContain("https://alriyadahigh.alriyadahigh.workers.dev/images/logo.jpg");
      expect(html.toLowerCase()).toContain("#0f2544");
      expect(html.toLowerCase()).toContain("#d4af37");
      expect(html.toLowerCase()).not.toContain("<script");
      expect(html).toContain("https://alriyadahigh.alriyadahigh.workers.dev");
      for (const v of vars) {
        expect(html).toContain(v);
      }
    }
  });
});
