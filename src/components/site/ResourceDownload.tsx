import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n/context";

/** Class files are private: storage rules decide who may open a short-lived link. */
export function ResourceDownload({ id }: { id: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try {
      const { data: row } = await supabase
        .from("resources")
        .select("file_path, file_name")
        .eq("id", id)
        .maybeSingle();
      if (!row) throw new Error("no access");
      const { data, error } = await supabase.storage
        .from("class-files")
        .createSignedUrl(row.file_path, 60, { download: row.file_name });
      if (error || !data) throw error ?? new Error("no url");
      window.location.assign(data.signedUrl);
    } catch {
      toast.error(t("subject.filesPrivate"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={open}
      disabled={busy}
      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-navy text-primary-foreground hover:bg-gold hover:text-gold-foreground disabled:opacity-60"
      aria-label={t("common.download")}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        <Download className="h-4 w-4" aria-hidden />
      )}
    </button>
  );
}
