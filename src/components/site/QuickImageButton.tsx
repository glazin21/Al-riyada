import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { useMe, useSession } from "@/lib/auth";
import { resolveAuthToken, uploadQuickImage } from "@/lib/quick-api";

export function QuickImageButton({
  onUploaded,
  allowTeacher = false,
  labelAr,
  labelEn,
}: {
  onUploaded: (url: string) => Promise<void> | void;
  allowTeacher?: boolean;
  labelAr?: string;
  labelEn?: string;
}) {
  const { lang } = useI18n();
  const { session } = useSession();
  const { data: me } = useMe();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const roles = me?.roles || [];
  const isAllowed = Boolean(
    session &&
    (roles.includes("developer" as any) ||
      roles.includes("deputy" as any) ||
      roles.includes("principal" as any) ||
      me?.fullTier === 5 ||
      (me?.tier ?? 0) >= 4 ||
      (allowTeacher &&
        (roles.includes("teacher" as any) || roles.includes("homeroom_teacher" as any)))),
  );

  if (!isAllowed) return null;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const token = resolveAuthToken(session);
      const url = await uploadQuickImage(file, token);
      await onUploaded(url);
      toast.success(lang === "ar" ? "تم رفع الصورة وحفظها بنجاح" : "Image uploaded and saved");
    } catch (err: any) {
      toast.error(err?.message || (lang === "ar" ? "فشل رفع الصورة" : "Image upload failed"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={busy}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          inputRef.current?.click();
        }}
        className="inline-flex items-center gap-1.5 rounded-full border border-gold bg-navy/95 px-3 py-1.5 text-xs font-bold text-gold shadow-md hover:bg-gold hover:text-navy transition-colors"
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Camera className="h-3.5 w-3.5" />
        )}
        {lang === "ar" ? labelAr || "تغيير الصورة" : labelEn || "Change Photo"}
      </button>
    </>
  );
}
