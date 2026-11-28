/**
 * Single source of truth for Roles, Add-ons, Student Class Roles,
 * Hierarchy Rules, and Permissions — shared across UI and Server checks.
 */

export type PrimaryRole =
  "developer" | "deputy" | "principal" | "teacher" | "counselor" | "parent" | "student";

export type RoleAddon = "supervision";

export type ClassStudentRoleType = "monitor" | "representative";

export type ChatTypingMode = "open" | "students_locked" | "full_lock";

export interface ClassRoleAssignment {
  role: ClassStudentRoleType;
  classId: string;
  gradeId?: string | null;
  gradeNameAr?: string;
  gradeNameEn?: string;
  sectionNameAr?: string;
  sectionNameEn?: string;
}

export type PermissionKey =
  // Developer-only infrastructure & oversight
  | "infra.settings"
  | "dev.presence"
  | "dev.audit_originals"
  | "dev.entry_code"
  | "dev.manage_developers"
  | "dev.roles_matrix"
  // User & Role Management
  | "users.manage"
  | "users.assign_supervision"
  | "users.role_codes"
  | "users.ban_staff"
  | "users.ban_students"
  | "users.mute_students"
  // Pending verification
  | "pending.students"
  | "pending.staff"
  // Student records, grades & counseling
  | "students.view"
  | "students.edit_records"
  | "students.delete"
  | "grades.edit"
  | "grades.lock"
  | "counseling.notes"
  // Classes & Chats
  | "classes.manage"
  | "classes.assign_monitors"
  | "chat.moderate"
  | "chat.typing_mode"
  | "chat.type_when_students_locked"
  | "chat.type_when_full_lock"
  // Forum & Content
  | "forum.moderate"
  | "content.manage_pages"
  | "content.post_news_events"
  // Audit
  | "audit.view";

export interface RoleDefinition {
  id: PrimaryRole;
  level: number;
  legacyTier: number;
  isStaff: boolean;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  /** Navy / Gold / White only badge classes */
  badgeClass: string;
  permissions: PermissionKey[];
}

export interface AddonDefinition {
  id: RoleAddon;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  badgeClass: string;
  studentOnly: true;
  permissions: PermissionKey[];
}

export interface ClassRoleDefinition {
  id: ClassStudentRoleType;
  name_ar: string;
  name_en: string;
  short_ar: string;
  short_en: string;
  description_ar: string;
  description_en: string;
  badgeClass: string;
  permissions: PermissionKey[];
}

export const PERMISSION_CATALOG: Array<{
  key: PermissionKey;
  group_ar: string;
  group_en: string;
  label_ar: string;
  label_en: string;
  devOnly?: boolean;
}> = [
  {
    key: "infra.settings",
    group_ar: "حصرية للمطور",
    group_en: "Developer Only",
    label_ar: "إعدادات البنية التحتية والنظام ومحرر الموقع",
    label_en: "Infrastructure, system settings & site editor",
    devOnly: true,
  },
  {
    key: "dev.presence",
    group_ar: "حصرية للمطور",
    group_en: "Developer Only",
    label_ar: "حالة الاتصال وآخر نشاط",
    label_en: "Online status & last activity tracking",
    devOnly: true,
  },
  {
    key: "dev.audit_originals",
    group_ar: "حصرية للمطور",
    group_en: "Developer Only",
    label_ar: "النص الأصلي والمحذوف في سجل التدقيق",
    label_en: "Original & deleted text in audit log history",
    devOnly: true,
  },
  {
    key: "dev.entry_code",
    group_ar: "حصرية للمطور",
    group_en: "Developer Only",
    label_ar: "رمز دخول المطور السري",
    label_en: "Developer entry code",
    devOnly: true,
  },
  {
    key: "dev.manage_developers",
    group_ar: "حصرية للمطور",
    group_en: "Developer Only",
    label_ar: "تعديل/حذف المطورين وإنشاء رتب المطور والمعاون",
    label_en: "Manage developers & create Developer/Deputy roles",
    devOnly: true,
  },
  {
    key: "dev.roles_matrix",
    group_ar: "حصرية للمطور",
    group_en: "Developer Only",
    label_ar: "عرض صفحة جدول الأدوار والصلاحيات",
    label_en: "View Roles & Permissions reference page",
    devOnly: true,
  },
  {
    key: "users.manage",
    group_ar: "الحسابات والرتب",
    group_en: "Users & Roles",
    label_ar: "إدارة وتغيير الرتب (ضمن التسلسل الهرمي)",
    label_en: "Manage & assign roles (within hierarchy)",
  },
  {
    key: "users.assign_supervision",
    group_ar: "الحسابات والرتب",
    group_en: "Users & Roles",
    label_ar: "إضافة أو إزالة صلاحية الإشراف",
    label_en: "Add or remove Supervision add-on",
  },
  {
    key: "users.role_codes",
    group_ar: "الحسابات والرتب",
    group_en: "Users & Roles",
    label_ar: "إنشاء رموز الرتب المؤقتة",
    label_en: "Generate time-limited role codes",
  },
  {
    key: "users.ban_staff",
    group_ar: "الإشراف والانضباط",
    group_en: "Moderation",
    label_ar: "حظر حسابات الكادر (أدنى رتبة)",
    label_en: "Ban lower-level staff accounts",
  },
  {
    key: "users.ban_students",
    group_ar: "الإشراف والانضباط",
    group_en: "Moderation",
    label_ar: "حظر وفك حظر حسابات الطلبة",
    label_en: "Ban & unban student accounts",
  },
  {
    key: "users.mute_students",
    group_ar: "الإشراف والانضباط",
    group_en: "Moderation",
    label_ar: "كتم وفك كتم الطلبة",
    label_en: "Mute & unmute students",
  },
  {
    key: "pending.students",
    group_ar: "الاعتماد والسجلات",
    group_en: "Verification & Records",
    label_ar: "اعتماد أو رفض حسابات الطلبة المعلّقة",
    label_en: "Approve or reject pending student accounts",
  },
  {
    key: "pending.staff",
    group_ar: "الاعتماد والسجلات",
    group_en: "Verification & Records",
    label_ar: "اعتماد أو رفض حسابات الكادر المعلّقة",
    label_en: "Approve or reject pending staff accounts",
  },
  {
    key: "students.view",
    group_ar: "الاعتماد والسجلات",
    group_en: "Verification & Records",
    label_ar: "عرض سجلات الطلبة والغيابات",
    label_en: "View student records & absences",
  },
  {
    key: "students.edit_records",
    group_ar: "الاعتماد والسجلات",
    group_en: "Verification & Records",
    label_ar: "إضافة وتعديل سجلات الطلبة والغيابات",
    label_en: "Add & edit student records & absences",
  },
  {
    key: "students.delete",
    group_ar: "الاعتماد والسجلات",
    group_en: "Verification & Records",
    label_ar: "حذف سجلات الطلبة",
    label_en: "Delete student records",
  },
  {
    key: "grades.edit",
    group_ar: "الدرجات والإرشاد",
    group_en: "Grades & Counseling",
    label_ar: "إدخال وتعديل الدرجات",
    label_en: "Enter & edit student grades",
  },
  {
    key: "grades.lock",
    group_ar: "الدرجات والإرشاد",
    group_en: "Grades & Counseling",
    label_ar: "قفل/فتح درجات الفصول وإعدادات السجل",
    label_en: "Lock/unlock term grades & gradebook settings",
  },
  {
    key: "counseling.notes",
    group_ar: "الدرجات والإرشاد",
    group_en: "Grades & Counseling",
    label_ar: "عرض وإضافة ملاحظات الإرشاد التربوي الخاصة",
    label_en: "View & add private counseling notes",
  },
  {
    key: "classes.manage",
    group_ar: "الصفوف والمحادثات",
    group_en: "Classes & Chats",
    label_ar: "إدارة الشعب والمواد والجداول",
    label_en: "Manage classes, subjects & schedules",
  },
  {
    key: "classes.assign_monitors",
    group_ar: "الصفوف والمحادثات",
    group_en: "Classes & Chats",
    label_ar: "تعيين/إزالة مراقب وممثل الشعبة",
    label_en: "Assign/remove Class Monitor & Representative",
  },
  {
    key: "chat.moderate",
    group_ar: "الصفوف والمحادثات",
    group_en: "Classes & Chats",
    label_ar: "الإشراف على المحادثات وحذف الرسائل والبلاغات",
    label_en: "Moderate chats, delete messages & handle reports",
  },
  {
    key: "chat.typing_mode",
    group_ar: "الصفوف والمحادثات",
    group_en: "Classes & Chats",
    label_ar: "تبديل وضع الكتابة (مفتوح / مقفل للطلبة / قفل كامل)",
    label_en: "Switch chat typing mode (Open / Students Locked / Full Lock)",
  },
  {
    key: "chat.type_when_students_locked",
    group_ar: "الصفوف والمحادثات",
    group_en: "Classes & Chats",
    label_ar: "الكتابة عند قفل المحادثة على الطلبة",
    label_en: "Type when chat is Students Locked",
  },
  {
    key: "chat.type_when_full_lock",
    group_ar: "الصفوف والمحادثات",
    group_en: "Classes & Chats",
    label_ar: "الكتابة عند القفل الكامل للمحادثة",
    label_en: "Type when chat is in Full Lock",
  },
  {
    key: "forum.moderate",
    group_ar: "المحتوى والمنتدى",
    group_en: "Content & Forum",
    label_ar: "الإشراف على المنتدى وحذف المواضيع والردود",
    label_en: "Moderate forum threads & posts",
  },
  {
    key: "content.manage_pages",
    group_ar: "المحتوى والمنتدى",
    group_en: "Content & Forum",
    label_ar: "تعديل الصفحات واللوائح والمعرض ودليل الكادر",
    label_en: "Edit pages, rules, gallery & staff directory",
  },
  {
    key: "content.post_news_events",
    group_ar: "المحتوى والمنتدى",
    group_en: "Content & Forum",
    label_ar: "نشر الأخبار والفعاليات والامتحانات ولوحة الشرف",
    label_en: "Publish news, events, exams & honor board",
  },
  {
    key: "audit.view",
    group_ar: "المحتوى والمنتدى",
    group_en: "Content & Forum",
    label_ar: "عرض سجل التدقيق",
    label_en: "View audit log",
  },
];

const DEPUTY_PERMISSIONS: PermissionKey[] = [
  "users.manage",
  "users.assign_supervision",
  "users.role_codes",
  "users.ban_staff",
  "users.ban_students",
  "users.mute_students",
  "pending.students",
  "pending.staff",
  "students.view",
  "students.edit_records",
  "students.delete",
  "grades.edit",
  "grades.lock",
  "counseling.notes",
  "classes.manage",
  "classes.assign_monitors",
  "chat.moderate",
  "chat.typing_mode",
  "chat.type_when_students_locked",
  "chat.type_when_full_lock",
  "forum.moderate",
  "content.manage_pages",
  "content.post_news_events",
  "audit.view",
];

const DEVELOPER_ONLY_PERMISSIONS: PermissionKey[] = [
  "infra.settings",
  "dev.presence",
  "dev.audit_originals",
  "dev.entry_code",
  "dev.manage_developers",
  "dev.roles_matrix",
];

export const ROLE_DEFINITIONS: Record<PrimaryRole, RoleDefinition> = {
  developer: {
    id: "developer",
    level: 6,
    legacyTier: 5,
    isStaff: true,
    name_ar: "المطور",
    name_en: "Developer",
    description_ar: "كامل صلاحيات المنصة بما فيها البنية التحتية والتتبع وسجل التدقيق الكامل.",
    description_en:
      "Full platform access including infrastructure, presence tracking, and full audit history.",
    badgeClass: "bg-navy text-gold border border-gold",
    permissions: [...DEVELOPER_ONLY_PERMISSIONS, ...DEPUTY_PERMISSIONS],
  },
  deputy: {
    id: "deputy",
    level: 5,
    legacyTier: 4,
    isStaff: true,
    name_ar: "المعاون",
    name_en: "Deputy",
    description_ar:
      "كامل الصلاحيات الإدارية والمدرسية باستثناء الإعدادات التقنية والتتبع وسجلات المطور.",
    description_en:
      "Full school & user administration except developer-only infrastructure, tracking, and edit originals.",
    badgeClass: "bg-navy text-white border border-gold",
    permissions: [...DEPUTY_PERMISSIONS],
  },
  principal: {
    id: "principal",
    level: 4,
    legacyTier: 4,
    isStaff: true,
    name_ar: "مدير المدرسة",
    name_en: "Principal",
    description_ar: "إدارة المدرسة والكادر الأدنى رتبة والطلبة والدرجات والمحتوى والإشراف.",
    description_en: "Manages school operations, staff below Principal, students, grades & content.",
    badgeClass: "bg-navy text-gold border border-gold/70",
    permissions: [
      "users.manage",
      "users.assign_supervision",
      "users.role_codes",
      "users.ban_staff",
      "users.ban_students",
      "users.mute_students",
      "pending.students",
      "pending.staff",
      "students.view",
      "students.edit_records",
      "students.delete",
      "grades.edit",
      "grades.lock",
      "counseling.notes",
      "classes.manage",
      "classes.assign_monitors",
      "chat.moderate",
      "chat.typing_mode",
      "chat.type_when_students_locked",
      "chat.type_when_full_lock",
      "forum.moderate",
      "content.manage_pages",
      "content.post_news_events",
      "audit.view",
    ],
  },
  teacher: {
    id: "teacher",
    level: 2,
    legacyTier: 2,
    isStaff: true,
    name_ar: "مدرّس",
    name_en: "Teacher",
    description_ar: "إدارة مواده وشعبه المكلف بها، الدرجات، أوضاع المحادثة، ومراقب وممثل الصف.",
    description_en:
      "Manages assigned classes, subjects, grades, chat typing modes, and class monitors/representatives.",
    badgeClass: "bg-light-gold text-navy border border-gold",
    permissions: [
      "users.mute_students",
      "pending.students",
      "students.view",
      "students.edit_records",
      "grades.edit",
      "classes.manage",
      "classes.assign_monitors",
      "chat.moderate",
      "chat.typing_mode",
      "chat.type_when_students_locked",
      "chat.type_when_full_lock",
      "content.post_news_events",
    ],
  },
  counselor: {
    id: "counselor",
    level: 2,
    legacyTier: 2,
    isStaff: true,
    name_ar: "المرشد التربوي",
    name_en: "Counselor",
    description_ar:
      "عرض سجلات وغيابات الطلبة، إضافة ملاحظات إرشادية خاصة، والإشراف على المحادثات (دون تعديل الدرجات).",
    description_en:
      "Views student records & absences, writes private counseling notes, and moderates chats (cannot edit grades).",
    badgeClass: "bg-white text-navy border-2 border-gold",
    permissions: [
      "users.mute_students",
      "students.view",
      "counseling.notes",
      "chat.moderate",
      "chat.type_when_students_locked",
      "chat.type_when_full_lock",
      "forum.moderate",
    ],
  },
  parent: {
    id: "parent",
    level: 1,
    legacyTier: 1,
    isStaff: false,
    name_ar: "ولي أمر",
    name_en: "Parent",
    description_ar: "حساب ولي أمر معتمد.",
    description_en: "Verified parent account.",
    badgeClass: "bg-off-white text-navy border border-navy/20",
    permissions: [],
  },
  student: {
    id: "student",
    level: 1,
    legacyTier: 1,
    isStaff: false,
    name_ar: "طالب",
    name_en: "Student",
    description_ar: "حساب طالب معتمد في شعبته الدراسية.",
    description_en: "Verified student account in their assigned class.",
    badgeClass: "bg-off-white text-navy border border-navy/20",
    permissions: [],
  },
};

export const ADDON_DEFINITIONS: Record<RoleAddon, AddonDefinition> = {
  supervision: {
    id: "supervision",
    name_ar: "الإشراف",
    name_en: "Supervision",
    description_ar:
      "صلاحية إضافية تُركّب فوق أي رتبة لمتابعة الطلبة فقط: حذف رسائل ومنشورات الطلبة، الكتم والحظر وفكّهما للطلبة، اعتماد/رفض حسابات الطلبة، ومعالجة البلاغات ضد الطلبة (لا تنطبق على الكادر إطلاقاً).",
    description_en:
      "Add-on layered on top of any role for STUDENT moderation only: delete student messages/posts, mute/ban/unmute/unban students, approve/reject pending student accounts, and handle student reports (never applies to staff).",
    badgeClass: "bg-gold text-navy border border-navy/30",
    studentOnly: true,
    permissions: [
      "users.ban_students",
      "users.mute_students",
      "pending.students",
      "chat.moderate",
      "forum.moderate",
    ],
  },
};

export const CLASS_ROLE_DEFINITIONS: Record<ClassStudentRoleType, ClassRoleDefinition> = {
  monitor: {
    id: "monitor",
    name_ar: "مراقب الصف",
    name_en: "Class Monitor",
    short_ar: "مراقب",
    short_en: "Class Monitor",
    description_ar:
      "رتبة طلابية مرتبطة بصف وشعبة واحدة فقط — لا تملك أي صلاحية إضافية سوى الكتابة في المحادثة المقفلة على الطلبة.",
    description_en:
      "Student role tied to one specific grade & section — no extra powers except typing in locked chat.",
    badgeClass: "bg-gold/25 text-navy border border-gold",
    permissions: ["chat.type_when_students_locked"],
  },
  representative: {
    id: "representative",
    name_ar: "ممثل الصف",
    name_en: "Class Representative",
    short_ar: "ممثل",
    short_en: "Class Representative",
    description_ar:
      "رتبة طلابية مرتبطة بصف وشعبة واحدة فقط — لا تملك أي صلاحية إضافية سوى الكتابة في المحادثة المقفلة على الطلبة.",
    description_en:
      "Student role tied to one specific grade & section — no extra powers except typing in locked chat.",
    badgeClass: "bg-navy/10 text-navy border border-gold",
    permissions: ["chat.type_when_students_locked"],
  },
};

export const PRIMARY_ROLE_ORDER: PrimaryRole[] = [
  "developer",
  "deputy",
  "principal",
  "teacher",
  "counselor",
  "parent",
  "student",
];

/** Normalize legacy/alias role names into PrimaryRole */
export function normalizePrimaryRole(raw: string | null | undefined): PrimaryRole | null {
  if (!raw) return null;
  const r = String(raw).trim().toLowerCase();
  if (r === "developer") return "developer";
  if (r === "deputy" || r === "vice_principal") return "deputy";
  if (r === "principal" || r === "admin") return "principal";
  if (r === "teacher" || r === "homeroom_teacher") return "teacher";
  if (r === "counselor") return "counselor";
  if (r === "parent") return "parent";
  if (r === "student" || r === "admin_staff") return "student";
  return null;
}

export function getRoleLevel(role: string | null | undefined): number {
  const norm = normalizePrimaryRole(role);
  return norm ? ROLE_DEFINITIONS[norm].level : 0;
}

export function getLegacyTier(role: string | null | undefined): number {
  const norm = normalizePrimaryRole(role);
  return norm ? ROLE_DEFINITIONS[norm].legacyTier : 0;
}

export function isStaffRoleName(role: string | null | undefined): boolean {
  const norm = normalizePrimaryRole(role);
  return norm ? ROLE_DEFINITIONS[norm].isStaff : false;
}

export function isAdminOrAbove(role: string | null | undefined): boolean {
  const norm = normalizePrimaryRole(role);
  return norm === "developer" || norm === "deputy" || norm === "principal";
}

export interface PermissionSubject {
  role?: string | null;
  roles?: string[];
  addons?: RoleAddon[];
  classRoles?: ClassRoleAssignment[];
  status?: string | null;
}

export function getEffectivePrimaryRole(
  subject: PermissionSubject | null | undefined,
): PrimaryRole | null {
  if (!subject || subject.status === "banned") return null;
  const candidates: PrimaryRole[] = [];
  if (subject.role) {
    const n = normalizePrimaryRole(subject.role);
    if (n) candidates.push(n);
  }
  if (Array.isArray(subject.roles)) {
    for (const r of subject.roles) {
      const n = normalizePrimaryRole(r);
      if (n) candidates.push(n);
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => ROLE_DEFINITIONS[b].level - ROLE_DEFINITIONS[a].level);
  return candidates[0];
}

export function hasSupervisionAddon(subject: PermissionSubject | null | undefined): boolean {
  if (!subject || subject.status === "banned") return false;
  return Array.isArray(subject.addons) && subject.addons.includes("supervision");
}

export function hasClassRoleFor(
  subject: PermissionSubject | null | undefined,
  classId: string | null | undefined,
): ClassRoleAssignment | null {
  if (!subject || !classId || subject.status === "banned") return null;
  const list = Array.isArray(subject.classRoles) ? subject.classRoles : [];
  return list.find((cr) => cr.classId === classId) || null;
}

export function hasPermission(
  subject: PermissionSubject | null | undefined,
  perm: PermissionKey,
  context?: { classId?: string | null },
): boolean {
  if (!subject || subject.status === "banned") return false;
  const primary = getEffectivePrimaryRole(subject);
  if (!primary) return false;
  if (ROLE_DEFINITIONS[primary].permissions.includes(perm)) return true;

  if (Array.isArray(subject.addons)) {
    for (const addon of subject.addons) {
      const def = ADDON_DEFINITIONS[addon];
      if (def && def.permissions.includes(perm)) return true;
    }
  }

  if (context?.classId && Array.isArray(subject.classRoles)) {
    for (const cr of subject.classRoles) {
      if (cr.classId === context.classId) {
        const def = CLASS_ROLE_DEFINITIONS[cr.role];
        if (def && def.permissions.includes(perm)) return true;
      }
    }
  }

  return false;
}

/**
 * Hierarchy rule: nobody can change/manage someone at the same level or above.
 * Exception: Developer may manage another non-self developer (protected by last-developer rule).
 */
export function canManageTargetRole(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined,
): boolean {
  const actor = normalizePrimaryRole(actorRole);
  if (!actor) return false;
  const target = normalizePrimaryRole(targetRole) || "student";
  if (actor === "developer") return true;
  if (!isAdminOrAbove(actor)) return false;
  return ROLE_DEFINITIONS[actor].level > ROLE_DEFINITIONS[target].level;
}

/**
 * Which primary roles an actor can assign to another user:
 * - Developer: all roles below developer (+ developer)
 * - Deputy: all roles below deputy (principal, homeroom_teacher, teacher, counselor, admin_staff, parent, student) — NEVER developer or deputy
 * - Principal: homeroom_teacher, teacher, counselor, admin_staff, parent, student — NEVER developer, deputy, or principal
 */
export function getAssignableRoles(actorRole: string | null | undefined): PrimaryRole[] {
  const actor = normalizePrimaryRole(actorRole);
  if (actor === "developer") {
    return ["student", "parent", "teacher", "counselor", "principal", "deputy", "developer"];
  }
  if (actor === "deputy") {
    return ["student", "parent", "teacher", "counselor", "principal"];
  }
  if (actor === "principal") {
    return ["student", "parent", "teacher", "counselor"];
  }
  return [];
}

export function canAssignRole(
  actorRole: string | null | undefined,
  newRole: string | null | undefined,
): boolean {
  const norm = normalizePrimaryRole(newRole);
  if (!norm) return false;
  return getAssignableRoles(actorRole).includes(norm);
}

/**
 * Which roles an actor can generate time-limited role codes for:
 * - Developer: deputy, principal, teacher, counselor
 * - Deputy: principal, teacher, counselor (never deputy/developer)
 * - Principal: teacher, counselor (never principal/deputy/developer)
 */
export function getCodeGeneratableRoles(actorRole: string | null | undefined): PrimaryRole[] {
  const actor = normalizePrimaryRole(actorRole);
  if (actor === "developer") {
    return ["teacher", "counselor", "principal", "deputy"];
  }
  if (actor === "deputy") {
    return ["teacher", "counselor", "principal"];
  }
  if (actor === "principal") {
    return ["teacher", "counselor"];
  }
  return [];
}

export function canGenerateRoleCodeFor(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined,
): boolean {
  const norm = normalizePrimaryRole(targetRole);
  if (!norm) return false;
  return getCodeGeneratableRoles(actorRole).includes(norm);
}

export function canToggleSupervision(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined,
): boolean {
  const actor = normalizePrimaryRole(actorRole);
  if (!actor || !isAdminOrAbove(actor)) return false;
  return canManageTargetRole(actor, targetRole);
}

export function getRoleLabel(role: string | null | undefined, ar: boolean): string {
  const norm = normalizePrimaryRole(role);
  if (!norm) return ar ? "مستخدم" : "User";
  return ar ? ROLE_DEFINITIONS[norm].name_ar : ROLE_DEFINITIONS[norm].name_en;
}

export function getRoleBadgeClass(role: string | null | undefined): string {
  const norm = normalizePrimaryRole(role);
  if (!norm) return "bg-off-white text-navy border border-navy/20";
  return ROLE_DEFINITIONS[norm].badgeClass;
}

export function formatClassRoleLabel(assignment: ClassRoleAssignment, ar: boolean): string {
  const def = CLASS_ROLE_DEFINITIONS[assignment.role];
  if (ar) {
    const grade = (assignment.gradeNameAr || "").trim();
    const secRaw = (assignment.sectionNameAr || "").trim();
    const sec = secRaw ? (secRaw.startsWith("شعبة") ? secRaw : `شعبة ${secRaw}`) : "";
    const clsText = [grade ? (grade.startsWith("الصف") ? grade : `الصف ${grade}`) : "", sec]
      .filter(Boolean)
      .join(" ");
    return clsText ? `${def.short_ar} ${clsText}` : def.name_ar;
  }
  const gradeEn = (assignment.gradeNameEn || assignment.gradeNameAr || "").trim();
  const secEn = (assignment.sectionNameEn || assignment.sectionNameAr || "").trim();
  const clsTextEn = [gradeEn, secEn].filter(Boolean).join(" ");
  return clsTextEn ? `${def.short_en}, ${clsTextEn}` : def.name_en;
}

export function normalizeChatTypingMode(
  cfg: { typingMode?: string; typingEnabled?: boolean } | null | undefined,
): ChatTypingMode {
  if (
    cfg?.typingMode === "open" ||
    cfg?.typingMode === "students_locked" ||
    cfg?.typingMode === "full_lock"
  ) {
    return cfg.typingMode;
  }
  if (cfg && typeof cfg.typingEnabled === "boolean") {
    return cfg.typingEnabled ? "open" : "students_locked";
  }
  return "open";
}
