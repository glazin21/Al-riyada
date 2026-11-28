import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n/context";
import { Crest } from "@/components/site/Crest";
import { Lock } from "lucide-react";

export const Route = createFileRoute("/$lang/dev-portal")({
  component: DevPortalPage,
});

function DevPortalPage() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");

    try {
      const res = await fetch("/api/dev-portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      });

      const data = await res.json();
      setBusy(false);

      if (!res.ok) {
        setErr(
          ar
            ? data.error || "بيانات الدخول غير صحيحة"
            : data.error_en || "Invalid login credentials",
        );
        return;
      }

      // Store server-signed developer session token
      localStorage.setItem(
        "riyada_verified_role",
        JSON.stringify({
          email: data.email,
          role: "developer",
          userId: data.userId,
          roleToken: data.roleToken,
          verifiedAt: Date.now(),
        }),
      );
      localStorage.removeItem("riyada_test_role");

      void navigate({ to: "/$lang/account", params: { lang } });
      setTimeout(() => {
        window.location.reload();
      }, 500);
    } catch {
      setBusy(false);
      setErr(ar ? "بيانات الدخول غير صحيحة" : "Invalid login credentials");
    }
  };

  return (
    <div className="container-page flex min-h-[75vh] items-center justify-center py-16">
      <div className="w-full max-w-md rounded-3xl border bg-card p-8 shadow-soft">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-navy text-gold">
            <Lock className="h-6 w-6" />
          </div>
          <Crest className="mx-auto h-12 w-12 mb-3" />
          <h1 className="text-xl font-bold text-navy">{ar ? "بوابة النظام" : "System Portal"}</h1>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-navy mb-1">
              {ar ? "البريد الإلكتروني" : "Email"}
            </label>
            <input
              type="email"
              required
              dir="ltr"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border bg-background px-4 py-2.5 text-sm text-navy"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-navy mb-1">
              {ar ? "رمز المرور" : "Passcode"}
            </label>
            <input
              type="password"
              required
              dir="ltr"
              autoComplete="current-password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-xl border bg-background px-4 py-2.5 text-sm text-navy"
            />
          </div>

          {err && (
            <div className="rounded-xl bg-destructive/10 p-3 text-center text-xs font-semibold text-destructive">
              {err}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-navy py-2.5 text-sm font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground transition-colors disabled:opacity-50"
          >
            {busy ? (ar ? "جارٍ التحقق…" : "Authenticating…") : ar ? "دخول" : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
