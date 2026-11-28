import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Edit3, ImagePlus, Plus, Save, Trash2, X, ZoomIn } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, schoolApiGet, schoolApiPost, uploadQuickImage } from "@/lib/quick-api";
import { Markdown } from "./Markdown";
import { EmptyState, PageHeader } from "./ui";
import { GoldSpinner, LoadErrorState, PageSkeleton } from "./LoadingUI";

export interface CmsSection {
  id: string;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  image_url: string | null;
  caption_ar: string;
  caption_en: string;
  sort?: number;
}

interface CmsPageData {
  slug: string;
  page_title_ar: string;
  page_title_en: string;
  sections: CmsSection[];
  updated_at: string | null;
  updated_by_name: string | null;
}

const DEFAULT_META: Record<
  string,
  { titleAr: string; titleEn: string; emptyAr: string; emptyEn: string }
> = {
  about: {
    titleAr: "عن المدرسة",
    titleEn: "About the School",
    emptyAr: "لا يوجد محتوى مضاف عن المدرسة بعد.",
    emptyEn: "No content added yet.",
  },
  safety: {
    titleAr: "إجراءات السلامة",
    titleEn: "Safety Measures",
    emptyAr: "المحتوى قريباً.",
    emptyEn: "Content coming soon.",
  },
  privacy: {
    titleAr: "سياسة الخصوصية",
    titleEn: "Privacy Policy",
    emptyAr: "المحتوى قريباً.",
    emptyEn: "Content coming soon.",
  },
};

function pickLang(ar: boolean, valAr?: string | null, valEn?: string | null): string {
  const a = (valAr || "").trim();
  const e = (valEn || "").trim();
  return ar ? a || e : e || a;
}

/** Publicly viewable, bilingual, Principal/Developer-editable content page (about, safety, privacy). */
export function ContentPage({ slug, showUpdated }: { slug: string; showUpdated?: boolean }) {
  const { lang, t, date } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const { data: me } = useMe();
  const queryClient = useQueryClient();

  const roles = me?.roles || [];
  const canEdit = Boolean(
    session &&
    (roles.includes("developer" as any) ||
      roles.includes("deputy" as any) ||
      roles.includes("principal" as any) ||
      me?.role === "developer" ||
      me?.role === "deputy" ||
      me?.role === "principal"),
  );
  const token = resolveAuthToken(session);

  const meta = DEFAULT_META[slug] || {
    titleAr: slug,
    titleEn: slug,
    emptyAr: "المحتوى قريباً.",
    emptyEn: "Content coming soon.",
  };

  const {
    data: page,
    isLoading,
    isError,
    refetch,
  } = useQuery<CmsPageData>({
    queryKey: ["cms-page", slug],
    staleTime: 0,
    queryFn: () => schoolApiGet("cms_page", { slug }),
  });

  const [editing, setEditing] = useState(false);
  const [draftTitleAr, setDraftTitleAr] = useState("");
  const [draftTitleEn, setDraftTitleEn] = useState("");
  const [draftSections, setDraftSections] = useState<CmsSection[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{ url: string; caption: string } | null>(null);

  const startEditing = () => {
    setDraftTitleAr(page?.page_title_ar || "");
    setDraftTitleEn(page?.page_title_en || "");
    setDraftSections(
      (page?.sections || []).map((s, idx) => ({
        id: s.id || `sec-${idx}-${Date.now()}`,
        title_ar: s.title_ar || "",
        title_en: s.title_en || "",
        body_ar: s.body_ar || "",
        body_en: s.body_en || "",
        image_url: s.image_url || null,
        caption_ar: s.caption_ar || "",
        caption_en: s.caption_en || "",
        sort: idx,
      })),
    );
    setConfirmDeleteId(null);
    setEditing(true);
  };

  useEffect(() => {
    if (!canEdit) return;
    const handler = () => {
      setEditing((prev) => {
        if (!prev) {
          setDraftTitleAr(page?.page_title_ar || "");
          setDraftTitleEn(page?.page_title_en || "");
          setDraftSections(
            (page?.sections || []).map((s, idx) => ({
              id: s.id || `sec-${idx}-${Date.now()}`,
              title_ar: s.title_ar || "",
              title_en: s.title_en || "",
              body_ar: s.body_ar || "",
              body_en: s.body_en || "",
              image_url: s.image_url || null,
              caption_ar: s.caption_ar || "",
              caption_en: s.caption_en || "",
              sort: idx,
            })),
          );
          return true;
        }
        return false;
      });
    };
    window.addEventListener("toggle-website-editor", handler);
    return () => window.removeEventListener("toggle-website-editor", handler);
  }, [canEdit, page]);

  const addSection = () => {
    setDraftSections((prev) => [
      ...prev,
      {
        id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title_ar: "",
        title_en: "",
        body_ar: "",
        body_en: "",
        image_url: null,
        caption_ar: "",
        caption_en: "",
        sort: prev.length,
      },
    ]);
  };

  const updateSection = (id: string, patch: Partial<CmsSection>) => {
    setDraftSections((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const moveSection = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draftSections.length) return;
    setDraftSections((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next.map((s, i) => ({ ...s, sort: i }));
    });
  };

  const removeSection = (id: string) => {
    setDraftSections((prev) => prev.filter((s) => s.id !== id));
    setConfirmDeleteId(null);
  };

  const handlePhotoUpload = async (id: string, file: File | null) => {
    if (!file) return;
    setUploadingId(id);
    try {
      const url = await uploadQuickImage(file, token);
      updateSection(id, { image_url: url });
      toast.success(ar ? "تم رفع الصورة" : "Photo uploaded");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل رفع الصورة" : "Photo upload failed"));
    } finally {
      setUploadingId(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await schoolApiPost(
        {
          action: "save_cms_page",
          slug,
          page_title_ar: draftTitleAr.trim(),
          page_title_en: draftTitleEn.trim(),
          sections: draftSections,
        },
        token,
      );
      await queryClient.invalidateQueries({ queryKey: ["cms-page", slug] });
      toast.success(ar ? "تم حفظ الصفحة بنجاح" : "Page saved");
      setEditing(false);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ الصفحة" : "Failed to save page"));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (isError) {
    return (
      <div className="container-page py-12">
        <LoadErrorState ar={ar} onRetry={() => void refetch()} />
      </div>
    );
  }

  const displayTitle =
    pickLang(ar, page?.page_title_ar, page?.page_title_en) || (ar ? meta.titleAr : meta.titleEn);
  const sections = page?.sections || [];

  return (
    <>
      <PageHeader title={displayTitle}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {showUpdated && page?.updated_at ? (
            <p className="text-sm text-white/80">
              {t("common.lastUpdated")}:{" "}
              <time dateTime={page.updated_at}>{date(page.updated_at)}</time>
              {page.updated_by_name ? ` — ${t("common.by")} ${page.updated_by_name}` : ""}
            </p>
          ) : (
            <span />
          )}
          {canEdit && !editing && (
            <button
              type="button"
              onClick={startEditing}
              className="btn-gold inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-bold"
            >
              <Edit3 className="h-4 w-4" />
              {ar ? "تعديل الصفحة" : "Edit Page"}
            </button>
          )}
        </div>
      </PageHeader>

      <div className="container-page py-10 md:py-14">
        {editing && canEdit ? (
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="rounded-xl border-2 border-[var(--gold)] bg-white p-5 shadow-md">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
                <h2 className="text-lg font-extrabold text-[var(--navy)]">
                  {ar ? "تعديل محتوى الصفحة" : "Edit Page Content"}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-white px-3.5 py-2 text-sm font-bold text-[var(--navy)]"
                  >
                    <X className="h-4 w-4" />
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving}
                    className="btn-gold inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-bold disabled:opacity-60"
                  >
                    {saving ? <GoldSpinner size="sm" /> : <Save className="h-4 w-4" />}
                    {ar ? "حفظ التغييرات" : "Save Changes"}
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--navy)]">
                    {ar ? "عنوان الصفحة (بالعربية)" : "Page Title (Arabic)"}
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draftTitleAr}
                    onChange={(e) => setDraftTitleAr(e.target.value)}
                    placeholder={meta.titleAr}
                    className="w-full rounded-md border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--navy)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--navy)]">
                    {ar ? "عنوان الصفحة (بالإنجليزية)" : "Page Title (English)"}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draftTitleEn}
                    onChange={(e) => setDraftTitleEn(e.target.value)}
                    placeholder={meta.titleEn}
                    className="w-full rounded-md border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--navy)]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {draftSections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-2">
                    <span className="text-xs font-extrabold text-[var(--navy)]">
                      {ar ? `القسم ${idx + 1}` : `Section ${idx + 1}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveSection(idx, -1)}
                        disabled={idx === 0}
                        title={ar ? "تحريك للأعلى" : "Move up"}
                        className="rounded border border-[var(--line)] bg-[var(--paper)] p-1.5 text-[var(--navy)] disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSection(idx, 1)}
                        disabled={idx === draftSections.length - 1}
                        title={ar ? "تحريك للأسفل" : "Move down"}
                        className="rounded border border-[var(--line)] bg-[var(--paper)] p-1.5 text-[var(--navy)] disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteId === sec.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => removeSection(sec.id)}
                            className="rounded bg-red-600 px-2.5 py-1 text-xs font-bold text-white"
                          >
                            {ar ? "تأكيد الحذف" : "Confirm"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded border border-[var(--line)] px-2 py-1 text-xs font-semibold text-[var(--navy)]"
                          >
                            {ar ? "إلغاء" : "Cancel"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(sec.id)}
                          title={ar ? "حذف القسم" : "Delete section"}
                          className="rounded border border-red-200 bg-red-50 p-1.5 text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--navy)]">
                        {ar ? "عنوان القسم (بالعربية)" : "Section Title (Arabic)"}
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={sec.title_ar}
                        onChange={(e) => updateSection(sec.id, { title_ar: e.target.value })}
                        className="w-full rounded-md border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--navy)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--navy)]">
                        {ar ? "عنوان القسم (بالإنجليزية)" : "Section Title (English)"}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={sec.title_en}
                        onChange={(e) => updateSection(sec.id, { title_en: e.target.value })}
                        className="w-full rounded-md border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--navy)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--navy)]">
                        {ar ? "المحتوى (بالعربية)" : "Content (Arabic)"}
                      </label>
                      <textarea
                        dir="rtl"
                        rows={4}
                        value={sec.body_ar}
                        onChange={(e) => updateSection(sec.id, { body_ar: e.target.value })}
                        className="w-full rounded-md border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--navy)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[var(--navy)]">
                        {ar ? "المحتوى (بالإنجليزية)" : "Content (English)"}
                      </label>
                      <textarea
                        dir="ltr"
                        rows={4}
                        value={sec.body_en}
                        onChange={(e) => updateSection(sec.id, { body_en: e.target.value })}
                        className="w-full rounded-md border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-sm text-[var(--navy)]"
                      />
                    </div>
                  </div>

                  {/* Optional photo + caption */}
                  <div className="mt-4 rounded-lg border border-dashed border-[var(--line)] bg-[var(--paper)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--navy)]">
                        {ar ? "صورة اختيارية للقسم" : "Optional Section Photo"}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--navy)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--navy)]">
                          {uploadingId === sec.id ? (
                            <GoldSpinner size="sm" />
                          ) : (
                            <ImagePlus className="h-3.5 w-3.5" />
                          )}
                          {sec.image_url
                            ? ar
                              ? "استبدال الصورة"
                              : "Replace Photo"
                            : ar
                              ? "رفع صورة"
                              : "Upload Photo"}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              void handlePhotoUpload(sec.id, e.target.files?.[0] || null);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {sec.image_url && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSection(sec.id, {
                                image_url: null,
                                caption_ar: "",
                                caption_en: "",
                              })
                            }
                            className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700"
                          >
                            {ar ? "حذف الصورة" : "Remove Photo"}
                          </button>
                        )}
                      </div>
                    </div>

                    {sec.image_url && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-[160px_1fr]">
                        <img
                          src={sec.image_url}
                          alt={pickLang(ar, sec.caption_ar, sec.caption_en) || ""}
                          className="h-28 w-full rounded-md border border-[var(--line)] object-cover"
                        />
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-[var(--navy)]">
                              {ar ? "وصف الصورة (بالعربية)" : "Photo Caption (Arabic)"}
                            </label>
                            <input
                              type="text"
                              dir="rtl"
                              value={sec.caption_ar}
                              onChange={(e) =>
                                updateSection(sec.id, { caption_ar: e.target.value })
                              }
                              className="w-full rounded-md border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs text-[var(--navy)]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-bold text-[var(--navy)]">
                              {ar ? "وصف الصورة (بالإنجليزية)" : "Photo Caption (English)"}
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={sec.caption_en}
                              onChange={(e) =>
                                updateSection(sec.id, { caption_en: e.target.value })
                              }
                              className="w-full rounded-md border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs text-[var(--navy)]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={addSection}
                className="inline-flex items-center gap-2 rounded-md border-2 border-dashed border-[var(--navy)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--navy)]"
              >
                <Plus className="h-4 w-4" />
                {ar ? "إضافة قسم جديد" : "Add Section"}
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="btn-gold inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-bold disabled:opacity-60"
              >
                {saving ? <GoldSpinner size="sm" /> : <Save className="h-4 w-4" />}
                {ar ? "حفظ الصفحة" : "Save Page"}
              </button>
            </div>
          </div>
        ) : sections.length === 0 ? (
          <div className="mx-auto max-w-3xl">
            <EmptyState>
              <p className="text-base font-semibold text-[var(--navy)]">
                {ar ? meta.emptyAr : meta.emptyEn}
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    startEditing();
                    setDraftSections([
                      {
                        id: `sec-${Date.now()}`,
                        title_ar: "",
                        title_en: "",
                        body_ar: "",
                        body_en: "",
                        image_url: null,
                        caption_ar: "",
                        caption_en: "",
                        sort: 0,
                      },
                    ]);
                  }}
                  className="btn-gold mt-4 inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-bold"
                >
                  <Plus className="h-4 w-4" />
                  {ar ? "إضافة محتوى الآن" : "Add Content Now"}
                </button>
              )}
            </EmptyState>
          </div>
        ) : (
          <article className="stagger-grid mx-auto max-w-3xl space-y-6">
            {sections.map((sec) => {
              const title = pickLang(ar, sec.title_ar, sec.title_en);
              const body = pickLang(ar, sec.body_ar, sec.body_en);
              const caption = pickLang(ar, sec.caption_ar, sec.caption_en);
              return (
                <section
                  key={sec.id}
                  className="card-hover rounded-xl border border-[var(--line)] bg-white p-6 shadow-sm"
                >
                  {title && (
                    <h2 className="mb-3 text-xl font-extrabold text-[var(--navy)]">{title}</h2>
                  )}
                  {body && (
                    <div className="prose-school text-[var(--ink-soft)]">
                      <Markdown source={body} />
                    </div>
                  )}
                  {sec.image_url && (
                    <figure className="mt-4">
                      <button
                        type="button"
                        onClick={() => setZoomPhoto({ url: sec.image_url!, caption })}
                        className="group relative block w-full overflow-hidden rounded-lg border border-[var(--line)] text-start"
                      >
                        <img
                          src={sec.image_url}
                          alt={caption || title || displayTitle}
                          className="max-h-[420px] w-full object-cover"
                        />
                        <span className="absolute end-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[var(--navy)]/85 px-2.5 py-1 text-xs font-bold text-white">
                          <ZoomIn className="h-3.5 w-3.5 text-[var(--gold)]" />
                          {ar ? "تكبير" : "Zoom"}
                        </span>
                      </button>
                      {caption && (
                        <figcaption className="mt-2 text-xs font-medium text-[var(--ink-muted)]">
                          {caption}
                        </figcaption>
                      )}
                    </figure>
                  )}
                </section>
              );
            })}
          </article>
        )}
      </div>

      {/* Photo lightbox */}
      {zoomPhoto && (
        <div
          className="sheet-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="sheet-panel relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              aria-label={ar ? "إغلاق" : "Close"}
              className="absolute end-3 top-3 z-10 rounded-full bg-[var(--navy)] p-2 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={zoomPhoto.url}
              alt={zoomPhoto.caption}
              className="max-h-[78vh] w-auto rounded-lg object-contain"
            />
            {zoomPhoto.caption && (
              <p className="mt-2 px-2 text-center text-sm font-medium text-[var(--navy)]">
                {zoomPhoto.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
