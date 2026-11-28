import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  ImagePlus,
  List as ListIcon,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useMe, useSession } from "@/lib/auth";
import { homeQuery } from "@/lib/queries";
import { resolveAuthToken, schoolApiGet, schoolApiPost, uploadQuickImage } from "@/lib/quick-api";
import { useI18n } from "@/lib/i18n/context";
import { pageSeo } from "@/lib/seo";
import { isRealImage } from "@/lib/site";
import { EmptyState, PageHeader } from "@/components/site/ui";
import { CardGridSkeleton, LoadErrorState } from "@/components/site/LoadingUI";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

const monthRe = /^\d{4}-(0[1-9]|1[0-2])$/;

function baghdadToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" }).format(new Date());
}

export const Route = createFileRoute("/$lang/events")({
  validateSearch: (s: Record<string, unknown>): { m?: string } => ({
    m: typeof s.m === "string" && monthRe.test(s.m) ? s.m : undefined,
  }),
  head: (ctx) => pageSeo(ctx, "events"),
  component: EventsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function shift(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function EventsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const { t, tr, date, hijri, n, lang } = useI18n();
  const ar = lang === "ar";
  const { session } = useSession();
  const { data: me } = useMe();

  const roles = me?.roles || [];
  const isVerified = Boolean(session && (me?.status === "approved" || roles.length > 0));
  const isPrinOrDev = Boolean(
    roles.includes("developer" as any) ||
    roles.includes("deputy" as any) ||
    roles.includes("principal" as any),
  );
  const canAddEvent = Boolean(
    isVerified &&
    (isPrinOrDev ||
      roles.includes("teacher" as any) ||
      roles.includes("homeroom_teacher" as any) ||
      roles.includes("admin_staff" as any)),
  );
  const token = resolveAuthToken(session);

  const {
    data: eventsRes,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["school-events"],
    staleTime: 0,
    queryFn: () => schoolApiGet("events"),
  });

  const events: any[] = Array.isArray(eventsRes?.events) ? eventsRes.events : [];

  const [viewMode, setViewMode] = useState<"month" | "list">("month");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [startsOn, setStartsOn] = useState(baghdadToday());
  const [endsOn, setEndsOn] = useState("");
  const [eventTime, setEventTime] = useState("");
  const [locationAr, setLocationAr] = useState("");
  const [locationEn, setLocationEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canModifyEvent = (ev: any) => {
    if (!canAddEvent) return false;
    if (isPrinOrDev) return true;
    if (me?.id && ev.author_id && ev.author_id === me.id) return true;
    if (me?.email && ev.author_email && ev.author_email.toLowerCase() === me.email.toLowerCase()) {
      return true;
    }
    return false;
  };

  const resetForm = () => {
    setEditingId(null);
    setTitleAr("");
    setTitleEn("");
    setStartsOn(baghdadToday());
    setEndsOn("");
    setEventTime("");
    setLocationAr("");
    setLocationEn("");
    setDescriptionAr("");
    setDescriptionEn("");
    setPhotoUrl("");
    setFormOpen(false);
  };

  const openEdit = (ev: any) => {
    setEditingId(ev.id);
    setTitleAr(ev.title_ar || "");
    setTitleEn(ev.title_en || "");
    setStartsOn(ev.starts_on || baghdadToday());
    setEndsOn(ev.ends_on || "");
    setEventTime(ev.event_time || "");
    setLocationAr(ev.location_ar || "");
    setLocationEn(ev.location_en || "");
    setDescriptionAr(ev.description_ar || "");
    setDescriptionEn(ev.description_en || "");
    setPhotoUrl(isRealImage(ev.photo_url) ? ev.photo_url : "");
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
    if (!titleAr.trim() || !startsOn) return;
    setSaving(true);
    try {
      await schoolApiPost(
        {
          action: "save_event",
          id: editingId || undefined,
          titleAr: titleAr.trim(),
          titleEn: titleEn.trim() || titleAr.trim(),
          startsOn,
          endsOn: endsOn || null,
          eventTime: eventTime.trim(),
          locationAr: locationAr.trim(),
          locationEn: locationEn.trim() || locationAr.trim(),
          descriptionAr: descriptionAr.trim(),
          descriptionEn: descriptionEn.trim() || descriptionAr.trim(),
          photoUrl: photoUrl || null,
        },
        token,
      );
      toast.success(ar ? "تم حفظ الفعالية بنجاح" : "Event saved");
      resetForm();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["school-events"] }),
        queryClient.invalidateQueries({ queryKey: homeQuery.queryKey }),
      ]);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ الفعالية" : "Failed to save event"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (eventId: string) => {
    setSaving(true);
    try {
      await schoolApiPost({ action: "delete_event", eventId }, token);
      toast.success(ar ? "تم حذف الفعالية" : "Event deleted");
      setConfirmDeleteId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["school-events"] }),
        queryClient.invalidateQueries({ queryKey: homeQuery.queryKey }),
      ]);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حذف الفعالية" : "Delete failed"));
    } finally {
      setSaving(false);
    }
  };

  const today = baghdadToday();
  const month = search.m ?? today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const cells: (string | null)[] = [
    ...Array(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);

  const inMonth = events.filter((e) => {
    const end = e.ends_on ?? e.starts_on;
    return e.starts_on.slice(0, 7) <= month && end.slice(0, 7) >= month;
  });
  const onDay = (d: string) =>
    inMonth.filter((e) => e.starts_on <= d && (e.ends_on ?? e.starts_on) >= d);
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    date(new Date(Date.UTC(2024, 0, 7 + i, 12)), { weekday: "short" }),
  );
  const go = (by: number) => void navigate({ search: { m: shift(month, by) } });

  const renderEventCard = (e: any) => {
    const canEdit = canModifyEvent(e);
    return (
      <li key={e.id} className="overflow-hidden rounded-2xl border bg-card shadow-soft">
        {isRealImage(e.photo_url) && (
          <img
            src={e.photo_url}
            alt={tr(e, "title")}
            loading="lazy"
            className="h-44 w-full object-cover"
          />
        )}
        <div className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-navy">
                <CalendarDays className="h-4 w-4 text-gold" aria-hidden />
                <time dateTime={e.starts_on}>{date(e.starts_on)}</time>
                {e.ends_on && e.ends_on !== e.starts_on && (
                  <>
                    {" "}
                    – <time dateTime={e.ends_on}>{date(e.ends_on)}</time>
                  </>
                )}
              </p>
              {hijri(e.starts_on) && <p className="mt-0.5 text-xs">{hijri(e.starts_on)}</p>}
            </div>

            {canEdit && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(e)}
                  className="rounded-lg border p-1.5 text-navy hover:bg-off-white"
                  aria-label={ar ? "تعديل" : "Edit"}
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
                {confirmDeleteId === e.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDelete(e.id)}
                      className="rounded-lg bg-destructive px-2 py-1 text-[11px] font-bold text-white"
                    >
                      {ar ? "تأكيد" : "Confirm"}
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
                    onClick={() => setConfirmDeleteId(e.id)}
                    className="rounded-lg border p-1.5 text-destructive hover:bg-destructive/10"
                    aria-label={ar ? "حذف" : "Delete"}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <h3 className="mt-2 text-lg font-bold text-navy">{tr(e, "title")}</h3>
          {e.event_time && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5 text-gold" aria-hidden />
              {e.event_time}
            </p>
          )}
          {tr(e, "description") && (
            <p className="mt-2 whitespace-pre-wrap text-sm text-navy/85">{tr(e, "description")}</p>
          )}
          {tr(e, "location") && (
            <p className="mt-2 flex items-center gap-1.5 text-sm">
              <MapPin className="h-4 w-4 text-gold" aria-hidden />
              <span className="sr-only">{t("events.where")}:</span> {tr(e, "location")}
            </p>
          )}
        </div>
      </li>
    );
  };

  return (
    <>
      <PageHeader title={t("events.title")} intro={t("events.intro")} />
      <div className="container-page py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex rounded-full border-2 border-navy bg-background p-1">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${viewMode === "month" ? "bg-navy text-gold" : "text-navy"}`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              {ar ? "عرض الشهر" : "Month View"}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${viewMode === "list" ? "bg-navy text-gold" : "text-navy"}`}
            >
              <ListIcon className="h-3.5 w-3.5" />
              {ar ? "عرض القائمة" : "List View"}
            </button>
          </div>

          {canAddEvent && (
            <button
              type="button"
              onClick={() => (formOpen ? resetForm() : setFormOpen(true))}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-bold text-gold hover:bg-deep"
            >
              {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {formOpen ? (ar ? "إلغاء" : "Cancel") : ar ? "+ إضافة فعالية" : "+ Add Event"}
            </button>
          )}
        </div>

        {formOpen && canAddEvent && (
          <form
            onSubmit={handleSave}
            className="mb-10 space-y-4 rounded-3xl border-2 border-gold/60 bg-off-white p-6 shadow-soft"
          >
            <h2 className="font-serif text-xl font-bold text-navy">
              {editingId
                ? ar
                  ? "تعديل الفعالية"
                  : "Edit Event"
                : ar
                  ? "إضافة فعالية مدرسية جديدة"
                  : "Add School Event"}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "عنوان الفعالية (عربي) *" : "Event Title (Arabic) *"}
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
                  {ar ? "عنوان الفعالية (إنجليزي - اختياري)" : "Event Title (English - optional)"}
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

            <div className="grid gap-4 md:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "تاريخ البدء *" : "Start Date *"}
                </label>
                <input
                  type="date"
                  required
                  value={startsOn}
                  onChange={(e) => setStartsOn(e.target.value)}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "تاريخ الانتهاء (اختياري)" : "End Date (optional)"}
                </label>
                <input
                  type="date"
                  value={endsOn}
                  onChange={(e) => setEndsOn(e.target.value)}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "الوقت" : "Time"}
                </label>
                <input
                  type="text"
                  value={eventTime}
                  onChange={(e) => setEventTime(e.target.value)}
                  placeholder={ar ? "مثال: 10:00 صباحاً" : "e.g., 10:00 AM"}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "المكان" : "Place"}
                </label>
                <input
                  type="text"
                  value={locationAr}
                  onChange={(e) => setLocationAr(e.target.value)}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "الوصف (عربي)" : "Description (Arabic)"}
                </label>
                <textarea
                  rows={3}
                  value={descriptionAr}
                  onChange={(e) => setDescriptionAr(e.target.value)}
                  className="w-full rounded-xl border bg-background p-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-navy">
                  {ar ? "الوصف (إنجليزي - اختياري)" : "Description (English - optional)"}
                </label>
                <textarea
                  rows={3}
                  dir="ltr"
                  value={descriptionEn}
                  onChange={(e) => setDescriptionEn(e.target.value)}
                  className="w-full rounded-xl border bg-background p-3 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-navy/40 bg-background px-4 py-2 text-xs font-bold text-navy">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                {ar ? "صورة الفعالية (اختياري)" : "Event Photo (optional)"}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                />
              </label>
              {isRealImage(photoUrl) && (
                <div className="relative h-14 w-20 overflow-hidden rounded-xl border-2 border-gold">
                  <img src={photoUrl} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotoUrl("")}
                    className="absolute end-0.5 top-0.5 rounded-full bg-navy/80 p-0.5 text-white"
                    aria-label={ar ? "إزالة" : "Remove"}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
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
                {ar ? "حفظ الفعالية" : "Save Event"}
              </button>
            </div>
          </form>
        )}

        {isLoading && events.length === 0 ? (
          <CardGridSkeleton count={3} columns={3} />
        ) : isError ? (
          <LoadErrorState ar={ar} onRetry={() => void refetch()} />
        ) : viewMode === "list" ? (
          events.length === 0 ? (
            <EmptyState>{ar ? "لا توجد فعاليات مضافة بعد" : "No school events yet"}</EmptyState>
          ) : (
            <ul className="stagger-grid grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {events.map(renderEventCard)}
            </ul>
          )
        ) : (
          <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
            <section aria-labelledby="cal-title">
              <div className="mb-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label={t("events.prevMonth")}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-navy text-navy hover:bg-navy hover:text-primary-foreground"
                >
                  <ChevronRight className="h-5 w-5 rotate-180 flip-rtl" aria-hidden />
                </button>
                <h2 id="cal-title" className="text-center text-xl">
                  {date(first, { month: "long", year: "numeric" })}
                </h2>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label={t("events.nextMonth")}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-navy text-primary-foreground hover:bg-gold hover:text-gold-foreground"
                >
                  <ChevronLeft className="h-5 w-5 rotate-180 flip-rtl" aria-hidden />
                </button>
              </div>
              <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
                <div className="grid grid-cols-7 bg-navy text-center text-xs font-semibold text-primary-foreground">
                  {weekdays.map((w) => (
                    <div key={w} className="py-2">
                      {w}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {cells.map((d, i) => {
                    const evs = d ? onDay(d) : [];
                    const isToday = d === today;
                    return (
                      <div
                        key={i}
                        className={`min-h-16 border-b border-e p-1.5 text-xs md:min-h-24 ${d ? "" : "bg-off-white"} ${(i + 1) % 7 === 0 ? "border-e-0" : ""}`}
                      >
                        {d && (
                          <>
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-semibold ${isToday ? "bg-gold text-gold-foreground" : "text-navy"}`}
                              aria-current={isToday ? "date" : undefined}
                            >
                              {n(Number(d.slice(8)))}
                            </span>
                            {evs.slice(0, 2).map((e) => (
                              <span
                                key={e.id}
                                className="mt-1 block truncate rounded bg-light-gold px-1 py-0.5 text-[11px] font-semibold text-navy"
                                title={tr(e, "title")}
                              >
                                {tr(e, "title")}
                              </span>
                            ))}
                            {evs.length > 2 && (
                              <span className="mt-0.5 block text-[11px]">+{n(evs.length - 2)}</span>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section aria-labelledby="list-title">
              <h2 id="list-title" className="gold-underline mb-6 text-xl">
                {date(first, { month: "long", year: "numeric" })}
              </h2>
              {inMonth.length === 0 ? (
                <EmptyState>{ar ? "لا توجد فعاليات مضافة بعد" : "No school events yet"}</EmptyState>
              ) : (
                <ul className="space-y-4">{inMonth.map(renderEventCard)}</ul>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  );
}
