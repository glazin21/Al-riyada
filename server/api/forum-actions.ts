import { getSiteDataStore, verifyServerRole } from "../../src/lib/server-auth";
import { hasSupervisionAddon, isAdminOrAbove, isStaffRoleName } from "../../src/lib/permissions";

export default async (req: Request) => {
  const url = new URL(req.url);
  const store = getSiteDataStore();

  if (req.method === "GET") {
    const threadId = url.searchParams.get("threadId");
    try {
      const forumRules =
        (await store.get("forum_rules", { type: "json", consistency: "strong" })) || null;
      const reports =
        ((await store.get("forum_reports", { type: "json", consistency: "strong" })) as any[]) ||
        [];

      if (threadId) {
        const storedThreads =
          ((await store.get("forum_threads", { type: "json", consistency: "strong" })) as any[]) ||
          [];
        const thread = storedThreads.find((t: any) => t.id === threadId) || null;
        const posts =
          ((await store.get(`forum_posts_${threadId}`, {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];

        return Response.json({ thread, posts, forumRules });
      }

      const categories =
        ((await store.get("forum_categories", { type: "json", consistency: "strong" })) as any[]) ||
        [];
      const threads =
        ((await store.get("forum_threads", { type: "json", consistency: "strong" })) as any[]) ||
        [];

      return Response.json({ categories, threads, forumRules, reports });
    } catch (err: any) {
      return Response.json({ error: err?.message || "Server error" }, { status: 500 });
    }
  }

  if (req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const verified = await verifyServerRole(req, body);

      if (!verified.role || verified.status === "pending" || verified.status === "banned") {
        return Response.json(
          {
            error: "يرجى تسجيل الدخول بحساب معتمد للمشاركة في المنتدى.",
            error_en: "Please sign in with a verified account to use the forum.",
          },
          { status: 403 },
        );
      }

      const { action, payload, userName } = body;
      const isAdminMod = isAdminOrAbove(verified.role);
      const isCounselorMod = verified.role === "counselor";
      const isSupervisionMod = hasSupervisionAddon(verified);
      const isMod = isAdminMod;
      const canModeratePosts = isAdminMod || isCounselorMod || isSupervisionMod;
      const callerEmail = (verified.email || body.userEmail || "").toLowerCase();

      // 1. Create Category (Principal / Developer only)
      if (action === "create_category") {
        if (!isMod) {
          return Response.json(
            { error: "صلاحية الإدارة أو المطور مطلوبة لإنشاء الأقسام." },
            { status: 403 },
          );
        }
        const newCat = {
          id: "cat_" + Date.now(),
          name_ar: String(payload?.name_ar || "").trim(),
          name_en: String(payload?.name_en || payload?.name_ar || "").trim(),
          description_ar: String(payload?.description_ar || "").trim(),
          description_en: String(payload?.description_en || "").trim(),
          sort: Number(payload?.sort || 0),
          created_at: new Date().toISOString(),
        };
        const cats =
          ((await store.get("forum_categories", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        cats.push(newCat);
        await store.setJSON("forum_categories", cats);
        return Response.json({ success: true, category: newCat });
      }

      // 2. Delete Category (Principal / Developer only)
      if (action === "delete_category") {
        if (!isMod) {
          return Response.json({ error: "صلاحية الإدارة مطلوبة." }, { status: 403 });
        }
        let cats =
          ((await store.get("forum_categories", {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        cats = cats.filter((c: any) => c.id !== payload?.categoryId);
        await store.setJSON("forum_categories", cats);
        return Response.json({ success: true });
      }

      // 3. Update Forum Rules (Principal / Developer only)
      if (action === "update_rules") {
        if (!isMod) {
          return Response.json(
            { error: "صلاحية مدير المدرسة أو المطور مطلوبة لتعديل قواعد المنتدى." },
            { status: 403 },
          );
        }
        const rulesData = {
          rules_ar: String(payload?.rules_ar || "").trim(),
          rules_en: String(payload?.rules_en || "").trim(),
          updated_at: new Date().toISOString(),
          updated_by: verified.email || verified.role,
        };
        await store.setJSON("forum_rules", rulesData);
        return Response.json({ success: true, forumRules: rulesData });
      }

      // 4. Create Thread
      if (action === "create_thread") {
        const title = String(payload?.title || "").trim();
        const text = String(payload?.body || "").trim();
        if (!title || !text) {
          return Response.json({ error: "العنوان والنص مطلوبان." }, { status: 400 });
        }
        const newThread = {
          id: "thr_" + Date.now(),
          category_id: payload?.category_id || null,
          title: title.slice(0, 160),
          body: text.slice(0, 4000),
          author_name: String(userName || verified.email || "عضو مدرسي").slice(0, 80),
          author_role: verified.role,
          author_addons: verified.addons || [],
          author_class_roles: verified.classRoles || [],
          author_email: callerEmail,
          pinned: false,
          locked: false,
          hidden: false,
          reply_count: 0,
          created_at: new Date().toISOString(),
        };
        const threads =
          ((await store.get("forum_threads", { type: "json", consistency: "strong" })) as any[]) ||
          [];
        threads.unshift(newThread);
        await store.setJSON("forum_threads", threads);
        return Response.json({ success: true, thread: newThread });
      }

      // 5. Edit Thread or Post (Author or Moderator)
      if (action === "edit_item") {
        const { targetType, targetId, threadId, title, body: newBody } = payload || {};
        if (targetType === "thread") {
          const threads =
            ((await store.get("forum_threads", {
              type: "json",
              consistency: "strong",
            })) as any[]) || [];
          const t = threads.find((th: any) => th.id === targetId);
          if (!t) return Response.json({ error: "الموضوع غير موجود." }, { status: 404 });
          if (!isMod && (!callerEmail || t.author_email !== callerEmail)) {
            return Response.json({ error: "غير مصرح لك بتعديل هذا الموضوع." }, { status: 403 });
          }
          if (title) t.title = String(title).trim().slice(0, 160);
          if (newBody) t.body = String(newBody).trim().slice(0, 4000);
          t.updated_at = new Date().toISOString();
          await store.setJSON("forum_threads", threads);
          return Response.json({ success: true, thread: t });
        }
        if (targetType === "post" && threadId) {
          const posts =
            ((await store.get(`forum_posts_${threadId}`, {
              type: "json",
              consistency: "strong",
            })) as any[]) || [];
          const p = posts.find((po: any) => po.id === targetId);
          if (!p) return Response.json({ error: "الرد غير موجود." }, { status: 404 });
          if (!isMod && (!callerEmail || p.author_email !== callerEmail)) {
            return Response.json({ error: "غير مصرح لك بتعديل هذا الرد." }, { status: 403 });
          }
          if (newBody) p.body = String(newBody).trim().slice(0, 4000);
          p.updated_at = new Date().toISOString();
          await store.setJSON(`forum_posts_${threadId}`, posts);
          return Response.json({ success: true, post: p });
        }
      }

      // 6. Create Reply
      if (action === "create_reply") {
        const threadId = payload?.thread_id;
        const text = String(payload?.body || "").trim();
        if (!threadId || !text) {
          return Response.json({ error: "نص الرد مطلوب." }, { status: 400 });
        }
        const threads =
          ((await store.get("forum_threads", { type: "json", consistency: "strong" })) as any[]) ||
          [];
        const t = threads.find((th: any) => th.id === threadId);
        if (t?.locked && !isMod) {
          return Response.json({ error: "هذا الموضوع مغلق." }, { status: 403 });
        }

        const newPost = {
          id: "post_" + Date.now(),
          thread_id: threadId,
          body: text.slice(0, 4000),
          author_name: String(userName || verified.email || "عضو مدرسي").slice(0, 80),
          author_role: verified.role,
          author_addons: verified.addons || [],
          author_class_roles: verified.classRoles || [],
          author_email: callerEmail,
          hidden: false,
          created_at: new Date().toISOString(),
        };

        const posts =
          ((await store.get(`forum_posts_${threadId}`, {
            type: "json",
            consistency: "strong",
          })) as any[]) || [];
        posts.push(newPost);
        await store.setJSON(`forum_posts_${threadId}`, posts);

        if (t) {
          t.reply_count = posts.length;
          t.last_reply_by = newPost.author_name;
          t.last_reply_at = newPost.created_at;
          await store.setJSON("forum_threads", threads);
        }

        return Response.json({ success: true, post: newPost });
      }

      // 7. Report a Post or Thread
      if (action === "report") {
        const reports =
          ((await store.get("forum_reports", { type: "json", consistency: "strong" })) as any[]) ||
          [];
        const newReport = {
          id: "rep_" + Date.now(),
          target_type: payload?.targetType || "post",
          target_id: payload?.targetId,
          thread_id: payload?.threadId,
          reason: String(payload?.reason || "").slice(0, 500),
          reporter_email: callerEmail,
          created_at: new Date().toISOString(),
        };
        reports.unshift(newReport);
        await store.setJSON("forum_reports", reports);
        return Response.json({ success: true });
      }

      // 8. Moderate (Pin, Lock, Hide, Delete)
      if (action === "moderate") {
        const { targetType, targetId, modAction, threadId } = payload || {};

        if (targetType === "thread") {
          let threads =
            ((await store.get("forum_threads", {
              type: "json",
              consistency: "strong",
            })) as any[]) || [];
          const target = threads.find((t: any) => t.id === targetId);
          if (!target) return Response.json({ error: "غير موجود" }, { status: 404 });

          const isAuthor = callerEmail && target.author_email === callerEmail;
          if (!canModeratePosts && !(modAction === "delete" && isAuthor)) {
            return Response.json(
              { error: "صلاحية الإدارة أو الإشراف مطلوبة لهذا الإجراء." },
              { status: 403 },
            );
          }
          // CRITICAL: Supervision / Counselor moderation applies to STUDENT posts only, NEVER staff!
          if (!isAdminMod && !isAuthor && isStaffRoleName(target.author_role)) {
            return Response.json(
              {
                error: "لا يمكن حذف أو تعديل منشورات أعضاء الكادر؛ الإشراف يخص الطلبة فقط.",
                error_en: "Supervision applies to student posts only, never to staff.",
              },
              { status: 403 },
            );
          }

          if (modAction === "delete") {
            threads = threads.filter((t: any) => t.id !== targetId);
          } else {
            if (modAction === "pin") target.pinned = !target.pinned;
            if (modAction === "lock") target.locked = !target.locked;
            if (modAction === "hide") target.hidden = !target.hidden;
          }
          await store.setJSON("forum_threads", threads);
          return Response.json({ success: true });
        }

        if (targetType === "post" && threadId) {
          let posts =
            ((await store.get(`forum_posts_${threadId}`, {
              type: "json",
              consistency: "strong",
            })) as any[]) || [];
          const target = posts.find((p: any) => p.id === targetId);
          if (!target) return Response.json({ error: "غير موجود" }, { status: 404 });

          const isAuthor = callerEmail && target.author_email === callerEmail;
          if (!canModeratePosts && !(modAction === "delete" && isAuthor)) {
            return Response.json(
              { error: "صلاحية الإدارة أو الإشراف مطلوبة لهذا الإجراء." },
              { status: 403 },
            );
          }
          // CRITICAL: Supervision / Counselor moderation applies to STUDENT posts only, NEVER staff!
          if (!isAdminMod && !isAuthor && isStaffRoleName(target.author_role)) {
            return Response.json(
              {
                error: "لا يمكن حذف أو تعديل منشورات أعضاء الكادر؛ الإشراف يخص الطلبة فقط.",
                error_en: "Supervision applies to student posts only, never to staff.",
              },
              { status: 403 },
            );
          }

          if (modAction === "delete") {
            posts = posts.filter((p: any) => p.id !== targetId);
          } else if (modAction === "hide") {
            target.hidden = !target.hidden;
          }
          await store.setJSON(`forum_posts_${threadId}`, posts);
          return Response.json({ success: true });
        }
      }

      return Response.json({ error: "Unknown action" }, { status: 400 });
    } catch (err: any) {
      return Response.json({ error: err?.message || "Server error" }, { status: 500 });
    }
  }

  return Response.json({ error: "Method not allowed" }, { status: 405 });
};
