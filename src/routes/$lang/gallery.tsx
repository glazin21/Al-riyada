import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { galleryQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, saveQuickEdits, uploadQuickImage } from "@/lib/quick-api";
import { pageSeo } from "@/lib/seo";
import { EmptyState, PageHeader } from "@/components/site/ui";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/gallery")({
  validateSearch: (s: Record<string, unknown>): { album?: string } => ({
    album: typeof s.album === "string" ? s.album.slice(0, 100) : undefined,
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(galleryQuery),
  head: (ctx) => pageSeo(ctx, "gallery"),
  component: GalleryPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function GalleryPage() {
  const { data } = useSuspenseQuery(galleryQuery);
  const { album } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { t, tr, lang } = useI18n();
  const { session } = useSession();
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState<(typeof data)[number] | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [albumName, setAlbumName] = useState("");
  const [caption, setCaption] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const roles = me?.roles || [];
  const isAdmin = Boolean(
    session &&
    (roles.includes("developer" as any) ||
      roles.includes("deputy" as any) ||
      roles.includes("principal" as any) ||
      me?.fullTier === 5 ||
      (me?.tier ?? 0) >= 4),
  );

  const handleAddPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error(lang === "ar" ? "يرجى اختيار صورة أولاً" : "Please choose an image file");
      return;
    }
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      const imageUrl = await uploadQuickImage(selectedFile, token);
      const newEntry = {
        id: `gal_${Date.now()}`,
        album_ar: albumName.trim() || "عام",
        album_en: albumName.trim() || "General",
        alt_ar: caption.trim() || "صورة مدرسية",
        alt_en: caption.trim() || "School photo",
        image_url: imageUrl,
        sort: data.length + 1,
      };
      await saveQuickEdits({ galleryEdits: [newEntry, ...data] }, token);
      toast.success(lang === "ar" ? "تمت إضافة الصورة للمعرض" : "Photo added to gallery");
      setAlbumName("");
      setCaption("");
      setSelectedFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setShowAdd(false);
      await queryClient.invalidateQueries({ queryKey: ["gallery"] });
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل إضافة الصورة" : "Failed to add photo"));
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePhoto = async (id: string) => {
    if (!window.confirm(lang === "ar" ? "هل تريد حذف هذه الصورة من المعرض؟" : "Delete this photo?"))
      return;
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      const remaining = data.filter((item) => item.id !== id);
      await saveQuickEdits({ galleryEdits: remaining }, token);
      toast.success(lang === "ar" ? "تم حذف الصورة" : "Photo deleted");
      await queryClient.invalidateQueries({ queryKey: ["gallery"] });
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل الحذف" : "Delete failed"));
    } finally {
      setBusy(false);
    }
  };

  const albums = Array.from(
    new Map(data.map((g) => [g.album_ar || g.album_en, g])).values(),
  ).filter((g) => g.album_ar || g.album_en);
  const items = album ? data.filter((g) => (g.album_ar || g.album_en) === album) : data;

  return (
    <>
      <PageHeader title={t("gallery.title")} intro={t("gallery.intro")} />
      <div className="container-page py-10">
        {isAdmin && (
          <div className="mb-8 rounded-2xl border-2 border-gold/50 bg-off-white p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-navy">
                  {lang === "ar" ? "إدارة صور المعرض (وصول سريع)" : "Quick Gallery Manager"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {lang === "ar"
                    ? "أضف صوراً جديدة مباشرة دون الحاجة لفتح وضع التعديل الكامل."
                    : "Upload and organize gallery photos directly without entering Edit Mode."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-bold text-gold hover:bg-deep"
              >
                <Plus className="h-4 w-4" />
                {lang === "ar" ? "إضافة صورة جديدة" : "Add Photo"}
              </button>
            </div>
            {showAdd && (
              <form
                onSubmit={handleAddPhoto}
                className="mt-4 grid gap-3 sm:grid-cols-3 border-t pt-4"
              >
                <input
                  type="text"
                  value={albumName}
                  onChange={(e) => setAlbumName(e.target.value)}
                  placeholder={lang === "ar" ? "اسم الألبوم (اختياري)" : "Album name (optional)"}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder={lang === "ar" ? "وصف الصورة (اختياري)" : "Photo caption (optional)"}
                  className="rounded-xl border bg-background px-3 py-2 text-sm"
                />
                <div className="flex items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="w-full text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gold px-4 py-2 text-sm font-bold text-navy hover:opacity-90 disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    {lang === "ar" ? "رفع وحفظ" : "Upload"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
        {albums.length > 1 && (
          <div className="mb-8 flex flex-wrap gap-2">
            <button
              onClick={() => void navigate({ search: {} })}
              aria-pressed={!album}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${!album ? "bg-navy text-primary-foreground" : "border text-navy hover:border-navy"}`}
            >
              {t("gallery.all")}
            </button>
            {albums.map((a) => {
              const key = a.album_ar || a.album_en;
              return (
                <button
                  key={key}
                  onClick={() => void navigate({ search: { album: key } })}
                  aria-pressed={album === key}
                  className={`rounded-full px-4 py-2 text-sm font-semibold ${album === key ? "bg-navy text-primary-foreground" : "border text-navy hover:border-navy"}`}
                >
                  {tr(a, "album")}
                </button>
              );
            })}
          </div>
        )}
        {items.length === 0 ? (
          <EmptyState>{t("gallery.empty")}</EmptyState>
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {items.map((g) => (
              <li key={g.id} className="relative group">
                <button
                  type="button"
                  onClick={() => setOpen(g)}
                  className="block aspect-square w-full overflow-hidden rounded-2xl border bg-off-white"
                >
                  <img
                    src={g.image_url}
                    alt={tr(g, "alt")}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                  />
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeletePhoto(g.id)}
                    aria-label={lang === "ar" ? "حذف الصورة" : "Delete photo"}
                    className="absolute top-2 end-2 rounded-full bg-destructive p-1.5 text-white shadow-md opacity-90 hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-3xl p-2">
          <DialogTitle className="sr-only">{open ? tr(open, "alt") : ""}</DialogTitle>
          {open && (
            <figure>
              <img
                src={open.image_url}
                alt={tr(open, "alt")}
                className="max-h-[75vh] w-full rounded-xl object-contain"
              />
              <figcaption className="p-3 text-sm">{tr(open, "alt")}</figcaption>
            </figure>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
