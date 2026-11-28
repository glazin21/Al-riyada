import crypto from "node:crypto";
import {
  getAllExtendedRoles,
  getSiteDataStore,
  supabaseServer,
  verifyServerRole,
  type ServerVerifiedUser,
} from "../../src/lib/server-auth";
import {
  hasClassRoleFor,
  hasPermission,
  hasSupervisionAddon,
  isAdminOrAbove,
  isStaffRoleName,
  normalizeChatTypingMode,
  normalizePrimaryRole,
  type ChatTypingMode,
} from "../../src/lib/permissions";

const SLUG_MAP: Record<string, string> = {
  أ: "a",
  ا: "a",
  إ: "a",
  ب: "b",
  ت: "t",
  ج: "c",
  د: "d",
  ه: "h",
  هـ: "h",
  و: "w",
  ز: "z",
  ح: "h2",
};

function normalizeSectionCode(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (SLUG_MAP[clean]) return SLUG_MAP[clean];
  const ascii = clean.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return ascii || "sec-" + Date.now().toString(36).slice(-4);
}

function isPrinOrDev(v: ServerVerifiedUser): boolean {
  return Boolean(v.role && isAdminOrAbove(v.role) && v.status !== "banned");
}

function isStaffRole(v: ServerVerifiedUser): boolean {
  return Boolean(
    v.role && v.status !== "banned" && (isAdminOrAbove(v.role) || v.role === "teacher"),
  );
}

function isClassTeacherRole(v: ServerVerifiedUser): boolean {
  return v.role === "teacher";
}

async function getClassMeta(store: any, classId: string) {
  const meta = (await store.get(`class_meta:${classId}`, {
    type: "json",
    consistency: "strong",
  })) as Record<string, any> | null;
  return (
    meta || {
      teacher_ids: [] as string[],
      teacher_emails: [] as string[],
      schedule_image_url: "",
      section_code: "",
      monitor_ids: [] as string[],
      representative_ids: [] as string[],
      max_monitors: 1,
      max_representatives: 1,
    }
  );
}

async function canTeacherManageClass(
  sb: ReturnType<typeof supabaseServer>,
  store: any,
  classId: string,
  verified: ServerVerifiedUser,
): Promise<boolean> {
  if (!verified.role || verified.status === "banned" || verified.status === "pending") {
    return false;
  }
  if (isPrinOrDev(verified)) return true;
  if (!isClassTeacherRole(verified)) return false;
  if (!classId) return false;

  const { data: cls } = await sb
    .from("classes")
    .select("id, owner_id")
    .eq("id", classId)
    .maybeSingle();

  if (cls?.owner_id && verified.userId && cls.owner_id === verified.userId) {
    return true;
  }

  const meta = await getClassMeta(store, classId);
  const ids: string[] = Array.isArray(meta.teacher_ids) ? meta.teacher_ids : [];
  const emails: string[] = Array.isArray(meta.teacher_emails) ? meta.teacher_emails : [];

  if (verified.userId && ids.includes(verified.userId)) return true;
  if (verified.email && emails.includes(verified.email.toLowerCase())) return true;
  return false;
}

async function canModerateChat(
  sb: ReturnType<typeof supabaseServer>,
  store: any,
  classId: string,
  verified: ServerVerifiedUser,
): Promise<boolean> {
  if (!verified.role || verified.status === "banned" || verified.status === "pending") {
    return false;
  }
  if (isPrinOrDev(verified)) return true;
  if (verified.role === "counselor") return true;
  if (hasSupervisionAddon(verified)) return true;
  return canTeacherManageClass(sb, store, classId, verified);
}

async function canAccessClassChat(
  sb: ReturnType<typeof supabaseServer>,
  store: any,
  classId: string,
  verified: ServerVerifiedUser,
): Promise<boolean> {
  if (!verified.role || verified.status === "banned" || verified.status === "pending") {
    return false;
  }
  if (isPrinOrDev(verified)) return true;
  if (verified.role === "counselor" || hasSupervisionAddon(verified)) return true;
  if (isClassTeacherRole(verified)) {
    return canTeacherManageClass(sb, store, classId, verified);
  }
  // Verified student / parent belonging to this class
  return Boolean(verified.classId && verified.classId === classId);
}

function canUserTypeInMode(
  verified: ServerVerifiedUser,
  classId: string,
  typingMode: ChatTypingMode,
): boolean {
  // Staff roles can always type in open, students_locked, and full_lock
  if (isStaffRoleName(verified.role)) return true;
  if (typingMode === "open") return true;
  if (typingMode === "students_locked") {
    // ONLY the class's Monitor or Representative can type when Students Locked
    return Boolean(hasClassRoleFor(verified, classId));
  }
  // full_lock: ONLY staff can type, not even monitor or representative
  return false;
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const store = getSiteDataStore();
  const sb = supabaseServer();

  // ==================== GET ====================
  if (req.method === "GET") {
    const resource = url.searchParams.get("resource") || "";

    try {
      // 1. Class or Subject Chat
      if (resource === "chat") {
        const classId = url.searchParams.get("classId") || "";
        const subjectId = url.searchParams.get("subjectId") || "";
        if (!classId) {
          return Response.json({ error: "classId required" }, { status: 400 });
        }
        const verified = await verifyServerRole(req);
        const allowed = await canAccessClassChat(sb, store, classId, verified);
        if (!allowed) {
          return Response.json(
            {
              error: "المحادثة متاحة فقط للطلبة والمدرسين المعتمدين المنتمين لهذه الشعبة.",
              error_en: "Chat is restricted to verified members of this class.",
            },
            { status: 403 },
          );
        }

        const scope = subjectId ? `subject:${subjectId}` : `class:${classId}`;
        const [messages, cfg, reports, extRolesMap] = await Promise.all([
          store.get(`chat:${scope}`, { type: "json", consistency: "strong" }),
          store.get(`chat_cfg:${scope}`, { type: "json", consistency: "strong" }),
          store.get(`chat_reports:${classId}`, { type: "json", consistency: "strong" }),
          getAllExtendedRoles(store),
        ]);

        const canModerate = await canModerateChat(sb, store, classId, verified);
        const canSwitchTypingMode =
          hasPermission(verified, "chat.typing_mode") &&
          (await canTeacherManageClass(sb, store, classId, verified));
        const typingMode = normalizeChatTypingMode(cfg as any);
        const typingEnabled = typingMode === "open";
        const isMuted = Boolean(
          verified.mutedUntil && new Date(verified.mutedUntil).getTime() > Date.now(),
        );
        const canWrite =
          (!isMuted || isPrinOrDev(verified)) && canUserTypeInMode(verified, classId, typingMode);

        const enrichedMessages = (Array.isArray(messages) ? messages : []).map((m: any) => {
          const ext = m.sender_id ? extRolesMap[String(m.sender_id)] : undefined;
          const classRole =
            m.sender_class_role ||
            (ext?.classRoles || []).find((cr) => cr.classId === classId) ||
            null;
          return {
            ...m,
            sender_role: ext?.primaryRole || m.sender_role,
            sender_addons: Array.isArray(ext?.addons) ? ext.addons : m.sender_addons || [],
            sender_class_role: classRole,
          };
        });

        const myClassRole = hasClassRoleFor(verified, classId);

        return Response.json({
          messages: enrichedMessages,
          typingMode,
          typingEnabled,
          isMuted,
          mutedUntil: verified.mutedUntil || null,
          canModerate,
          canSwitchTypingMode,
          canWrite,
          myClassRole,
          reports: canModerate && Array.isArray(reports) ? reports : [],
        });
      }

      // 2. Class Meta (schedule image + assigned teachers + optional member roster + monitors/representatives)
      if (resource === "class_meta") {
        const classId = url.searchParams.get("classId") || "";
        if (!classId) {
          return Response.json({ error: "classId required" }, { status: 400 });
        }
        const verified = await verifyServerRole(req);
        const [meta, extRolesMap] = await Promise.all([
          getClassMeta(store, classId),
          getAllExtendedRoles(store),
        ]);
        const canManage = await canTeacherManageClass(sb, store, classId, verified);

        const monitorIds: string[] = Array.isArray(meta.monitor_ids) ? meta.monitor_ids : [];
        const repIds: string[] = Array.isArray(meta.representative_ids)
          ? meta.representative_ids
          : [];

        const { data: profs } = await sb
          .from("profiles")
          .select("id, first_name, last_name, status, muted_until, requested_role")
          .eq("class_id", classId);
        const classProfiles = profs || [];
        const profMap = new Map(classProfiles.map((p: any) => [p.id, p]));

        const buildLeaderEntry = (uid: string, roleType: "monitor" | "representative") => {
          const p = profMap.get(uid);
          const ext = extRolesMap[uid];
          const cr = (ext?.classRoles || []).find(
            (x) => x.classId === classId && x.role === roleType,
          );
          return {
            userId: uid,
            name: p
              ? [p.first_name, p.last_name].filter(Boolean).join(" ").trim() || uid.slice(0, 8)
              : uid.slice(0, 8),
            role: roleType,
            assignment: cr || { role: roleType, classId },
          };
        };

        const monitors = monitorIds.map((uid) => buildLeaderEntry(uid, "monitor"));
        const representatives = repIds.map((uid) => buildLeaderEntry(uid, "representative"));

        const studentsInClass = canManage
          ? classProfiles.map((p: any) => ({
              ...p,
              isMonitor: monitorIds.includes(p.id),
              isRepresentative: repIds.includes(p.id),
              classRoles: (extRolesMap[p.id]?.classRoles || []).filter(
                (cr) => cr.classId === classId,
              ),
            }))
          : [];

        return Response.json({
          schedule_image_url: meta.schedule_image_url || "",
          teacher_emails: canManage ? meta.teacher_emails || [] : [],
          teacher_ids: canManage ? meta.teacher_ids || [] : [],
          canManage,
          canAssignMonitors: canManage && hasPermission(verified, "classes.assign_monitors"),
          monitors,
          representatives,
          maxMonitors: Math.max(1, Number(meta.max_monitors ?? 1)),
          maxRepresentatives: Math.max(1, Number(meta.max_representatives ?? 1)),
          studentsInClass,
        });
      }

      // 3. Light User List (Principal / Developer only for assigning teachers & students to classes)
      if (resource === "users_light") {
        const verified = await verifyServerRole(req);
        if (!isPrinOrDev(verified)) {
          return Response.json({ error: "Unauthorized" }, { status: 403 });
        }
        const [{ data: profiles }, { data: roles }, authUsers] = await Promise.all([
          sb
            .from("profiles")
            .select("id, first_name, last_name, status, requested_role, class_id, grade_id"),
          sb.from("user_roles").select("user_id, role"),
          sb.auth.admin.listUsers({ perPage: 200 }).catch(() => ({ data: { users: [] } })),
        ]);
        const emailMap = new Map<string, string>();
        for (const u of (authUsers as any)?.data?.users || []) {
          if (u.id && u.email) emailMap.set(u.id, u.email);
        }
        const rolesMap = new Map<string, string[]>();
        for (const r of roles || []) {
          const arr = rolesMap.get(r.user_id) || [];
          arr.push(r.role);
          rolesMap.set(r.user_id, arr);
        }
        const users = (profiles || []).map((p) => ({
          id: p.id,
          email: emailMap.get(p.id) || "",
          name: [p.first_name, p.last_name].filter(Boolean).join(" ").trim(),
          status: p.status,
          requested_role: p.requested_role,
          roles: rolesMap.get(p.id) || [],
          class_id: p.class_id,
          grade_id: p.grade_id,
        }));
        return Response.json({ users });
      }

      // 4. Teacher's Manageable Classes
      if (resource === "teacher_classes") {
        const verified = await verifyServerRole(req);
        if (!isStaffRole(verified)) {
          return Response.json({ classes: [] });
        }
        const { data: allClasses } = await sb
          .from("classes")
          .select(
            "id, slug, name_ar, name_en, grade_id, owner_id, grade:grades(id, slug, name_ar, name_en)",
          )
          .order("sort");
        const list = allClasses || [];
        if (isPrinOrDev(verified)) {
          return Response.json({ classes: list });
        }
        const allowed: any[] = [];
        for (const c of list) {
          if (await canTeacherManageClass(sb, store, c.id, verified)) {
            allowed.push(c);
          }
        }
        return Response.json({ classes: allowed });
      }

      // 5. News (Part 3: visible ONLY to signed-in, verified users, newest first)
      if (resource === "news") {
        const verified = await verifyServerRole(req);
        const isVerifiedUser = Boolean(
          verified.role && verified.status !== "pending" && verified.status !== "banned",
        );
        const id = url.searchParams.get("id") || "";
        if (!isVerifiedUser) {
          return Response.json(
            id ? { authorized: false, post: null } : { authorized: false, posts: [] },
          );
        }
        if (id) {
          const [{ data: row, error }, metaMap] = await Promise.all([
            sb
              .from("posts")
              .select(
                "id, kind, title_ar, title_en, body_ar, body_en, published_at, pinned, author_id",
              )
              .eq("id", id)
              .is("class_id", null)
              .is("subject_id", null)
              .maybeSingle(),
            store.get("news_meta", { type: "json", consistency: "strong" }),
          ]);
          if (error) return Response.json({ error: error.message }, { status: 500 });
          const meta = (metaMap as Record<string, any>) || {};
          const post = row
            ? {
                ...row,
                author_name: meta[row.id]?.author_name || "",
                author_email: meta[row.id]?.author_email || "",
                photos: Array.isArray(meta[row.id]?.photos) ? meta[row.id].photos : [],
              }
            : null;
          return Response.json({ authorized: true, post });
        }
        const [{ data: rows, error }, metaMap] = await Promise.all([
          sb
            .from("posts")
            .select(
              "id, kind, title_ar, title_en, body_ar, body_en, published_at, pinned, author_id",
            )
            .is("class_id", null)
            .is("subject_id", null)
            .order("published_at", { ascending: false })
            .limit(100),
          store.get("news_meta", { type: "json", consistency: "strong" }),
        ]);
        if (error) {
          return Response.json({ error: error.message }, { status: 500 });
        }
        const meta = (metaMap as Record<string, any>) || {};
        const posts = (rows || []).map((r) => ({
          ...r,
          author_name: meta[r.id]?.author_name || "",
          author_email: meta[r.id]?.author_email || "",
          photos: Array.isArray(meta[r.id]?.photos) ? meta[r.id].photos : [],
        }));
        return Response.json({ authorized: true, posts });
      }

      // 6. Rules List (Part 4)
      if (resource === "rules") {
        const rulesList =
          ((await store.get("school_rules_list", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        return Response.json({ rules: rulesList });
      }

      // 7. Exams (Part 5)
      if (resource === "exams") {
        const [{ data: rows, error }, examsMeta, classesRes] = await Promise.all([
          sb
            .from("exams")
            .select(
              "id, grade_id, class_id, subject_ar, subject_en, exam_date, start_time, end_time, notes_ar, notes_en",
            )
            .order("exam_date")
            .order("start_time"),
          store.get("exams_meta", { type: "json", consistency: "strong" }),
          sb
            .from("classes")
            .select(
              "id, slug, name_ar, name_en, grade_id, grade:grades(id, slug, name_ar, name_en)",
            ),
        ]);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        const meta = (examsMeta as Record<string, any>) || {};
        const classMap = new Map((classesRes.data || []).map((c: any) => [c.id, c]));
        const exams = (rows || []).map((ex) => {
          const cls = ex.class_id ? classMap.get(ex.class_id) : null;
          return {
            ...ex,
            room: meta[ex.id]?.room || "",
            author_id: meta[ex.id]?.author_id || null,
            class_info: cls || null,
          };
        });
        return Response.json({ exams });
      }

      // 8. Teaching Staff (Part 6 — enriched with verified role & supervision badges)
      if (resource === "staff") {
        const verified = await verifyServerRole(req);
        const [{ data: rows, error }, staffMeta, { data: roleRows }, extRolesMap] =
          await Promise.all([
            sb
              .from("staff")
              .select(
                "id, user_id, email, name_ar, name_en, title_ar, title_en, bio_ar, bio_en, photo_url, in_directory, sort",
              )
              .order("sort")
              .order("created_at"),
            store.get("staff_meta", { type: "json", consistency: "strong" }),
            sb.from("user_roles").select("user_id, role"),
            getAllExtendedRoles(store),
          ]);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        const meta = (staffMeta as Record<string, any>) || {};
        const dbRoleMap = new Map<string, string>();
        for (const rr of roleRows || []) {
          dbRoleMap.set(rr.user_id, rr.role);
        }
        const visible = (rows || [])
          .filter((r) => {
            if (r.in_directory) return true;
            if (isPrinOrDev(verified)) return true;
            if (verified.userId && r.user_id === verified.userId) return true;
            if (verified.email && r.email?.toLowerCase() === verified.email.toLowerCase())
              return true;
            return false;
          })
          .map((r) => {
            const ext =
              (r.user_id && extRolesMap[r.user_id]) ||
              (r.email && extRolesMap[r.email.toLowerCase()]) ||
              undefined;
            const resolvedRole =
              ext?.primaryRole ||
              (r.user_id ? normalizePrimaryRole(dbRoleMap.get(r.user_id)) : null) ||
              null;
            return {
              ...r,
              subjects_label: meta[r.id]?.subjects_label || r.title_ar || "",
              classes_label: meta[r.id]?.classes_label || "",
              approved: Boolean(r.in_directory),
              account_role: resolvedRole,
              account_addons: ext?.addons || [],
            };
          });
        return Response.json({ staff: visible });
      }

      // 9. Events (Part 7)
      if (resource === "events") {
        const [{ data: rows, error }, eventsMeta] = await Promise.all([
          sb
            .from("events")
            .select(
              "id, title_ar, title_en, description_ar, description_en, location_ar, location_en, starts_on, ends_on",
            )
            .order("starts_on"),
          store.get("events_meta", { type: "json", consistency: "strong" }),
        ]);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        const meta = (eventsMeta as Record<string, any>) || {};
        const events = (rows || []).map((ev) => ({
          ...ev,
          event_time: meta[ev.id]?.event_time || "",
          photo_url: meta[ev.id]?.photo_url || null,
          author_id: meta[ev.id]?.author_id || null,
          author_email: meta[ev.id]?.author_email || "",
          author_name: meta[ev.id]?.author_name || "",
        }));
        return Response.json({ events });
      }

      // 10. CMS Content Pages (about, safety, privacy) — publicly readable, starts empty
      if (resource === "cms_page") {
        const slug = String(url.searchParams.get("slug") || "")
          .trim()
          .toLowerCase();
        if (!["about", "safety", "privacy"].includes(slug)) {
          return Response.json({ error: "Invalid page slug" }, { status: 400 });
        }
        const saved = (await store.get(`cms_page:${slug}`, {
          type: "json",
          consistency: "strong",
        })) as Record<string, any> | null;

        if (saved && Array.isArray(saved.sections)) {
          return Response.json({
            slug,
            page_title_ar: String(saved.page_title_ar || ""),
            page_title_en: String(saved.page_title_en || ""),
            sections: saved.sections,
            updated_at: saved.updated_at || null,
            updated_by_name: saved.updated_by_name || null,
          });
        }

        // Fallback check on public.pages table if previously populated
        const { data: dbRow } = await sb
          .from("pages")
          .select("slug, title_ar, title_en, body_ar, body_en, updated_at, updated_by_name")
          .eq("slug", slug)
          .maybeSingle();

        const sections =
          dbRow && (dbRow.body_ar?.trim() || dbRow.body_en?.trim())
            ? [
                {
                  id: `legacy-${slug}`,
                  title_ar: "",
                  title_en: "",
                  body_ar: dbRow.body_ar || "",
                  body_en: dbRow.body_en || "",
                  image_url: null,
                  caption_ar: "",
                  caption_en: "",
                  sort: 0,
                },
              ]
            : [];

        return Response.json({
          slug,
          page_title_ar: dbRow?.title_ar || "",
          page_title_en: dbRow?.title_en || "",
          sections,
          updated_at: dbRow?.updated_at || null,
          updated_by_name: dbRow?.updated_by_name || null,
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
    const nowIso = new Date().toISOString();

    if (!verified.role || verified.status === "banned" || verified.status === "pending") {
      // Allow a signed-in user to request joining a class only if authenticated with userId
      if (action === "request_join_class" && verified.userId && verified.status !== "banned") {
        const { classId, gradeId } = body;
        if (!classId) return Response.json({ error: "classId required" }, { status: 400 });
        const { error: uErr } = await sb
          .from("profiles")
          .update({ class_id: classId, ...(gradeId ? { grade_id: gradeId } : {}) })
          .eq("id", verified.userId);
        if (uErr) return Response.json({ error: uErr.message }, { status: 500 });
        return Response.json({ success: true });
      }

      return Response.json(
        {
          error: "يرجى تسجيل الدخول بحساب معتمد لتنفيذ هذا الإجراء.",
          error_en: "Authentication with an approved account is required.",
        },
        { status: 403 },
      );
    }

    // ---------- 1. GRADES, CLASSES & SECTIONS ----------
    if (action === "create_grade") {
      if (!isStaffRole(verified)) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const nameAr = String(body.nameAr || body.name_ar || "").trim();
      const nameEn = String(body.nameEn || body.name_en || nameAr).trim();
      if (!nameAr) {
        return Response.json({ error: "اسم الصف مطلوب" }, { status: 400 });
      }
      const stage = body.stage === "preparatory" ? "preparatory" : "intermediate";
      const slug =
        String(body.slug || "")
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "") || `grade-${Date.now().toString(36)}`;
      const { data: existingGrades } = await sb.from("grades").select("id");
      const newGrade = {
        id: crypto.randomUUID(),
        slug,
        name_ar: nameAr,
        name_en: nameEn,
        description_ar: String(body.descriptionAr || "").trim(),
        description_en: String(body.descriptionEn || "").trim(),
        stage,
        icon: "GraduationCap",
        sort: (existingGrades?.length || 0) + 1,
      };
      const { data, error } = await sb.from("grades").insert(newGrade).select().single();
      if (error) return Response.json({ error: error.message }, { status: 500 });
      return Response.json({ success: true, grade: data });
    }

    if (action === "create_class") {
      if (!isStaffRole(verified)) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const { gradeId, gradeSlug } = body;
      const sectionCodeRaw = String(
        body.sectionCode || body.sectionName || body.nameAr || "",
      ).trim();
      const nameAr = String(body.nameAr || body.sectionName || "").trim();
      const nameEn = String(body.nameEn || nameAr).trim();
      if (!nameAr || (!gradeId && !gradeSlug)) {
        return Response.json(
          {
            error: "يرجى اختيار الصف وإدخال اسم الشعبة.",
            error_en: "Grade and section name required.",
          },
          { status: 400 },
        );
      }

      let resolvedGradeId = gradeId;
      let resolvedGradeSlug = gradeSlug || "";
      if (!resolvedGradeId || !resolvedGradeSlug) {
        const q = sb.from("grades").select("id, slug");
        const { data: gRow } = gradeId
          ? await q.eq("id", gradeId).maybeSingle()
          : await q.eq("slug", gradeSlug).maybeSingle();
        if (!gRow) {
          return Response.json({ error: "الصف غير موجود." }, { status: 404 });
        }
        resolvedGradeId = gRow.id;
        resolvedGradeSlug = gRow.slug;
      }

      const secSlug = normalizeSectionCode(sectionCodeRaw);
      let finalSlug = `${resolvedGradeSlug}-${secSlug}`;
      const { data: dup } = await sb
        .from("classes")
        .select("id")
        .eq("slug", finalSlug)
        .maybeSingle();
      if (dup) {
        finalSlug = `${finalSlug}-${Date.now().toString(36).slice(-4)}`;
      }

      const newId = crypto.randomUUID();
      const { data: existingCount } = await sb
        .from("classes")
        .select("id")
        .eq("grade_id", resolvedGradeId);

      const { data: cls, error } = await sb
        .from("classes")
        .insert({
          id: newId,
          grade_id: resolvedGradeId,
          slug: finalSlug,
          name_ar: nameAr,
          name_en: nameEn,
          branch: body.branch || null,
          description_ar: String(body.descriptionAr || "").trim(),
          description_en: String(body.descriptionEn || body.descriptionAr || "").trim(),
          owner_id: verified.userId || null,
          approved: true,
          sort: (existingCount?.length || 0) + 1,
        })
        .select()
        .single();

      if (error) return Response.json({ error: error.message }, { status: 500 });

      const meta = {
        section_code: secSlug,
        teacher_ids: verified.role === "teacher" && verified.userId ? [verified.userId] : [],
        teacher_emails:
          verified.role === "teacher" && verified.email ? [verified.email.toLowerCase()] : [],
        schedule_image_url: "",
      };
      await store.setJSON(`class_meta:${newId}`, meta);

      return Response.json({
        success: true,
        cls: { ...cls, grade_slug: resolvedGradeSlug, section_code: secSlug },
      });
    }

    if (action === "delete_class") {
      const classId = String(body.classId || "").trim();
      if (!classId) return Response.json({ error: "classId required" }, { status: 400 });
      if (!(await canTeacherManageClass(sb, store, classId, verified))) {
        return Response.json(
          {
            error: "غير مصرح لك بحذف هذه الشعبة.",
            error_en: "Not authorized to delete this class.",
          },
          { status: 403 },
        );
      }
      await sb.from("posts").delete().eq("class_id", classId);
      await sb.from("exams").delete().eq("class_id", classId);
      await sb.from("subjects").delete().eq("class_id", classId);
      await sb.from("profiles").update({ class_id: null }).eq("class_id", classId);
      const { error } = await sb.from("classes").delete().eq("id", classId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      try {
        const curOv = (await store.get("classes_overrides", {
          type: "json",
          consistency: "strong",
        })) as any[] | null;
        if (Array.isArray(curOv)) {
          await store.setJSON(
            "classes_overrides",
            curOv.filter((c: any) => c.id !== classId),
          );
        }
      } catch {
        // ignore override cleanup
      }
      return Response.json({ success: true });
    }

    if (action === "assign_class_members") {
      if (!isPrinOrDev(verified)) {
        return Response.json(
          { error: "صلاحية المدير أو المطور مطلوبة لإدارة أعضاء الشعبة." },
          { status: 403 },
        );
      }
      const { classId, gradeId, teacherIds, teacherEmails, studentIds, removeStudentId } = body;
      if (!classId) return Response.json({ error: "classId required" }, { status: 400 });

      const meta = await getClassMeta(store, classId);
      if (Array.isArray(teacherIds)) meta.teacher_ids = teacherIds;
      if (Array.isArray(teacherEmails)) {
        meta.teacher_emails = teacherEmails
          .map((e: string) => String(e).trim().toLowerCase())
          .filter(Boolean);
      }
      await store.setJSON(`class_meta:${classId}`, meta);

      if (Array.isArray(studentIds) && studentIds.length > 0) {
        const { error: uErr } = await sb
          .from("profiles")
          .update({
            class_id: classId,
            ...(gradeId ? { grade_id: gradeId } : {}),
            status: "approved",
          })
          .in("id", studentIds);
        if (uErr) return Response.json({ error: uErr.message }, { status: 500 });
      }

      if (removeStudentId) {
        const { error: rErr } = await sb
          .from("profiles")
          .update({ class_id: null })
          .eq("id", removeStudentId);
        if (rErr) return Response.json({ error: rErr.message }, { status: 500 });
      }

      return Response.json({ success: true, meta });
    }

    if (action === "request_join_class") {
      const { classId, gradeId } = body;
      if (!classId || !verified.userId) {
        return Response.json({ error: "classId required" }, { status: 400 });
      }
      const { error: uErr } = await sb
        .from("profiles")
        .update({ class_id: classId, ...(gradeId ? { grade_id: gradeId } : {}) })
        .eq("id", verified.userId);
      if (uErr) return Response.json({ error: uErr.message }, { status: 500 });
      return Response.json({ success: true });
    }

    if (action === "set_schedule_image") {
      const classId = String(body.classId || "").trim();
      if (!classId) return Response.json({ error: "classId required" }, { status: 400 });
      if (!(await canTeacherManageClass(sb, store, classId, verified))) {
        return Response.json(
          {
            error: "غير مصرح لك بتعديل جدول هذه الشعبة.",
            error_en: "Unauthorized for this class.",
          },
          { status: 403 },
        );
      }
      const meta = await getClassMeta(store, classId);
      meta.schedule_image_url = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
      await store.setJSON(`class_meta:${classId}`, meta);
      return Response.json({ success: true, schedule_image_url: meta.schedule_image_url });
    }

    // ---------- 2. SUBJECTS & SUBJECT POSTS ----------
    if (action === "save_subject") {
      const classId = String(body.classId || "").trim();
      if (!classId) return Response.json({ error: "classId required" }, { status: 400 });
      if (!(await canTeacherManageClass(sb, store, classId, verified))) {
        return Response.json(
          {
            error: "غير مصرح لك بإدارة مواد هذه الشعبة.",
            error_en: "Unauthorized for this class.",
          },
          { status: 403 },
        );
      }
      const nameAr = String(body.nameAr || body.name_ar || "").trim();
      const nameEn = String(body.nameEn || body.name_en || nameAr).trim();
      if (!nameAr) {
        return Response.json({ error: "اسم المادة مطلوب." }, { status: 400 });
      }

      const subjectPayload = {
        class_id: classId,
        name_ar: nameAr,
        name_en: nameEn,
        description_ar: String(body.descriptionAr || "").trim(),
        description_en: String(body.descriptionEn || body.descriptionAr || "").trim(),
        teacher_name_ar: String(body.teacherName || verified.fullName || "").trim(),
        teacher_name_en: String(
          body.teacherNameEn || body.teacherName || verified.fullName || "",
        ).trim(),
        room: String(body.room || "").trim(),
        weekly_hours: body.weeklyHours ? Number(body.weeklyHours) : null,
        image_url: body.imageUrl || null,
        icon: String(body.icon || "BookOpen"),
        approved: true,
      };

      let savedSubject: any;
      if (body.id) {
        const { data, error } = await sb
          .from("subjects")
          .update(subjectPayload)
          .eq("id", body.id)
          .eq("class_id", classId)
          .select()
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        savedSubject = data;
      } else {
        const { data, error } = await sb
          .from("subjects")
          .insert({ id: crypto.randomUUID(), ...subjectPayload })
          .select()
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        savedSubject = data;
      }

      return Response.json({ success: true, subject: savedSubject });
    }

    if (action === "delete_subject") {
      const { subjectId, classId } = body;
      if (!subjectId || !classId) {
        return Response.json({ error: "subjectId and classId required" }, { status: 400 });
      }
      if (!(await canTeacherManageClass(sb, store, classId, verified))) {
        return Response.json({ error: "Unauthorized for this class" }, { status: 403 });
      }
      await sb.from("posts").delete().eq("subject_id", subjectId);
      const { error } = await sb
        .from("subjects")
        .delete()
        .eq("id", subjectId)
        .eq("class_id", classId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      return Response.json({ success: true });
    }

    if (action === "save_subject_post") {
      const { classId, subjectId, id, titleAr, titleEn, bodyAr, bodyEn, photos } = body;
      if (!classId || !subjectId) {
        return Response.json({ error: "classId and subjectId required" }, { status: 400 });
      }
      if (!(await canTeacherManageClass(sb, store, classId, verified))) {
        return Response.json({ error: "Unauthorized for this class" }, { status: 403 });
      }
      if (!String(titleAr || bodyAr || "").trim()) {
        return Response.json({ error: "محتوى المنشور مطلوب." }, { status: 400 });
      }

      const rowPayload = {
        class_id: classId,
        subject_id: subjectId,
        author_id: verified.userId || null,
        kind: "announcement",
        title_ar: String(titleAr || "").trim(),
        title_en: String(titleEn || titleAr || "").trim(),
        body_ar: String(bodyAr || "").trim(),
        body_en: String(bodyEn || bodyAr || "").trim(),
        published_at: nowIso,
      };

      let savedPost: any;
      if (id) {
        const metaMap =
          ((await store.get(`subject_posts_meta:${subjectId}`, {
            type: "json",
            consistency: "strong",
          })) as Record<string, any>) || {};
        if (!isPrinOrDev(verified)) {
          const existingMeta = metaMap[id];
          if (
            existingMeta?.author_id &&
            verified.userId &&
            existingMeta.author_id !== verified.userId
          ) {
            return Response.json({ error: "لا يمكنك تعديل منشور مدرس آخر." }, { status: 403 });
          }
        }
        const { data, error } = await sb
          .from("posts")
          .update(rowPayload)
          .eq("id", id)
          .select()
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        savedPost = data;
      } else {
        const { data, error } = await sb
          .from("posts")
          .insert({ id: crypto.randomUUID(), ...rowPayload })
          .select()
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        savedPost = data;
      }

      const metaMap =
        ((await store.get(`subject_posts_meta:${subjectId}`, {
          type: "json",
          consistency: "strong",
        })) as Record<string, any>) || {};
      metaMap[savedPost.id] = {
        author_id: verified.userId || null,
        author_email: verified.email || "",
        author_name: verified.fullName || verified.email || "Teacher",
        photos: Array.isArray(photos) ? photos : [],
      };
      await store.setJSON(`subject_posts_meta:${subjectId}`, metaMap);

      return Response.json({
        success: true,
        post: { ...savedPost, ...metaMap[savedPost.id] },
      });
    }

    if (action === "delete_subject_post") {
      const { postId, classId, subjectId } = body;
      if (!postId || !classId || !subjectId) {
        return Response.json({ error: "postId, classId, and subjectId required" }, { status: 400 });
      }
      if (!(await canTeacherManageClass(sb, store, classId, verified))) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const metaMap =
        ((await store.get(`subject_posts_meta:${subjectId}`, {
          type: "json",
          consistency: "strong",
        })) as Record<string, any>) || {};
      if (!isPrinOrDev(verified)) {
        const existingMeta = metaMap[postId];
        if (
          existingMeta?.author_id &&
          verified.userId &&
          existingMeta.author_id !== verified.userId
        ) {
          return Response.json({ error: "لا يمكنك حذف منشور مدرس آخر." }, { status: 403 });
        }
      }
      const { error } = await sb.from("posts").delete().eq("id", postId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      delete metaMap[postId];
      await store.setJSON(`subject_posts_meta:${subjectId}`, metaMap);
      return Response.json({ success: true });
    }

    // ---------- 3. CLASS & SUBJECT CHAT + 3-MODE TYPING CONTROL + SAFETY ----------
    if (action === "send_chat") {
      const classId = String(body.classId || "").trim();
      const subjectId = String(body.subjectId || "").trim();
      if (!classId) return Response.json({ error: "classId required" }, { status: 400 });

      const allowed = await canAccessClassChat(sb, store, classId, verified);
      if (!allowed) {
        return Response.json(
          { error: "غير مصرح لك بالكتابة في محادثة هذه الشعبة." },
          { status: 403 },
        );
      }

      const canMod = await canModerateChat(sb, store, classId, verified);
      if (!canMod && verified.mutedUntil && new Date(verified.mutedUntil).getTime() > Date.now()) {
        return Response.json(
          {
            error: "تم كتم حسابك مؤقتاً من إرسال الرسائل.",
            error_en: "Your account is currently muted from chat.",
          },
          { status: 403 },
        );
      }

      const scope = subjectId ? `subject:${subjectId}` : `class:${classId}`;
      const cfg = (await store.get(`chat_cfg:${scope}`, {
        type: "json",
        consistency: "strong",
      })) as { typingMode?: string; typingEnabled?: boolean } | null;
      const typingMode = normalizeChatTypingMode(cfg);

      if (!canUserTypeInMode(verified, classId, typingMode)) {
        const msgAr =
          typingMode === "full_lock"
            ? "المحادثة في وضع القفل الكامل — الكتابة متاحة للكادر فقط."
            : "الكتابة مقفلة على الطلبة حالياً — متاحة فقط لمراقب وممثل الشعبة والكادر.";
        const msgEn =
          typingMode === "full_lock"
            ? "Chat is in Full Lock — only staff can type."
            : "Students locked — only Class Monitor, Representative, and staff can type.";
        return Response.json({ error: msgAr, error_en: msgEn }, { status: 403 });
      }

      const text = String(body.text || "").trim();
      if (!text || text.length > 500) {
        return Response.json(
          {
            error: "يجب أن يتراوح طول الرسالة بين 1 و 500 حرف.",
            error_en: "Message length must be between 1 and 500 characters.",
          },
          { status: 400 },
        );
      }

      const msgs =
        ((await store.get(`chat:${scope}`, { type: "json", consistency: "strong" })) as any[]) ||
        [];

      const senderKey = verified.userId || verified.email || "anon";
      const nowMs = Date.now();
      const recentByUser = msgs.filter(
        (m) => m.sender_id === senderKey && nowMs - new Date(m.created_at).getTime() < 60_000,
      );
      if (recentByUser.length > 0) {
        const lastMs = new Date(recentByUser[recentByUser.length - 1].created_at).getTime();
        if (nowMs - lastMs < 2500 || recentByUser.length >= 15) {
          return Response.json(
            {
              error: "يرجى الانتظار قليلاً قبل إرسال رسالة أخرى.",
              error_en: "Please wait a moment before sending another message.",
            },
            { status: 429 },
          );
        }
      }

      const senderClassRole = hasClassRoleFor(verified, classId);
      const newMsg = {
        id: "msg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        text,
        sender_id: senderKey,
        sender_name: verified.fullName || verified.email || verified.role,
        sender_role: verified.role,
        sender_addons: verified.addons || [],
        sender_class_role: senderClassRole,
        created_at: nowIso,
      };
      msgs.push(newMsg);
      const trimmed = msgs.slice(-200);
      await store.setJSON(`chat:${scope}`, trimmed);
      return Response.json({ success: true, message: newMsg, messages: trimmed });
    }

    if (action === "set_typing_mode" || action === "toggle_typing") {
      const classId = String(body.classId || "").trim();
      const subjectId = String(body.subjectId || "").trim();
      if (!classId) return Response.json({ error: "classId required" }, { status: 400 });
      if (
        !hasPermission(verified, "chat.typing_mode") ||
        !(await canTeacherManageClass(sb, store, classId, verified))
      ) {
        return Response.json(
          {
            error: "تغيير وضع الكتابة متاح لمدرس الشعبة أو الإدارة فقط.",
            error_en: "Only class teachers or administration can change typing mode.",
          },
          { status: 403 },
        );
      }
      const scope = subjectId ? `subject:${subjectId}` : `class:${classId}`;
      let typingMode: ChatTypingMode;
      if (action === "set_typing_mode") {
        const raw = String(body.typingMode || "").trim();
        if (raw !== "open" && raw !== "students_locked" && raw !== "full_lock") {
          return Response.json(
            { error: "typingMode must be open, students_locked, or full_lock" },
            { status: 400 },
          );
        }
        typingMode = raw;
      } else {
        typingMode = body.typingEnabled ? "open" : "students_locked";
      }

      const typingEnabled = typingMode === "open";
      await store.setJSON(`chat_cfg:${scope}`, {
        typingMode,
        typingEnabled,
        updated_at: nowIso,
        updated_by: verified.email || verified.role,
      });

      try {
        await (sb as any).from("chat_typing_modes").upsert(
          {
            scope,
            class_id: classId,
            subject_id: subjectId || null,
            mode: typingMode,
            updated_at: nowIso,
          },
          { onConflict: "scope" },
        );
      } catch {
        // optional if migration not applied yet
      }

      return Response.json({ success: true, typingMode, typingEnabled });
    }

    if (action === "edit_chat") {
      const { classId, subjectId, messageId } = body;
      const newText = String(body.text || "").trim();
      if (!classId || !messageId) {
        return Response.json({ error: "classId and messageId required" }, { status: 400 });
      }
      if (!newText || newText.length > 500) {
        return Response.json(
          {
            error: "يجب أن يتراوح طول الرسالة بين 1 و 500 حرف.",
            error_en: "Message length must be between 1 and 500 characters.",
          },
          { status: 400 },
        );
      }
      const allowed = await canAccessClassChat(sb, store, classId, verified);
      if (!allowed) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }

      const canMod = await canModerateChat(sb, store, classId, verified);
      if (!canMod && verified.mutedUntil && new Date(verified.mutedUntil).getTime() > Date.now()) {
        return Response.json(
          {
            error: "المستخدم المكتوم لا يمكنه تعديل الرسائل.",
            error_en: "Muted users cannot edit messages.",
          },
          { status: 403 },
        );
      }

      const scope = subjectId ? `subject:${subjectId}` : `class:${classId}`;
      const msgs =
        ((await store.get(`chat:${scope}`, { type: "json", consistency: "strong" })) as any[]) ||
        [];
      const idx = msgs.findIndex((m) => m.id === messageId);
      if (idx === -1) return Response.json({ error: "Message not found" }, { status: 404 });
      const targetMsg = msgs[idx];
      if (targetMsg.deleted) {
        return Response.json({ error: "Cannot edit a deleted message" }, { status: 400 });
      }

      const isOwn =
        (verified.userId && targetMsg.sender_id === verified.userId) ||
        (verified.email &&
          String(targetMsg.sender_id || "").toLowerCase() === verified.email.toLowerCase());
      if (!isOwn && !canMod) {
        return Response.json(
          { error: "يمكنك تعديل رسائلك فقط.", error_en: "You can only edit your own messages." },
          { status: 403 },
        );
      }
      // Supervision-only cannot edit staff messages
      if (
        !isOwn &&
        !isPrinOrDev(verified) &&
        hasSupervisionAddon(verified) &&
        isStaffRoleName(targetMsg.sender_role)
      ) {
        return Response.json(
          {
            error: "صلاحية الإشراف تنطبق على رسائل الطلبة فقط.",
            error_en: "Supervision applies to student messages only.",
          },
          { status: 403 },
        );
      }

      const originalText = String(targetMsg.text || "");
      const editedByModerator = !isOwn && canMod;
      msgs[idx] = {
        ...targetMsg,
        text: newText,
        edited: true,
        edited_at: nowIso,
        edited_by_moderator: editedByModerator,
      };
      await store.setJSON(`chat:${scope}`, msgs);

      // Record full edit history (original + new text) in audit log
      try {
        const logs =
          ((await store.get("audit_logs_list", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        logs.unshift({
          id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          action: "edit_chat_message",
          actor_id: verified.userId || null,
          actor_label: verified.email || verified.fullName || verified.role || "user",
          actor_role: verified.role || "student",
          summary: editedByModerator
            ? `تعديل رسالة بواسطة مشرف في ${scope}`
            : `تعديل رسالة في ${scope}`,
          meta: {
            classId,
            subjectId: subjectId || null,
            messageId,
            originalText,
            newText,
            editedByModerator,
            originalSenderId: targetMsg.sender_id,
            originalSenderName: targetMsg.sender_name,
          },
          created_at: nowIso,
        });
        await store.setJSON("audit_logs_list", logs.slice(0, 500));
      } catch {
        // non-fatal
      }

      return Response.json({ success: true, message: msgs[idx], messages: msgs });
    }

    if (action === "delete_chat") {
      const { classId, subjectId, messageId } = body;
      if (!classId || !messageId) {
        return Response.json({ error: "classId and messageId required" }, { status: 400 });
      }
      const canMod = await canModerateChat(sb, store, classId, verified);
      const scope = subjectId ? `subject:${subjectId}` : `class:${classId}`;
      const msgs =
        ((await store.get(`chat:${scope}`, { type: "json", consistency: "strong" })) as any[]) ||
        [];
      const idx = msgs.findIndex((m) => m.id === messageId);
      if (idx === -1) return Response.json({ error: "Message not found" }, { status: 404 });
      const targetMsg = msgs[idx];
      const isOwn =
        (verified.userId && targetMsg.sender_id === verified.userId) ||
        (verified.email &&
          String(targetMsg.sender_id || "").toLowerCase() === verified.email.toLowerCase());
      if (!canMod && !isOwn) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      // CRITICAL: Non-admin moderators (Supervision, Teacher, Counselor) CANNOT delete staff messages!
      if (!isOwn && !isPrinOrDev(verified) && isStaffRoleName(targetMsg.sender_role)) {
        return Response.json(
          {
            error: "لا يمكن حذف رسائل أعضاء الكادر؛ هذه الصلاحية للطلبة فقط.",
            error_en:
              "Cannot delete staff messages; moderation/supervision applies to students only.",
          },
          { status: 403 },
        );
      }

      const deletedText = String(targetMsg.text || "");
      msgs[idx] = {
        ...targetMsg,
        text: "",
        deleted: true,
        deleted_at: nowIso,
      };
      await store.setJSON(`chat:${scope}`, msgs);

      // Save deleted text in audit log (Developer-only visibility)
      try {
        const logs =
          ((await store.get("audit_logs_list", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        logs.unshift({
          id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          action: "delete_chat_message",
          actor_id: verified.userId || null,
          actor_label: verified.email || verified.fullName || verified.role || "moderator",
          actor_role: verified.role || "unknown",
          summary: `حذف رسالة من محادثة ${scope}`,
          meta: {
            classId,
            subjectId: subjectId || null,
            messageId,
            deletedText,
            originalSenderId: targetMsg.sender_id,
            originalSenderName: targetMsg.sender_name,
          },
          created_at: nowIso,
        });
        await store.setJSON("audit_logs_list", logs.slice(0, 500));
      } catch {
        // non-fatal
      }

      return Response.json({ success: true, messages: msgs });
    }

    if (action === "mute_user") {
      const { classId, targetUserId, mute } = body;
      if (!classId || !targetUserId) {
        return Response.json({ error: "classId and targetUserId required" }, { status: 400 });
      }
      if (!(await canTeacherManageClass(sb, store, classId, verified))) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const mutedUntil = mute ? new Date(Date.now() + 24 * 3600 * 1000).toISOString() : null;
      const { error } = await sb
        .from("profiles")
        .update({ muted_until: mutedUntil })
        .eq("id", targetUserId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      return Response.json({ success: true, mutedUntil });
    }

    if (action === "report_chat") {
      const { classId, subjectId, messageId, reason } = body;
      if (!classId || !messageId) {
        return Response.json({ error: "classId and messageId required" }, { status: 400 });
      }
      const allowed = await canAccessClassChat(sb, store, classId, verified);
      if (!allowed) return Response.json({ error: "Unauthorized" }, { status: 403 });

      const scope = subjectId ? `subject:${subjectId}` : `class:${classId}`;
      const msgs =
        ((await store.get(`chat:${scope}`, { type: "json", consistency: "strong" })) as any[]) ||
        [];
      const target = msgs.find((m) => m.id === messageId);
      const reports =
        ((await store.get(`chat_reports:${classId}`, {
          type: "json",
          consistency: "strong",
        })) as any[]) || [];
      reports.unshift({
        id: "rep_" + Date.now(),
        message_id: messageId,
        message_text: target?.text || "",
        sender_id: target?.sender_id || "",
        sender_name: target?.sender_name || "",
        sender_role: target?.sender_role || "student",
        reporter_id: verified.userId || verified.email || "member",
        reporter_name: verified.fullName || verified.email || "Member",
        reason: String(reason || "مخالفة")
          .trim()
          .slice(0, 300),
        created_at: nowIso,
      });
      await store.setJSON(`chat_reports:${classId}`, reports.slice(0, 100));
      return Response.json({ success: true });
    }

    // ---------- 4. NEWS (PART 3) ----------
    if (action === "save_news") {
      if (!isStaffRole(verified)) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const { id, titleAr, titleEn, bodyAr, bodyEn, kind, publishedAt, photos, pinned } = body;
      if (!String(titleAr || titleEn || "").trim() || !String(bodyAr || bodyEn || "").trim()) {
        return Response.json({ error: "العنوان ونص الخبر مطلوبان." }, { status: 400 });
      }
      const newsMeta =
        ((await store.get("news_meta", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};

      if (id && !isPrinOrDev(verified)) {
        const existing = newsMeta[id];
        if (
          !existing ||
          (existing.author_id && verified.userId && existing.author_id !== verified.userId) ||
          (!existing.author_id &&
            existing.author_email &&
            existing.author_email !== verified.email?.toLowerCase())
        ) {
          return Response.json(
            { error: "يمكنك تعديل منشوراتك فقط.", error_en: "You can only edit your own posts." },
            { status: 403 },
          );
        }
      }

      const row = {
        class_id: null,
        subject_id: null,
        author_id: verified.userId || null,
        kind: kind === "announcement" ? "announcement" : "news",
        pinned: Boolean(pinned && isPrinOrDev(verified)),
        title_ar: String(titleAr || titleEn).trim(),
        title_en: String(titleEn || titleAr).trim(),
        body_ar: String(bodyAr || bodyEn).trim(),
        body_en: String(bodyEn || bodyAr).trim(),
        published_at: publishedAt || nowIso,
      };

      let saved: any;
      if (id) {
        const { data, error } = await sb.from("posts").update(row).eq("id", id).select().single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        saved = data;
      } else {
        const { data, error } = await sb
          .from("posts")
          .insert({ id: crypto.randomUUID(), ...row })
          .select()
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        saved = data;
      }

      newsMeta[saved.id] = {
        author_id: newsMeta[saved.id]?.author_id || verified.userId || null,
        author_email: newsMeta[saved.id]?.author_email || verified.email?.toLowerCase() || "",
        author_name:
          newsMeta[saved.id]?.author_name || verified.fullName || verified.email || verified.role,
        photos: Array.isArray(photos) ? photos : [],
      };
      await store.setJSON("news_meta", newsMeta);
      return Response.json({ success: true, post: { ...saved, ...newsMeta[saved.id] } });
    }

    if (action === "delete_news") {
      if (!isStaffRole(verified)) return Response.json({ error: "Unauthorized" }, { status: 403 });
      const { postId } = body;
      if (!postId) return Response.json({ error: "postId required" }, { status: 400 });
      const newsMeta =
        ((await store.get("news_meta", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};

      if (!isPrinOrDev(verified)) {
        const existing = newsMeta[postId];
        if (
          !existing ||
          (existing.author_id && verified.userId && existing.author_id !== verified.userId)
        ) {
          return Response.json(
            { error: "يمكنك حذف منشوراتك فقط.", error_en: "You can only delete your own posts." },
            { status: 403 },
          );
        }
      }
      const { error } = await sb.from("posts").delete().eq("id", postId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      delete newsMeta[postId];
      await store.setJSON("news_meta", newsMeta);
      return Response.json({ success: true });
    }

    // ---------- 5. RULES LIST (PART 4) ----------
    if (action === "save_rules_list") {
      if (!isPrinOrDev(verified)) {
        return Response.json(
          {
            error: "صلاحية المدير أو المطور فقط مطلوبة لتعديل اللوائح.",
            error_en: "Principal or Developer required.",
          },
          { status: 403 },
        );
      }
      const incoming = Array.isArray(body.rules) ? body.rules : [];
      const cleaned = incoming
        .map((r: any, idx: number) => {
          const rawImages: string[] = Array.isArray(r?.images)
            ? r.images
            : r?.image_url
              ? [r.image_url]
              : [];
          const images = rawImages
            .map((u) => String(u || "").trim())
            .filter(
              (u) =>
                Boolean(u) &&
                (u.startsWith("https://") || u.startsWith("http://") || u.startsWith("/")),
            )
            .slice(0, 20);
          return {
            id: r?.id || `rule_${Date.now()}_${idx}`,
            title_ar: String(r?.title_ar || "").trim(),
            title_en: String(r?.title_en || r?.title_ar || "").trim(),
            body_ar: String(r?.body_ar || "").trim(),
            body_en: String(r?.body_en || r?.body_ar || "").trim(),
            images,
            sort: idx + 1,
          };
        })
        .filter((r: any) => Boolean(r.title_ar || r.body_ar || r.images.length > 0));

      await store.setJSON("school_rules_list", cleaned);

      const mdAr = cleaned
        .map((r: any, i: number) => {
          const imgs = (r.images || [])
            .map((u: string) => `![${r.title_ar || "صورة"}](${u})`)
            .join("\n\n");
          return [`## ${i + 1}. ${r.title_ar || ""}`.trim(), r.body_ar, imgs]
            .filter(Boolean)
            .join("\n\n");
        })
        .join("\n\n");
      const mdEn = cleaned
        .map((r: any, i: number) => {
          const imgs = (r.images || [])
            .map((u: string) => `![${r.title_en || "Rule image"}](${u})`)
            .join("\n\n");
          return [`## ${i + 1}. ${r.title_en || ""}`.trim(), r.body_en, imgs]
            .filter(Boolean)
            .join("\n\n");
        })
        .join("\n\n");

      const pageObj = {
        slug: "rules",
        title_ar: "اللوائح والسياسات المدرسية",
        title_en: "School Rules and Policies",
        body_ar: mdAr,
        body_en: mdEn,
        updated_at: nowIso,
        updated_by_name: verified.fullName || verified.email || verified.role,
      };
      await store.setJSON("page_rules", pageObj);
      const { error: pErr } = await sb.from("pages").upsert(pageObj as any, { onConflict: "slug" });
      if (pErr) return Response.json({ error: pErr.message }, { status: 500 });

      return Response.json({ success: true, rules: cleaned });
    }

    // ---------- 6. EXAMS (PART 5) ----------
    if (action === "save_exam") {
      const {
        id,
        classId,
        gradeId,
        subjectAr,
        subjectEn,
        examDate,
        startTime,
        endTime,
        room,
        notesAr,
        notesEn,
      } = body;
      if (!classId || !subjectAr || !examDate) {
        return Response.json({ error: "الشعبة والمادة وتاريخ الامتحان مطلوبة." }, { status: 400 });
      }
      if (!(await canTeacherManageClass(sb, store, classId, verified))) {
        return Response.json(
          {
            error: "يمكنك إدارة امتحانات الشعب المكلف بها فقط.",
            error_en: "You can only manage exams for your assigned classes.",
          },
          { status: 403 },
        );
      }

      const row = {
        class_id: classId,
        grade_id: gradeId || null,
        subject_ar: String(subjectAr).trim(),
        subject_en: String(subjectEn || subjectAr).trim(),
        exam_date: String(examDate).trim(),
        start_time: startTime ? String(startTime).trim() : null,
        end_time: endTime ? String(endTime).trim() : null,
        notes_ar: String(notesAr || "").trim(),
        notes_en: String(notesEn || notesAr || "").trim(),
      };

      let saved: any;
      if (id) {
        const { data, error } = await sb.from("exams").update(row).eq("id", id).select().single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        saved = data;
      } else {
        const { data, error } = await sb
          .from("exams")
          .insert({ id: crypto.randomUUID(), ...row })
          .select()
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        saved = data;
      }

      const examsMeta =
        ((await store.get("exams_meta", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};
      examsMeta[saved.id] = {
        room: String(room || "").trim(),
        author_id: examsMeta[saved.id]?.author_id || verified.userId || null,
      };
      await store.setJSON("exams_meta", examsMeta);

      return Response.json({ success: true, exam: { ...saved, ...examsMeta[saved.id] } });
    }

    if (action === "delete_exam") {
      const { examId } = body;
      if (!examId) return Response.json({ error: "examId required" }, { status: 400 });
      const { data: exRow } = await sb
        .from("exams")
        .select("id, class_id")
        .eq("id", examId)
        .maybeSingle();
      if (!exRow) return Response.json({ error: "Exam not found" }, { status: 404 });

      if (
        !isPrinOrDev(verified) &&
        !(exRow.class_id && (await canTeacherManageClass(sb, store, exRow.class_id, verified)))
      ) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const { error } = await sb.from("exams").delete().eq("id", examId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      return Response.json({ success: true });
    }

    // ---------- 7. TEACHING STAFF (PART 6) ----------
    if (action === "save_staff") {
      if (!isStaffRole(verified)) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const { id, nameAr, nameEn, subjectsLabel, classesLabel, bioAr, bioEn, photoUrl, email } =
        body;
      if (!String(nameAr || nameEn || "").trim()) {
        return Response.json({ error: "اسم المدرس مطلوب." }, { status: 400 });
      }
      const staffMeta =
        ((await store.get("staff_meta", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};

      if (id && !isPrinOrDev(verified)) {
        const { data: targetRow } = await sb
          .from("staff")
          .select("id, user_id, email")
          .eq("id", id)
          .maybeSingle();
        if (!targetRow) return Response.json({ error: "Staff entry not found" }, { status: 404 });
        const ownsEntry =
          (verified.userId && targetRow.user_id === verified.userId) ||
          (verified.email &&
            targetRow.email &&
            targetRow.email.toLowerCase() === verified.email.toLowerCase());
        if (!ownsEntry) {
          return Response.json(
            { error: "يمكنك تعديل ملفك فقط.", error_en: "Teachers can only edit their own entry." },
            { status: 403 },
          );
        }
      }

      const row = {
        name_ar: String(nameAr || nameEn).trim(),
        name_en: String(nameEn || nameAr).trim(),
        title_ar: String(subjectsLabel || "").trim(),
        title_en: String(subjectsLabel || "").trim(),
        bio_ar: String(bioAr || "").trim(),
        bio_en: String(bioEn || bioAr || "").trim(),
        email: isPrinOrDev(verified)
          ? String(email || "").trim()
          : verified.email || String(email || "").trim(),
        photo_url: photoUrl || null,
        in_directory: isPrinOrDev(verified) ? body.approved !== false : true,
        user_id: isPrinOrDev(verified) ? body.userId || null : verified.userId || null,
      };

      let saved: any;
      if (id) {
        const { data, error } = await sb.from("staff").update(row).eq("id", id).select().single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        saved = data;
      } else {
        // Prevent duplicate self-entries for teachers
        if (!isPrinOrDev(verified) && verified.userId) {
          const { data: dupSelf } = await sb
            .from("staff")
            .select("id")
            .eq("user_id", verified.userId)
            .maybeSingle();
          if (dupSelf?.id) {
            return Response.json(
              { error: "لديك ملف مضاف مسبقاً في صفحة الكادر، يمكنك تعديله مباشرة." },
              { status: 400 },
            );
          }
        }
        const { data, error } = await sb
          .from("staff")
          .insert({ id: crypto.randomUUID(), ...row })
          .select()
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        saved = data;
      }

      staffMeta[saved.id] = {
        subjects_label: String(subjectsLabel || "").trim(),
        classes_label: String(classesLabel || "").trim(),
      };
      await store.setJSON("staff_meta", staffMeta);
      return Response.json({ success: true, staffMember: { ...saved, ...staffMeta[saved.id] } });
    }

    if (action === "approve_staff") {
      if (!isPrinOrDev(verified)) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const { staffId, approved } = body;
      if (!staffId) return Response.json({ error: "staffId required" }, { status: 400 });
      const { error } = await sb
        .from("staff")
        .update({ in_directory: Boolean(approved) })
        .eq("id", staffId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      return Response.json({ success: true });
    }

    if (action === "delete_staff") {
      if (!isStaffRole(verified)) return Response.json({ error: "Unauthorized" }, { status: 403 });
      const { staffId } = body;
      if (!staffId) return Response.json({ error: "staffId required" }, { status: 400 });
      if (!isPrinOrDev(verified)) {
        const { data: targetRow } = await sb
          .from("staff")
          .select("id, user_id, email")
          .eq("id", staffId)
          .maybeSingle();
        const ownsEntry =
          targetRow &&
          ((verified.userId && targetRow.user_id === verified.userId) ||
            (verified.email && targetRow.email?.toLowerCase() === verified.email.toLowerCase()));
        if (!ownsEntry) {
          return Response.json({ error: "Unauthorized" }, { status: 403 });
        }
      }
      const { error } = await sb.from("staff").delete().eq("id", staffId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      return Response.json({ success: true });
    }

    // ---------- 8. EVENTS (PART 7) ----------
    if (action === "save_event") {
      if (!isStaffRole(verified)) {
        return Response.json({ error: "Unauthorized" }, { status: 403 });
      }
      const {
        id,
        titleAr,
        titleEn,
        startsOn,
        endsOn,
        eventTime,
        locationAr,
        locationEn,
        descriptionAr,
        descriptionEn,
        photoUrl,
      } = body;
      if (!String(titleAr || titleEn || "").trim() || !String(startsOn || "").trim()) {
        return Response.json({ error: "عنوان الفعالية وتاريخها مطلوبان." }, { status: 400 });
      }
      const eventsMeta =
        ((await store.get("events_meta", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};

      if (id && !isPrinOrDev(verified)) {
        const existing = eventsMeta[id];
        if (
          !existing ||
          (existing.author_id && verified.userId && existing.author_id !== verified.userId)
        ) {
          return Response.json(
            { error: "يمكنك تعديل فعالياتك فقط.", error_en: "You can only edit your own events." },
            { status: 403 },
          );
        }
      }

      const row = {
        title_ar: String(titleAr || titleEn).trim(),
        title_en: String(titleEn || titleAr).trim(),
        starts_on: String(startsOn).trim(),
        ends_on: endsOn ? String(endsOn).trim() : null,
        location_ar: String(locationAr || "").trim(),
        location_en: String(locationEn || locationAr || "").trim(),
        description_ar: String(descriptionAr || "").trim(),
        description_en: String(descriptionEn || descriptionAr || "").trim(),
      };

      let saved: any;
      if (id) {
        const { data, error } = await sb.from("events").update(row).eq("id", id).select().single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        saved = data;
      } else {
        const { data, error } = await sb
          .from("events")
          .insert({ id: crypto.randomUUID(), ...row })
          .select()
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        saved = data;
      }

      eventsMeta[saved.id] = {
        event_time: String(eventTime || "").trim(),
        photo_url: photoUrl || null,
        author_id: eventsMeta[saved.id]?.author_id || verified.userId || null,
        author_email: eventsMeta[saved.id]?.author_email || verified.email?.toLowerCase() || "",
        author_name:
          eventsMeta[saved.id]?.author_name || verified.fullName || verified.email || verified.role,
      };
      await store.setJSON("events_meta", eventsMeta);
      return Response.json({ success: true, event: { ...saved, ...eventsMeta[saved.id] } });
    }

    if (action === "delete_event") {
      if (!isStaffRole(verified)) return Response.json({ error: "Unauthorized" }, { status: 403 });
      const { eventId } = body;
      if (!eventId) return Response.json({ error: "eventId required" }, { status: 400 });
      const eventsMeta =
        ((await store.get("events_meta", { type: "json", consistency: "strong" })) as Record<
          string,
          any
        >) || {};

      if (!isPrinOrDev(verified)) {
        const existing = eventsMeta[eventId];
        if (
          !existing ||
          (existing.author_id && verified.userId && existing.author_id !== verified.userId)
        ) {
          return Response.json(
            { error: "يمكنك حذف فعالياتك فقط.", error_en: "You can only delete your own events." },
            { status: 403 },
          );
        }
      }

      const { error } = await sb.from("events").delete().eq("id", eventId);
      if (error) return Response.json({ error: error.message }, { status: 500 });
      delete eventsMeta[eventId];
      await store.setJSON("events_meta", eventsMeta);
      return Response.json({ success: true });
    }

    // 10. Save CMS Content Page (about, safety, privacy) — Principal & Developer ONLY
    if (action === "save_cms_page") {
      if (!isPrinOrDev(verified)) {
        return Response.json(
          {
            error: "تعديل هذه الصفحة متاح للمدير والمطور فقط.",
            error_en: "Only the Principal and Developer can edit this page.",
          },
          { status: 403 },
        );
      }
      const slug = String(body.slug || "")
        .trim()
        .toLowerCase();
      if (!["about", "safety", "privacy"].includes(slug)) {
        return Response.json({ error: "Invalid page slug" }, { status: 400 });
      }
      const pageTitleAr = String(body.page_title_ar || "")
        .trim()
        .slice(0, 200);
      const pageTitleEn = String(body.page_title_en || "")
        .trim()
        .slice(0, 200);
      const rawSections = Array.isArray(body.sections) ? body.sections : [];
      const sections = rawSections
        .map((s: any, idx: number) => ({
          id: String(s?.id || crypto.randomUUID()),
          title_ar: String(s?.title_ar || "")
            .trim()
            .slice(0, 240),
          title_en: String(s?.title_en || "")
            .trim()
            .slice(0, 240),
          body_ar: String(s?.body_ar || "")
            .trim()
            .slice(0, 12000),
          body_en: String(s?.body_en || "")
            .trim()
            .slice(0, 12000),
          image_url: s?.image_url ? String(s.image_url).trim() : null,
          caption_ar: String(s?.caption_ar || "")
            .trim()
            .slice(0, 300),
          caption_en: String(s?.caption_en || "")
            .trim()
            .slice(0, 300),
          sort: idx,
        }))
        .filter((s: any) => s.title_ar || s.title_en || s.body_ar || s.body_en || s.image_url);

      const now = new Date().toISOString();
      const updatedByName = verified.fullName || verified.email || verified.role || "";
      const pageObj = {
        slug,
        page_title_ar: pageTitleAr,
        page_title_en: pageTitleEn,
        sections,
        updated_at: now,
        updated_by_name: updatedByName,
      };
      await store.setJSON(`cms_page:${slug}`, pageObj);

      // Mirror compiled markdown into public.pages so database table stays in sync
      const compiledAr = sections
        .map((s: any) =>
          [
            s.title_ar || s.title_en ? `## ${s.title_ar || s.title_en}` : "",
            s.body_ar || s.body_en || "",
          ]
            .filter(Boolean)
            .join("\n\n"),
        )
        .filter(Boolean)
        .join("\n\n");
      const compiledEn = sections
        .map((s: any) =>
          [
            s.title_en || s.title_ar ? `## ${s.title_en || s.title_ar}` : "",
            s.body_en || s.body_ar || "",
          ]
            .filter(Boolean)
            .join("\n\n"),
        )
        .filter(Boolean)
        .join("\n\n");

      try {
        await sb.from("pages").upsert(
          {
            slug,
            title_ar: pageTitleAr || slug,
            title_en: pageTitleEn || slug,
            body_ar: compiledAr,
            body_en: compiledEn,
            updated_at: now,
            updated_by_name: updatedByName,
          },
          { onConflict: "slug" },
        );
      } catch {
        // ignore if pages table has stricter constraints; store is source of truth
      }

      try {
        const logs =
          ((await store.get("audit_logs_list", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        logs.unshift({
          id: crypto.randomUUID(),
          action: "save_cms_page",
          actor_email: verified.email || "",
          actor_role: verified.role || "",
          target: slug,
          details: `sections=${sections.length}`,
          created_at: now,
        });
        await store.setJSON("audit_logs_list", logs.slice(0, 300));
      } catch {
        // non-fatal audit log
      }

      return Response.json({ success: true, page: pageObj });
    }

    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    return Response.json({ error: err?.message || "Server error" }, { status: 500 });
  }
};
