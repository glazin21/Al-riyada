import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Edit2,
  EyeOff,
  ImagePlus,
  Loader2,
  Mail,
  Plus,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useMe, useSession } from "@/lib/auth";
import { isAdminOrAbove } from "@/lib/permissions";
import { RoleBadges } from "@/components/site/RoleBadges";
import { resolveAuthToken, schoolApiGet, schoolApiPost, uploadQuickImage } from "@/lib/quick-api";
import { useI18n } from "@/lib/i18n/context";
import { pageSeo } from "@/lib/seo";
import { EmptyState, PageHeader } from "@/components/site/ui";
import { CardGridSkeleton, LoadErrorState } from "@/components/site/LoadingUI";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { isRealImage } from "@/lib/site";

export const Route = createFileRoute("/$lang/staff")({
  head: (ctx) => pageSeo(ctx, "staff"),
  component: StaffPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function StaffPage() {
  const { t, tr, lang } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const { data: me } = useMe();
  const queryClient = useQueryClient();

  const roles = me?.roles || [];
  const isVerified = Boolean(session && (me?.status === "approved" || roles.length > 0));
  const isPrinOrDev = Boolean(
    isAdminOrAbove(me?.role) ||
    roles.includes("developer" as any) ||
    roles.includes("deputy" as any) ||
    roles.includes("principal" as any),
  );
  const isTeacher = Boolean(
    isVerified &&
    !isPrinOrDev &&
    (roles.includes("teacher" as any) || roles.includes("homeroom_teacher" as any)),
  );
  const token = resolveAuthToken(session);

  const {
    data: staffRes,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["school-staff", session?.user?.id || "guest", token],
    staleTime: 0,
    queryFn: () => schoolApiGet("staff", {}, token),
  });

  const staff: any[] = Array.isArray(staffRes?.staff) ? staffRes.staff : [];
  const ownsEntry = (p: any) =>
    Boolean(
      (me?.id && p.user_id && p.user_id === me.id) ||
      (me?.email && p.email && p.email.toLowerCase() === me.email.toLowerCase()),
    );
  const teacherHasOwnEntry = Boolean(isTeacher && staff.some(ownsEntry));

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [subjectsLabel, setSubjectsLabel] = useState("");
  const [classesLabel, setClassesLabel] = useState("");
  const [bioAr, setBioAr] = useState("");
  const [bioEn, setBioEn] = useState("");
  const [email, setEmail] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [approved, setApproved] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setNameAr("");
    setNameEn("");
    setSubjectsLabel("");
    setClassesLabel("");
    setBioAr("");
    setBioEn("");
    setEmail("");
    setPhotoUrl("");
    setApproved(true);
    setFormOpen(false);
  };

  const openAdd = () => {
    setEditingId(null);
    setNameAr(isTeacher && me ? [me.firstName, me.lastName].filter(Boolean).join(" ") : "");
    setNameEn("");
    setSubjectsLabel("");
    setClassesLabel("");
    setBioAr("");
    setBioEn("");
    setEmail(isTeacher && me?.email ? me.email : "");
    setPhotoUrl("");
    setApproved(true);
    setFormOpen(true);
  };

  const openEdit = (p: any) => {
    setEditingId(p.id);
    setNameAr(p.name_ar || "");
    setNameEn(p.name_en || "");
    setSubjectsLabel(p.subjects_label || p.title_ar || "");
    setClassesLabel(p.classes_label || "");
    setBioAr(p.bio_ar || "");
    setBioEn(p.bio_en || "");
    setEmail(p.email || "");
    setPhotoUrl(isRealImage(p.photo_url) ? p.photo_url : "");
    setApproved(Boolean(p.approved ?? p.in_directory ?? true));
    setFormOpen(true);
  };

  const handlePhotoUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadQuickImage(file, token);
      setPhotoUrl(url);
      toast.success(ar ? "تم رفع الصورة" : "Photo uploaded");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل رفع الصورة" : "Photo upload failed"));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim() && !nameEn.trim()) return;
    setSaving(true);
    try {
      await schoolApiPost(
        {
          action: "save_staff",
          id: editingId || undefined,
          nameAr: nameAr.trim() || nameEn.trim(),
          nameEn: nameEn.trim() || nameAr.trim(),
          subjectsLabel: subjectsLabel.trim(),
          classesLabel: classesLabel.trim(),
          bioAr: bioAr.trim(),
          bioEn: bioEn.trim() || bioAr.trim(),
          email: email.trim(),
          photoUrl: photoUrl || null,
          approved: isPrinOrDev ? approved : true,
        },
        token,
      );
      toast.success(ar ? "تم حفظ بيانات المدرس" : "Staff entry saved");
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ["school-staff"] });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحفظ" : "Save failed"));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleApprove = async (p: any) => {
    setSaving(true);
    try {
      await schoolApiPost({ action: "approve_staff", staffId: p.id, approved: !p.approved }, token);
      toast.success(
        !p.approved
          ? ar
            ? "تم اعتماد ظهور المدرس في الدليل"
            : "Staff entry approved"
          : ar
            ? "تم إخفاء البطاقة"
            : "Staff entry hidden",
      );
      await queryClient.invalidateQueries({ queryKey: ["school-staff"] });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل التحديث" : "Update failed"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (staffId: string) => {
    setSaving(true);
    try {
      await schoolApiPost({ action: "delete_staff", staffId }, token);
      toast.success(ar ? "تم حذف بطاقة المدرس" : "Staff entry removed");
      setConfirmDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ["school-staff"] });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحذف" : "Remove failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title={t("staff.title")} intro={t("staff.intro")} />
      <div className="container-page py-10">
        {(isPrinOrDev || (isTeacher && !teacherHasOwnEntry)) && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-gold/60 bg-off-white p-5 shadow-soft">
            <div>
              <h2 className="font-serif text-lg font-bold text-navy">
                {ar ? "إدارة الكادر التدريسي" : "Teaching Staff Management"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isPrinOrDev
                  ? ar
                    ? "يمكن للمدير والمطور إضافة أو تعديل أو اعتماد أو حذف أي مدرس."
                    : "Principal and Developer can add, edit, approve, or remove any entry."
                  : ar
                    ? "يمكنك إضافة بياناتك وتعديل ملفك الشخصي في دليل الكادر التدريسي."
                    : "Add yourself to the directory and manage your own entry."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => (formOpen ? resetForm() : openAdd())}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2 text-sm font-bold text-gold hover:bg-deep"
            >
              {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {formOpen
                ? ar
                  ? "إلغاء"
                  : "Cancel"
                : isPrinOrDev
                  ? ar
                    ? "+ إضافة مدرس"
                    : "+ Add Teacher"
                  : ar
                    ? "+ إضافة بياناتي للكادر التدريسي"
                    : "+ Add Myself"}
            </button>
          </div>
        )}

        {formOpen && (isPrinOrDev || isTeacher) && (
          <form
            onSubmit={handleSave}
            className="mb-10 space-y-4 rounded-3xl border-2 border-gold/60 bg-off-white p-6 shadow-soft"
          >
            <h2 className="font-serif text-xl font-bold text-navy">
              {editingId
                ? ar
                  ? "تعديل بيانات المدرس"
                  : "Edit Staff Entry"
                : ar
                  ? "إضافة مدرس جديد"
                  : "Add Teacher Entry"}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "الاسم بالعربية *" : "Name (Arabic) *"}
                </label>
                <input
                  type="text"
                  required
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "الاسم بالإنجليزية (اختياري)" : "Name (English - optional)"}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "المواد الدراسية" : "Subjects Taught"}
                </label>
                <input
                  type="text"
                  value={subjectsLabel}
                  onChange={(e) => setSubjectsLabel(e.target.value)}
                  placeholder={ar ? "مثال: الرياضيات" : "e.g., Mathematics"}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "الصفوف والشعب" : "Classes / Grades"}
                </label>
                <input
                  type="text"
                  value={classesLabel}
                  onChange={(e) => setClassesLabel(e.target.value)}
                  placeholder={ar ? "مثال: الخامس الإعدادي - ب" : "e.g., Grade 11 - B"}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "نبذة مختصرة (عربي)" : "Short Note (Arabic)"}
                </label>
                <textarea
                  rows={2}
                  value={bioAr}
                  onChange={(e) => setBioAr(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "نبذة مختصرة (إنجليزي - اختياري)" : "Short Note (English - optional)"}
                </label>
                <textarea
                  rows={2}
                  dir="ltr"
                  value={bioEn}
                  onChange={(e) => setBioEn(e.target.value)}
                  className="w-full rounded-xl border bg-background p-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3 items-center">
              {isPrinOrDev && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-navy">
                    {ar ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "صورة شخصية (اختياري)" : "Photo (optional)"}
                </label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-navy/40 bg-background px-3 py-2 text-xs font-bold text-navy">
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImagePlus className="h-4 w-4" />
                    )}
                    {ar ? "رفع صورة" : "Upload Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={uploading}
                      onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                    />
                  </label>
                  {isRealImage(photoUrl) && (
                    <div className="relative h-12 w-12 overflow-hidden rounded-full border-2 border-gold">
                      <img src={photoUrl} alt="" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotoUrl("")}
                        className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 hover:opacity-100"
                        aria-label={ar ? "إزالة الصورة" : "Remove photo"}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {isPrinOrDev && (
                <label className="flex items-center gap-2 pt-4 text-sm font-semibold text-navy">
                  <input
                    type="checkbox"
                    checked={approved}
                    onChange={(e) => setApproved(e.target.checked)}
                  />
                  {ar ? "ظاهر ومعتمد في الدليل" : "Approved & Visible"}
                </label>
              )}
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
                {ar ? "حفظ" : "Save"}
              </button>
            </div>
          </form>
        )}

        {isLoading && staff.length === 0 ? (
          <CardGridSkeleton count={3} columns={3} />
        ) : isError ? (
          <LoadErrorState ar={ar} onRetry={() => void refetch()} />
        ) : staff.length === 0 ? (
          <EmptyState>
            {ar ? "لا يوجد أعضاء مضافون في الكادر التدريسي بعد" : "No teaching staff entries yet"}
          </EmptyState>
        ) : (
          <ul className="stagger-grid grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {staff.map((p) => {
              const canEditThis = isPrinOrDev || (isTeacher && ownsEntry(p));
              return (
                <li
                  key={p.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border bg-card p-5 shadow-soft"
                >
                  <div className="flex gap-4">
                    {isRealImage(p.photo_url) ? (
                      <img
                        src={p.photo_url}
                        alt={tr(p, "name")}
                        loading="lazy"
                        className="h-20 w-20 shrink-0 rounded-full border-2 border-gold bg-navy object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-gold bg-navy text-gold">
                        <UserRound className="h-9 w-9" aria-hidden />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-lg font-bold text-navy">{tr(p, "name")}</h2>
                        <div className="flex flex-wrap items-center gap-1">
                          {(p.account_role ||
                            (p.account_addons && p.account_addons.length > 0)) && (
                            <RoleBadges role={p.account_role} addons={p.account_addons} ar={ar} />
                          )}
                          {!p.approved && (
                            <span className="rounded-full bg-light-gold px-2 py-0.5 text-[10px] font-bold text-navy">
                              {ar ? "مخفي" : "Hidden"}
                            </span>
                          )}
                        </div>
                      </div>
                      {(p.subjects_label || tr(p, "title")) && (
                        <p className="text-sm font-semibold text-navy">
                          {p.subjects_label || tr(p, "title")}
                        </p>
                      )}
                      {p.classes_label && (
                        <p className="mt-0.5 text-xs font-medium text-gold">{p.classes_label}</p>
                      )}
                      {tr(p, "bio") && (
                        <p className="mt-1.5 text-sm text-navy/85">{tr(p, "bio")}</p>
                      )}
                      {p.email && (
                        <a
                          href={`mailto:${p.email}`}
                          dir="ltr"
                          className="mt-2 inline-flex max-w-full items-center gap-1.5 truncate text-xs font-semibold text-navy underline decoration-gold underline-offset-4"
                        >
                          <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                          <span className="truncate">{p.email}</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {canEditThis && (
                    <div className="flex flex-wrap items-center justify-end gap-1.5 border-t pt-3">
                      {isPrinOrDev && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleToggleApprove(p)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold text-navy hover:bg-off-white"
                        >
                          {p.approved ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              {ar ? "إخفاء" : "Hide"}
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {ar ? "اعتماد" : "Approve"}
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold text-navy hover:bg-off-white"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        {ar ? "تعديل" : "Edit"}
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
                            {ar ? "لا" : "No"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {ar ? "حذف" : "Remove"}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
