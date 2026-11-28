import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/context";

export function CookieNotice() {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    setShow(!document.cookie.includes("cookie_ok=1"));
  }, []);
  if (!show) return null;
  return (
    <div
      role="region"
      aria-label={t("cookie.text")}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl items-center gap-4 rounded-2xl border bg-background p-4 text-sm shadow-card"
    >
      <p className="flex-1">{t("cookie.text")}</p>
      <button
        type="button"
        onClick={() => {
          document.cookie = `cookie_ok=1; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
          setShow(false);
        }}
        className="rounded-full bg-navy px-4 py-2 font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground"
      >
        {t("cookie.ok")}
      </button>
    </div>
  );
}
