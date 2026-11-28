import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Edit2, ImagePlus, Loader2, Lock, Pin, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useMe, useSession } from "@/lib/auth";
import { useI18n } from "@/lib/i18n/context";
import { pageSeo } from "@/lib/seo";
import { homeQuery } from "@/lib/queries";
import { resolveAuthToken, schoolApiGet, schoolApiPost, uploadQuickImage } from "@/lib/quick-api";
import { isRealImage } from "@/lib/site";
import { EmptyState, PageHeader } from "@/components/site/ui";
import { CardGridSkeleton, LoadErrorState } from "@/components/site/LoadingUI";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

type Kind = "all" | "news" | "announcement";

export const Route = createFileRoute("/$lang/news/")({
  validateSearch: (s: Record<string, unknown>): { kind?: Kind } => ({
    kind: s.kind === "news" || s.kind === "announcement" ? s.kind : undefined,
  }),
  head: (ctx) => pageSeo(ctx, "news"),
  component: NewsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function NewsPage() {
  const { kind = "all" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const { t, tr, date, lang } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const { data: me } = useMe();

  const roles = me?.roles || [];
  const isVerified = Boolean(session && (me?.status === "approved" || (roles && roles.length > 0)));
  const isPrinOrDev = Boolean(
    roles.includes("developer" as any) ||
    roles.includes("deputy" as any) ||
    roles.includes("principal" as any),
  );
  const canPost = Boolean(
    isVerified &&
    (isPrinOrDev ||
      roles.includes("teacher" as any) ||
      roles.includes("homeroom_teacher" as any) ||
      roles.includes("admin_staff" as any)),
  );
  const token = resolveAuthToken(session);

  const {
    data: newsRes,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["school-news", session?.user?.id || "guest", token],
    enabled: Boolean(session && isVerified),
    staleTime: 0,
    queryFn: () => schoolApiGet("news", {}, token),
  });

  const posts: any[] =
    isVerified && newsRes?.authorized && Array.isArray(newsRes.posts) ? newsRes.posts : [];

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [postKind, setPostKind] = useState<"news" | "announcement">("news");
  const [publishedAt, setPublishedAt] = useState(todayIsoDate());
  const [photos, setPhotos] = useState<string[]>([]);
  const [pinned, setPinned] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitleAr("");
    setTitleEn("");
    setBodyAr("");
    setBodyEn("");
    setPostKind("news");
    setPublishedAt(todayIsoDate());
    setPhotos([]);
    setPinned(false);
    setFormOpen(false);
  };

  const openEdit = (p: any) => {
    setEditingId(p.id);
    setTitleAr(p.title_ar || "");
    setTitleEn(p.title_en || "");
    setBodyAr(p.body_ar || "");
    setBodyEn(p.body_en || "");
    setPostKind(p.kind === "announcement" ? "announcement" : "news");
    setPublishedAt(p.published_at ? String(p.published_at).slice(0, 10) : todayIsoDate());
    setPhotos(Array.isArray(p.photos) ? p.photos.filter(isRealImage) : []);
    setPinned(Boolean(p.pinned));
    setFormOpen(true);
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadQuickImage(file, token);
        urls.push(url);
      }
      setPhotos((prev) => [...prev, ...urls]);
      toast.success(ar ? "تم رفع الصورة" : "Photo uploaded");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل رفع الصورة" : "Photo upload failed"));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !bodyAr.trim()) return;
    setSaving(true);
    try {
      const isoDate = publishedAt ? `${publishedAt}T12:00:00.000Z` : new Date().toISOString();
      await schoolApiPost(
        {
          action: "save_news",
          id: editingId || undefined,
          titleAr: titleAr.trim(),
          titleEn: titleEn.trim() || titleAr.trim(),
          bodyAr: bodyAr.trim(),
          bodyEn: bodyEn.trim() || bodyAr.trim(),
          kind: postKind,
          publishedAt: isoDate,
          photos,
          pinned: isPrinOrDev ? pinned : false,
        },
        token,
      );
      toast.success(ar ? "تم حفظ الخبر في قاعدة البيانات" : "News saved to database");
      resetForm();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["school-news"] }),
        queryClient.invalidateQueries({ queryKey: homeQuery.queryKey }),
      ]);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ الخبر" : "Failed to save post"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (postId: string) => {
    setSaving(true);
    try {
      await schoolApiPost({ action: "delete_news", postId }, token);
      toast.success(ar ? "تم حذف الخبر" : "Post deleted");
      setConfirmDeleteId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["school-news"] }),
        queryClient.invalidateQueries({ queryKey: homeQuery.queryKey }),
      ]);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحذف" : "Delete failed"));
    } finally {
      setSaving(false);
    }
  };

  const canModifyPost = (p: any) => {
    if (!canPost) return false;
    if (isPrinOrDev) return true;
    if (me?.id && p.author_id && p.author_id === me.id) return true;
    if (me?.email && p.author_email && p.author_email.toLowerCase() === me.email.toLowerCase()) {
      return true;
    }
    return false;
  };

  const items = kind === "all" ? posts : posts.filter((p) => p.kind === kind);
  const tabs: { id: Kind; label: string }[] = [
    { id: "all", label: t("news.all") },
    { id: "news", label: t("news.news") },
    { id: "announcement", label: t("news.announcement") },
  ];

  return (
    <>
      <PageHeader title={t("news.title")} intro={t("news.intro")} />
      <div className="container-page py-10">
        {!session || !isVerified ? (
          <div className="mx-auto max-w-xl rounded-3xl border-2 border-gold/60 bg-off-white p-8 text-center shadow-soft">
            <Lock className="mx-auto mb-3 h-8 w-8 text-navy" aria-hidden />
            <h2 className="font-serif text-xl font-bold text-navy">
              {ar ? "أخبار المدرسة للأعضاء المعتمدين فقط" : "Verified Members Only"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {!session
                ? ar
                  ? "يرجى تسجيل الدخول بحساب مدرسي معتمد لقراءة أخبار المدرسة وإعلاناتها."
                  : "Please sign in with an approved school account to view school news."
                : ar
                  ? "حسابك بانتظار اعتماد إدارة المدرسة للوصول إلى الأخبار."
                  : "Your account is pending school approval before reading news."}
            </p>
            {!session && (
              <Link
                to="/$lang/auth"
                params={{ lang }}
                search={{ mode: "signin" }}
                className="mt-5 inline-flex items-center rounded-full bg-navy px-6 py-2.5 text-sm font-bold text-gold hover:bg-deep"
              >
                {t("auth.signin")}
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
              <div role="tablist" className="flex flex-wrap gap-2">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={kind === tab.id}
                    onClick={() =>
                      void navigate({ search: { kind: tab.id === "all" ? undefined : tab.id } })
                    }
                    className={`rounded-full px-4 py-2 text-sm font-semibold ${kind === tab.id ? "bg-navy text-primary-foreground" : "border text-navy hover:border-navy"}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {canPost && (
                <button
                  type="button"
                  onClick={() => {
                    if (formOpen) resetForm();
                    else setFormOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-bold text-gold hover:bg-deep"
                >
                  {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {formOpen ? (ar ? "إلغاء" : "Cancel") : ar ? "+ نشر خبر جديد" : "+ Post News"}
                </button>
              )}
            </div>

            {formOpen && canPost && (
              <form
                onSubmit={handleSave}
                className="mb-10 space-y-4 rounded-3xl border-2 border-gold/60 bg-off-white p-6 shadow-soft"
              >
                <h2 className="font-serif text-xl font-bold text-navy">
                  {editingId
                    ? ar
                      ? "تعديل الخبر"
                      : "Edit News Post"
                    : ar
                      ? "نشر خبر أو إعلان جديد"
                      : "Publish News or Announcement"}
                </h2>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "العنوان (عربي) *" : "Title (Arabic) *"}
                    </label>
                    <input
                      type="text"
                      required
                      value={titleAr}
                      onChange={(e) => setTitleAr(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "العنوان (إنجليزي - اختياري)" : "Title (English - optional)"}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={titleEn}
                      onChange={(e) => setTitleEn(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "التصنيف" : "Type"}
                    </label>
                    <select
                      value={postKind}
                      onChange={(e) =>
                        setPostKind(e.target.value === "announcement" ? "announcement" : "news")
                      }
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    >
                      <option value="news">{t("news.news")}</option>
                      <option value="announcement">{t("news.announcement")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "التاريخ" : "Date"}
                    </label>
                    <input
                      type="date"
                      value={publishedAt}
                      onChange={(e) => setPublishedAt(e.target.value)}
                      className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  {isPrinOrDev && (
                    <label className="flex items-center gap-2 pt-6 text-sm font-semibold text-navy">
                      <input
                        type="checkbox"
                        checked={pinned}
                        onChange={(e) => setPinned(e.target.checked)}
                      />
                      {ar ? "تثبيت الخبر" : "Pin post"}
                    </label>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "النص الكامل (عربي) *" : "Body Text (Arabic) *"}
                    </label>
                    <textarea
                      required
                      rows={5}
                      value={bodyAr}
                      onChange={(e) => setBodyAr(e.target.value)}
                      className="w-full rounded-xl border bg-background p-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-navy">
                      {ar ? "النص (إنجليزي - اختياري)" : "Body Text (English - optional)"}
                    </label>
                    <textarea
                      rows={5}
                      dir="ltr"
                      value={bodyEn}
                      onChange={(e) => setBodyEn(e.target.value)}
                      className="w-full rounded-xl border bg-background p-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold text-navy">
                    {ar ? "صور مرفقة (اختياري)" : "Optional Photos"}
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-navy/40 bg-background px-4 py-2 text-xs font-bold text-navy hover:border-gold">
                      {uploading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ImagePlus className="h-4 w-4" />
                      )}
                      {ar ? "رفع صور" : "Upload Photos"}
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="sr-only"
                        disabled={uploading}
                        onChange={(e) => void handlePhotoUpload(e.target.files)}
                      />
                    </label>
                    {photos.map((url, idx) => (
                      <div
                        key={url + idx}
                        className="relative h-16 w-16 overflow-hidden rounded-xl border-2 border-gold"
                      >
                        <img src={url} alt="" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute end-0.5 top-0.5 rounded-full bg-navy/80 p-0.5 text-white hover:bg-destructive"
                          aria-label={ar ? "إزالة الصورة" : "Remove photo"}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border px-4 py-2 text-sm font-semibold text-navy"
                  >
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={saving || uploading}
                    className="inline-flex items-center gap-2 rounded-xl bg-navy px-6 py-2 text-sm font-bold text-gold hover:bg-deep disabled:opacity-50"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {ar ? "حفظ ونشر" : "Save & Publish"}
                  </button>
                </div>
              </form>
            )}

            {isLoading && posts.length === 0 ? (
              <CardGridSkeleton count={4} columns={2} />
            ) : isError ? (
              <LoadErrorState ar={ar} onRetry={() => void refetch()} />
            ) : items.length === 0 ? (
              <EmptyState>{ar ? "لا توجد أخبار بعد" : "No news yet"}</EmptyState>
            ) : (
              <ul className="stagger-grid grid gap-6 md:grid-cols-2">
                {items.map((p) => {
                  const postPhotos: string[] = Array.isArray(p.photos)
                    ? p.photos.filter(isRealImage)
                    : [];
                  const editable = canModifyPost(p);
                  return (
                    <li
                      key={p.id}
                      className="card-hover flex flex-col overflow-hidden rounded-2xl border bg-card shadow-soft"
                    >
                      {postPhotos[0] && (
                        <Link to="/$lang/news/$id" params={{ lang, id: p.id }}>
                          <img
                            src={postPhotos[0]}
                            alt={tr(p, "title")}
                            loading="lazy"
                            className="h-52 w-full object-cover"
                          />
                        </Link>
                      )}
                      <div className="flex flex-1 flex-col p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="rounded-full bg-navy px-2.5 py-0.5 font-semibold text-primary-foreground">
                              {p.kind === "announcement" ? t("news.announcement") : t("news.news")}
                            </span>
                            {p.pinned && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-light-gold px-2.5 py-0.5 font-semibold text-navy">
                                <Pin className="h-3 w-3" aria-hidden /> {t("common.pinned")}
                              </span>
                            )}
                            <time dateTime={p.published_at}>{date(p.published_at)}</time>
                            {p.author_name && (
                              <span className="text-muted-foreground">· {p.author_name}</span>
                            )}
                          </div>

                          {editable && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                className="rounded-lg border px-2.5 py-1 text-xs font-semibold text-navy hover:bg-off-white"
                                aria-label={ar ? "تعديل" : "Edit"}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              {confirmDeleteId === p.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleDelete(p.id)}
                                    className="rounded-lg bg-destructive px-2 py-1 text-[11px] font-bold text-white"
                                  >
                                    {ar ? "تأكيد الحذف" : "Confirm"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-lg border px-2 py-1 text-[11px]"
                                  >
                                    {ar ? "إلغاء" : "No"}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(p.id)}
                                  className="rounded-lg border px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
                                  aria-label={ar ? "حذف" : "Delete"}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <Link
                          to="/$lang/news/$id"
                          params={{ lang, id: p.id }}
                          className="mt-4 block"
                        >
                          <h2 className="text-xl font-bold text-navy hover:underline hover:decoration-gold">
                            {tr(p, "title")}
                          </h2>
                        </Link>
                        <p className="mt-2 flex-1 whitespace-pre-wrap text-sm text-navy/85">
                          {tr(p, "body")}
                        </p>
                        {postPhotos.length > 1 && (
                          <div className="mt-3 flex gap-2 overflow-x-auto">
                            {postPhotos.slice(1).map((imgUrl, idx) => (
                              <img
                                key={imgUrl + idx}
                                src={imgUrl}
                                alt=""
                                className="h-14 w-14 shrink-0 rounded-lg border object-cover"
                              />
                            ))}
                          </div>
                        )}
                        <Link
                          to="/$lang/news/$id"
                          params={{ lang, id: p.id }}
                          className="mt-4 inline-block text-sm font-semibold text-navy hover:underline"
                        >
                          {t("news.readMore")}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </>
  );
}
