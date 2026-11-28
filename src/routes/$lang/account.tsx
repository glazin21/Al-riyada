import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession, useMe } from "@/lib/auth";
import { gradesQuery } from "@/lib/queries";
import {
  adminSecurityPost,
  gradebookApiGet,
  resolveAuthToken,
  schoolApiPost,
} from "@/lib/quick-api";
import { StudentGradebookModal } from "@/components/site/gradebook/StudentGradebookModal";
import { RoleBadges } from "@/components/site/RoleBadges";
import { isAdminOrAbove } from "@/lib/permissions";
import { useI18n } from "@/lib/i18n/context";
import { PageHeader } from "@/components/site/ui";
import { supabase } from "@/integrations/supabase/client";
import { ShieldCheck, UserCheck, LogOut, KeyRound, GraduationCap } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/$lang/account")({
  component: AccountPage,
});

function AccountPage() {
  const { lang, t } = useI18n();
  const ar = lang === "ar";
  const { session, ready } = useSession();
  const { data: me } = useMe();
  const navigate = useNavigate();

  const { data: grades } = useQuery(gradesQuery);
  const qc = useQueryClient();
  const [selectedClassId, setSelectedClassId] = useState("");
  const [savingClass, setSavingClass] = useState(false);

  const [roleCode, setRoleCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [isError, setIsError] = useState(false);

  const isApprovedUser = Boolean(
    session && (me?.status === "approved" || (me?.roles && me.roles.length > 0)),
  );
  const authToken = resolveAuthToken(session);

  const { data: myMarksData } = useQuery({
    queryKey: ["my-marks", session?.user?.id || "", authToken],
    enabled: Boolean(isApprovedUser && authToken),
    staleTime: 0,
    queryFn: () => gradebookApiGet("my_marks", {}, authToken),
  });

  if (!ready) {
    return (
      <div className="container-page py-20 text-center">{ar ? "جارٍ التحميل…" : "Loading…"}</div>
    );
  }

  if (!session) {
    return (
      <div className="container-page py-20 text-center">
        <h1 className="text-2xl font-bold text-navy">
          {ar ? "يرجى تسجيل الدخول أولاً" : "Please sign in first"}
        </h1>
        <div className="mt-6">
          <Link
            to="/$lang/auth"
            params={{ lang }}
            search={{ mode: "signin" }}
            className="rounded-full bg-navy px-6 py-2.5 font-semibold text-primary-foreground hover:bg-gold hover:text-gold-foreground"
          >
            {ar ? "تسجيل الدخول" : "Sign In"}
          </Link>
        </div>
      </div>
    );
  }

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleCode.trim()) return;
    setBusy(true);
    setMsg("");
    setIsError(false);

    try {
      const data = await adminSecurityPost(
        { action: "redeem_role_code", code: roleCode.trim() },
        authToken,
      );
      setBusy(false);
      setRoleCode("");
      await qc.invalidateQueries({ queryKey: ["me"] });
      setMsg(
        data.pendingApproval
          ? ar
            ? "تم استلام الرمز بنجاح — طلبك الآن بانتظار الاعتماد."
            : "Code redeemed — your role upgrade is now pending approval."
          : ar
            ? `تمت ترقية حسابك بنجاح إلى رتبة (${data.role})!`
            : `Your account has been upgraded to (${data.role})!`,
      );
    } catch (err: any) {
      setBusy(false);
      setIsError(true);
      setMsg(
        err?.message ||
          (ar ? "الرمز غير صالح أو منتهي الصلاحية." : "Invalid or expired role code."),
      );
    }
  };

  const handleSignOut = async () => {
    localStorage.removeItem("riyada_verified_role");
    localStorage.removeItem("riyada_test_role");
    try {
      await fetch("/api/dev-portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {
      // ignore
    }
    await supabase.auth.signOut();
    void navigate({ to: "/$lang", params: { lang }, replace: true });
  };

  const isDeveloperUser =
    me?.role === "developer" || me?.roles?.includes("developer") || me?.fullTier === 5;
  const isDeputyUser = me?.role === "deputy" || me?.roles?.includes("deputy" as any);
  const isPrinOrDev =
    isDeveloperUser || isAdminOrAbove(me?.role) || me?.roles?.includes("principal");

  return (
    <>
      <PageHeader
        title={ar ? "الملف الشخصي والحساب" : "My Account"}
        intro={
          ar
            ? "إدارة حسابك ورتبتك المعتمدة في ثانوية الريادة للمتفوقين"
            : "Manage your verified profile and permissions"
        }
      />
      <div className="container-page py-10 max-w-4xl space-y-8">
        {/* Profile Card */}
        <div className="rounded-3xl border bg-card p-6 md:p-8 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-gold">
                <UserCheck className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-navy">{session.user.email}</h2>
                <div className="mt-1 flex flex-wrap gap-2 text-xs">
                  <span
                    className={`rounded-full px-3 py-0.5 font-semibold ${
                      me?.status === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {ar
                      ? me?.status === "approved"
                        ? "معتمد"
                        : "قيد المراجعة"
                      : me?.status === "approved"
                        ? "Approved"
                        : "Pending"}
                  </span>
                  {me?.role ? (
                    <RoleBadges
                      role={me.role}
                      addons={me.addons}
                      classRoles={me.classRoles}
                      ar={ar}
                      compact={false}
                    />
                  ) : (
                    <span className="rounded-full bg-off-white px-3 py-0.5 font-semibold text-navy">
                      {ar ? "مستخدم جديد" : "New User"}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 rounded-full border border-destructive/40 px-4 py-2 text-sm font-semibold text-destructive hover:bg-destructive/10"
            >
              <LogOut className="h-4 w-4" /> {ar ? "تسجيل الخروج" : "Sign Out"}
            </button>
          </div>
        </div>

        {/* Developer & Principal Management Shortcuts */}
        {isPrinOrDev && (
          <div className="rounded-3xl border-2 border-gold/40 bg-card p-6 md:p-8 shadow-soft space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-7 w-7 text-gold" />
                <div>
                  <h3 className="text-xl font-bold text-navy">
                    {isDeveloperUser
                      ? ar
                        ? "منطقة المطور وإدارة الأمان"
                        : "Developer Area & Security Management"
                      : ar
                        ? "لوحة إدارة المدرسة"
                        : "Principal Management"}
                  </h3>
                  <p className="text-xs text-gray-text">
                    {ar
                      ? "إنشاء رموز الرتب المؤقتة، ترقية الحسابات، إدارة الحظر والكتم والبلاغات وسجل التدقيق."
                      : "Generate time-limited role codes, manage promotions, bans, mutes, reports, and audit logs."}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-navy px-3 py-1 text-xs font-bold text-gold">
                {isDeveloperUser
                  ? ar
                    ? "المطور"
                    : "DEVELOPER"
                  : isDeputyUser
                    ? ar
                      ? "المعاون"
                      : "DEPUTY"
                    : ar
                      ? "مدير المدرسة"
                      : "PRINCIPAL"}
              </span>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/$lang/students"
                params={{ lang }}
                className="rounded-full bg-navy px-4 py-2 text-xs font-bold text-gold hover:bg-gold hover:text-navy"
              >
                {ar ? "إدارة الحسابات ورموز الرتب والحظر" : "Users, Role Codes & Moderation"}
              </Link>
              <Link
                to="/$lang/grades"
                params={{ lang }}
                className="rounded-full border border-navy/20 px-4 py-2 text-xs font-semibold text-navy hover:bg-off-white"
              >
                {ar ? "الصفوف الدراسية" : "Grades"}
              </Link>
              <Link
                to="/$lang/staff"
                params={{ lang }}
                className="rounded-full border border-navy/20 px-4 py-2 text-xs font-semibold text-navy hover:bg-off-white"
              >
                {ar ? "الكادر التعليمي" : "Staff Directory"}
              </Link>
            </div>
          </div>
        )}

        {/* My Grade & Class Section */}
        <div className="rounded-3xl border bg-card p-6 md:p-8 shadow-soft space-y-4">
          <div className="flex items-center gap-3">
            <GraduationCap className="h-6 w-6 text-gold" />
            <h3 className="text-lg font-bold text-navy">
              {ar ? "الصف والشعبة الدراسية" : "Grade & Class Section"}
            </h3>
          </div>
          {(() => {
            const allClasses = (grades || []).flatMap((g: any) =>
              (g.classes || []).map((c: any) => ({
                ...c,
                gradeId: g.id,
                gradeName: ar ? g.name_ar : g.name_en || g.name_ar,
              })),
            );
            const currentCls = allClasses.find((c: any) => c.id === me?.classId);
            return (
              <div className="space-y-3">
                <p className="text-sm text-navy">
                  {currentCls ? (
                    <>
                      {ar ? "شعبتك الحالية: " : "Current class: "}
                      <Link
                        to="/$lang/classes/$class"
                        params={{ lang, class: currentCls.slug }}
                        className="font-bold underline decoration-gold"
                      >
                        {currentCls.gradeName} — {ar ? currentCls.name_ar : currentCls.name_en}
                      </Link>
                    </>
                  ) : ar ? (
                    "لم يتم ربط حسابك بشعبة دراسية بعد."
                  ) : (
                    "No class section assigned yet."
                  )}
                </p>
                {allClasses.length > 0 && (
                  <div className="flex flex-wrap gap-2 items-center">
                    <select
                      value={selectedClassId || me?.classId || ""}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="rounded-xl border bg-background px-3 py-2 text-sm text-navy"
                    >
                      <option value="">
                        {ar ? "اختر الصف والشعبة…" : "Select grade & section…"}
                      </option>
                      {allClasses.map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.gradeName} — {ar ? c.name_ar : c.name_en}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingClass || !(selectedClassId || me?.classId)}
                      onClick={async () => {
                        const targetId = selectedClassId || me?.classId;
                        const found = allClasses.find((c: any) => c.id === targetId);
                        if (!targetId) return;
                        setSavingClass(true);
                        try {
                          const token = resolveAuthToken(session);
                          await schoolApiPost(
                            {
                              action: "request_join_class",
                              classId: targetId,
                              gradeId: found?.gradeId,
                            },
                            token,
                          );
                          toast.success(ar ? "تم تحديث شعبتك بنجاح" : "Class section updated");
                          await qc.invalidateQueries({ queryKey: ["me"] });
                        } catch (err: any) {
                          toast.error(err?.message || (ar ? "تعذر التحديث" : "Update failed"));
                        } finally {
                          setSavingClass(false);
                        }
                      }}
                      className="rounded-xl bg-navy px-4 py-2 text-sm font-bold text-gold hover:bg-deep disabled:opacity-40"
                    >
                      {savingClass ? "…" : ar ? "حفظ الشعبة" : "Save Class"}
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Read-Only Student Marks Section (enabled by Principal/Developer) */}
        {isApprovedUser && myMarksData && (
          <div className="space-y-4">
            {!myMarksData.enabled ? (
              <div className="rounded-3xl border bg-off-white p-6 text-center text-sm text-muted-foreground">
                {ar
                  ? "عرض الدرجات غير مفعّل للطلبة حالياً من قبل إدارة المدرسة."
                  : "Viewing your marks is currently disabled by school administration."}
              </div>
            ) : myMarksData.student ? (
              <StudentGradebookModal
                ar={ar}
                token={authToken}
                student={myMarksData.student}
                grades={myMarksData.grades || []}
                classes={myMarksData.classes || []}
                subjects={myMarksData.subjects || []}
                structures={myMarksData.structures || {}}
                termLocks={{}}
                academicYears={myMarksData.academicYears || ["2026-2027"]}
                activeAcademicYear={myMarksData.activeAcademicYear || "2026-2027"}
                allowedClassIds={[]}
                canEditAny={false}
                readOnly
                inline
              />
            ) : null}
          </div>
        )}

        {/* Time-Limited Role Code Redemption */}
        <div className="rounded-3xl border bg-off-white p-6 md:p-8 shadow-soft">
          <div className="flex items-center gap-3">
            <KeyRound className="h-6 w-6 text-gold" />
            <h3 className="text-lg font-bold text-navy">
              {ar ? "إدخال رمز رتبة" : "Enter Role Code"}
            </h3>
          </div>
          <p className="mt-2 text-sm text-gray-text">
            {ar
              ? "إذا زوّدك المطور أو مدير المدرسة برمز رتبة مؤقت، أدخله هنا بعد تأكيد بريدك الإلكتروني."
              : "If the Developer or Principal gave you a time-limited role code, enter it here after verifying your email."}
          </p>

          <form
            onSubmit={handleRedeemCode}
            className="mt-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-navy mb-1">
                {ar ? "رمز الرتبة المؤقت" : "Role Code"}
              </label>
              <input
                type="text"
                required
                dir="ltr"
                autoComplete="off"
                placeholder="RYD-XXXXXX-XXXXXX-XXXXXX-XXXXXX"
                value={roleCode}
                onChange={(e) => setRoleCode(e.target.value)}
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm font-mono text-navy"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !roleCode.trim()}
              className="rounded-xl bg-navy px-5 py-2 text-sm font-bold text-gold hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
            >
              {busy ? (ar ? "جارٍ التحقق…" : "Checking…") : ar ? "تفعيل الرمز" : "Redeem Code"}
            </button>
          </form>

          {msg && (
            <p
              className={`mt-4 rounded-xl p-3 text-sm font-semibold ${
                isError ? "bg-destructive/10 text-destructive" : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {msg}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
