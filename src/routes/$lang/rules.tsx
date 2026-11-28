import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Edit2,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import { pageSeo } from "@/lib/seo";
import { EmptyState, PageHeader } from "@/components/site/ui";
import { CardGridSkeleton, LoadErrorState } from "@/components/site/LoadingUI";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, schoolApiGet, schoolApiPost, uploadQuickImage } from "@/lib/quick-api";

interface RuleItem {
  id: string;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  images?: string[];
  image_url?: string;
  sort?: number;
}

export const Route = createFileRoute("/$lang/rules")({
  head: (ctx) => pageSeo(ctx, "rules"),
  component: RulesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function RulesPage() {
  const { lang, t } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const { data: me } = useMe();
  const queryClient = useQueryClient();

  const roles = me?.roles || [];
  const canEditRules = Boolean(
    session &&
    (roles.includes("developer" as any) ||
      roles.includes("deputy" as any) ||
      roles.includes("principal" as any)),
  );
  const token = resolveAuthToken(session);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["school-rules"],
    staleTime: 0,
    queryFn: () => schoolApiGet("rules"),
  });

  const rules: RuleItem[] = Array.isArray(data?.rules) ? data.rules : [];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [draftTitleAr, setDraftTitleAr] = useState("");
  const [draftTitleEn, setDraftTitleEn] = useState("");
  const [draftBodyAr, setDraftBodyAr] = useState("");
  const [draftBodyEn, setDraftBodyEn] = useState("");
  const [draftImages, setDraftImages] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getRuleImages = (r: RuleItem): string[] => {
    if (Array.isArray(r.images) && r.images.length > 0) return r.images.filter(Boolean);
    if (r.image_url) return [r.image_url];
    return [];
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingImages(true);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadQuickImage(file, token);
        uploaded.push(url);
      }
      setDraftImages((prev) => [...prev, ...uploaded]);
      toast.success(
        uploaded.length > 1
          ? ar
            ? `تم رفع ${uploaded.length} صور بنجاح`
            : `${uploaded.length} images uploaded`
          : ar
            ? "تم رفع الصورة بنجاح"
            : "Image uploaded",
      );
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل رفع الصورة" : "Image upload failed"));
    } finally {
      setUploadingImages(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const moveDraftImage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draftImages.length) return;
    setDraftImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeDraftImage = (index: number) => {
    setDraftImages((prev) => prev.filter((_, i) => i !== index));
  };

  const persistRules = async (nextRules: RuleItem[], successMsg: string) => {
    setSaving(true);
    try {
      await schoolApiPost({ action: "save_rules_list", rules: nextRules }, token);
      toast.success(successMsg);
      setEditingId(null);
      setAddingNew(false);
      setConfirmDeleteId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["school-rules"] }),
        queryClient.invalidateQueries({ queryKey: ["page", "rules"] }),
      ]);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ اللوائح" : "Failed to save rules"));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (r: RuleItem) => {
    setAddingNew(false);
    setEditingId(r.id);
    setDraftTitleAr(r.title_ar || "");
    setDraftTitleEn(r.title_en || "");
    setDraftBodyAr(r.body_ar || "");
    setDraftBodyEn(r.body_en || "");
    setDraftImages(getRuleImages(r));
  };

  const startAdd = () => {
    setEditingId(null);
    setAddingNew(true);
    setDraftTitleAr("");
    setDraftTitleEn("");
    setDraftBodyAr("");
    setDraftBodyEn("");
    setDraftImages([]);
  };

  const handleSaveRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!draftTitleAr.trim() && !draftBodyAr.trim() && draftImages.length === 0) {
      toast.error(
        ar
          ? "أدخل عنواناً أو نصاً أو أرفق صورة واحدة على الأقل."
          : "Enter text or attach at least one image.",
      );
      return;
    }
    if (addingNew) {
      const next: RuleItem[] = [
        ...rules,
        {
          id: `rule_${Date.now()}`,
          title_ar: draftTitleAr.trim(),
          title_en: draftTitleEn.trim() || draftTitleAr.trim(),
          body_ar: draftBodyAr.trim(),
          body_en: draftBodyEn.trim() || draftBodyAr.trim(),
          images: draftImages,
        },
      ];
      await persistRules(next, ar ? "تمت إضافة اللائحة وحفظها" : "Rule added and saved");
    } else if (editingId) {
      const next = rules.map((r) =>
        r.id === editingId
          ? {
              ...r,
              title_ar: draftTitleAr.trim(),
              title_en: draftTitleEn.trim() || draftTitleAr.trim(),
              body_ar: draftBodyAr.trim(),
              body_en: draftBodyEn.trim() || draftBodyAr.trim(),
              images: draftImages,
            }
          : r,
      );
      await persistRules(next, ar ? "تم تحديث اللائحة وحفظها" : "Rule updated and saved");
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= rules.length) return;
    const copy = [...rules];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    await persistRules(copy, ar ? "تم حفظ الترتيب الجديد" : "Order updated and saved");
  };

  const handleDelete = async (id: string) => {
    const next = rules.filter((r) => r.id !== id);
    await persistRules(next, ar ? "تم حذف اللائحة" : "Rule deleted");
  };

  return (
    <>
      <PageHeader
        title={t("nav.rules")}
        intro={
          ar
            ? "الضوابط والتعليمات العامة في ثانوية الريادة للمتفوقين."
            : "General school rules and guidelines at Al-Riyada."
        }
      />
      <div className="container-page max-w-4xl py-10">
        {canEditRules && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-gold/60 bg-off-white p-5 shadow-soft">
            <div>
              <h2 className="font-serif text-lg font-bold text-navy">
                {ar ? "إدارة اللوائح المدرسية" : "Manage School Rules"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {ar
                  ? "اضغط على أي لائحة لتعديلها، أو أعد ترتيبها واحفظ التغييرات."
                  : "Click any rule to edit, reorder with arrows, or add a new rule."}
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => (addingNew ? setAddingNew(false) : startAdd())}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2 text-sm font-bold text-gold hover:bg-deep disabled:opacity-50"
            >
              {addingNew ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {addingNew ? (ar ? "إلغاء" : "Cancel") : ar ? "+ إضافة لائحة جديدة" : "+ Add Rule"}
            </button>
          </div>
        )}

        {addingNew && canEditRules && (
          <form
            onSubmit={handleSaveRule}
            className="mb-8 space-y-3 rounded-2xl border-2 border-gold bg-card p-6 shadow-soft"
          >
            <h3 className="font-serif text-lg font-bold text-navy">
              {ar ? "إضافة لائحة جديدة" : "New School Rule"}
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "عنوان اللائحة (عربي)" : "Rule Title (Arabic)"}
                </label>
                <input
                  type="text"
                  value={draftTitleAr}
                  onChange={(e) => setDraftTitleAr(e.target.value)}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "عنوان اللائحة (إنجليزي - اختياري)" : "Rule Title (English - optional)"}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={draftTitleEn}
                  onChange={(e) => setDraftTitleEn(e.target.value)}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "نص اللائحة (عربي)" : "Rule Text (Arabic)"}
                </label>
                <textarea
                  rows={3}
                  value={draftBodyAr}
                  onChange={(e) => setDraftBodyAr(e.target.value)}
                  className="w-full rounded-xl border bg-background p-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "نص اللائحة (إنجليزي - اختياري)" : "Rule Text (English - optional)"}
                </label>
                <textarea
                  rows={3}
                  dir="ltr"
                  value={draftBodyEn}
                  onChange={(e) => setDraftBodyEn(e.target.value)}
                  className="w-full rounded-xl border bg-background p-3 text-sm"
                />
              </div>
            </div>

            {/* Attach one or multiple stacked pictures */}
            <div className="rounded-xl border border-gold/50 bg-off-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-xs font-bold text-navy">
                    {ar
                      ? "صور اللائحة (يمكن إرفاق صورة أو عدة صور متتالية)"
                      : "Rule Pictures (one or multiple stacked)"}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {ar
                      ? "تظهر الصور أسفل النص أو وحدها بشكل مرتب."
                      : "Images display stacked neatly with or without text."}
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={(e) => void handleUploadFiles(e.target.files)}
                />
                <button
                  type="button"
                  disabled={uploadingImages || saving}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold bg-navy px-4 py-1.5 text-xs font-bold text-gold hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
                >
                  {uploadingImages ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  {ar ? "إضافة صور" : "Add Pictures"}
                </button>
              </div>
              {draftImages.length > 0 && (
                <div className="space-y-2">
                  {draftImages.map((imgUrl, imgIdx) => (
                    <div
                      key={`${imgUrl}-${imgIdx}`}
                      className="flex items-center justify-between gap-3 rounded-xl border bg-card p-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={imgUrl}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-lg border object-cover bg-off-white"
                        />
                        <span className="text-xs font-semibold text-navy">
                          {ar ? `صورة ${imgIdx + 1}` : `Picture ${imgIdx + 1}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={imgIdx === 0}
                          onClick={() => moveDraftImage(imgIdx, -1)}
                          className="rounded-lg border p-1 text-navy hover:bg-off-white disabled:opacity-30"
                          aria-label={ar ? "للأعلى" : "Up"}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={imgIdx === draftImages.length - 1}
                          onClick={() => moveDraftImage(imgIdx, 1)}
                          className="rounded-lg border p-1 text-navy hover:bg-off-white disabled:opacity-30"
                          aria-label={ar ? "للأسفل" : "Down"}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDraftImage(imgIdx)}
                          className="rounded-lg border p-1 text-destructive hover:bg-destructive/10"
                          aria-label={ar ? "إزالة الصورة" : "Remove image"}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddingNew(false)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold text-navy"
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-5 py-2 text-xs font-bold text-gold hover:bg-deep disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {ar ? "حفظ اللائحة" : "Save Rule"}
              </button>
            </div>
          </form>
        )}

        {isLoading && rules.length === 0 ? (
          <CardGridSkeleton count={3} columns={2} />
        ) : isError ? (
          <LoadErrorState ar={ar} onRetry={() => void refetch()} />
        ) : rules.length === 0 ? (
          <EmptyState>
            {ar ? "لا توجد لوائح مدرسية مضافة بعد" : "No school rules added yet"}
          </EmptyState>
        ) : (
          <ol className="stagger-grid space-y-4">
            {rules.map((r, idx) => {
              const isEditing = editingId === r.id;
              const title = ar ? r.title_ar || r.title_en : r.title_en || r.title_ar;
              const body = ar ? r.body_ar || r.body_en : r.body_en || r.body_ar;
              const ruleImages = getRuleImages(r);

              return (
                <li
                  key={r.id}
                  className="card-hover rounded-2xl border bg-card p-6 shadow-soft transition-colors hover:border-gold/70"
                >
                  {isEditing && canEditRules ? (
                    <form onSubmit={handleSaveRule} className="space-y-3">
                      <div className="grid gap-3 md:grid-cols-2">
                        <input
                          type="text"
                          value={draftTitleAr}
                          onChange={(e) => setDraftTitleAr(e.target.value)}
                          placeholder={ar ? "العنوان بالعربية" : "Title (Arabic)"}
                          className="w-full rounded-xl border bg-background px-3 py-2 text-sm font-bold"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={draftTitleEn}
                          onChange={(e) => setDraftTitleEn(e.target.value)}
                          placeholder={ar ? "العنوان بالإنجليزية" : "Title (English)"}
                          className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        <textarea
                          rows={3}
                          value={draftBodyAr}
                          onChange={(e) => setDraftBodyAr(e.target.value)}
                          placeholder={ar ? "التفاصيل بالعربية" : "Details (Arabic)"}
                          className="w-full rounded-xl border bg-background p-3 text-sm"
                        />
                        <textarea
                          rows={3}
                          dir="ltr"
                          value={draftBodyEn}
                          onChange={(e) => setDraftBodyEn(e.target.value)}
                          placeholder={ar ? "التفاصيل بالإنجليزية" : "Details (English)"}
                          className="w-full rounded-xl border bg-background p-3 text-sm"
                        />
                      </div>
                      <div className="rounded-xl border border-gold/50 bg-off-white p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-navy">
                            {ar
                              ? "صور اللائحة (صورة أو عدة صور متتالية)"
                              : "Rule Pictures (one or multiple stacked)"}
                          </span>
                          <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp,image/svg+xml"
                            className="hidden"
                            onChange={(e) => void handleUploadFiles(e.target.files)}
                          />
                          <button
                            type="button"
                            disabled={uploadingImages || saving}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 rounded-full border border-gold bg-navy px-4 py-1.5 text-xs font-bold text-gold hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
                          >
                            {uploadingImages ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Camera className="h-3.5 w-3.5" />
                            )}
                            {ar ? "إضافة صور" : "Add Pictures"}
                          </button>
                        </div>
                        {draftImages.length > 0 && (
                          <div className="space-y-2">
                            {draftImages.map((imgUrl, imgIdx) => (
                              <div
                                key={`${imgUrl}-${imgIdx}`}
                                className="flex items-center justify-between gap-3 rounded-xl border bg-card p-2"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <img
                                    src={imgUrl}
                                    alt=""
                                    className="h-14 w-14 shrink-0 rounded-lg border object-cover bg-off-white"
                                  />
                                  <span className="text-xs font-semibold text-navy">
                                    {ar ? `صورة ${imgIdx + 1}` : `Picture ${imgIdx + 1}`}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={imgIdx === 0}
                                    onClick={() => moveDraftImage(imgIdx, -1)}
                                    className="rounded-lg border p-1 text-navy hover:bg-off-white disabled:opacity-30"
                                    aria-label={ar ? "للأعلى" : "Up"}
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={imgIdx === draftImages.length - 1}
                                    onClick={() => moveDraftImage(imgIdx, 1)}
                                    className="rounded-lg border p-1 text-navy hover:bg-off-white disabled:opacity-30"
                                    aria-label={ar ? "للأسفل" : "Down"}
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeDraftImage(imgIdx)}
                                    className="rounded-lg border p-1 text-destructive hover:bg-destructive/10"
                                    aria-label={ar ? "إزالة الصورة" : "Remove image"}
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-xl border px-4 py-1.5 text-xs font-semibold text-navy"
                        >
                          {ar ? "إلغاء" : "Cancel"}
                        </button>
                        <button
                          type="submit"
                          disabled={saving || uploadingImages}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-1.5 text-xs font-bold text-gold hover:bg-deep disabled:opacity-50"
                        >
                          {saving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          {ar ? "حفظ" : "Save"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-4">
                      <div
                        className={canEditRules ? "flex-1 cursor-pointer" : "flex-1"}
                        onClick={() => {
                          if (canEditRules) startEdit(r);
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-gold">
                            {idx + 1}
                          </span>
                          {title ? (
                            <h2 className="font-serif text-lg font-bold text-navy">{title}</h2>
                          ) : null}
                        </div>
                        {body && (
                          <p className="mt-2 whitespace-pre-wrap ps-11 text-sm leading-relaxed text-navy/85">
                            {body}
                          </p>
                        )}
                        {ruleImages.length > 0 && (
                          <div className="mt-3 space-y-3 ps-11">
                            {ruleImages.map((imgUrl, imgIdx) => (
                              <div
                                key={`${imgUrl}-${imgIdx}`}
                                className="group relative overflow-hidden rounded-xl border border-gold/50 bg-off-white"
                              >
                                <img
                                  src={imgUrl}
                                  alt={
                                    title || (ar ? `صورة اللائحة ${idx + 1}` : `Rule ${idx + 1}`)
                                  }
                                  className="w-full max-h-[640px] object-contain mx-auto"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setZoomedImg(imgUrl);
                                  }}
                                  className="absolute bottom-2 end-2 inline-flex items-center gap-1 rounded-full bg-navy/90 px-3 py-1 text-[11px] font-bold text-gold shadow hover:bg-gold hover:text-navy transition-colors"
                                  aria-label={ar ? "تكبير الصورة" : "Zoom image"}
                                >
                                  <ZoomIn className="h-3.5 w-3.5" />
                                  {ar ? "تكبير" : "Zoom"}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {canEditRules && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={saving || idx === 0}
                            onClick={() => void handleMove(idx, -1)}
                            className="rounded-lg border p-1.5 text-navy hover:bg-off-white disabled:opacity-30"
                            aria-label={ar ? "تحريك للأعلى" : "Move up"}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving || idx === rules.length - 1}
                            onClick={() => void handleMove(idx, 1)}
                            className="rounded-lg border p-1.5 text-navy hover:bg-off-white disabled:opacity-30"
                            aria-label={ar ? "تحريك للأسفل" : "Move down"}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => startEdit(r)}
                            className="rounded-lg border p-1.5 text-navy hover:bg-off-white"
                            aria-label={ar ? "تعديل" : "Edit"}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          {confirmDeleteId === r.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleDelete(r.id)}
                                className="rounded-lg bg-destructive px-2 py-1 text-[11px] font-bold text-white"
                              >
                                {ar ? "تأكيد" : "Confirm"}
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
                              disabled={saving}
                              onClick={() => setConfirmDeleteId(r.id)}
                              className="rounded-lg border p-1.5 text-destructive hover:bg-destructive/10"
                              aria-label={ar ? "حذف" : "Delete"}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {zoomedImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/85 p-4"
          onClick={() => setZoomedImg(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImg(null)}
            className="absolute top-4 end-4 rounded-full bg-card p-2 text-navy shadow-lg hover:bg-gold"
            aria-label={ar ? "إغلاق" : "Close"}
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={zoomedImg}
            alt=""
            className="max-h-[90vh] max-w-[95vw] rounded-2xl border-2 border-gold bg-white object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
