import { Link, createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Edit2,
  FileText,
  Loader2,
  Lock,
  Mail,
  Plus,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { subjectQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n/context";
import { langOf, seo } from "@/lib/seo";
import { Markdown, excerpt } from "@/components/site/Markdown";
import { EmptyState } from "@/components/site/ui";
import { iconFor } from "@/components/site/icons";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { useSession } from "@/lib/auth";
import { ResourceDownload } from "@/components/site/ResourceDownload";
import { isRealImage } from "@/lib/site";
import { resolveAuthToken, schoolApiGet, schoolApiPost, uploadQuickImage } from "@/lib/quick-api";
import { ClassChatBox } from "@/components/site/ClassChatBox";

export const Route = createFileRoute("/$lang/subjects/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(subjectQuery(params.id)),
  head: ({ params, loaderData }) => {
    const ar = langOf(params.lang) === "ar";
    if (!loaderData || !loaderData.subject) {
      return seo(
        params.lang,
        ar ? "المادة غير موجودة" : "Subject not found",
        ar ? "المادة غير موجودة" : "Subject not found",
      );
    }
    const s = loaderData.subject;
    const name = ar ? s.name_ar : s.name_en || s.name_ar;
    const cls = s.class ? (ar ? s.class.name_ar : s.class.name_en || s.class.name_ar) : "";
    const desc = excerpt((ar ? s.description_ar : s.description_en) || s.description_ar, 150);
    return seo(params.lang, cls ? `${name} — ${cls}` : name, desc || name);
  },
  component: SubjectPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function SubjectPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(subjectQuery(id));
  const s = data?.subject;
  const homework = data?.homework || [];
  const resources = data?.resources || [];
  const posts = data?.posts || [];
  const { t, tr, lang, date, n } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const queryClient = useQueryClient();

  const [canManage, setCanManage] = useState(false);
  const [showPostForm, setShowPostForm] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postPhotos, setPostPhotos] = useState<{ url: string; caption: string }[]>([]);
  const [photoCaption, setPhotoCaption] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingPost, setSavingPost] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!s?.class?.id || !session) {
      setCanManage(false);
      return;
    }
    const token = resolveAuthToken(session);
    void schoolApiGet("class_meta", { classId: s.class.id }, token || undefined)
      .then((res) => setCanManage(Boolean(res.canManage)))
      .catch(() => setCanManage(false));
  }, [s?.class?.id, session]);

  if (!s) {
    return (
      <div className="container-page py-20 text-center max-w-xl space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold bg-navy text-gold">
          <BookOpen className="h-8 w-8" />
        </div>
        <h1 className="text-3xl font-bold text-navy">
          {ar ? "المادة غير موجودة" : "Subject Not Found"}
        </h1>
        <Link
          to="/$lang/grades"
          params={{ lang }}
          className="inline-flex items-center gap-2 rounded-full bg-navy px-6 py-2.5 text-sm font-bold text-gold hover:bg-deep"
        >
          <ArrowLeft className="h-4 w-4 flip-rtl" />
          {ar ? "العودة إلى الصفوف" : "Back to Grades"}
        </Link>
      </div>
    );
  }

  const Icon = iconFor(s.icon);
  const teacher = s.teacher;

  const handleUploadPhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const token = resolveAuthToken(session);
      const url = await uploadQuickImage(file, token);
      setPostPhotos((prev) => [...prev, { url, caption: photoCaption.trim() }]);
      setPhotoCaption("");
      toast.success(ar ? "تم إرفاق الصورة" : "Photo attached");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل رفع الصورة" : "Photo upload failed"));
    } finally {
      setUploadingPhoto(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSavePost = async (e: FormEvent) => {
    e.preventDefault();
    if (!s.class?.id) return;
    setSavingPost(true);
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        {
          action: "save_subject_post",
          id: editingPostId || undefined,
          classId: s.class.id,
          subjectId: s.id,
          titleAr: postTitle.trim() || tr(s, "name"),
          titleEn: postTitle.trim() || tr(s, "name"),
          bodyAr: postBody.trim(),
          bodyEn: postBody.trim(),
          photos: postPhotos,
        },
        token,
      );
      toast.success(ar ? "تم حفظ المنشور بنجاح" : "Post saved");
      setEditingPostId(null);
      setPostTitle("");
      setPostBody("");
      setPostPhotos([]);
      setShowPostForm(false);
      await queryClient.invalidateQueries({ queryKey: ["subject", id] });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحفظ" : "Save failed"));
    } finally {
      setSavingPost(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!s.class?.id) return;
    if (!window.confirm(ar ? "هل تريد حذف هذا المنشور نهائياً؟" : "Delete this post?")) return;
    try {
      const token = resolveAuthToken(session);
      await schoolApiPost(
        { action: "delete_subject_post", postId, classId: s.class.id, subjectId: s.id },
        token,
      );
      toast.success(ar ? "تم حذف المنشور" : "Post deleted");
      await queryClient.invalidateQueries({ queryKey: ["subject", id] });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحذف" : "Delete failed"));
    }
  };

  return (
    <>
      <section className="border-b bg-off-white">
        <div className="container-page grid items-center gap-8 py-10 md:grid-cols-[1fr_auto] md:py-14">
          <div>
            {s.class && (
              <Link
                to="/$lang/classes/$class"
                params={{ lang, class: s.class.slug }}
                className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline"
              >
                <ArrowLeft className="h-4 w-4 flip-rtl" aria-hidden /> {tr(s.class, "name")}
              </Link>
            )}
            <h1 className="gold-underline text-3xl md:text-4xl">{tr(s, "name")}</h1>
            <ul className="mt-5 flex flex-wrap gap-2 text-sm">
              {tr(s, "teacher_name") && (
                <li className="rounded-full bg-background px-3 py-1 font-semibold text-navy">
                  {t("common.teacher")}: {tr(s, "teacher_name")}
                </li>
              )}
              {s.weekly_hours != null && (
                <li className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1 font-semibold text-navy">
                  <Clock className="h-4 w-4 text-gold" aria-hidden /> {n(s.weekly_hours)}{" "}
                  {t("common.hoursWeek")}
                </li>
              )}
            </ul>
          </div>
          <div className="mx-auto flex h-40 w-40 items-center justify-center overflow-hidden rounded-full bg-navy text-gold md:h-48 md:w-48">
            {isRealImage(s.image_url) ? (
              <img
                src={s.image_url!}
                alt={tr(s, "alt") || tr(s, "name")}
                className="h-full w-full object-cover"
              />
            ) : (
              <Icon className="h-16 w-16" aria-hidden />
            )}
          </div>
        </div>
      </section>

      <div className="container-page grid gap-12 py-10 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-12">
          {tr(s, "description") && (
            <section>
              <h2 className="gold-underline mb-4 text-2xl">{t("subject.about")}</h2>
              <Markdown source={tr(s, "description")} />
            </section>
          )}

          {/* Subject Posts (Text & Photos with Captions, Teacher Name & Date) */}
          <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="gold-underline text-2xl">
                {ar ? "منشورات المادة والدروس" : "Subject Posts"}
              </h2>
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPostId(null);
                    setPostTitle("");
                    setPostBody("");
                    setPostPhotos([]);
                    setShowPostForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-xs font-bold text-gold hover:bg-deep"
                >
                  <Plus className="h-4 w-4" />
                  {ar ? "إضافة منشور جديد" : "New Subject Post"}
                </button>
              )}
            </div>

            {canManage && showPostForm && (
              <form
                onSubmit={handleSavePost}
                className="mb-6 space-y-3 rounded-2xl border-2 border-gold/60 bg-off-white p-5"
              >
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder={ar ? "عنوان المنشور أو الدرس" : "Post title"}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm font-bold"
                />
                <textarea
                  rows={4}
                  required
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  placeholder={ar ? "اكتب نص الدرس أو التوجيه للطلبة…" : "Write post text…"}
                  className="w-full rounded-xl border bg-background p-3 text-sm"
                />
                <div className="rounded-xl border bg-background p-3 space-y-2">
                  <p className="text-xs font-bold text-navy">
                    {ar ? "إرفاق صورة مع وصف (اختياري)" : "Attach Photo with Caption (optional)"}
                  </p>
                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      type="text"
                      value={photoCaption}
                      onChange={(e) => setPhotoCaption(e.target.value)}
                      placeholder={ar ? "وصف الصورة (Caption)" : "Photo caption"}
                      className="flex-1 min-w-[180px] rounded-lg border px-2.5 py-1.5 text-xs"
                    />
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handleUploadPhoto(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-gold"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {ar ? "رفع صورة" : "Upload Photo"}
                    </button>
                  </div>
                  {postPhotos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                      {postPhotos.map((ph, idx) => (
                        <div key={idx} className="relative rounded-lg border p-1 bg-off-white">
                          <img
                            src={ph.url}
                            alt={ph.caption}
                            className="h-24 w-full rounded object-cover"
                          />
                          {ph.caption && <p className="text-[11px] mt-1 truncate">{ph.caption}</p>}
                          <button
                            type="button"
                            onClick={() =>
                              setPostPhotos((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="absolute top-1 end-1 rounded-full bg-destructive p-1 text-white"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingPost}
                    className="rounded-xl bg-gold px-5 py-2 text-sm font-bold text-navy hover:opacity-90 disabled:opacity-50"
                  >
                    {savingPost
                      ? "…"
                      : editingPostId
                        ? ar
                          ? "تحديث"
                          : "Update"
                        : ar
                          ? "نشر"
                          : "Publish"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPostForm(false)}
                    className="rounded-xl border px-4 py-2 text-xs font-bold text-navy"
                  >
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                </div>
              </form>
            )}

            {posts.length === 0 ? (
              <EmptyState>
                {ar ? "لا توجد منشورات في هذه المادة بعد." : "No subject posts yet."}
              </EmptyState>
            ) : (
              <ul className="space-y-4">
                {posts.map((p: any) => (
                  <li key={p.id} className="rounded-2xl border bg-card p-5 shadow-soft space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-2">
                        {p.author_name && (
                          <span className="font-bold text-navy">{p.author_name}</span>
                        )}
                        <span>·</span>
                        <time dateTime={p.published_at}>{date(p.published_at)}</time>
                      </div>
                      {canManage && (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPostId(p.id);
                              setPostTitle(p.title_ar || "");
                              setPostBody(p.body_ar || "");
                              setPostPhotos(Array.isArray(p.photos) ? p.photos : []);
                              setShowPostForm(true);
                            }}
                            className="rounded-full p-1 text-navy hover:bg-gold/20"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePost(p.id)}
                            className="rounded-full p-1 text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-navy">{tr(p, "title")}</h3>
                    <Markdown source={tr(p, "body")} />
                    {Array.isArray(p.photos) && p.photos.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2 pt-2">
                        {p.photos.map((ph: any, idx: number) => (
                          <figure
                            key={idx}
                            className="overflow-hidden rounded-2xl border bg-off-white"
                          >
                            <img
                              src={ph.url}
                              alt={ph.caption || tr(p, "title")}
                              className="w-full max-h-72 object-cover"
                            />
                            {ph.caption && (
                              <figcaption className="p-2.5 text-xs font-medium text-navy">
                                {ph.caption}
                              </figcaption>
                            )}
                          </figure>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Per-Subject Chat with independent Typing ON/OFF Control */}
          {s.class?.id && (
            <ClassChatBox
              classId={s.class.id}
              subjectId={s.id}
              titleAr={`محادثة مادة ${tr(s, "name")}`}
              titleEn={`${tr(s, "name")} Chat`}
            />
          )}

          {homework.length > 0 && (
            <section>
              <h2 className="gold-underline mb-5 text-2xl">{t("subject.homework")}</h2>
              <ul className="space-y-4">
                {homework.map((h) => (
                  <li key={h.id} className="rounded-2xl border bg-card p-5 shadow-soft">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg">{tr(h, "title")}</h3>
                      {h.due_date && (
                        <span className="rounded-full bg-light-gold px-3 py-0.5 text-xs font-semibold text-navy">
                          {t("subject.due")}: <time dateTime={h.due_date}>{date(h.due_date)}</time>
                        </span>
                      )}
                    </div>
                    <Markdown source={tr(h, "body")} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-8">
          {teacher && (
            <section className="rounded-2xl border bg-off-white p-6">
              <h2 className="mb-4 text-lg">{t("subject.teacherInfo")}</h2>
              <div className="flex items-center gap-4">
                {isRealImage(teacher.photo_url) ? (
                  <img
                    src={teacher.photo_url!}
                    alt=""
                    className="h-16 w-16 rounded-full border-2 border-gold bg-navy object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-gold bg-navy text-gold">
                    <UserRound className="h-7 w-7" aria-hidden />
                  </div>
                )}
                <div>
                  <p className="font-serif text-lg font-bold text-navy">{tr(teacher, "name")}</p>
                  <p className="text-sm">{tr(teacher, "title")}</p>
                </div>
              </div>
              {tr(teacher, "bio") && <p className="mt-4 text-sm">{tr(teacher, "bio")}</p>}
              {teacher.email && (
                <a
                  href={`mailto:${teacher.email}`}
                  dir="ltr"
                  className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-navy underline decoration-gold underline-offset-4"
                >
                  <Mail className="h-4 w-4" aria-hidden /> {teacher.email}
                </a>
              )}
            </section>
          )}

          <section>
            <h2 className="gold-underline mb-4 text-lg">{t("subject.resources")}</h2>
            {resources.length === 0 ? (
              <p className="text-sm">{t("subject.noResources")}</p>
            ) : (
              <>
                {!session && (
                  <p className="mb-3 flex items-start gap-2 rounded-xl bg-off-white p-3 text-sm">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-navy" aria-hidden />{" "}
                    {t("subject.filesPrivate")}
                  </p>
                )}
                <ul className="divide-y rounded-2xl border bg-card">
                  {resources.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 p-4">
                      <FileText className="h-5 w-5 shrink-0 text-gold" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-navy">
                          {tr(r, "title") || r.file_name}
                        </p>
                        <p className="text-xs" dir="ltr">
                          {r.file_name} · {n(Math.max(1, Math.round(r.size_bytes / 1024)))} KB
                        </p>
                      </div>
                      {session ? (
                        <ResourceDownload id={r.id} />
                      ) : (
                        <Link
                          to="/$lang/auth"
                          params={{ lang }}
                          search={{ mode: "signin" }}
                          className="text-xs font-semibold text-navy underline"
                        >
                          {t("nav.signin")}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
