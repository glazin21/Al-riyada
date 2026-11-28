import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n/context";

export function RouteNotFound() {
  const { lang, t } = useI18n();
  return (
    <div className="container-page py-24 text-center">
      <p className="font-serif text-6xl font-bold text-navy">404</p>
      <h1 className="mt-4 text-2xl">{t("common.notFound")}</h1>
      <p className="mt-2">{t("common.notFoundBody")}</p>
      <Link
        to="/$lang"
        params={{ lang }}
        className="mt-6 inline-flex rounded-full bg-navy px-5 py-2.5 font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground"
      >
        {t("common.goHome")}
      </Link>
    </div>
  );
}

export function RouteError({ error }: ErrorComponentProps) {
  const { t } = useI18n();
  const router = useRouter();
  console.error(error);
  return (
    <div role="alert" className="container-page py-24 text-center">
      <h1 className="text-2xl">{t("error.title")}</h1>
      <p className="mt-2">{t("error.body")}</p>
      <button
        type="button"
        onClick={() => void router.invalidate()}
        className="mt-6 inline-flex rounded-full bg-navy px-5 py-2.5 font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground"
      >
        {t("error.retry")}
      </button>
    </div>
  );
}
