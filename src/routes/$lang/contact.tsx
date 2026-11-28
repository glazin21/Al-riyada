import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Clock, Mail, MapPin, Phone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { submitContact } from "@/lib/forms.functions";
import { useI18n } from "@/lib/i18n/context";
import { pageSeo } from "@/lib/seo";
import { PageHeader } from "@/components/site/ui";
import { Field, Honeypot, Input, SubmitButton, Textarea } from "@/components/site/form";

export const Route = createFileRoute("/$lang/contact")({
  head: (ctx) => pageSeo(ctx, "contact"),
  component: ContactPage,
});

function ContactPage() {
  const { t, tr, site } = useI18n();
  const send = useServerFn(submitContact);
  const [f, setF] = useState({ name: "", email: "", subject: "", message: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const g = site.general;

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
      <PageHeader title={t("contact.title")} intro={t("contact.intro")} />
      <div className="container-page grid gap-10 py-10 lg:grid-cols-[1fr_1.3fr]">
        <aside className="space-y-4">
          {g.email && (
            <a
              href={`mailto:${g.email}`}
              className="flex items-center gap-3 rounded-2xl border bg-card p-5 shadow-soft hover:border-navy"
            >
              <Mail className="h-5 w-5 text-gold" aria-hidden />
              <span dir="ltr" className="font-semibold text-navy">
                {g.email}
              </span>
            </a>
          )}
          {g.phone && (
            <a
              href={`tel:${g.phone.replace(/[^\d+]/g, "")}`}
              className="flex items-center gap-3 rounded-2xl border bg-card p-5 shadow-soft hover:border-navy"
            >
              <Phone className="h-5 w-5 text-gold" aria-hidden />
              <span dir="ltr" className="font-semibold text-navy">
                {g.phone}
              </span>
            </a>
          )}
          {tr(g, "address") && (
            <p className="flex items-start gap-3 rounded-2xl border bg-card p-5 shadow-soft">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden />
              <span>
                <span className="block text-xs font-semibold text-gray-text">
                  {t("contact.address")}
                </span>
                {tr(g, "address")}
              </span>
            </p>
          )}
          {tr(g, "hours") && (
            <p className="flex items-start gap-3 rounded-2xl border bg-card p-5 shadow-soft">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden />
              <span>
                <span className="block text-xs font-semibold text-gray-text">
                  {t("contact.hours")}
                </span>
                {tr(g, "hours")}
              </span>
            </p>
          )}
        </aside>

        <section className="relative rounded-3xl border bg-off-white p-6 md:p-8">
          {sent ? (
            <p role="status" className="flex items-center gap-3 text-lg font-semibold text-navy">
              <CheckCircle2 className="h-6 w-6 text-gold" aria-hidden /> {t("contact.sent")}
            </p>
          ) : (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
              <Field label={t("contact.name")}>
                <Input
                  required
                  minLength={2}
                  maxLength={100}
                  value={f.name}
                  onChange={(e) => set("name")(e.target.value)}
                  autoComplete="name"
                />
              </Field>
              <Field label={t("contact.email")}>
                <Input
                  required
                  type="email"
                  maxLength={200}
                  dir="ltr"
                  value={f.email}
                  onChange={(e) => set("email")(e.target.value)}
                  autoComplete="email"
                />
              </Field>
              <Field label={t("contact.subject")} className="sm:col-span-2">
                <Input
                  maxLength={200}
                  value={f.subject}
                  onChange={(e) => set("subject")(e.target.value)}
                />
              </Field>
              <Field label={t("contact.message")} className="sm:col-span-2">
                <Textarea
                  required
                  minLength={10}
                  maxLength={4000}
                  value={f.message}
                  onChange={(e) => set("message")(e.target.value)}
                />
              </Field>
              <Honeypot value={f.website} onChange={set("website")} label={t("contact.honeypot")} />
              <div className="sm:col-span-2">
                <SubmitButton busy={busy}>{t("contact.send")}</SubmitButton>
              </div>
            </form>
          )}
        </section>
      </div>
    </>
  );
}
