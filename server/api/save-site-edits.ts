import {
  getEnv,
  getSiteDataStore,
  supabaseServer,
  verifyServerRole,
} from "../../src/lib/server-auth";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async (req: Request) => {
  // GET: Return all persisted site edits with strong consistency for all visitors
  if (req.method === "GET") {
    try {
      const store = getSiteDataStore();
      const [
        home,
        general,
        theme,
        texts,
        nav,
        social,
        elementEdits,
        classesOverrides,
        gradesOverrides,
        staffOverrides,
        postsOverrides,
        galleryOverrides,
        honorOverrides,
        pageRules,
        pageAbout,
        pageSafety,
        pagePrivacy,
      ] = await Promise.all([
        store.get("setting_home", { type: "json", consistency: "strong" }),
        store.get("setting_general", { type: "json", consistency: "strong" }),
        store.get("setting_theme", { type: "json", consistency: "strong" }),
        store.get("setting_texts", { type: "json", consistency: "strong" }),
        store.get("setting_nav", { type: "json", consistency: "strong" }),
        store.get("setting_social", { type: "json", consistency: "strong" }),
        store.get("setting_element_edits", { type: "json", consistency: "strong" }),
        store.get("classes_overrides", { type: "json", consistency: "strong" }),
        store.get("grades_overrides", { type: "json", consistency: "strong" }),
        store.get("staff_overrides", { type: "json", consistency: "strong" }),
        store.get("posts_overrides", { type: "json", consistency: "strong" }),
        store.get("gallery_overrides", { type: "json", consistency: "strong" }),
        store.get("honor_overrides", { type: "json", consistency: "strong" }),
        store.get("page_rules", { type: "json", consistency: "strong" }),
        store.get("page_about", { type: "json", consistency: "strong" }),
        store.get("page_safety", { type: "json", consistency: "strong" }),
        store.get("page_privacy", { type: "json", consistency: "strong" }),
      ]);

      return new Response(
        JSON.stringify({
          home,
          general,
          theme,
          texts,
          nav,
          social,
          elementEdits: elementEdits || {},
          classesOverrides: classesOverrides || [],
          gradesOverrides: gradesOverrides || [],
          staffOverrides: staffOverrides || [],
          postsOverrides: postsOverrides || [],
          galleryOverrides: galleryOverrides || [],
          honorOverrides: honorOverrides || [],
          pages: {
            rules: pageRules,
            about: pageAbout,
            safety: pageSafety,
            privacy: pagePrivacy,
          },
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store, max-age=0",
          },
        },
      );
    } catch (err: any) {
      return Response.json({ error: err?.message || "Failed to read site data" }, { status: 500 });
    }
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const verified = await verifyServerRole(req, body);

    const {
      pageEdits,
      settingEdits,
      postEdits,
      classEdits,
      gradeEdits,
      staffEdits,
      ruleEdits,
      elementEdits,
      galleryEdits,
      honorEdits,
    } = body;

    // Permission check:
    // - Site-wide design/pages/elementEdits require DEVELOPER ONLY (Deputy excluded!)
    // - Gallery, rules, staff, settingEdits allowed for DEVELOPER, DEPUTY, or PRINCIPAL
    // - Classes/grades/honor/posts edits allowed for DEVELOPER, DEPUTY, PRINCIPAL, HOMEROOM_TEACHER, or TEACHER
    const isDev = verified.role === "developer";
    const isPrin = verified.role === "principal" || verified.role === "deputy";
    const isTeacher = verified.role === "teacher";

    const hasDevOnlyEdits =
      Boolean(elementEdits) || (Array.isArray(pageEdits) && pageEdits.length > 0);

    if (hasDevOnlyEdits && !isDev) {
      return Response.json(
        {
          error:
            "غير مصرح لك بتعديل تصميم وإعدادات الموقع. يتطلب صلاحية المطور المعتمدة من الخادم.",
          error_en: "Unauthorized. Server-verified Developer role required for site edits.",
        },
        { status: 403 },
      );
    }

    if (!isDev && !isPrin && !isTeacher) {
      return Response.json(
        {
          error: "غير مصرح لك بإجراء هذا التعديل. يرجى تسجيل الدخول بحساب معتمد.",
          error_en: "Unauthorized. Verified role required.",
        },
        { status: 403 },
      );
    }

    const store = getSiteDataStore();
    const sb = supabaseServer();
    const hasService = Boolean(getEnv("SUPABASE_SERVICE_ROLE_KEY"));
    const nowIso = new Date().toISOString();
    let writesCount = 0;

    // 1. Save Page Edits (about, rules, safety, privacy, contact)
    if (Array.isArray(pageEdits) && isDev) {
      for (const p of pageEdits) {
        if (p && typeof p.slug === "string" && p.slug.trim()) {
          const slug = p.slug.trim();
          const existing =
            ((await store.get(`page_${slug}`, { type: "json", consistency: "strong" })) as Record<
              string,
              any
            >) || {};
          const updateData: Record<string, any> = {
            ...existing,
            slug,
            updated_at: nowIso,
            updated_by_name: verified.email || "Developer",
          };
          if (p.title_ar !== undefined) updateData.title_ar = p.title_ar;
          if (p.title_en !== undefined) updateData.title_en = p.title_en;
          if (p.body_ar !== undefined) updateData.body_ar = p.body_ar;
          if (p.body_en !== undefined) updateData.body_en = p.body_en;

          await store.setJSON(`page_${slug}`, updateData);
          writesCount++;

          if (hasService) {
            const { error: pageErr } = await sb.from("pages").upsert(
              {
                slug,
                title_ar: updateData.title_ar ?? "",
                title_en: updateData.title_en ?? "",
                body_ar: updateData.body_ar ?? "",
                body_en: updateData.body_en ?? "",
                updated_at: nowIso,
                updated_by_name: updateData.updated_by_name,
              } as any,
              { onConflict: "slug" },
            );
            if (pageErr) throw new Error(`Failed saving page ${slug}: ${pageErr.message}`);
          }
        }
      }
    }

    // 2. Save School Rules (slug: "rules")
    if (ruleEdits && (isDev || isPrin)) {
      if (ruleEdits.body_ar !== undefined || ruleEdits.body_en !== undefined) {
        const existingRules =
          ((await store.get("page_rules", { type: "json", consistency: "strong" })) as Record<
            string,
            any
          >) || {};
        const ruleData = {
          ...existingRules,
          slug: "rules",
          title_ar: ruleEdits.title_ar || existingRules.title_ar || "اللوائح والسياسات المدرسية",
          title_en: ruleEdits.title_en || existingRules.title_en || "School Rules and Policies",
          body_ar: ruleEdits.body_ar ?? existingRules.body_ar ?? "",
          body_en: ruleEdits.body_en ?? existingRules.body_en ?? "",
          updated_at: nowIso,
          updated_by_name: verified.email || (isDev ? "Developer" : "Principal"),
        };
        await store.setJSON("page_rules", ruleData);
        writesCount++;

        if (hasService) {
          const { error: rErr } = await sb.from("pages").upsert(
            {
              slug: "rules",
              title_ar: ruleData.title_ar,
              title_en: ruleData.title_en,
              body_ar: ruleData.body_ar,
              body_en: ruleData.body_en,
              updated_at: nowIso,
              updated_by_name: ruleData.updated_by_name,
            } as any,
            { onConflict: "slug" },
          );
          if (rErr) throw new Error(`Failed saving rules page: ${rErr.message}`);
        }
      }
    }

    // 3. Save Site Settings (home, general, texts, theme, nav, social)
    if (Array.isArray(settingEdits) && (isDev || isPrin)) {
      for (const s of settingEdits) {
        if (s && typeof s.key === "string" && s.value !== undefined) {
          const existingVal = await store.get(`setting_${s.key}`, {
            type: "json",
            consistency: "strong",
          });
          const mergedVal =
            existingVal &&
            typeof existingVal === "object" &&
            !Array.isArray(existingVal) &&
            typeof s.value === "object" &&
            !Array.isArray(s.value)
              ? { ...(existingVal as Record<string, any>), ...(s.value as Record<string, any>) }
              : s.value;

          await store.setJSON(`setting_${s.key}`, mergedVal);
          writesCount++;

          if (hasService) {
            const { error: sErr } = await sb
              .from("site_settings")
              .upsert({ key: s.key, value: mergedVal, updated_at: nowIso }, { onConflict: "key" });
            if (sErr) throw new Error(`Failed saving setting ${s.key}: ${sErr.message}`);
          }
        }
      }
    }

    // 4. Save Click-to-Edit Element Overrides (sanitize container keys so innerText never wipes child DOM)
    if (elementEdits && typeof elementEdits === "object" && isDev) {
      const existingElements =
        ((await store.get("setting_element_edits", {
          type: "json",
          consistency: "strong",
        })) as Record<string, any>) || {};
      const nextElements = { ...existingElements };

      for (const [k, v] of Object.entries(elementEdits)) {
        if (v === null) {
          delete nextElements[k];
        } else if (v && typeof v === "object") {
          const sanitized = { ...(v as Record<string, any>) };
          if (k.startsWith("banner:") || k.startsWith("section:") || k.includes("hero-1")) {
            delete sanitized.text_ar;
            delete sanitized.text_en;
          }
          if (Object.keys(sanitized).length === 0) {
            delete nextElements[k];
          } else {
            nextElements[k] = sanitized;
          }
        }
      }

      // Auto-clean corrupted container text keys if present
      for (const key of Object.keys(nextElements)) {
        if (
          (key.startsWith("banner:") || key.startsWith("section:")) &&
          nextElements[key] &&
          (nextElements[key].text_ar !== undefined || nextElements[key].text_en !== undefined)
        ) {
          delete nextElements[key].text_ar;
          delete nextElements[key].text_en;
          if (Object.keys(nextElements[key]).length === 0) {
            delete nextElements[key];
          }
        }
      }

      // Sync principal photo override directly into setting_home if edited via side panel
      const principalPhotoOv = nextElements["field:principal.photo"]?.imageUrl;
      if (typeof principalPhotoOv === "string") {
        const existingHome =
          ((await store.get("setting_home", { type: "json", consistency: "strong" })) as Record<
            string,
            any
          >) || {};
        const nextHome = {
          ...existingHome,
          principal: {
            ...(existingHome.principal || {}),
            photo: principalPhotoOv,
          },
        };
        await store.setJSON("setting_home", nextHome);
      }

      await store.setJSON("setting_element_edits", nextElements);
      writesCount++;
    }

    // 5. Save / Add / Delete Posts & Announcements
    if (Array.isArray(postEdits) && (isDev || isPrin || isTeacher)) {
      let storedPosts =
        ((await store.get("posts_overrides", { type: "json", consistency: "strong" })) as any[]) ||
        [];

      for (const post of postEdits) {
        if (!post) continue;
        if (post.delete && post.id) {
          storedPosts = storedPosts.filter((p) => p.id !== post.id);
          storedPosts.push({ id: post.id, _deleted: true });
          await sb.from("posts").delete().eq("id", post.id);
        } else if (post.id) {
          const idx = storedPosts.findIndex((p) => p.id === post.id);
          const updated = {
            ...(idx >= 0 ? storedPosts[idx] : {}),
            id: post.id,
            title_ar: post.title_ar ?? "",
            title_en: post.title_en ?? post.title_ar ?? "",
            body_ar: post.body_ar ?? "",
            body_en: post.body_en ?? post.body_ar ?? "",
            kind: post.kind || "announcement",
            pinned: Boolean(post.pinned),
            published_at: post.published_at || nowIso,
            updated_at: nowIso,
          };
          if (idx >= 0) storedPosts[idx] = updated;
          else storedPosts.unshift(updated);

          await sb
            .from("posts")
            .update({
              title_ar: updated.title_ar,
              title_en: updated.title_en,
              body_ar: updated.body_ar,
              body_en: updated.body_en,
              kind: updated.kind as any,
              pinned: updated.pinned,
              updated_at: nowIso,
            } as any)
            .eq("id", post.id);
        } else if (post.title_ar || post.title_en) {
          const newId = `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const created = {
            id: newId,
            title_ar: post.title_ar || post.title_en || "",
            title_en: post.title_en || post.title_ar || "",
            body_ar: post.body_ar || post.body_en || "",
            body_en: post.body_en || post.body_ar || "",
            kind: post.kind || "announcement",
            pinned: Boolean(post.pinned),
            published_at: nowIso,
            updated_at: nowIso,
          };
          storedPosts.unshift(created);

          await sb.from("posts").insert({
            title_ar: created.title_ar,
            title_en: created.title_en,
            body_ar: created.body_ar,
            body_en: created.body_en,
            kind: created.kind as any,
            pinned: created.pinned,
            published_at: nowIso,
          });
        }
      }

      await store.setJSON("posts_overrides", storedPosts);
      writesCount++;
    }

    // 6. Save Classes & Sections Edits (Allowed for Developer, Principal, Teacher)
    if (Array.isArray(classEdits) && (isDev || isPrin || isTeacher)) {
      const gradeMap = new Map<string, string>();
      if (hasService) {
        const { data: gRows } = await sb.from("grades").select("id, slug, name_ar");
        for (const gr of gRows || []) {
          gradeMap.set(gr.slug, gr.id);
          gradeMap.set(gr.name_ar, gr.id);
          gradeMap.set(gr.id, gr.id);
        }
      }

      const cleanedClasses = classEdits
        .filter((c) => c && !c.delete && (c.name_ar || c.name_en))
        .map((c, idx) => {
          const resolvedGradeId =
            gradeMap.get(c.grade_id) || gradeMap.get(c.grade_slug) || c.grade_id || "";
          const slugBase =
            c.slug ||
            `class-${idx + 1}-${
              String(c.name_en || c.name_ar || idx)
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "") || idx
            }`;
          return {
            id: c.id || `cls_${Date.now()}_${idx}`,
            grade_id: resolvedGradeId,
            grade_slug: c.grade_slug || "",
            slug: slugBase,
            name_ar: c.name_ar || c.name_en || "",
            name_en: c.name_en || c.name_ar || "",
            branch: c.branch || null,
            description_ar: c.description_ar || "",
            description_en: c.description_en || "",
            teacher_name_ar: c.teacher_name_ar || "",
            teacher_name_en: c.teacher_name_en || "",
            sort: typeof c.sort === "number" ? c.sort : idx + 1,
            approved: true,
          };
        });

      if (hasService) {
        for (const c of cleanedClasses) {
          if (UUID_RE.test(c.grade_id)) {
            const payloadRow = {
              ...(UUID_RE.test(c.id) ? { id: c.id } : {}),
              grade_id: c.grade_id,
              slug: c.slug,
              name_ar: c.name_ar,
              name_en: c.name_en,
              branch: c.branch,
              description_ar: c.description_ar,
              description_en: c.description_en,
              sort: c.sort,
              approved: true,
            };
            const { data: existingCls } = await sb
              .from("classes")
              .select("id")
              .eq("slug", c.slug)
              .maybeSingle();
            if (existingCls?.id) {
              const { error: uErr } = await sb
                .from("classes")
                .update(payloadRow)
                .eq("id", existingCls.id);
              if (uErr) throw new Error(`Class update failed: ${uErr.message}`);
              c.id = existingCls.id;
            } else {
              const { data: inserted, error: iErr } = await sb
                .from("classes")
                .insert(payloadRow)
                .select("id")
                .single();
              if (iErr) throw new Error(`Class insert failed: ${iErr.message}`);
              if (inserted?.id) c.id = inserted.id;
            }
          }
        }
      }

      await store.setJSON("classes_overrides", cleanedClasses);
      writesCount++;
    }

    // 7. Save Grades Edits (Allowed for Developer, Principal, Teacher)
    if (Array.isArray(gradeEdits) && (isDev || isPrin || isTeacher)) {
      const cleanedGrades = gradeEdits
        .filter((g) => g && !g.delete && (g.name_ar || g.name_en))
        .map((g, idx) => ({
          id: g.id || `grd_${Date.now()}_${idx}`,
          slug:
            g.slug ||
            `grade-${idx + 1}-${
              String(g.name_en || idx)
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "") || idx
            }`,
          name_ar: g.name_ar || g.name_en || "",
          name_en: g.name_en || g.name_ar || "",
          description_ar: g.description_ar || "",
          description_en: g.description_en || "",
          stage: g.stage === "preparatory" ? "preparatory" : "intermediate",
          icon: g.icon || "GraduationCap",
          sort: typeof g.sort === "number" ? g.sort : idx + 1,
        }));

      await store.setJSON("grades_overrides", cleanedGrades);
      writesCount++;
    }

    // 8. Save Staff Directory Edits (Developer or Principal)
    if (Array.isArray(staffEdits) && (isDev || isPrin)) {
      const cleanedStaff = staffEdits
        .filter((st) => st && !st.delete && (st.name_ar || st.name_en))
        .map((st, idx) => ({
          id: st.id || `stf_${Date.now()}_${idx}`,
          name_ar: st.name_ar || st.name_en || "",
          name_en: st.name_en || st.name_ar || "",
          title_ar: st.title_ar || st.role_ar || "",
          title_en: st.title_en || st.role_en || st.title_ar || st.role_ar || "",
          bio_ar: st.bio_ar || "",
          bio_en: st.bio_en || st.bio_ar || "",
          email: st.email || "",
          photo_url: st.photo_url || null,
          in_directory: true,
          sort: typeof st.sort === "number" ? st.sort : idx + 1,
        }));

      await store.setJSON("staff_overrides", cleanedStaff);
      writesCount++;
    }

    // 8b. Save Gallery Edits (Developer or Principal)
    if (Array.isArray(galleryEdits) && (isDev || isPrin)) {
      const cleanedGallery = galleryEdits
        .filter((g) => g && !g.delete && g.image_url)
        .map((g, idx) => ({
          id: g.id || `gal_${Date.now()}_${idx}`,
          album_ar: g.album_ar || "عام",
          album_en: g.album_en || "General",
          alt_ar: g.alt_ar || g.alt_en || "صورة مدرسية",
          alt_en: g.alt_en || g.alt_ar || "School photo",
          image_url: g.image_url,
          sort: typeof g.sort === "number" ? g.sort : idx + 1,
        }));

      await store.setJSON("gallery_overrides", cleanedGallery);
      writesCount++;
    }

    // 8c. Save Honor Board Edits (Developer, Principal, or Teacher)
    if (Array.isArray(honorEdits) && (isDev || isPrin || isTeacher)) {
      const cleanedHonor = honorEdits
        .filter((h) => h && !h.delete && (h.first_name_ar || h.first_name_en))
        .map((h, idx) => ({
          id: h.id || `hon_${Date.now()}_${idx}`,
          first_name_ar: h.first_name_ar || h.first_name_en || "",
          first_name_en: h.first_name_en || h.first_name_ar || "",
          grade_label_ar: h.grade_label_ar || h.grade_label_en || "",
          grade_label_en: h.grade_label_en || h.grade_label_ar || "",
          achievement_ar: h.achievement_ar || h.achievement_en || "",
          achievement_en: h.achievement_en || h.achievement_ar || "",
          photo_url: h.photo_url || null,
          alt_ar: h.first_name_ar || h.first_name_en || "",
          alt_en: h.first_name_en || h.first_name_ar || "",
          sort: typeof h.sort === "number" ? h.sort : idx + 1,
        }));

      await store.setJSON("honor_overrides", cleanedHonor);
      writesCount++;
    }

    // 9. Record Audit Log Entry
    try {
      const auditLogs =
        ((await store.get("audit_logs_list", { type: "json", consistency: "strong" })) as any[]) ||
        [];
      auditLogs.unshift({
        id: "log_" + Date.now(),
        action: "site_edit",
        actor_label: verified.email || verified.role || "Developer",
        summary: `حفظ تعديلات الموقع (${writesCount} تحديثات)`,
        created_at: nowIso,
      });
      if (auditLogs.length > 200) auditLogs.length = 200;
      await store.setJSON("audit_logs_list", auditLogs);
    } catch {
      // ignore
    }

    if (writesCount === 0) {
      return Response.json(
        {
          error: "لم يتم إرسال أي تعديلات صالحة للحفظ.",
          error_en: "No valid changes were submitted to save.",
        },
        { status: 400 },
      );
    }

    return Response.json({
      success: true,
      writesCount,
      updatedAt: nowIso,
      message: "تم حفظ التعديلات بنجاح في قاعدة البيانات وتطبيقها لجميع الزوار.",
      message_en: "Changes saved to database and applied for all visitors.",
    });
  } catch (err: any) {
    return Response.json(
      {
        error: err?.message || "فشل حفظ التعديلات في الخادم.",
        error_en: err?.message || "Failed to save edits on the server.",
      },
      { status: 500 },
    );
  }
};
