import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, MailCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getSiteUrl } from "@/lib/site-url";
import { gradesQuery } from "@/lib/queries";
import { useI18n, type TKey } from "@/lib/i18n/context";
import { useSession } from "@/lib/auth";
import { pageSeo } from "@/lib/seo";
import { Crest } from "@/components/site/Crest";
import { Field, Input, Select, SubmitButton } from "@/components/site/form";
import { passwordProblems } from "@/lib/password";

type Mode = "signin" | "signup" | "forgot" | "verify" | "reset";

export const Route = createFileRoute("/$lang/auth")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { mode?: Mode | undefined; email?: string | undefined } => ({
    mode:
      s["mode"] === "signup" ||
      s["mode"] === "forgot" ||
      s["mode"] === "signin" ||
      s["mode"] === "verify" ||
      s["mode"] === "reset"
        ? (s["mode"] as Mode)
        : undefined,
    email: typeof s["email"] === "string" ? s["email"].slice(0, 200) : undefined,
  }),
  head: (ctx) => ({
    ...pageSeo(ctx, "auth"),
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t, lang } = useI18n();
  const { mode = "signin", email: preEmail } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { session, ready } = useSession();

  useEffect(() => {
    if (ready && session && mode !== "reset")
      void navigate({ to: "/$lang", params: { lang }, replace: true });
  }, [ready, session, navigate, lang, mode]);

  const tabs: { id: Mode; label: string }[] = [
    { id: "signin", label: t("auth.signin") },
    { id: "signup", label: t("auth.signup") },
  ];

  return (
    <div className="container-page grid min-h-[70vh] items-start gap-10 py-10 md:py-16 lg:grid-cols-[1fr_1.2fr]">
      <aside className="hidden rounded-3xl bg-deep p-10 text-primary-foreground lg:block">
        <Crest className="h-16 w-16" />
        <h1 className="mt-6 text-3xl text-primary-foreground">
          {mode === "signup" ? t("auth.signup") : t("auth.signin")}
        </h1>
        <p className="mt-4 text-primary-foreground/80">{t("auth.sideNote" as TKey)}</p>
        <ul className="mt-8 space-y-3 text-sm text-primary-foreground/90">
          {(["auth.side1", "auth.side2", "auth.side3"] as unknown as TKey[]).map((k) => (
            <li key={k} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden /> {t(k)}
            </li>
          ))}
        </ul>
      </aside>

      <section className="rounded-3xl border bg-card p-6 shadow-soft md:p-8">
        {mode !== "forgot" && mode !== "reset" && (
          <div role="tablist" className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-off-white p-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={mode === tab.id}
                onClick={() => void navigate({ search: (p) => ({ ...p, mode: tab.id }) })}
                className={`rounded-full py-2 text-sm font-semibold transition-colors ${mode === tab.id ? "bg-navy text-primary-foreground" : "text-navy hover:text-gold"}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
        {mode === "signin" && <SignIn preEmail={preEmail} />}
        {mode === "signup" && <SignUp preEmail={preEmail} />}
        {mode === "forgot" && <Forgot preEmail={preEmail} />}
        {mode === "reset" && <ResetPassword />}
      </section>
    </div>
  );
}

function SignIn({ preEmail }: { preEmail?: string | undefined }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState(preEmail ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setBusy(false);
      return setErr(
        error.message.toLowerCase().includes("confirm") ? t("auth.checkEmail") : t("auth.invalid"),
      );
    }
    // Check server-side ban status immediately so banned accounts cannot sign in
    if (data?.session?.access_token) {
      try {
        const chk = await fetch("/api/verify-role", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        }).then((r) => r.json());
        if (chk?.status === "banned") {
          await supabase.auth.signOut();
          setBusy(false);
          return setErr(
            lang === "ar"
              ? "لا يمكن تسجيل الدخول إلى هذا الحساب حالياً."
              : "This account cannot sign in at this time.",
          );
        }
      } catch {
        // ignore transient network check
      }
    }
    setBusy(false);
    void navigate({ to: "/$lang/account", params: { lang } });
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <h2 className="text-2xl lg:hidden">{t("auth.signin")}</h2>
      <Field label={t("auth.email")}>
        <Input
          type="email"
          required
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field label={t("auth.password")}>
        <Input
          type="password"
          required
          dir="ltr"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      {err && (
        <p
          role="alert"
          className="rounded-xl bg-destructive/10 px-4 py-2 text-sm font-semibold text-destructive"
        >
          {err}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SubmitButton busy={busy}>{t("auth.signin")}</SubmitButton>
        <Link
          to="/$lang/auth"
          params={{ lang }}
          search={{ mode: "forgot", email: email || undefined }}
          className="text-sm font-semibold text-navy underline underline-offset-4"
        >
          {t("auth.forgot")}
        </Link>
      </div>
    </form>
  );
}

function SignUp({ preEmail }: { preEmail?: string | undefined }) {
  const { t, tr, site, lang } = useI18n();
  const navigate = useNavigate();
  const ar = lang === "ar";
  const { data: gradesWithClasses } = useQuery(gradesQuery);
  const [f, setF] = useState({
    first: "",
    father: "",
    grandfather: "",
    grade: "",
    requestedSection: "",
    guardianName: "",
    guardianPhone: "",
    email: preEmail ?? "",
    password: "",
    agree: false,
    consent: false,
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const problems = passwordProblems(f.password);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const selectedGradeObj = (gradesWithClasses || []).find((g: any) => g.id === f.grade);
  const availableSections: any[] = selectedGradeObj?.classes || [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");

    // Validate three-part name: letters only in Arabic or English
    const nameRegex = /^[\u0600-\u06FFa-zA-Z\s'-]+$/;
    if (
      !f.first.trim() ||
      !f.father.trim() ||
      !f.grandfather.trim() ||
      !nameRegex.test(f.first) ||
      !nameRegex.test(f.father) ||
      !nameRegex.test(f.grandfather)
    ) {
      return setErr(
        ar
          ? "يرجى كتابة الاسم الثلاثي كاملاً بحروف عربية أو إنجليزية فقط دون أرقام أو رموز."
          : "Please enter your full three-part name using letters only (Arabic or English).",
      );
    }

    if (problems.length) return setErr(t("auth.weak"));
    if (!f.agree) return setErr(t("common.required"));
    setBusy(true);
    const siteUrl = getSiteUrl();

    const fullNameThreePart = `${f.first.trim()} ${f.father.trim()} ${f.grandfather.trim()}`;

    const matchedClass = availableSections.find(
      (c: any) => c.id === f.requestedSection || c.name_ar === f.requestedSection,
    );

    const { error } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: {
        emailRedirectTo: `${siteUrl}/${lang}/account`,
        data: {
          first_name: `${f.first.trim()} ${f.father.trim()}`,
          last_name: f.grandfather.trim(),
          full_name_three_part: fullNameThreePart,
          requested_role: "student",
          grade_id: f.grade || null,
          class_id: matchedClass?.id || null,
          requested_section:
            (matchedClass?.name_ar || f.requestedSection.trim()).slice(0, 60) || undefined,
          guardian_name: f.guardianName.trim().slice(0, 120) || undefined,
          guardian_phone: f.guardianPhone.trim().slice(0, 30) || undefined,
          photo_consent: f.consent ? "true" : "false",
          lang,
        },
      },
    });
    setBusy(false);
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("password") || m.includes("weak") || m.includes("pwned"))
        return setErr(t("auth.weak"));
      return setErr(error.message || t("common.error"));
    }
    // If auto-logged in, navigate to account
    const { data: sessionRes } = await supabase.auth.getSession();
    if (sessionRes?.session) {
      void navigate({ to: "/$lang/account", params: { lang } });
      return;
    }
    setDone(true);
  };

  if (done)
    return (
      <div role="status" className="py-6 text-center">
        <MailCheck className="mx-auto h-12 w-12 text-gold" aria-hidden />
        <h2 className="mt-4 text-2xl">{t("auth.checkEmail")}</h2>
        <p className="mt-3">{t("auth.pendingNote")}</p>
      </div>
    );

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
      <h2 className="text-2xl sm:col-span-3 lg:hidden">{t("auth.signup")}</h2>
      <Field label={ar ? "الاسم الأول *" : "First Name *"}>
        <Input
          required
          maxLength={40}
          autoComplete="given-name"
          value={f.first}
          onChange={(e) => set("first", e.target.value)}
        />
      </Field>
      <Field label={ar ? "اسم الأب *" : "Father's Name *"}>
        <Input
          required
          maxLength={40}
          autoComplete="additional-name"
          value={f.father}
          onChange={(e) => set("father", e.target.value)}
        />
      </Field>
      <Field label={ar ? "اسم الجد أو اللقب *" : "Grandfather / Surname *"}>
        <Input
          required
          maxLength={40}
          autoComplete="family-name"
          value={f.grandfather}
          onChange={(e) => set("grandfather", e.target.value)}
        />
      </Field>
      <Field
        label={ar ? "الصف المطلوب (اختياري)" : "Requested Grade (optional)"}
        className="sm:col-span-3"
      >
        <Select
          value={f.grade}
          onChange={(e) => {
            set("grade", e.target.value);
            set("requestedSection", "");
          }}
        >
          <option value="">{ar ? "— غير محدد —" : "— Optional —"}</option>
          {site.grades.map((g) => (
            <option key={g.id} value={g.id}>
              {tr(g, "name")}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label={ar ? "الشعبة المطلوبة (اختياري)" : "Requested Section (optional)"}
        className="sm:col-span-1"
      >
        {availableSections.length > 0 ? (
          <Select
            value={f.requestedSection}
            onChange={(e) => set("requestedSection", e.target.value)}
          >
            <option value="">{ar ? "— اختياري —" : "— Optional —"}</option>
            {availableSections.map((c: any) => (
              <option key={c.id} value={c.id}>
                {ar ? c.name_ar : c.name_en || c.name_ar}
              </option>
            ))}
          </Select>
        ) : (
          <Input
            maxLength={40}
            placeholder={ar ? "مثال: أ أو ب" : "e.g. A or B"}
            value={f.requestedSection}
            onChange={(e) => set("requestedSection", e.target.value)}
          />
        )}
      </Field>

      <Field
        label={ar ? "اسم ولي الأمر (اختياري)" : "Guardian Name (optional)"}
        className="sm:col-span-1"
      >
        <Input
          maxLength={80}
          value={f.guardianName}
          onChange={(e) => set("guardianName", e.target.value)}
        />
      </Field>

      <Field
        label={ar ? "هاتف ولي الأمر (اختياري)" : "Guardian Phone (optional)"}
        className="sm:col-span-1"
      >
        <Input
          type="tel"
          dir="ltr"
          maxLength={30}
          value={f.guardianPhone}
          onChange={(e) => set("guardianPhone", e.target.value)}
        />
      </Field>
      <Field label={t("auth.email")} className="sm:col-span-3">
        <Input
          type="email"
          required
          dir="ltr"
          autoComplete="email"
          maxLength={200}
          value={f.email}
          onChange={(e) => set("email", e.target.value)}
        />
      </Field>
      <Field label={t("auth.password")} className="sm:col-span-3">
        <Input
          type="password"
          required
          dir="ltr"
          autoComplete="new-password"
          value={f.password}
          onChange={(e) => set("password", e.target.value)}
          aria-describedby="pw-rules"
        />
      </Field>
      <ul id="pw-rules" className="grid gap-1 text-xs sm:col-span-3 sm:grid-cols-2">
        {(["auth.pw.len", "auth.pw.case", "auth.pw.num", "auth.pw.sym"] as const).map((k) => (
          <li
            key={k}
            className={`flex items-center gap-1.5 ${problems.includes(k) ? "text-gray-text" : "font-semibold text-navy"}`}
          >
            <CheckCircle2
              className={`h-3.5 w-3.5 ${problems.includes(k) ? "opacity-30" : "text-gold"}`}
              aria-hidden
            />{" "}
            {t(k)}
          </li>
        ))}
      </ul>
      <label className="flex items-start gap-2 text-sm sm:col-span-3">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 accent-navy"
          checked={f.agree}
          onChange={(e) => set("agree", e.target.checked)}
          required
        />
        <span>
          {t("auth.agree")}{" "}
          <Link to="/$lang/privacy" params={{ lang }} className="font-semibold text-navy underline">
            {t("nav.privacy")}
          </Link>
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm sm:col-span-3">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 accent-navy"
          checked={f.consent}
          onChange={(e) => set("consent", e.target.checked)}
        />
        <span>{t("auth.photoConsent")}</span>
      </label>
      {err && (
        <p
          role="alert"
          className="rounded-xl bg-destructive/10 px-4 py-2 text-sm font-semibold text-destructive sm:col-span-3"
        >
          {err}
        </p>
      )}
      <div className="sm:col-span-3">
        <SubmitButton busy={busy}>{t("auth.signup")}</SubmitButton>
      </div>
    </form>
  );
}

function Forgot({ preEmail }: { preEmail?: string | undefined }) {
  const { t, lang } = useI18n();
  const [email, setEmail] = useState(preEmail ?? "");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const siteUrl = getSiteUrl();
    await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${siteUrl}/${lang}/auth?mode=reset`,
    });
    setBusy(false);
    // Same message whether or not the address exists, so accounts can't be discovered.
    setSent(true);
  };
  return (
    <div>
      <h2 className="mb-4 text-2xl">{t("auth.forgot")}</h2>
      {sent ? (
        <p role="status" className="flex items-center gap-2 font-semibold text-navy">
          <MailCheck className="h-5 w-5 text-gold" aria-hidden /> {t("auth.resetSent")}
        </p>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <Field label={t("auth.email")}>
            <Input
              type="email"
              required
              dir="ltr"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <SubmitButton busy={busy}>{t("auth.sendReset")}</SubmitButton>
        </form>
      )}
      <Link
        to="/$lang/auth"
        params={{ lang }}
        search={{ mode: "signin" }}
        className="mt-6 inline-block text-sm font-semibold text-navy underline underline-offset-4"
      >
        {t("common.back")}
      </Link>
    </div>
  );
}

function ResetPassword() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const problems = passwordProblems(password);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    if (problems.length) return setErr(t("auth.weak"));
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setErr(error.message || t("common.error"));
    setDone(true);
    setTimeout(() => {
      void navigate({ to: "/$lang/account", params: { lang } });
    }, 1200);
  };

  return (
    <div>
      <h2 className="mb-4 text-2xl">
        {lang === "ar" ? "تعيين كلمة مرور جديدة" : "Set New Password"}
      </h2>
      {done ? (
        <p role="status" className="flex items-center gap-2 font-semibold text-navy">
          <CheckCircle2 className="h-5 w-5 text-gold" aria-hidden />
          {lang === "ar" ? "تم تحديث كلمة المرور بنجاح!" : "Password updated successfully!"}
        </p>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <Field label={t("auth.password")}>
            <Input
              type="password"
              required
              dir="ltr"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {err && (
            <p
              role="alert"
              className="rounded-xl bg-destructive/10 px-4 py-2 text-sm font-semibold text-destructive"
            >
              {err}
            </p>
          )}
          <SubmitButton busy={busy}>
            {lang === "ar" ? "حفظ كلمة المرور" : "Save Password"}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
