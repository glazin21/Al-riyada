import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useSession, useMe, getStoredRoleToken } from "@/lib/auth";
import {
  hasSupervisionAddon,
  isAdminOrAbove,
  isStaffRoleName,
  type ClassRoleAssignment,
  type RoleAddon,
} from "@/lib/permissions";
import { RoleBadges } from "@/components/site/RoleBadges";
import { pageSeo } from "@/lib/seo";
import { Crest } from "@/components/site/Crest";
import {
  MessageSquare,
  Plus,
  Pin,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Trash2,
  Search,
  BookOpen,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  AlertCircle,
  Shield,
  UserCheck,
  Flag,
  Edit2,
  Bell,
} from "lucide-react";

export const Route = createFileRoute("/$lang/forum")({
  head: (ctx) => pageSeo(ctx, "forum"),
  component: ForumPage,
});

interface ForumCategory {
  id: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  sort: number;
}

interface ForumThread {
  id: string;
  category_id: string | null;
  title: string;
  body: string;
  author_name: string;
  author_role: string;
  author_addons?: RoleAddon[];
  author_class_roles?: ClassRoleAssignment[];
  author_email: string;
  pinned: boolean;
  locked: boolean;
  hidden: boolean;
  reply_count: number;
  last_reply_by?: string;
  last_reply_at?: string;
  created_at: string;
}

interface ForumPost {
  id: string;
  thread_id: string;
  body: string;
  author_name: string;
  author_role: string;
  author_addons?: RoleAddon[];
  author_class_roles?: ClassRoleAssignment[];
  author_email: string;
  hidden: boolean;
  created_at: string;
}

function ForumPage() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const { session, ready } = useSession();
  const { data: me } = useMe();

  const isVerifiedUser = Boolean(
    session && (me?.status === "approved" || (me?.roles && me.roles.length > 0)),
  );

  const isModerator = Boolean(
    isVerifiedUser &&
    (isAdminOrAbove(me?.role) ||
      me?.roles?.includes("developer" as any) ||
      me?.roles?.includes("deputy" as any) ||
      me?.roles?.includes("principal" as any) ||
      me?.roles?.includes("admin" as any) ||
      (me?.tier ?? 0) >= 4),
  );
  const canModerateStudentPosts = Boolean(
    isModerator || (isVerifiedUser && (me?.role === "counselor" || hasSupervisionAddon(me))),
  );
  const canModerateTarget = (authorRole?: string) =>
    isModerator || (canModerateStudentPosts && !isStaffRoleName(authorRole));

  const currentUserEmail = (me?.email || session?.user?.email || "").toLowerCase();

  // State
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [threads, setThreads] = useState<ForumThread[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedThread, setSelectedThread] = useState<ForumThread | null>(null);
  const [posts, setPosts] = useState<ForumPost[]>([]);

  //Editable Forum Rules
  const [forumRulesAr, setForumRulesAr] = useState(
    "1. الالتزام بالأخلاق الأكاديمية والتعامل باحترام متبادل بين الطلبة والمدرسين.\n2. يُمنع نشر أرقام الهواتف الشخصية أو الروابط الخارجية غير المصرح بها.\n3. تخضع جميع المشاركات لإشراف إدارة المدرسة.",
  );
  const [forumRulesEn, setForumRulesEn] = useState(
    "1. Maintain academic integrity and mutual respect.\n2. Do not share personal phone numbers or unauthorized external links.\n3. All posts are moderated by school administration.",
  );
  const [editingRules, setEditingRules] = useState(false);

  // Modals
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  // Forms
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [newCatId, setNewCatId] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [catNameAr, setCatNameAr] = useState("");
  const [catNameEn, setCatNameEn] = useState("");
  const [catDescAr, setCatDescAr] = useState("");

  // Edit own post state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingPostText, setEditingPostText] = useState("");

  const [loading, setLoading] = useState(false);
  const [alertMsg, setAlertMsg] = useState("");
  const [alertType, setAlertType] = useState<"success" | "error">("success");

  const authHeaders = (): Record<string, string> => {
    const token = getStoredRoleToken() || session?.access_token || "";
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadForumData = async () => {
    try {
      const res = await fetch("/api/forum-actions", {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        setCategories(data.categories || []);
        setThreads(data.threads || []);
        if (data.forumRules?.rules_ar) setForumRulesAr(data.forumRules.rules_ar);
        if (data.forumRules?.rules_en) setForumRulesEn(data.forumRules.rules_en);
      }
    } catch {
      // ignore
    }
  };

  const loadThreadPosts = async (threadId: string) => {
    try {
      const res = await fetch(`/api/forum-actions?threadId=${encodeURIComponent(threadId)}`, {
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        setPosts(data.posts || []);
        if (data.thread) setSelectedThread(data.thread);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isVerifiedUser) {
      void loadForumData();
    }
  }, [isVerifiedUser]);

  const showAlert = (msg: string, type: "success" | "error" = "success") => {
    setAlertMsg(msg);
    setAlertType(type);
    setTimeout(() => setAlertMsg(""), 4000);
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!catNameAr.trim()) return;

    setLoading(true);
    try {
      const res = await fetch("/api/forum-actions", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "create_category",
          payload: {
            name_ar: catNameAr.trim(),
            name_en: catNameEn.trim() || catNameAr.trim(),
            description_ar: catDescAr.trim(),
          },
        }),
      });

      const data = await res.json();
      setLoading(false);
      if (res.ok) {
        showAlert(ar ? "تم إنشاء القسم بنجاح!" : "Category created successfully!");
        setNewCatOpen(false);
        setCatNameAr("");
        setCatNameEn("");
        setCatDescAr("");
        void loadForumData();
      } else {
        showAlert(data.error || (ar ? "فشل إنشاء القسم" : "Failed to create category"), "error");
      }
    } catch {
      setLoading(false);
      showAlert(ar ? "حدث خطأ أثناء الاتصال بالخادم" : "Server connection error", "error");
    }
  };

  const handleSaveForumRules = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/forum-actions", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "update_rules",
          payload: {
            rules_ar: forumRulesAr,
            rules_en: forumRulesEn,
          },
        }),
      });
      setLoading(false);
      if (res.ok) {
        setEditingRules(false);
        showAlert(ar ? "تم حفظ قواعد المنتدى بنجاح!" : "Forum rules saved!");
      } else {
        showAlert(ar ? "تعذر حفظ القواعد" : "Could not save rules", "error");
      }
    } catch {
      setLoading(false);
    }
  };

  const handleCreateThread = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) return;

    const authorName =
      (me?.firstName
        ? `${me.firstName} ${me.lastName || ""}`.trim()
        : session?.user?.user_metadata?.first_name) ||
      session?.user?.email ||
      (ar ? "عضو معتمد" : "Verified Member");

    setLoading(true);
    try {
      const res = await fetch("/api/forum-actions", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "create_thread",
          payload: {
            category_id: newCatId || null,
            title: newTitle.trim(),
            body: newBody.trim(),
          },
          userName: authorName,
          userEmail: currentUserEmail,
        }),
      });

      const data = await res.json();
      setLoading(false);
      if (res.ok) {
        showAlert(ar ? "تم نشر الموضوع بنجاح!" : "Thread published successfully!");
        setNewThreadOpen(false);
        setNewTitle("");
        setNewBody("");
        void loadForumData();
      } else {
        showAlert(data.error || (ar ? "فشل نشر الموضوع" : "Failed to post thread"), "error");
      }
    } catch {
      setLoading(false);
      showAlert(ar ? "حدث خطأ أثناء الاتصال بالخادم" : "Server error", "error");
    }
  };

  const handleCreateReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyBody.trim() || !selectedThread) return;

    if (selectedThread.locked && !isModerator) {
      showAlert(ar ? "هذا الموضوع مغلق ولا يمكن الرد عليه." : "This thread is locked.", "error");
      return;
    }

    const authorName =
      (me?.firstName
        ? `${me.firstName} ${me.lastName || ""}`.trim()
        : session?.user?.user_metadata?.first_name) ||
      session?.user?.email ||
      (ar ? "عضو معتمد" : "Verified Member");

    setLoading(true);
    try {
      const res = await fetch("/api/forum-actions", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "create_reply",
          payload: {
            thread_id: selectedThread.id,
            body: replyBody.trim(),
          },
          userName: authorName,
          userEmail: currentUserEmail,
        }),
      });

      const data = await res.json();
      setLoading(false);
      if (res.ok) {
        showAlert(ar ? "تم نشر الرد بنجاح!" : "Reply posted successfully!");
        setReplyBody("");
        void loadThreadPosts(selectedThread.id);
        void loadForumData();
      } else {
        showAlert(data.error || (ar ? "فشل نشر الرد" : "Failed to post reply"), "error");
      }
    } catch {
      setLoading(false);
      showAlert(ar ? "حدث خطأ أثناء الاتصال بالخادم" : "Server error", "error");
    }
  };

  const handleEditPost = async (postId: string) => {
    if (!editingPostText.trim() || !selectedThread) return;
    try {
      const res = await fetch("/api/forum-actions", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "edit_item",
          payload: {
            targetType: "post",
            targetId: postId,
            threadId: selectedThread.id,
            body: editingPostText.trim(),
          },
        }),
      });
      if (res.ok) {
        setEditingPostId(null);
        setEditingPostText("");
        showAlert(ar ? "تم تعديل المشاركة." : "Post updated.");
        void loadThreadPosts(selectedThread.id);
      }
    } catch {
      showAlert(ar ? "فشل التعديل" : "Edit failed", "error");
    }
  };

  const handleReport = async (targetType: "thread" | "post", targetId: string) => {
    const reason = window.prompt(
      ar
        ? "يرجى كتابة سبب الإبلاغ عن هذه المشاركة:"
        : "Please enter the reason for reporting this post:",
    );
    if (!reason || !reason.trim()) return;
    try {
      const res = await fetch("/api/forum-actions", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "report",
          payload: {
            targetType,
            targetId,
            threadId: selectedThread?.id,
            reason: reason.trim(),
          },
        }),
      });
      if (res.ok) {
        showAlert(ar ? "تم إرسال البلاغ إلى إدارة المدرسة." : "Report sent to moderators.");
      }
    } catch {
      // ignore
    }
  };

  const handleModerate = async (
    targetType: "thread" | "post",
    targetId: string,
    modAction: "pin" | "lock" | "hide" | "delete",
  ) => {
    if (modAction === "delete") {
      const confirmed = window.confirm(
        ar
          ? "هل أنت متأكد من حذف هذا المحتوى نهائياً؟"
          : "Are you sure you want to permanently delete this content?",
      );
      if (!confirmed) return;
    }

    try {
      const res = await fetch("/api/forum-actions", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action: "moderate",
          payload: {
            targetType,
            targetId,
            modAction,
            threadId: selectedThread?.id,
          },
        }),
      });

      if (res.ok) {
        showAlert(ar ? "تم تنفيذ الإجراء بنجاح." : "Action completed.");
        if (targetType === "thread" && modAction === "delete") {
          setSelectedThread(null);
          void loadForumData();
        } else if (selectedThread) {
          void loadThreadPosts(selectedThread.id);
          void loadForumData();
        } else {
          void loadForumData();
        }
      }
    } catch {
      showAlert(ar ? "فشل تنفيذ الإجراء." : "Action failed.", "error");
    }
  };

  const renderRoleBadge = (
    role: string,
    addons?: RoleAddon[],
    classRoles?: ClassRoleAssignment[],
  ) => (
    <RoleBadges
      role={role}
      addons={addons}
      classRoles={classRoles}
      ar={ar}
      preferClassRoleOverStudent
    />
  );

  if (!ready) {
    return (
      <div className="container-page py-20 text-center text-navy">
        {ar ? "جارٍ التحقق من الصلاحيات…" : "Checking access…"}
      </div>
    );
  }

  if (!isVerifiedUser) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-navy text-gold shadow-card">
          <MessageSquare className="h-8 w-8" />
        </div>
        <h1 className="font-serif text-3xl font-bold text-navy">
          {ar ? "منتدى ثانوية الريادة للمتفوقين" : "Al-Riyada School Forums"}
        </h1>
        <p className="mt-3 max-w-md text-sm text-gray-text">
          {!session
            ? ar
              ? "المنتدى متاح فقط للمستخدمين المسجلين والمعتمدين في المدرسة."
              : "The forum is visible and usable only to signed-in, verified users."
            : ar
              ? "حسابك قيد المراجعة وبانتظار موافقة الإدارة قبل تفعيل الدخول إلى المنتدى."
              : "Your account is pending approval by the Principal before accessing the forum."}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          {!session ? (
            <>
              <Link
                to="/$lang/auth"
                params={{ lang }}
                search={{ mode: "signin" }}
                className="rounded-full bg-navy px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-gold hover:text-navy transition-colors"
              >
                {ar ? "تسجيل الدخول" : "Sign In"}
              </Link>
              <Link
                to="/$lang/auth"
                params={{ lang }}
                search={{ mode: "signup" }}
                className="rounded-full border border-navy px-6 py-2.5 text-sm font-semibold text-navy hover:bg-off-white transition-colors"
              >
                {ar ? "إنشاء حساب" : "Create Account"}
              </Link>
            </>
          ) : (
            <Link
              to="/$lang/account"
              params={{ lang }}
              className="rounded-full bg-navy px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-gold hover:text-navy transition-colors"
            >
              {ar ? "تفعيل الرتبة من صفحة الحساب" : "Verify Role in Account"}
            </Link>
          )}
        </div>
      </div>
    );
  }

  // Replies notification for user's own threads
  const myThreadsWithReplies = threads.filter(
    (t) => currentUserEmail && t.author_email === currentUserEmail && (t.reply_count || 0) > 0,
  );

  const filteredThreads = threads.filter((t) => {
    if (activeCategory !== "all" && t.category_id !== activeCategory) return false;
    if (t.hidden && !isModerator) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q) ||
        t.author_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="container-page py-10 md:py-14 text-navy">
      {alertMsg && (
        <div
          className={`fixed top-20 start-1/2 -translate-x-1/2 z-50 rounded-2xl px-6 py-3 text-sm font-bold shadow-2xl flex items-center gap-2 ${
            alertType === "success"
              ? "bg-navy text-gold border-2 border-gold"
              : "bg-destructive text-white"
          }`}
        >
          {alertType === "success" ? (
            <CheckCircle className="h-5 w-5" />
          ) : (
            <AlertCircle className="h-5 w-5" />
          )}
          {alertMsg}
        </div>
      )}

      {/* Simple Reply Notification Banner */}
      {myThreadsWithReplies.length > 0 && !selectedThread && (
        <div className="mb-6 flex items-center justify-between rounded-2xl border border-gold bg-light-gold/30 px-4 py-3 text-xs text-navy">
          <div className="flex items-center gap-2 font-semibold">
            <Bell className="h-4 w-4 text-gold" />
            <span>
              {ar
                ? `لديك ردود جديدة على ${myThreadsWithReplies.length} من مواضيعك المنشورة.`
                : `You have replies on ${myThreadsWithReplies.length} of your threads.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const first = myThreadsWithReplies[0];
              setSelectedThread(first);
              void loadThreadPosts(first.id);
            }}
            className="font-bold underline decoration-gold underline-offset-4"
          >
            {ar ? "عرض الموضوع" : "View Thread"}
          </button>
        </div>
      )}

      {selectedThread ? (
        <div className="mb-6 flex items-center justify-between border-b pb-4">
          <button
            type="button"
            onClick={() => setSelectedThread(null)}
            className="inline-flex items-center gap-2 rounded-full border border-navy/20 px-4 py-2 text-sm font-semibold text-navy hover:bg-off-white transition-colors"
          >
            {ar ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            {ar ? "العودة إلى قائمة المنتديات" : "Back to Forums"}
          </button>
          <div className="flex items-center gap-2">
            {renderRoleBadge(
              selectedThread.author_role,
              selectedThread.author_addons,
              selectedThread.author_class_roles,
            )}
          </div>
        </div>
      ) : (
        <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between border-b pb-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <Crest className="h-10 w-10" />
              <h1 className="font-serif text-3xl font-bold text-navy">
                {ar ? "منتدى ثانوية الريادة للمتفوقين" : "Al-Riyada School Forums"}
              </h1>
            </div>
            <p className="text-xs text-gray-text">
              {ar
                ? "مساحة حوارية وتواصل أكاديمي بين الطلبة والمدرسين وإدارة المدرسة."
                : "Academic community and dialogue between students, teachers, and school leadership."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-navy/20 px-3.5 py-2 text-xs font-semibold text-navy hover:bg-off-white"
            >
              <BookOpen className="h-4 w-4 text-gold" />
              {ar ? "قواعد المنتدى" : "Forum Rules"}
            </button>

            {isModerator && (
              <button
                type="button"
                onClick={() => setNewCatOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-gold px-3.5 py-2 text-xs font-semibold text-navy hover:bg-gold/15"
              >
                <Plus className="h-4 w-4 text-gold" />
                {ar ? "إضافة قسم جديد" : "New Category"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setNewThreadOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors shadow-soft"
            >
              <Plus className="h-4 w-4" />
              {ar ? "موضوع جديد" : "New Thread"}
            </button>
          </div>
        </div>
      )}

      {selectedThread ? (
        <div className="space-y-6">
          <article className="rounded-3xl border-2 border-gold/40 bg-card p-6 md:p-8 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy/10 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  {selectedThread.pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2.5 py-0.5 text-xs font-bold text-navy border border-gold/40">
                      <Pin className="h-3 w-3 text-gold" /> {ar ? "مثبت" : "Pinned"}
                    </span>
                  )}
                  {selectedThread.locked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-off-white px-2.5 py-0.5 text-xs font-bold text-navy border">
                      <Lock className="h-3 w-3" /> {ar ? "مغلق" : "Locked"}
                    </span>
                  )}
                  {selectedThread.hidden && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-bold text-destructive">
                      <EyeOff className="h-3 w-3" /> {ar ? "مخفي" : "Hidden"}
                    </span>
                  )}
                  {renderRoleBadge(
                    selectedThread.author_role,
                    selectedThread.author_addons,
                    selectedThread.author_class_roles,
                  )}
                </div>
                <h2 className="text-2xl font-bold text-navy">{selectedThread.title}</h2>
                <div className="mt-1 flex items-center gap-3 text-xs text-gray-text">
                  <span>{selectedThread.author_name}</span>
                  <span>•</span>
                  <span>
                    {new Date(selectedThread.created_at).toLocaleDateString(ar ? "ar-IQ" : "en-US")}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleReport("thread", selectedThread.id)}
                  className="rounded-lg border p-2 text-gray-text hover:bg-off-white hover:text-navy"
                  title={ar ? "إبلاغ عن الموضوع" : "Report Thread"}
                >
                  <Flag className="h-4 w-4" />
                </button>

                {isModerator && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleModerate("thread", selectedThread.id, "pin")}
                      className="rounded-lg border p-2 hover:bg-off-white"
                      title={
                        selectedThread.pinned
                          ? ar
                            ? "إلغاء التثبيت"
                            : "Unpin"
                          : ar
                            ? "تثبيت"
                            : "Pin"
                      }
                    >
                      <Pin
                        className={`h-4 w-4 ${selectedThread.pinned ? "text-gold" : "text-gray-text"}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModerate("thread", selectedThread.id, "lock")}
                      className="rounded-lg border p-2 hover:bg-off-white"
                      title={
                        selectedThread.locked ? (ar ? "فتح" : "Unlock") : ar ? "إغلاق" : "Lock"
                      }
                    >
                      {selectedThread.locked ? (
                        <Unlock className="h-4 w-4 text-gold" />
                      ) : (
                        <Lock className="h-4 w-4 text-gray-text" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModerate("thread", selectedThread.id, "hide")}
                      className="rounded-lg border p-2 hover:bg-off-white"
                      title={
                        selectedThread.hidden ? (ar ? "إظهار" : "Show") : ar ? "إخفاء" : "Hide"
                      }
                    >
                      {selectedThread.hidden ? (
                        <Eye className="h-4 w-4 text-navy" />
                      ) : (
                        <EyeOff className="h-4 w-4 text-gray-text" />
                      )}
                    </button>
                  </>
                )}

                {(canModerateTarget(selectedThread.author_role) ||
                  (currentUserEmail && selectedThread.author_email === currentUserEmail)) && (
                  <button
                    type="button"
                    onClick={() => handleModerate("thread", selectedThread.id, "delete")}
                    className="rounded-lg border border-destructive/30 p-2 text-destructive hover:bg-destructive/10"
                    title={ar ? "حذف الموضوع" : "Delete Thread"}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 whitespace-pre-wrap text-sm leading-relaxed text-navy">
              {selectedThread.body}
            </div>
          </article>

          {/* Replies */}
          <div className="space-y-4">
            <h3 className="font-serif text-xl font-bold text-navy flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-gold" />
              {ar
                ? `الردود (${posts.filter((p) => !p.hidden || isModerator).length})`
                : `Replies (${posts.filter((p) => !p.hidden || isModerator).length})`}
            </h3>

            {posts.filter((p) => !p.hidden || isModerator).length === 0 ? (
              <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-gray-text">
                {ar ? "لا توجد ردود بعد." : "No replies yet."}
              </div>
            ) : (
              posts
                .filter((p) => !p.hidden || isModerator)
                .map((p) => {
                  const isOwnPost = Boolean(
                    currentUserEmail && p.author_email === currentUserEmail,
                  );
                  return (
                    <div
                      key={p.id}
                      className={`rounded-2xl border bg-card p-5 shadow-soft space-y-2 ${
                        p.hidden ? "opacity-60 border-dashed" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between border-b pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-navy">{p.author_name}</span>
                          {renderRoleBadge(p.author_role, p.author_addons, p.author_class_roles)}
                          <span className="text-xs text-gray-text">
                            {new Date(p.created_at).toLocaleDateString(ar ? "ar-IQ" : "en-US")}
                          </span>
                          {p.hidden && (
                            <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-bold text-destructive">
                              {ar ? "مخفي" : "Hidden"}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReport("post", p.id)}
                            className="rounded-lg p-1 text-gray-text hover:text-navy"
                            title={ar ? "إبلاغ" : "Report"}
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </button>

                          {(isOwnPost || canModerateTarget(p.author_role)) && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPostId(p.id);
                                setEditingPostText(p.body);
                              }}
                              className="rounded-lg p-1 text-navy hover:bg-off-white"
                              title={ar ? "تعديل" : "Edit"}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {isModerator && (
                            <button
                              type="button"
                              onClick={() => handleModerate("post", p.id, "hide")}
                              className="rounded-lg p-1 text-gray-text hover:text-navy"
                              title={p.hidden ? (ar ? "إظهار" : "Unhide") : ar ? "إخفاء" : "Hide"}
                            >
                              {p.hidden ? (
                                <Eye className="h-3.5 w-3.5" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}

                          {(isOwnPost || canModerateTarget(p.author_role)) && (
                            <button
                              type="button"
                              onClick={() => handleModerate("post", p.id, "delete")}
                              className="rounded-lg p-1 text-destructive hover:bg-destructive/10"
                              title={ar ? "حذف الرد" : "Delete Reply"}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {editingPostId === p.id ? (
                        <div className="space-y-2 pt-2">
                          <textarea
                            rows={3}
                            value={editingPostText}
                            onChange={(e) => setEditingPostText(e.target.value)}
                            className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingPostId(null)}
                              className="rounded-lg border px-3 py-1 text-xs font-semibold"
                            >
                              {ar ? "إلغاء" : "Cancel"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleEditPost(p.id)}
                              className="rounded-lg bg-navy px-3 py-1 text-xs font-bold text-gold"
                            >
                              {ar ? "حفظ التعديل" : "Save"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap text-sm text-navy">{p.body}</p>
                      )}
                    </div>
                  );
                })
            )}

            {selectedThread.locked && !isModerator ? (
              <div className="rounded-2xl bg-off-white p-4 text-center text-sm font-semibold text-gray-text">
                {ar
                  ? "هذا الموضوع مغلق من قبل الإدارة ولا يقبل ردوداً إضافية."
                  : "This thread is locked by administration."}
              </div>
            ) : (
              <form
                onSubmit={handleCreateReply}
                className="rounded-2xl border-2 border-navy/20 bg-card p-4 space-y-3"
              >
                <label className="block text-xs font-bold text-navy">
                  {ar ? "كتابة رد جديد" : "Write a Reply"}
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder={ar ? "اكتب ردك هنا…" : "Write your response..."}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  className="w-full rounded-xl border bg-background p-3 text-sm text-navy resize-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={loading || !replyBody.trim()}
                    className="rounded-full bg-navy px-6 py-2 text-xs font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
                  >
                    {loading ? (ar ? "جارٍ النشر…" : "Posting…") : ar ? "إرسال الرد" : "Post Reply"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                  activeCategory === "all"
                    ? "bg-navy text-primary-foreground"
                    : "border border-navy/20 text-navy hover:bg-off-white"
                }`}
              >
                {ar ? "جميع الأقسام" : "All Categories"}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveCategory(c.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                    activeCategory === c.id
                      ? "bg-navy text-primary-foreground"
                      : "border border-navy/20 text-navy hover:bg-off-white"
                  }`}
                >
                  {ar ? c.name_ar : c.name_en}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="absolute start-3 top-2.5 h-4 w-4 text-gray-text" />
              <input
                type="text"
                placeholder={ar ? "بحث في المواضيع…" : "Search threads..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-full border bg-card ps-9 pe-4 py-2 text-xs text-navy"
              />
            </div>
          </div>

          {filteredThreads.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-navy/20 bg-off-white p-12 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-navy/10 text-navy">
                <MessageSquare className="h-6 w-6" />
              </div>
              <h3 className="font-serif text-lg font-bold text-navy">
                {ar ? "لا توجد مواضيع منشورة بعد" : "No threads posted yet"}
              </h3>
              <p className="mt-1 text-xs text-gray-text">
                {ar
                  ? "المنتدى يبدأ فارغاً بدون أي بيانات وهمية. اضغط 'موضوع جديد' لنشر أول مشاركة."
                  : "The forum starts clean with no fake posts. Click 'New Thread' to create the first post."}
              </p>
              <button
                type="button"
                onClick={() => setNewThreadOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-navy px-5 py-2 text-xs font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors"
              >
                <Plus className="h-4 w-4" />
                {ar ? "إنشاء موضوع جديد" : "Create Thread"}
              </button>
            </div>
          ) : (
            <div className="grid gap-4">
              {filteredThreads.map((t) => (
                <div
                  key={t.id}
                  onClick={() => {
                    setSelectedThread(t);
                    void loadThreadPosts(t.id);
                  }}
                  className="group cursor-pointer rounded-2xl border bg-card p-5 shadow-soft hover:border-gold hover:shadow-card transition-all"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy/10 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {t.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 text-xs font-bold text-navy border border-gold/40">
                          <Pin className="h-3 w-3 text-gold" /> {ar ? "مثبت" : "Pinned"}
                        </span>
                      )}
                      {t.locked && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-off-white px-2 py-0.5 text-xs font-bold text-navy border">
                          <Lock className="h-3 w-3" /> {ar ? "مغلق" : "Locked"}
                        </span>
                      )}
                      <h3 className="font-bold text-base text-navy group-hover:text-gold transition-colors">
                        {t.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      {renderRoleBadge(t.author_role, t.author_addons, t.author_class_roles)}
                      <span className="rounded-full bg-off-white px-2.5 py-0.5 text-xs font-semibold text-navy border">
                        {t.reply_count || 0} {ar ? "ردود" : "replies"}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 line-clamp-2 text-xs text-gray-text leading-relaxed">
                    {t.body}
                  </p>

                  <div className="mt-4 flex items-center justify-between text-[11px] text-gray-text border-t pt-2">
                    <span>{ar ? `الكاتب: ${t.author_name}` : `By: ${t.author_name}`}</span>
                    <span>{new Date(t.created_at).toLocaleDateString(ar ? "ar-IQ" : "en-US")}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* New Thread Modal */}
      {newThreadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-3xl border-2 border-gold/60 bg-card p-6 shadow-2xl text-navy">
            <h2 className="text-xl font-bold border-b pb-3 text-navy">
              {ar ? "نشر موضوع جديد" : "Post New Thread"}
            </h2>

            <form onSubmit={handleCreateThread} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "القسم" : "Category"}
                </label>
                <select
                  value={newCatId}
                  onChange={(e) => setNewCatId(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                >
                  <option value="">{ar ? "عام" : "General"}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {ar ? c.name_ar : c.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "عنوان الموضوع" : "Title"}
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "نص الموضوع" : "Content"}
                </label>
                <textarea
                  rows={5}
                  required
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setNewThreadOpen(false)}
                  className="rounded-xl border px-4 py-2 text-sm font-semibold hover:bg-off-white"
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-navy px-5 py-2 text-sm font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
                >
                  {loading ? (ar ? "جارٍ النشر…" : "Publishing…") : ar ? "نشر الموضوع" : "Publish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Category Modal */}
      {newCatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border-2 border-gold/60 bg-card p-6 shadow-2xl text-navy">
            <h2 className="text-xl font-bold border-b pb-3 text-navy">
              {ar ? "إضافة قسم جديد في المنتدى" : "Create New Forum Category"}
            </h2>

            <form onSubmit={handleCreateCategory} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "اسم القسم (عربي)" : "Category Name (Arabic)"}
                </label>
                <input
                  type="text"
                  required
                  value={catNameAr}
                  onChange={(e) => setCatNameAr(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "اسم القسم (إنجليزي)" : "Category Name (English)"}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={catNameEn}
                  onChange={(e) => setCatNameEn(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {ar ? "الوصف" : "Description"}
                </label>
                <textarea
                  rows={2}
                  value={catDescAr}
                  onChange={(e) => setCatDescAr(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm text-navy resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setNewCatOpen(false)}
                  className="rounded-xl border px-4 py-2 text-sm font-semibold hover:bg-off-white"
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-navy px-5 py-2 text-sm font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
                >
                  {loading ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? "إنشاء القسم" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Forum Rules Modal (Editable by Principal & Developer) */}
      {rulesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border-2 border-gold/60 bg-card p-6 shadow-2xl text-navy">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-3">
                <BookOpen className="h-6 w-6 text-gold" />
                <h2 className="text-xl font-bold text-navy">
                  {ar ? "قواعد المنتدى المدرسي" : "School Forum Rules"}
                </h2>
              </div>
              {isModerator && !editingRules && (
                <button
                  type="button"
                  onClick={() => setEditingRules(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-gold px-3 py-1 text-xs font-bold text-navy hover:bg-gold/20"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  {ar ? "تعديل القواعد" : "Edit Rules"}
                </button>
              )}
            </div>

            {editingRules ? (
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {ar ? "القواعد (بالعربية)" : "Rules (Arabic)"}
                  </label>
                  <textarea
                    rows={5}
                    value={forumRulesAr}
                    onChange={(e) => setForumRulesAr(e.target.value)}
                    className="w-full rounded-xl border bg-background p-2.5 text-xs text-navy"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {ar ? "القواعد (بالإنجليزية)" : "Rules (English)"}
                  </label>
                  <textarea
                    rows={4}
                    dir="ltr"
                    value={forumRulesEn}
                    onChange={(e) => setForumRulesEn(e.target.value)}
                    className="w-full rounded-xl border bg-background p-2.5 text-xs text-navy"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingRules(false)}
                    className="rounded-xl border px-4 py-1.5 text-xs font-semibold"
                  >
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveForumRules()}
                    disabled={loading}
                    className="rounded-xl bg-navy px-4 py-1.5 text-xs font-bold text-gold"
                  >
                    {ar ? "حفظ القواعد" : "Save Rules"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-navy">
                {ar ? forumRulesAr : forumRulesEn || forumRulesAr}
              </div>
            )}

            <div className="flex justify-end border-t pt-4 mt-6">
              <button
                type="button"
                onClick={() => {
                  setEditingRules(false);
                  setRulesOpen(false);
                }}
                className="rounded-xl bg-navy px-6 py-2 text-sm font-semibold text-primary-foreground hover:bg-gold hover:text-navy transition-colors"
              >
                {ar ? "إغلاق" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
