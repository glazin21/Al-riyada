import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { submitConcern } from "@/lib/forms.functions";
import { useI18n } from "@/lib/i18n/context";
import { pageSeo } from "@/lib/seo";
import { PageHeader } from "@/components/site/ui";
import { Field, Honeypot, Input, Select, SubmitButton, Textarea } from "@/components/site/form";

export const Route = createFileRoute("/$lang/concern")({
  head: (ctx) => pageSeo(ctx, "concern"),
  component: ConcernPage,
});

function ConcernPage() {
  const { t } = useI18n();
  const send = useServerFn(submitConcern);
  const [f, setF] = useState({ category: "bullying", message: "", contact: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await send({ data: f });
      setSent(true);
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={t("concern.title")} intro={t("concern.intro")} />
      <div className="container-page max-w-3xl py-10">
        <p className="mb-6 flex items-start gap-3 rounded-2xl bg-off-white p-4 text-sm">
          <ShieldCheck className="h-5 w-5 shrink-0 text-navy" aria-hidden />{" "}
          {t("concern.anonymous")}
        </p>
        {sent ? (
          <p
            role="status"
            className="flex items-center gap-3 rounded-2xl border p-6 text-lg font-semibold text-navy"
          >
            <CheckCircle2 className="h-6 w-6 text-gold" aria-hidden /> {t("concern.sent")}
          </p>
        ) : (
          <form onSubmit={submit} className="relative grid gap-4 rounded-3xl border p-6 md:p-8">
            <Field label={t("concern.category")}>
              <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                <option value="bullying">{t("concern.bullying")}</option>
                <option value="safety">{t("concern.safety")}</option>
                <option value="wellbeing">{t("concern.wellbeing")}</option>
                <option value="other">{t("concern.other")}</option>
              </Select>
            </Field>
            <Field label={t("concern.message")}>
              <Textarea
                required
                minLength={10}
                maxLength={4000}
                value={f.message}
                onChange={(e) => setF({ ...f, message: e.target.value })}
              />
            </Field>
            <Field label={t("concern.contact")}>
              <Input
                maxLength={200}
                value={f.contact}
                onChange={(e) => setF({ ...f, contact: e.target.value })}
              />
            </Field>
            <Honeypot
              value={f.website}
              onChange={(v) => setF({ ...f, website: v })}
              label={t("contact.honeypot")}
            />
            <div>
              <SubmitButton busy={busy}>{t("concern.send")}</SubmitButton>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
