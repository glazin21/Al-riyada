import crypto from "node:crypto";
import {
  getAllExtendedRoles,
  getSiteDataStore,
  getUserExtendedRoleRecord,
  recordRoleRevocation,
  saveUserExtendedRoleRecord,
  supabaseServer,
  syncUserPrimaryRole,
  verifyServerRole,
  type ServerVerifiedUser,
} from "../../src/lib/server-auth";
import {
  ADDON_DEFINITIONS,
  CLASS_ROLE_DEFINITIONS,
  PERMISSION_CATALOG,
  PRIMARY_ROLE_ORDER,
  ROLE_DEFINITIONS,
  canAssignRole,
  canGenerateRoleCodeFor,
  canManageTargetRole,
  canToggleSupervision,
  getAssignableRoles,
  getRoleLevel,
  hasPermission,
  hasSupervisionAddon,
  isAdminOrAbove,
  isStaffRoleName,
  normalizePrimaryRole,
  type ClassRoleAssignment,
  type ClassStudentRoleType,
  type PrimaryRole,
  type RoleAddon,
} from "../../src/lib/permissions";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isDev(v: ServerVerifiedUser) {
  return v.role === "developer" && v.status !== "banned";
}
function isAdminLvl(v: ServerVerifiedUser) {
  return Boolean(v.role && isAdminOrAbove(v.role) && v.status !== "banned");
}

function normalizeCode(raw: string): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function hashCode(raw: string): string {
  return crypto.createHash("sha256").update(normalizeCode(raw)).digest("hex");
}

function generateSecureCode(): string {
  const hex = crypto.randomBytes(12).toString("hex").toUpperCase(); // 96 bits of entropy
  return `RYD-${hex.slice(0, 6)}-${hex.slice(6, 12)}-${hex.slice(12, 18)}-${hex.slice(18, 24)}`;
}

async function getSecuritySettings(store: any) {
  const raw = (await store.get("security_settings", {
    type: "json",
    consistency: "strong",
  })) as Record<string, any> | null;
  return {
    requireApprovalAfterCode: Boolean(raw?.requireApprovalAfterCode ?? false),
    activityTrackingEnabled: raw?.activityTrackingEnabled !== false,
    principalCanSeeEditOriginals: Boolean(raw?.principalCanSeeEditOriginals ?? false),
  };
}

async function appendAudit(
  store: any,
  actor: ServerVerifiedUser,
  action: string,
  summary: string,
  meta: Record<string, any> = {},
) {
  const logs =
    ((await store.get("audit_logs_list", {
      type: "json",
      consistency: "strong",
    })) as any[]) || [];
  logs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    actor_id: actor.userId || null,
    actor_label: actor.email || actor.fullName || actor.role || "system",
    actor_role: actor.role || "unknown",
    summary,
    meta,
    created_at: new Date().toISOString(),
  });
  await store.setJSON("audit_logs_list", logs.slice(0, 500));
}

async function getTeacherAllowedClassIds(
  sb: ReturnType<typeof supabaseServer>,
  store: any,
  verified: ServerVerifiedUser,
): Promise<string[]> {
  const { data: allClasses } = await sb.from("classes").select("id, owner_id");
  const rows = allClasses || [];
  if (isAdminLvl(verified) || verified.role === "counselor" || hasSupervisionAddon(verified)) {
    return rows.map((c: any) => c.id);
  }
  const allowed: string[] = [];
  for (const c of rows) {
    if (verified.userId && c.owner_id === verified.userId) {
      allowed.push(c.id);
      continue;
    }
    const meta = (await store.get(`class_meta:${c.id}`, {
      type: "json",
      consistency: "strong",
    })) as Record<string, any> | null;
    const ids: string[] = Array.isArray(meta?.teacher_ids) ? meta!.teacher_ids : [];
    const emails: string[] = Array.isArray(meta?.teacher_emails) ? meta!.teacher_emails : [];
    if (
      (verified.userId && ids.includes(verified.userId)) ||
      (verified.email && emails.includes(verified.email.toLowerCase()))
    ) {
      allowed.push(c.id);
    }
  }
  return allowed;
}

async function resolveTargetUser(
  sb: ReturnType<typeof supabaseServer>,
  store: any,
  targetUserId?: string,
  targetEmail?: string,
) {
  const cleanEmail = String(targetEmail || "")
    .trim()
    .toLowerCase();
  const rawUid = String(targetUserId || "").trim();
  const listed = await sb.auth.admin.listUsers({ perPage: 300 }).catch(() => null);
  const users = listed?.data?.users || [];
  const authUser =
    (UUID_RE.test(rawUid) ? users.find((u) => u.id === rawUid) : undefined) ||
    (cleanEmail ? users.find((u) => u.email?.toLowerCase() === cleanEmail) : undefined);

  const uid = authUser?.id || (UUID_RE.test(rawUid) ? rawUid : "");
  const email = (authUser?.email || cleanEmail || "").toLowerCase();

  let dbRoles: string[] = [];
  let profile: any = null;
  if (uid) {
    const [{ data: rRows }, { data: pRow }] = await Promise.all([
      sb.from("user_roles").select("role").eq("user_id", uid),
      sb.from("profiles").select("*").eq("id", uid).maybeSingle(),
    ]);
    dbRoles = (rRows || []).map((r) => String(r.role));
    profile = pRow || null;
  }

  const ext = await getUserExtendedRoleRecord(store, uid || null, email || null);
  const normList = dbRoles.map((r) => normalizePrimaryRole(r)).filter(Boolean) as PrimaryRole[];
  normList.sort((a, b) => getRoleLevel(b) - getRoleLevel(a));

  const primaryRole: PrimaryRole =
    (ext.primaryRole ? normalizePrimaryRole(ext.primaryRole) : null) ||
    normList[0] ||
    (profile?.requested_role === "parent" ? "parent" : "student");

  const roles = Array.from(new Set([primaryRole, ...normList]));

  return {
    uid,
    email,
    authUser,
    roles,
    primaryRole,
    addons: ext.addons || [],
    classRoles: ext.classRoles || [],
    profile,
  };
}

function isSameActor(verified: ServerVerifiedUser, uid?: string, email?: string) {
  if (uid && verified.userId && uid === verified.userId) return true;
  if (email && verified.email && email.toLowerCase() === verified.email.toLowerCase()) return true;
  return false;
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
      // 1. Role Codes list + settings
      if (resource === "role_codes") {
        if (!hasPermission(verified, "users.role_codes")) {
          return Response.json({ error: "Unauthorized" }, { status: 403 });
        }
        const [rawCodes, settings] = await Promise.all([
          store.get("role_codes_list", { type: "json", consistency: "strong" }),
          getSecuritySettings(store),
        ]);
        const list: any[] = Array.isArray(rawCodes) ? rawCodes : [];
        const now = Date.now();
        const visible = list
          .filter((c) => canGenerateRoleCodeFor(verified.role, c.role))
          .map((c) => {
            const usesCount = Number(c.usesCount || 0);
            const maxUses = Number(c.maxUses || 1);
            const usesLeft = Math.max(0, maxUses - usesCount);
            const expired = new Date(c.expiresAt).getTime() <= now;
            let status: "active" | "used" | "expired" | "revoked" = "active";
            if (c.revoked) status = "revoked";
            else if (usesLeft <= 0) status = "used";
            else if (expired) status = "expired";
            return {
              id: c.id,
              role: c.role,
              status,
              expiresAt: c.expiresAt,
              maxUses,
              usesCount,
              usesLeft,
              note: c.note || "",
              lockedEmail: c.lockedEmail || "",
              createdBy: c.createdBy || "",
              createdAt: c.createdAt,
              usedBy: Array.isArray(c.usedBy) ? c.usedBy : [],
            };
          });
        return Response.json({ codes: visible, settings: isDev(verified) ? settings : undefined });
      }

      // 2. Banned & Muted users list
      if (resource === "bans_mutes") {
        if (
          !verified.role ||
          verified.status === "banned" ||
          verified.status === "pending" ||
          (!hasPermission(verified, "users.ban_staff") &&
            !hasPermission(verified, "users.ban_students") &&
            !hasPermission(verified, "users.mute_students"))
        ) {
          return Response.json({ error: "Unauthorized" }, { status: 403 });
        }

        const [bansRaw, mutesRaw] = await Promise.all([
          store.get("user_bans", { type: "json", consistency: "strong" }),
          store.get("user_mutes", { type: "json", consistency: "strong" }),
        ]);

        const now = Date.now();
        const bansMap = (bansRaw as Record<string, any>) || {};
        const mutesMap = (mutesRaw as Record<string, any>) || {};
        let bansChanged = false;
        let mutesChanged = false;

        const seenBans = new Map<string, any>();
        for (const [k, rec] of Object.entries(bansMap)) {
          if (!rec) continue;
          if (rec.expiresAt && new Date(rec.expiresAt).getTime() <= now) {
            delete bansMap[k];
            bansChanged = true;
            continue;
          }
          const uniq = rec.userId || rec.email || k;
          if (!seenBans.has(uniq)) seenBans.set(uniq, rec);
        }
        if (bansChanged) await store.setJSON("user_bans", bansMap);

        const seenMutes = new Map<string, any>();
        for (const [k, rec] of Object.entries(mutesMap)) {
          if (!rec) continue;
          if (rec.expiresAt && new Date(rec.expiresAt).getTime() <= now) {
            delete mutesMap[k];
            mutesChanged = true;
            continue;
          }
          const uniq = rec.userId || rec.email || k;
          if (!seenMutes.has(uniq)) seenMutes.set(uniq, rec);
        }
        if (mutesChanged) await store.setJSON("user_mutes", mutesMap);

        const isAdmin = isAdminLvl(verified);
        const isSupervision = hasSupervisionAddon(verified);
        let bans = isAdmin || isSupervision ? Array.from(seenBans.values()) : [];
        let mutes = Array.from(seenMutes.values());

        if (!isAdmin) {
          // Supervision & counselor only see student bans/mutes; regular teachers only own classes
          if (isSupervision) {
            bans = bans.filter((b) => !isStaffRoleName(b.targetRole));
            mutes = mutes.filter((m) => !isStaffRoleName(m.targetRole));
          } else if (verified.role === "counselor") {
            mutes = mutes.filter((m) => !isStaffRoleName(m.targetRole));
          } else {
            const allowedClassIds = await getTeacherAllowedClassIds(sb, store, verified);
            mutes = mutes.filter(
              (m) =>
                m.classId && allowedClassIds.includes(m.classId) && !isStaffRoleName(m.targetRole),
            );
          }
        }

        return Response.json({ bans, mutes });
      }

      // 3. Unified Reports list (Chat + Forum)
      if (resource === "all_reports") {
        if (
          !verified.role ||
          verified.status === "banned" ||
          (!hasPermission(verified, "chat.moderate") && !hasPermission(verified, "forum.moderate"))
        ) {
          return Response.json({ error: "Unauthorized" }, { status: 403 });
        }

        const isAdmin = isAdminLvl(verified);
        const isSupervisionOnly = !isAdmin && hasSupervisionAddon(verified);
        const allowedClassIds = await getTeacherAllowedClassIds(sb, store, verified);
        const reports: any[] = [];

        await Promise.all(
          allowedClassIds.map(async (cid) => {
            const list = (await store.get(`chat_reports:${cid}`, {
              type: "json",
              consistency: "strong",
            })) as any[] | null;
            if (Array.isArray(list)) {
              for (const r of list) {
                if (isSupervisionOnly && isStaffRoleName(r.sender_role)) continue;
                reports.push({
                  ...r,
                  source: "chat",
                  classId: cid,
                  status: r.status || "open",
                });
              }
            }
          }),
        );

        if (isAdmin || verified.role === "counselor" || hasSupervisionAddon(verified)) {
          const forumReports = (await store.get("forum_reports", {
            type: "json",
            consistency: "strong",
          })) as any[] | null;
          if (Array.isArray(forumReports)) {
            for (const r of forumReports) {
              if (isSupervisionOnly && isStaffRoleName(r.sender_role)) continue;
              reports.push({
                ...r,
                source: "forum",
                status: r.status || "open",
              });
            }
          }
        }

        reports.sort(
          (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime(),
        );
        return Response.json({ reports });
      }

      // 4. Online Status & Last Activity (DEVELOPER ONLY — strict 403 for Deputy and everyone else!)
      if (resource === "presence") {
        if (!hasPermission(verified, "dev.presence")) {
          return Response.json({ error: "Forbidden — Developer only" }, { status: 403 });
        }
        const [settings, rawPresence] = await Promise.all([
          getSecuritySettings(store),
          store.get("user_presence", { type: "json", consistency: "strong" }),
        ]);
        const map = (rawPresence as Record<string, { lastActiveAt: number }>) || {};
        const now = Date.now();
        const presence: Record<string, { lastActiveAt: number; online: boolean }> = {};
        for (const [uid, entry] of Object.entries(map)) {
          if (entry && typeof entry.lastActiveAt === "number") {
            presence[uid] = {
              lastActiveAt: entry.lastActiveAt,
              online: now - entry.lastActiveAt <= 2 * 60 * 1000,
            };
          }
        }
        return Response.json({ enabled: settings.activityTrackingEnabled, presence });
      }

      // 5. Audit Logs (Developer sees full edit/delete history; Deputy & Principal get redacted originals)
      if (resource === "audit_logs") {
        if (!hasPermission(verified, "audit.view")) {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
        const [rawLogs, settings] = await Promise.all([
          store.get("audit_logs_list", { type: "json", consistency: "strong" }),
          getSecuritySettings(store),
        ]);
        const logs: any[] = Array.isArray(rawLogs) ? rawLogs : [];
        if (hasPermission(verified, "dev.audit_originals")) {
          return Response.json({ logs, settings });
        }
        // Deputy exclusion: original text in edit history & deleted chat texts stay strictly Developer-only
        const allowEditOriginals =
          verified.role === "principal" && Boolean(settings.principalCanSeeEditOriginals);
        const filtered = logs
          .filter((l) => l.action !== "delete_chat_message")
          .map((l) => {
            if (l.action === "edit_chat_message" && !allowEditOriginals) {
              return {
                ...l,
                meta: l.meta ? { ...l.meta, originalText: undefined } : undefined,
              };
            }
            if (l.meta?.deletedText !== undefined) {
              return { ...l, meta: { ...l.meta, deletedText: undefined } };
            }
            return l;
          });
        return Response.json({ logs: filtered });
      }

      // 6. Roles & Permissions Matrix (DEVELOPER ONLY)
      if (resource === "roles_matrix") {
        if (!hasPermission(verified, "dev.roles_matrix")) {
          return Response.json({ error: "Forbidden — Developer only" }, { status: 403 });
        }
        return Response.json({
          roles: PRIMARY_ROLE_ORDER.map((id) => ROLE_DEFINITIONS[id]),
          addons: Object.values(ADDON_DEFINITIONS),
          classRoles: Object.values(CLASS_ROLE_DEFINITIONS),
          permissions: PERMISSION_CATALOG,
        });
      }

      // 6b. Roles Panel "Upgrade accounts" Context (scoped strictly to caller's role & hierarchy)
      if (resource === "role_upgrade_context") {
        const canChangeMainRole = hasPermission(verified, "users.manage");
        const canToggleSup = hasPermission(verified, "users.assign_supervision");
        const canAssignClassRoles = hasPermission(verified, "classes.assign_monitors");
        if (!canChangeMainRole && !canToggleSup && !canAssignClassRoles) {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }

        const [listed, profilesRes, rolesRes, extAll, gradesRes, classesRes] = await Promise.all([
          sb.auth.admin.listUsers({ perPage: 300 }).catch(() => null),
          sb.from("profiles").select("id, first_name, last_name, status, class_id, grade_id"),
          sb.from("user_roles").select("user_id, role"),
          getAllExtendedRoles(store),
          sb.from("grades").select("id, slug, name_ar, name_en").order("sort_order"),
          sb.from("classes").select("id, grade_id, name_ar, name_en, owner_id").order("sort_order"),
        ]);

        const authUsers = listed?.data?.users || [];
        const profileMap = new Map<string, any>();
        for (const p of profilesRes.data || []) profileMap.set(String(p.id), p);
        const dbRoleMap = new Map<string, PrimaryRole[]>();
        for (const r of rolesRes.data || []) {
          const norm = normalizePrimaryRole(String(r.role));
          if (!norm) continue;
          const uid = String(r.user_id);
          const list = dbRoleMap.get(uid) || [];
          list.push(norm);
          dbRoleMap.set(uid, list);
        }

        const grades = gradesRes.data || [];
        const gradeMap = new Map<string, any>();
        for (const g of grades) gradeMap.set(String(g.id), g);

        const allClasses = classesRes.data || [];
        const classRows: Array<{
          id: string;
          grade_id: string | null;
          name_ar: string;
          name_en: string;
          gradeNameAr: string;
          gradeNameEn: string;
          maxMonitors: number;
          maxRepresentatives: number;
          monitorIds: string[];
          representativeIds: string[];
        }> = [];
        const allowedClassIds = new Set<string>();

        for (const c of allClasses) {
          const meta = (await store.get(`class_meta:${c.id}`, {
            type: "json",
            consistency: "strong",
          })) as Record<string, any> | null;
          const tIds: string[] = Array.isArray(meta?.teacher_ids) ? meta!.teacher_ids : [];
          const tEmails: string[] = Array.isArray(meta?.teacher_emails) ? meta!.teacher_emails : [];
          const ownsClass =
            isAdminLvl(verified) ||
            (verified.userId && c.owner_id === verified.userId) ||
            (verified.userId && tIds.includes(verified.userId)) ||
            (verified.email && tEmails.includes(verified.email.toLowerCase()));

          if (ownsClass) {
            allowedClassIds.add(String(c.id));
            const gObj = c.grade_id ? gradeMap.get(String(c.grade_id)) : null;
            classRows.push({
              id: String(c.id),
              grade_id: c.grade_id ? String(c.grade_id) : null,
              name_ar: String(c.name_ar || ""),
              name_en: String(c.name_en || c.name_ar || ""),
              gradeNameAr: String(gObj?.name_ar || ""),
              gradeNameEn: String(gObj?.name_en || gObj?.name_ar || ""),
              maxMonitors: Math.max(1, Number(meta?.max_monitors ?? 1)),
              maxRepresentatives: Math.max(1, Number(meta?.max_representatives ?? 1)),
              monitorIds: Array.isArray(meta?.monitor_ids) ? meta!.monitor_ids : [],
              representativeIds: Array.isArray(meta?.representative_ids)
                ? meta!.representative_ids
                : [],
            });
          }
        }

        const accounts: Array<{
          id: string;
          email: string;
          fullName: string;
          role: PrimaryRole;
          addons: RoleAddon[];
          classRoles: ClassRoleAssignment[];
          classId: string | null;
          gradeId: string | null;
          status: string;
        }> = [];

        for (const u of authUsers) {
          const uid = String(u.id);
          const email = String(u.email || "").toLowerCase();
          if (!email) continue;
          if (isSameActor(verified, uid, email)) continue;

          const prof = profileMap.get(uid);
          const isEmailVerified = Boolean((u as any).email_confirmed_at);
          const isApproved = prof?.status === "approved";
          // Only verified accounts can be upgraded
          if ((!isEmailVerified && !isApproved) || prof?.status === "banned") continue;

          const ext = extAll[uid] || extAll[email] || {};
          const dbRoles = (dbRoleMap.get(uid) || [])
            .slice()
            .sort((a, b) => getRoleLevel(b) - getRoleLevel(a));
          const primaryRole: PrimaryRole =
            (ext.primaryRole ? normalizePrimaryRole(ext.primaryRole) : null) ||
            dbRoles[0] ||
            (prof?.requested_role === "parent" ? "parent" : "student");

          if (isAdminLvl(verified)) {
            if (!canManageTargetRole(verified.role, primaryRole)) continue;
          } else {
            // Teachers / Homeroom Teachers only see verified students in their own sections
            if (isStaffRoleName(primaryRole)) continue;
            if (getRoleLevel(verified.role) <= getRoleLevel(primaryRole)) continue;
            if (!prof?.class_id || !allowedClassIds.has(String(prof.class_id))) continue;
          }

          const fullName =
            String(u.user_metadata?.full_name_three_part || "").trim() ||
            [
              prof?.first_name || u.user_metadata?.first_name,
              prof?.last_name || u.user_metadata?.last_name,
            ]
              .filter(Boolean)
              .join(" ")
              .trim() ||
            email;

          const rawClassRoles: ClassRoleAssignment[] = Array.isArray(ext.classRoles)
            ? ext.classRoles
            : [];
          const scopedClassRoles =
            !isStaffRoleName(primaryRole) && prof?.class_id
              ? rawClassRoles.filter((cr) => cr.classId === prof.class_id)
              : [];

          accounts.push({
            id: uid,
            email,
            fullName,
            role: primaryRole,
            addons: Array.isArray(ext.addons) ? ext.addons : [],
            classRoles: scopedClassRoles,
            classId: prof?.class_id ? String(prof.class_id) : null,
            gradeId: prof?.grade_id ? String(prof.grade_id) : null,
            status: String(prof?.status || "approved"),
          });
        }

        accounts.sort((a, b) => a.fullName.localeCompare(b.fullName));

        const visibleGradeIds = new Set(classRows.map((c) => c.grade_id).filter(Boolean));
        const visibleGrades = isAdminLvl(verified)
          ? grades
          : grades.filter((g: any) => visibleGradeIds.has(String(g.id)));

        return Response.json({
          accounts,
          grades: visibleGrades,
          classes: classRows,
          capabilities: {
            canChangeMainRole,
            assignableMainRoles: canChangeMainRole ? getAssignableRoles(verified.role) : [],
            canToggleSupervision: canToggleSup,
            canAssignClassRoles,
            canViewMatrix: hasPermission(verified, "dev.roles_matrix"),
            isAdmin: isAdminLvl(verified),
          },
        });
      }

      // 7. Private Counseling Notes (STRICT: Counselor, Principal, Deputy, Developer ONLY)
      if (resource === "counseling_notes") {
        if (!hasPermission(verified, "counseling.notes")) {
          return Response.json(
            {
              error:
                "ملاحظات الإرشاد التربوي سرية ومتاحة فقط للمرشد التربوي والمدير والمعاون والمطور.",
              error_en:
                "Private counseling notes are visible only to Counselor, Principal, Deputy, and Developer.",
            },
            { status: 403 },
          );
        }
        const studentId = String(url.searchParams.get("studentId") || "").trim();
        if (!studentId) {
          return Response.json({ error: "studentId required" }, { status: 400 });
        }
        const notes =
          ((await store.get(`counseling_notes:${studentId}`, {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        return Response.json({ notes });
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

    // 1. Lightweight Activity Heartbeat (signed-in users, at most 1/min)
    if (action === "heartbeat") {
      if (!verified.userId || verified.status === "banned") {
        return Response.json({ ok: false }, { status: 401 });
      }
      const settings = await getSecuritySettings(store);
      if (!settings.activityTrackingEnabled) {
        return Response.json({ ok: true, tracked: false });
      }
      const presence =
        ((await store.get("user_presence", {
          type: "json",
          consistency: "strong",
        })) as Record<string, { lastActiveAt: number }>) || {};
      const now = Date.now();
      const prev = presence[verified.userId]?.lastActiveAt || 0;
      if (now - prev >= 45_000) {
        presence[verified.userId] = { lastActiveAt: now };
        if (verified.email) {
          presence[verified.email.toLowerCase()] = { lastActiveAt: now };
        }
        await store.setJSON("user_presence", presence);
      }
      return Response.json({ ok: true, tracked: true });
    }

    // 2. Redeem Time-Limited Role Code
    if (action === "redeem_role_code") {
      if (!verified.userId || verified.status === "banned") {
        return Response.json(
          { error: "يجب تسجيل الدخول بحساب مؤكد أولاً.", error_en: "Sign in required." },
          { status: 401 },
        );
      }
      if (UUID_RE.test(verified.userId)) {
        const { data: uRes } = await sb.auth.admin.getUserById(verified.userId).catch(() => ({
          data: null,
        }));
        if (!uRes?.user?.email_confirmed_at) {
          return Response.json(
            {
              error: "يرجى تأكيد بريدك الإلكتروني قبل استخدام رمز الرتبة.",
              error_en: "Please verify your email address before redeeming a role code.",
            },
            { status: 403 },
          );
        }
      }

      const attemptKey = (verified.userId || verified.email || "anon").toLowerCase();
      const attemptsMap =
        ((await store.get("role_code_attempts", {
          type: "json",
          consistency: "strong",
        })) as Record<string, { count: number; windowStart: number; lockedUntil?: number }>) || {};
      const now = Date.now();
      const att = attemptsMap[attemptKey] || { count: 0, windowStart: now };

      if (att.lockedUntil && att.lockedUntil > now) {
        return Response.json(
          {
            error: "تم إيقاف المحاولات مؤقتاً لكثرة الأخطاء. حاول لاحقاً.",
            error_en: "Too many failed attempts. Please try again later.",
          },
          { status: 429 },
        );
      }
      if (now - att.windowStart > 15 * 60 * 1000) {
        att.count = 0;
        att.windowStart = now;
      }

      const rawInput = String(body.code || "").trim();
      const genericErr = {
        error: "الرمز غير صالح أو منتهي الصلاحية.",
        error_en: "Invalid or expired role code.",
      };

      const recordFailure = async (reason: string) => {
        att.count += 1;
        if (att.count >= 5) {
          att.lockedUntil = now + 15 * 60 * 1000;
        }
        attemptsMap[attemptKey] = att;
        await store.setJSON("role_code_attempts", attemptsMap);
        await appendAudit(store, verified, reason, `محاولة فاشلة لاستخدام رمز رتبة (${reason})`, {
          userId: verified.userId,
          email: verified.email,
        });
      };

      if (!rawInput || normalizeCode(rawInput).length < 8) {
        await recordFailure("role_code_failed");
        return Response.json(genericErr, { status: 400 });
      }

      const inputHash = hashCode(rawInput);
      const codes: any[] =
        ((await store.get("role_codes_list", {
          type: "json",
          consistency: "strong",
        })) as any[]) || [];

      const idx = codes.findIndex((c) => c.codeHash === inputHash);
      if (idx === -1) {
        await recordFailure("role_code_failed");
        return Response.json(genericErr, { status: 400 });
      }

      const entry = codes[idx];
      if (entry.revoked) {
        await recordFailure("role_code_failed");
        return Response.json(genericErr, { status: 400 });
      }
      if (new Date(entry.expiresAt).getTime() <= now) {
        await recordFailure("role_code_expired");
        return Response.json(genericErr, { status: 400 });
      }
      if (Number(entry.usesCount || 0) >= Number(entry.maxUses || 1)) {
        await recordFailure("role_code_failed");
        return Response.json(genericErr, { status: 400 });
      }
      if (
        entry.lockedEmail &&
        (!verified.email ||
          verified.email.trim().toLowerCase() !== String(entry.lockedEmail).trim().toLowerCase())
      ) {
        await recordFailure("role_code_failed");
        return Response.json(genericErr, { status: 400 });
      }

      const grantedRole = normalizePrimaryRole(entry.role);
      if (!grantedRole || grantedRole === "developer") {
        await recordFailure("role_code_failed");
        return Response.json(genericErr, { status: 400 });
      }

      entry.usesCount = Number(entry.usesCount || 0) + 1;
      entry.usedBy = Array.isArray(entry.usedBy) ? entry.usedBy : [];
      entry.usedBy.push({
        userId: verified.userId,
        email: verified.email || "",
        usedAt: new Date().toISOString(),
      });
      codes[idx] = entry;
      await store.setJSON("role_codes_list", codes);

      delete attemptsMap[attemptKey];
      await store.setJSON("role_code_attempts", attemptsMap);

      const settings = await getSecuritySettings(store);

      if (settings.requireApprovalAfterCode) {
        if (UUID_RE.test(verified.userId)) {
          await sb
            .from("profiles")
            .update({ status: "pending", requested_role: grantedRole as any })
            .eq("id", verified.userId);
        }
      } else {
        await syncUserPrimaryRole(
          sb,
          store,
          { userId: verified.userId, email: verified.email },
          grantedRole,
          "approved",
        );
      }

      await appendAudit(
        store,
        verified,
        "role_code_used",
        `استخدام رمز رتبة (${grantedRole}) من قبل ${verified.email || verified.userId}${settings.requireApprovalAfterCode ? " — بانتظار الاعتماد" : ""}`,
        { codeId: entry.id, role: grantedRole, pendingApproval: settings.requireApprovalAfterCode },
      );

      return Response.json({
        success: true,
        role: grantedRole,
        pendingApproval: settings.requireApprovalAfterCode,
      });
    }

    // 3. Create Time-Limited Role Code (enforces hierarchy: Dev -> all staff incl. deputy/principal; Deputy -> below deputy; Principal -> teacher/homeroom/counselor/admin_staff)
    if (action === "create_role_code") {
      if (!hasPermission(verified, "users.role_codes")) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const role = normalizePrimaryRole(body.role);
      if (!role || role === "developer" || role === "student" || role === "parent") {
        return Response.json({ error: "Invalid staff role for code generation" }, { status: 400 });
      }
      if (!canGenerateRoleCodeFor(verified.role, role)) {
        return Response.json(
          {
            error: "لا تملك صلاحية إنشاء رمز لهذه الرتبة حسب التسلسل الهرمي.",
            error_en: "You are not allowed to generate a role code for this role.",
          },
          { status: 403 },
        );
      }

      const expiresInHours = Math.min(24 * 90, Math.max(1, Number(body.expiresInHours || 24)));
      const maxUses = Math.min(100, Math.max(1, Math.floor(Number(body.maxUses || 1))));
      const note = String(body.note || "")
        .trim()
        .slice(0, 200);
      const lockedEmail = String(body.lockedEmail || "")
        .trim()
        .toLowerCase()
        .slice(0, 200);

      const rawCode = generateSecureCode();
      const record = {
        id: `rc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        codeHash: hashCode(rawCode),
        role,
        expiresAt: new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString(),
        maxUses,
        usesCount: 0,
        note,
        lockedEmail,
        revoked: false,
        createdBy: verified.email || verified.role,
        createdAt: new Date().toISOString(),
        usedBy: [],
      };

      const codes: any[] =
        ((await store.get("role_codes_list", {
          type: "json",
          consistency: "strong",
        })) as any[]) || [];
      codes.unshift(record);
      await store.setJSON("role_codes_list", codes.slice(0, 300));

      await appendAudit(
        store,
        verified,
        "role_code_created",
        `إنشاء رمز رتبة (${role}) — ينتهي بعد ${expiresInHours} ساعة (استخدامات: ${maxUses})${lockedEmail ? ` — مخصص لـ ${lockedEmail}` : ""}`,
        { codeId: record.id, role, expiresAt: record.expiresAt, maxUses, lockedEmail },
      );

      return Response.json({
        success: true,
        code: rawCode,
        record: { ...record, codeHash: undefined, status: "active", usesLeft: maxUses },
      });
    }

    // 4. Revoke Role Code
    if (action === "revoke_role_code") {
      if (!hasPermission(verified, "users.role_codes")) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const codeId = String(body.codeId || "").trim();
      if (!codeId) return Response.json({ error: "codeId required" }, { status: 400 });

      const codes: any[] =
        ((await store.get("role_codes_list", {
          type: "json",
          consistency: "strong",
        })) as any[]) || [];
      const idx = codes.findIndex((c) => c.id === codeId);
      if (idx === -1) return Response.json({ error: "Code not found" }, { status: 404 });

      if (!canGenerateRoleCodeFor(verified.role, codes[idx].role)) {
        return Response.json({ error: "Unauthorized for this role code" }, { status: 403 });
      }

      codes[idx].revoked = true;
      codes[idx].revokedAt = new Date().toISOString();
      codes[idx].revokedBy = verified.email || verified.role;
      await store.setJSON("role_codes_list", codes);

      await appendAudit(
        store,
        verified,
        "role_code_revoked",
        `إلغاء رمز رتبة (${codes[idx].role}): ${codeId}`,
        { codeId, role: codes[idx].role },
      );
      return Response.json({ success: true });
    }

    // 5. Update Security Settings (DEVELOPER ONLY — Deputy gets 403!)
    if (action === "update_security_settings") {
      if (!hasPermission(verified, "infra.settings")) {
        return Response.json({ error: "Forbidden — Developer only" }, { status: 403 });
      }
      const cur = await getSecuritySettings(store);
      const next = {
        requireApprovalAfterCode:
          typeof body.requireApprovalAfterCode === "boolean"
            ? body.requireApprovalAfterCode
            : cur.requireApprovalAfterCode,
        activityTrackingEnabled:
          typeof body.activityTrackingEnabled === "boolean"
            ? body.activityTrackingEnabled
            : cur.activityTrackingEnabled,
        principalCanSeeEditOriginals:
          typeof body.principalCanSeeEditOriginals === "boolean"
            ? body.principalCanSeeEditOriginals
            : cur.principalCanSeeEditOriginals,
      };
      await store.setJSON("security_settings", next);
      await appendAudit(
        store,
        verified,
        "update_security_settings",
        "تحديث إعدادات الأمان والتدقيق",
        next,
      );
      return Response.json({ success: true, settings: next });
    }

    // 6. Legacy direct role-change actions are permanently disabled.
    // All role changes MUST go through the Roles panel ("upgrade_account_roles").
    if (
      action === "promote_user" ||
      action === "toggle_supervision" ||
      action === "assign_class_role" ||
      action === "remove_class_role"
    ) {
      return Response.json(
        {
          error: "تغيير الرتب مسموح فقط من خلال قسم «ترقية الحسابات» في لوحة الأدوار.",
          error_en: "Role changes are only permitted through the Roles panel (Upgrade accounts).",
        },
        { status: 403 },
      );
    }

    // 6b. Unified Roles Panel Action: "Upgrade accounts" (ONLY permitted role-change path)
    if (action === "upgrade_account_roles") {
      const canChangeMainRole = hasPermission(verified, "users.manage");
      const canToggleSup = hasPermission(verified, "users.assign_supervision");
      const canAssignClassRoles = hasPermission(verified, "classes.assign_monitors");
      if (!canChangeMainRole && !canToggleSup && !canAssignClassRoles) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }

      const target = await resolveTargetUser(sb, store, body.targetUserId, body.targetEmail);
      if (!target.uid || !target.authUser) {
        return Response.json(
          {
            error: "لا يوجد حساب مسجّل بهذه البيانات.",
            error_en: "Account not found.",
          },
          { status: 404 },
        );
      }

      const isTargetVerified =
        Boolean((target.authUser as any).email_confirmed_at) ||
        target.profile?.status === "approved";
      if (!isTargetVerified || target.profile?.status === "banned") {
        return Response.json(
          {
            error: "لا يمكن ترقية حساب غير موثّق أو محظور.",
            error_en: "Only verified, active accounts can be upgraded.",
          },
          { status: 400 },
        );
      }

      if (isSameActor(verified, target.uid, target.email)) {
        return Response.json(
          {
            error: "لا يمكنك تغيير رتبتك بنفسك.",
            error_en: "You cannot change your own role.",
          },
          { status: 403 },
        );
      }

      const beforeRole = target.primaryRole;
      const beforeSupervision = target.addons.includes("supervision");
      const beforeClassRoles: ClassRoleAssignment[] = Array.isArray(target.classRoles)
        ? target.classRoles
        : [];

      // Strict hierarchy: nobody can modify someone at the same level or above
      const allowedToTarget = isAdminLvl(verified)
        ? canManageTargetRole(verified.role, beforeRole)
        : !isStaffRoleName(beforeRole) && getRoleLevel(verified.role) > getRoleLevel(beforeRole);
      if (!allowedToTarget) {
        return Response.json(
          {
            error: "لا يمكنك تعديل حساب برتبة مساوية لرتبتك أو أعلى منها.",
            error_en: "You cannot modify a user at the same role level or above.",
          },
          { status: 403 },
        );
      }

      // 1) Validate mainRole change (if requested)
      let nextRole: PrimaryRole = beforeRole;
      let mainRoleChanged = false;
      if (body.mainRole !== undefined && body.mainRole !== null && body.mainRole !== "") {
        const parsedRole = normalizePrimaryRole(String(body.mainRole));
        if (!parsedRole) {
          return Response.json({ error: "Invalid mainRole" }, { status: 400 });
        }
        if (parsedRole !== beforeRole) {
          if (!canChangeMainRole || !canAssignRole(verified.role, parsedRole)) {
            return Response.json(
              {
                error: "لا تملك صلاحية منح هذه الرتبة حسب التسلسل الهرمي.",
                error_en: "You are not allowed to assign this role.",
              },
              { status: 403 },
            );
          }
          // Protect the LAST developer account
          if (beforeRole === "developer" && parsedRole !== "developer") {
            const [{ data: devRows }, extAll] = await Promise.all([
              sb.from("user_roles").select("user_id").eq("role", "developer"),
              getAllExtendedRoles(store),
            ]);
            const devIds = new Set<string>((devRows || []).map((r: any) => String(r.user_id)));
            for (const [k, rec] of Object.entries(extAll)) {
              if (rec?.primaryRole === "developer" && UUID_RE.test(k)) devIds.add(k);
            }
            if (devIds.size <= 1) {
              return Response.json(
                {
                  error: "لا يمكن تخفيض آخر حساب مطور في النظام.",
                  error_en: "Cannot demote the last Developer account.",
                },
                { status: 403 },
              );
            }
          }
          nextRole = parsedRole;
          mainRoleChanged = true;
        }
      }

      // 2) Validate Supervision add-on change (if requested)
      let nextSupervision = beforeSupervision;
      let supervisionChanged = false;
      if (typeof body.supervision === "boolean" && body.supervision !== beforeSupervision) {
        if (!canToggleSup || !canToggleSupervision(verified.role, nextRole)) {
          return Response.json(
            {
              error: "لا تملك صلاحية تعديل الإشراف لهذا الحساب.",
              error_en: "You are not allowed to toggle Supervision for this account.",
            },
            { status: 403 },
          );
        }
        nextSupervision = body.supervision;
        supervisionChanged = true;
      }

      // 3) Validate Class Roles (Monitor / Representative) changes
      let nextClassRoles: ClassRoleAssignment[] = isStaffRoleName(nextRole)
        ? []
        : [...beforeClassRoles];
      let classRolesChanged = isStaffRoleName(nextRole) && beforeClassRoles.length > 0;

      const requestedRawClassRoles: Array<{ role: ClassStudentRoleType; classId: string }> | null =
        Array.isArray(body.classRoles)
          ? body.classRoles.map((item: any) => ({
              role: String(item?.role || "").trim() as ClassStudentRoleType,
              classId: String(item?.classId || "").trim(),
            }))
          : null;

      // Helper to verify teacher ownership of a class section
      const teacherOwnsClass = async (cid: string): Promise<boolean> => {
        if (isAdminLvl(verified)) return true;
        const { data: clsRow } = await sb
          .from("classes")
          .select("id, owner_id")
          .eq("id", cid)
          .maybeSingle();
        const meta = (await store.get(`class_meta:${cid}`, {
          type: "json",
          consistency: "strong",
        })) as Record<string, any> | null;
        const ids: string[] = Array.isArray(meta?.teacher_ids) ? meta!.teacher_ids : [];
        const emails: string[] = Array.isArray(meta?.teacher_emails) ? meta!.teacher_emails : [];
        return Boolean(
          (clsRow?.owner_id && verified.userId && clsRow.owner_id === verified.userId) ||
          (verified.userId && ids.includes(verified.userId)) ||
          (verified.email && emails.includes(verified.email.toLowerCase())),
        );
      };

      const classCache = new Map<string, { cls: any; meta: Record<string, any> }>();
      const loadClassAndMeta = async (cid: string) => {
        if (classCache.has(cid)) return classCache.get(cid)!;
        const [{ data: cls }, rawMeta] = await Promise.all([
          sb
            .from("classes")
            .select("id, name_ar, name_en, grade_id, grade:grades(id, name_ar, name_en)")
            .eq("id", cid)
            .maybeSingle(),
          store.get(`class_meta:${cid}`, { type: "json", consistency: "strong" }),
        ]);
        const entry = { cls, meta: (rawMeta as Record<string, any>) || {} };
        classCache.set(cid, entry);
        return entry;
      };

      if (requestedRawClassRoles !== null && !isStaffRoleName(nextRole)) {
        // Deduplicate & validate shape
        const deduped: Array<{ role: ClassStudentRoleType; classId: string }> = [];
        const seen = new Set<string>();
        for (const item of requestedRawClassRoles) {
          if (!item.classId || (item.role !== "monitor" && item.role !== "representative")) {
            return Response.json(
              { error: "Invalid class role entry (classId and monitor/representative required)." },
              { status: 400 },
            );
          }
          const k = `${item.classId}:${item.role}`;
          if (!seen.has(k)) {
            seen.add(k);
            deduped.push(item);
          }
        }

        // Student monitor/representative must be tied to ONE specific class/section
        const distinctClasses = new Set(deduped.map((d) => d.classId));
        if (distinctClasses.size > 1) {
          return Response.json(
            {
              error: "مراقب وممثل الشعبة يرتبطان بصف وشعبة واحدة فقط.",
              error_en:
                "Class Monitor and Representative can only be tied to one grade and section.",
            },
            { status: 400 },
          );
        }

        const beforeKeys = new Set(beforeClassRoles.map((cr) => `${cr.classId}:${cr.role}`));
        const nextKeys = new Set(deduped.map((d) => `${d.classId}:${d.role}`));
        const added = deduped.filter((d) => !beforeKeys.has(`${d.classId}:${d.role}`));
        const removed = beforeClassRoles.filter((cr) => !nextKeys.has(`${cr.classId}:${cr.role}`));

        if (added.length > 0 || removed.length > 0) {
          if (!canAssignClassRoles) {
            return Response.json(
              {
                error: "لا تملك صلاحية تعيين أو إزالة مراقب وممثل الشعبة.",
                error_en: "You are not allowed to assign or remove class roles.",
              },
              { status: 403 },
            );
          }

          // Check teacher section ownership for every added & removed classId
          for (const entry of [...added, ...removed]) {
            const ok = await teacherOwnsClass(entry.classId);
            if (!ok) {
              return Response.json(
                {
                  error: "يمكنك تعيين أو إزالة مراقب وممثل الشعبة في شعبك المكلف بها فقط.",
                  error_en:
                    "Teachers can only assign or remove monitors/representatives in their own sections.",
                },
                { status: 403 },
              );
            }
          }

          // Validate every added class role (exists, student section match for teachers, max limits)
          for (const add of added) {
            const { cls, meta } = await loadClassAndMeta(add.classId);
            if (!cls) {
              return Response.json({ error: "Class section not found" }, { status: 404 });
            }
            if (!isAdminLvl(verified) && target.profile?.class_id !== add.classId) {
              return Response.json(
                {
                  error: "يجب أن ينتمي الطالب إلى هذه الشعبة لتعيينه مراقباً أو ممثلاً لها.",
                  error_en: "Student must belong to this class section.",
                },
                { status: 400 },
              );
            }
            const listKey = add.role === "monitor" ? "monitor_ids" : "representative_ids";
            const maxKey = add.role === "monitor" ? "max_monitors" : "max_representatives";
            const existingIds: string[] = Array.isArray(meta[listKey]) ? meta[listKey] : [];
            const limit = Math.max(1, Number(meta[maxKey] ?? 1));
            if (!existingIds.includes(target.uid) && existingIds.length >= limit) {
              return Response.json(
                {
                  error:
                    add.role === "monitor"
                      ? `تم الوصول للحد الأقصى لمراقبي الشعبة (${limit}).`
                      : `تم الوصول للحد الأقصى لممثلي الشعبة (${limit}).`,
                  error_en: `Maximum number of ${add.role}s (${limit}) reached for this class.`,
                },
                { status: 400 },
              );
            }
          }

          // Build full ClassRoleAssignment objects for nextClassRoles
          const built: ClassRoleAssignment[] = [];
          for (const item of deduped) {
            const { cls } = await loadClassAndMeta(item.classId);
            const gradeObj = (cls as any)?.grade || {};
            built.push({
              role: item.role,
              classId: item.classId,
              gradeId: cls?.grade_id || gradeObj.id || null,
              gradeNameAr: gradeObj.name_ar || "",
              gradeNameEn: gradeObj.name_en || gradeObj.name_ar || "",
              sectionNameAr: cls?.name_ar || "",
              sectionNameEn: cls?.name_en || cls?.name_ar || "",
            });
          }
          nextClassRoles = built;
          classRolesChanged = true;
        }
      } else if (
        requestedRawClassRoles !== null &&
        requestedRawClassRoles.length > 0 &&
        isStaffRoleName(nextRole)
      ) {
        return Response.json(
          {
            error: "مراقب وممثل الشعبة مخصصان لحسابات الطلبة فقط.",
            error_en: "Class Monitor and Representative can only be assigned to student accounts.",
          },
          { status: 400 },
        );
      }

      if (!mainRoleChanged && !supervisionChanged && !classRolesChanged) {
        return Response.json({
          success: true,
          unchanged: true,
          role: nextRole,
          addons: target.addons,
          classRoles: beforeClassRoles,
        });
      }

      // ---- Apply all validated changes atomically ----
      if (mainRoleChanged) {
        await syncUserPrimaryRole(
          sb,
          store,
          { userId: target.uid, email: target.email || null },
          nextRole,
          "approved",
        );
      }

      const nextAddons: RoleAddon[] = nextSupervision
        ? Array.from(new Set([...target.addons, "supervision"]))
        : target.addons.filter((a) => a !== "supervision");

      if (supervisionChanged || classRolesChanged) {
        await saveUserExtendedRoleRecord(
          store,
          { userId: target.uid, email: target.email || null },
          {
            ...(supervisionChanged ? { addons: nextAddons } : {}),
            ...(classRolesChanged ? { classRoles: nextClassRoles } : {}),
          },
        );
      }

      // Sync user_role_addons RLS table
      if (supervisionChanged && UUID_RE.test(target.uid)) {
        try {
          if (nextSupervision) {
            await (sb as any).from("user_role_addons").upsert(
              {
                user_id: target.uid,
                addon: "supervision",
                granted_by:
                  verified.userId && UUID_RE.test(verified.userId) ? verified.userId : null,
              },
              { onConflict: "user_id,addon" },
            );
          } else {
            await (sb as any)
              .from("user_role_addons")
              .delete()
              .eq("user_id", target.uid)
              .eq("addon", "supervision");
          }
        } catch {
          // optional before SQL migration
        }
      }

      // Sync class_meta & class_student_roles RLS table
      if (classRolesChanged) {
        const beforeKeys = new Set(beforeClassRoles.map((cr) => `${cr.classId}:${cr.role}`));
        const nextKeys = new Set(nextClassRoles.map((cr) => `${cr.classId}:${cr.role}`));
        const removed = beforeClassRoles.filter((cr) => !nextKeys.has(`${cr.classId}:${cr.role}`));
        const added = nextClassRoles.filter((cr) => !beforeKeys.has(`${cr.classId}:${cr.role}`));

        const touchedClassIds = new Set<string>([
          ...removed.map((r) => r.classId),
          ...added.map((a) => a.classId),
        ]);

        for (const cid of touchedClassIds) {
          const { meta } = await loadClassAndMeta(cid);
          const monitors: string[] = Array.isArray(meta.monitor_ids) ? [...meta.monitor_ids] : [];
          const reps: string[] = Array.isArray(meta.representative_ids)
            ? [...meta.representative_ids]
            : [];

          const wantsMon = nextClassRoles.some((cr) => cr.classId === cid && cr.role === "monitor");
          const wantsRep = nextClassRoles.some(
            (cr) => cr.classId === cid && cr.role === "representative",
          );

          meta.monitor_ids = wantsMon
            ? Array.from(new Set([...monitors, target.uid]))
            : monitors.filter((id) => id !== target.uid);
          meta.representative_ids = wantsRep
            ? Array.from(new Set([...reps, target.uid]))
            : reps.filter((id) => id !== target.uid);

          await store.setJSON(`class_meta:${cid}`, meta);
        }

        // If admin assigned a class role and student's profile class_id differs, align profile class_id/grade_id
        if (nextClassRoles.length > 0 && isAdminLvl(verified)) {
          const primaryCls = nextClassRoles[0];
          if (target.profile?.class_id !== primaryCls.classId) {
            await sb
              .from("profiles")
              .update({
                class_id: primaryCls.classId,
                grade_id: primaryCls.gradeId || null,
              })
              .eq("id", target.uid);
          }
        }

        try {
          for (const rem of removed) {
            await (sb as any)
              .from("class_student_roles")
              .delete()
              .eq("class_id", rem.classId)
              .eq("user_id", target.uid)
              .eq("role_type", rem.role);
          }
          for (const add of added) {
            await (sb as any).from("class_student_roles").upsert(
              {
                class_id: add.classId,
                grade_id: add.gradeId || null,
                user_id: target.uid,
                role_type: add.role,
                assigned_by:
                  verified.userId && UUID_RE.test(verified.userId) ? verified.userId : null,
              },
              { onConflict: "class_id,user_id,role_type" },
            );
          }
        } catch {
          // optional before SQL migration
        }
      }

      // Sync cached school_users_list & revoke stale role tokens immediately
      const cachedUsers =
        ((await store.get("school_users_list", {
          type: "json",
          consistency: "strong",
        })) as any[]) || [];
      const uEntry = cachedUsers.find(
        (u: any) =>
          u.id === target.uid || (target.email && u.email?.toLowerCase() === target.email),
      );
      if (uEntry) {
        uEntry.role = nextRole;
        uEntry.addons = nextAddons;
        uEntry.classRoles = nextClassRoles;
        uEntry.updated_at = new Date().toISOString();
        await store.setJSON("school_users_list", cachedUsers);
      }

      await recordRoleRevocation(store, {
        userId: target.uid,
        email: target.email || null,
        deletedRole: false,
      });

      const changeParts: string[] = [];
      if (mainRoleChanged) changeParts.push(`الرتبة: (${beforeRole} → ${nextRole})`);
      if (supervisionChanged) {
        changeParts.push(nextSupervision ? "+ الإشراف" : "- الإشراف");
      }
      if (classRolesChanged) {
        const beforeStr =
          beforeClassRoles.map((c) => `${c.role}@${c.sectionNameAr || c.classId}`).join(", ") ||
          "—";
        const afterStr =
          nextClassRoles.map((c) => `${c.role}@${c.sectionNameAr || c.classId}`).join(", ") || "—";
        changeParts.push(`رتب الشعبة: (${beforeStr} → ${afterStr})`);
      }

      await appendAudit(
        store,
        verified,
        "upgrade_account_roles",
        `تعديل رتب ${target.email || target.uid}: ${changeParts.join(" · ")}`,
        {
          targetUserId: target.uid,
          targetEmail: target.email,
          from: {
            role: beforeRole,
            supervision: beforeSupervision,
            classRoles: beforeClassRoles,
          },
          to: {
            role: nextRole,
            supervision: nextSupervision,
            classRoles: nextClassRoles,
          },
        },
      );

      return Response.json({
        success: true,
        role: nextRole,
        addons: nextAddons,
        classRoles: nextClassRoles,
      });
    }

    // 6d. Update Class Monitor / Representative Limits
    if (action === "update_class_role_limits") {
      if (!hasPermission(verified, "classes.assign_monitors")) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const classId = String(body.classId || "").trim();
      if (!classId) return Response.json({ error: "classId required" }, { status: 400 });

      if (!isAdminLvl(verified)) {
        const allowed = await getTeacherAllowedClassIds(sb, store, verified);
        if (!allowed.includes(classId)) {
          return Response.json({ error: "Unauthorized for this class" }, { status: 403 });
        }
      }

      const maxMonitors = Math.min(10, Math.max(1, Math.floor(Number(body.maxMonitors || 1))));
      const maxRepresentatives = Math.min(
        10,
        Math.max(1, Math.floor(Number(body.maxRepresentatives || 1))),
      );
      const meta =
        ((await store.get(`class_meta:${classId}`, {
          type: "json",
          consistency: "strong",
        })) as Record<string, any>) || {};
      meta.max_monitors = maxMonitors;
      meta.max_representatives = maxRepresentatives;
      await store.setJSON(`class_meta:${classId}`, meta);

      await appendAudit(
        store,
        verified,
        "update_class_role_limits",
        `تحديث الحد الأقصى للمراقبين (${maxMonitors}) والممثلين (${maxRepresentatives}) للشعبة ${classId}`,
        { classId, maxMonitors, maxRepresentatives },
      );
      return Response.json({ success: true, maxMonitors, maxRepresentatives });
    }

    // 7. Ban / Unban User (Admin hierarchy OR Supervision add-on for STUDENTS ONLY)
    if (action === "ban_user") {
      const canBanStaff = hasPermission(verified, "users.ban_staff");
      const canBanStudents = hasPermission(verified, "users.ban_students");
      if (!canBanStaff && !canBanStudents) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const { targetUserId, targetEmail, reason, durationDays } = body;
      const target = await resolveTargetUser(sb, store, targetUserId, targetEmail);
      if (!target.uid && !target.email) {
        return Response.json({ error: "User not found" }, { status: 404 });
      }
      if (isSameActor(verified, target.uid, target.email)) {
        return Response.json(
          { error: "لا يمكنك حظر نفسك.", error_en: "You cannot ban yourself." },
          { status: 400 },
        );
      }
      if (target.primaryRole === "developer") {
        return Response.json(
          { error: "لا يمكن حظر حساب مطور.", error_en: "Cannot ban a Developer account." },
          { status: 403 },
        );
      }

      // CRITICAL: Supervision add-on applies to STUDENTS ONLY, NEVER to staff!
      if (!canBanStaff) {
        if (isStaffRoleName(target.primaryRole)) {
          return Response.json(
            {
              error: "صلاحية الإشراف تنطبق على الطلبة فقط ولا يمكن استخدامها ضد الكادر.",
              error_en: "Supervision powers apply to students only, never to staff.",
            },
            { status: 403 },
          );
        }
      } else if (!canManageTargetRole(verified.role, target.primaryRole)) {
        return Response.json(
          {
            error: "لا يمكنك حظر مستخدم برتبة مساوية لرتبتك أو أعلى منها.",
            error_en: "Cannot ban a user at the same role level or above.",
          },
          { status: 403 },
        );
      }

      const days = Number(durationDays || 0);
      const expiresAt =
        days > 0 ? new Date(Date.now() + days * 24 * 3600 * 1000).toISOString() : null;
      const banRecord = {
        userId: target.uid || "",
        email: target.email || "",
        targetRole: target.primaryRole,
        fullName: [target.profile?.first_name, target.profile?.last_name]
          .filter(Boolean)
          .join(" ")
          .trim(),
        reason: String(reason || "مخالفة")
          .trim()
          .slice(0, 300),
        bannedBy: verified.email || verified.role,
        bannedAt: new Date().toISOString(),
        expiresAt,
      };

      const bans =
        ((await store.get("user_bans", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};
      if (target.uid) bans[target.uid] = banRecord;
      if (target.email) bans[target.email] = banRecord;
      await store.setJSON("user_bans", bans);

      if (target.uid) {
        await sb.from("profiles").update({ status: "banned" }).eq("id", target.uid);
        await (sb.auth.admin as any).signOut?.(target.uid).catch(() => null);
      }
      await recordRoleRevocation(store, {
        userId: target.uid || null,
        email: target.email || null,
        deletedRole: true,
      });

      await appendAudit(
        store,
        verified,
        "ban_user",
        `حظر المستخدم ${target.email || target.uid}${expiresAt ? ` حتى ${expiresAt.slice(0, 10)}` : " (دائم)"} — السبب: ${banRecord.reason}`,
        banRecord,
      );
      return Response.json({ success: true, ban: banRecord });
    }

    if (action === "unban_user") {
      const canBanStaff = hasPermission(verified, "users.ban_staff");
      const canBanStudents = hasPermission(verified, "users.ban_students");
      if (!canBanStaff && !canBanStudents) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const { targetUserId, targetEmail } = body;
      const target = await resolveTargetUser(sb, store, targetUserId, targetEmail);
      if (!canBanStaff && isStaffRoleName(target.primaryRole)) {
        return Response.json(
          {
            error: "صلاحية الإشراف تنطبق على الطلبة فقط.",
            error_en: "Supervision powers apply to students only.",
          },
          { status: 403 },
        );
      }

      const bans =
        ((await store.get("user_bans", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};
      if (target.uid) delete bans[target.uid];
      if (target.email) delete bans[target.email];
      if (targetUserId) delete bans[String(targetUserId)];
      if (targetEmail) delete bans[String(targetEmail).toLowerCase()];
      await store.setJSON("user_bans", bans);

      if (target.uid) {
        await sb.from("profiles").update({ status: "approved" }).eq("id", target.uid);
      }

      await appendAudit(
        store,
        verified,
        "unban_user",
        `رفع الحظر عن المستخدم ${target.email || target.uid || targetEmail || targetUserId}`,
        { targetUserId: target.uid || targetUserId, targetEmail: target.email || targetEmail },
      );
      return Response.json({ success: true });
    }

    // 8. Mute / Unmute User
    if (action === "mute_user_global" || action === "unmute_user") {
      if (!hasPermission(verified, "users.mute_students")) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }

      const { targetUserId, targetEmail, reason, durationHours, classId } = body;
      const target = await resolveTargetUser(sb, store, targetUserId, targetEmail);
      if (!target.uid && !target.email) {
        return Response.json({ error: "User not found" }, { status: 404 });
      }
      if (isSameActor(verified, target.uid, target.email)) {
        return Response.json(
          { error: "لا يمكنك كتم نفسك.", error_en: "You cannot mute yourself." },
          { status: 400 },
        );
      }
      if (target.primaryRole === "developer") {
        return Response.json({ error: "Cannot mute a Developer" }, { status: 403 });
      }

      if (isAdminLvl(verified)) {
        if (!canManageTargetRole(verified.role, target.primaryRole)) {
          return Response.json(
            {
              error: "لا يمكنك كتم مستخدم برتبة مساوية لرتبتك أو أعلى منها.",
              error_en: "Cannot mute a user at the same role level or above.",
            },
            { status: 403 },
          );
        }
      } else {
        // Teacher, Homeroom Teacher, Counselor, or Supervision add-on: STUDENTS ONLY, NEVER staff!
        if (isStaffRoleName(target.primaryRole)) {
          return Response.json(
            {
              error: "لا يمكن كتم أعضاء الكادر؛ هذه الصلاحية للطلبة فقط.",
              error_en: "Moderation/Supervision mute applies to students only, never to staff.",
            },
            { status: 403 },
          );
        }
        // Regular teacher/homeroom without Supervision/Counselor must own the class
        if (!hasSupervisionAddon(verified) && verified.role !== "counselor") {
          const allowedClasses = await getTeacherAllowedClassIds(sb, store, verified);
          const effectiveCid = String(classId || target.profile?.class_id || "");
          if (!effectiveCid || !allowedClasses.includes(effectiveCid)) {
            return Response.json(
              {
                error: "يمكن للمدرس كتم طلبة شعبه فقط.",
                error_en: "Teachers can only mute/unmute students in their own classes.",
              },
              { status: 403 },
            );
          }
        }
      }

      const mutes =
        ((await store.get("user_mutes", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};

      if (action === "unmute_user") {
        if (target.uid) {
          delete mutes[target.uid];
          await sb.from("profiles").update({ muted_until: null }).eq("id", target.uid);
        }
        if (target.email) delete mutes[target.email];
        await store.setJSON("user_mutes", mutes);
        await appendAudit(
          store,
          verified,
          "unmute_user",
          `رفع الكتم عن ${target.email || target.uid}`,
          { targetUserId: target.uid, targetEmail: target.email },
        );
        return Response.json({ success: true });
      }

      const hrs = Math.max(1, Number(durationHours || 24));
      const expiresAt = new Date(Date.now() + hrs * 3600 * 1000).toISOString();
      const muteRec = {
        userId: target.uid || "",
        email: target.email || "",
        targetRole: target.primaryRole,
        fullName: [target.profile?.first_name, target.profile?.last_name]
          .filter(Boolean)
          .join(" ")
          .trim(),
        reason: String(reason || "كتم من المحادثة")
          .trim()
          .slice(0, 300),
        classId: classId || target.profile?.class_id || null,
        mutedBy: verified.email || verified.role,
        mutedAt: new Date().toISOString(),
        expiresAt,
      };
      if (target.uid) {
        mutes[target.uid] = muteRec;
        await sb.from("profiles").update({ muted_until: expiresAt }).eq("id", target.uid);
      }
      if (target.email) mutes[target.email] = muteRec;
      await store.setJSON("user_mutes", mutes);

      await appendAudit(
        store,
        verified,
        "mute_user",
        `كتم المستخدم ${target.email || target.uid} لمدة ${hrs} ساعة — السبب: ${muteRec.reason}`,
        muteRec,
      );
      return Response.json({ success: true, mute: muteRec });
    }

    // 9. Resolve or Delete Report
    if (action === "resolve_report" || action === "delete_report") {
      if (!hasPermission(verified, "chat.moderate") && !hasPermission(verified, "forum.moderate")) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const { reportId, source, classId } = body;
      if (!reportId) return Response.json({ error: "reportId required" }, { status: 400 });

      const key = source === "forum" ? "forum_reports" : `chat_reports:${classId}`;
      const isAdmin = isAdminLvl(verified);
      if (
        source === "forum" &&
        !isAdmin &&
        verified.role !== "counselor" &&
        !hasSupervisionAddon(verified)
      ) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      if (source !== "forum") {
        if (!classId) return Response.json({ error: "classId required" }, { status: 400 });
        const allowedClasses = await getTeacherAllowedClassIds(sb, store, verified);
        if (!allowedClasses.includes(String(classId))) {
          return Response.json({ error: "Unauthorized for this class" }, { status: 403 });
        }
      }

      const reports =
        ((await store.get(key, { type: "json", consistency: "strong" })) as any[]) || [];
      const targetRep = reports.find((r) => r.id === reportId);
      if (!targetRep) return Response.json({ error: "Report not found" }, { status: 404 });

      // Supervision-only users can handle reports about students ONLY, never staff
      if (!isAdmin && hasSupervisionAddon(verified) && isStaffRoleName(targetRep.sender_role)) {
        return Response.json(
          {
            error: "صلاحية الإشراف تخص البلاغات المتعلقة بالطلبة فقط.",
            error_en: "Supervision only handles reports about students, never staff.",
          },
          { status: 403 },
        );
      }

      if (action === "resolve_report") {
        const next = reports.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: "resolved",
                resolvedBy: verified.email || verified.role,
                resolvedAt: new Date().toISOString(),
              }
            : r,
        );
        await store.setJSON(key, next);
        await appendAudit(store, verified, "resolve_report", `تمت معالجة البلاغ ${reportId}`, {
          reportId,
          source,
          classId,
        });
        return Response.json({ success: true });
      }

      const next = reports.filter((r) => r.id !== reportId);
      await store.setJSON(key, next);
      await appendAudit(
        store,
        verified,
        "delete_report",
        `حذف البلاغ ${reportId} (دون حذف الرسالة)`,
        { reportId, source, classId, messageId: targetRep.message_id || null },
      );
      return Response.json({ success: true });
    }

    // 10. Private Counseling Notes (STRICT: Counselor, Principal, Deputy, Developer ONLY)
    if (action === "add_counseling_note" || action === "delete_counseling_note") {
      if (!hasPermission(verified, "counseling.notes")) {
        return Response.json(
          {
            error: "ملاحظات الإرشاد التربوي متاحة للمرشد التربوي والمدير والمعاون والمطور فقط.",
            error_en:
              "Private counseling notes are restricted to Counselor, Principal, Deputy, and Developer.",
          },
          { status: 403 },
        );
      }
      const studentId = String(body.studentId || "").trim();
      if (!studentId) return Response.json({ error: "studentId required" }, { status: 400 });

      const notesKey = `counseling_notes:${studentId}`;
      const notes =
        ((await store.get(notesKey, { type: "json", consistency: "strong" })) as any[]) || [];

      if (action === "add_counseling_note") {
        const noteText = String(body.note || "")
          .trim()
          .slice(0, 4000);
        if (!noteText) {
          return Response.json({ error: "Note text is required" }, { status: 400 });
        }
        const entry = {
          id: `cn_${crypto.randomUUID().slice(0, 12)}`,
          student_id: studentId,
          note: noteText,
          created_by: verified.userId || null,
          created_by_name: verified.fullName || verified.email || verified.role || "",
          created_by_role: verified.role || "counselor",
          created_at: new Date().toISOString(),
        };
        notes.unshift(entry);
        await store.setJSON(notesKey, notes.slice(0, 200));

        try {
          await (sb as any).from("counseling_notes").insert({
            student_id: studentId,
            note: noteText,
            created_by: verified.userId && UUID_RE.test(verified.userId) ? verified.userId : null,
            created_by_name: entry.created_by_name,
            created_by_role: entry.created_by_role,
          });
        } catch {
          // optional if migration not applied yet
        }

        await appendAudit(
          store,
          verified,
          "add_counseling_note",
          `إضافة ملاحظة إرشادية خاصة لسجل الطالب (${studentId})`,
          { studentId, noteId: entry.id },
        );
        return Response.json({ success: true, note: entry, notes });
      }

      const noteId = String(body.noteId || "").trim();
      if (!noteId) return Response.json({ error: "noteId required" }, { status: 400 });
      const next = notes.filter((n) => n.id !== noteId);
      await store.setJSON(notesKey, next);
      await appendAudit(
        store,
        verified,
        "delete_counseling_note",
        `حذف ملاحظة إرشادية خاصة من سجل الطالب (${studentId})`,
        { studentId, noteId },
      );
      return Response.json({ success: true, notes: next });
    }

    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    return Response.json({ error: err?.message || "Server error" }, { status: 500 });
  }
};
