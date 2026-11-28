import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Unlock,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { adminSecurityGet, adminSecurityPost, schoolApiPost } from "@/lib/quick-api";
import { getCodeGeneratableRoles, getRoleLabel, type PrimaryRole } from "@/lib/permissions";
import { RoleBadges } from "@/components/site/RoleBadges";

export function formatRelativeTime(tsMs: number, ar: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return ar ? "الآن" : "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return ar ? `منذ ${mins} د` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return ar ? `منذ ${hrs} س` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return ar ? `منذ ${days} يوم` : `${days}d ago`;
}

export function DeveloperPresenceBadge({
  entry,
  ar,
}: {
  entry?: { lastActiveAt: number; online: boolean };
  ar: boolean;
}) {
  if (!entry) return null;
  const exact = new Date(entry.lastActiveAt).toLocaleString(ar ? "ar-IQ" : "en-GB");
  return (
    <span
      title={exact}
      className="inline-flex items-center gap-1.5 rounded-full border bg-off-white px-2 py-0.5 text-[10px] font-semibold text-navy"
    >
      <span
        className={`h-2 w-2 rounded-full ${entry.online ? "bg-emerald-500" : "bg-gray-400"}`}
        aria-hidden
      />
      {entry.online ? (ar ? "متصل الآن" : "Online") : formatRelativeTime(entry.lastActiveAt, ar)}
    </span>
  );
}

export function RoleCodesPanel({
  ar,
  token,
  isDev,
  actorRole,
}: {
  ar: boolean;
  token: string;
  isDev: boolean;
  actorRole?: string | null;
}) {
  const allowedCodeRoles = getCodeGeneratableRoles(
    actorRole || (isDev ? "developer" : "principal"),
  );
  const [codes, setCodes] = useState<any[]>([]);
  const [settings, setSettings] = useState({
    requireApprovalAfterCode: false,
    activityTrackingEnabled: true,
    principalCanSeeEditOriginals: false,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [role, setRole] = useState<PrimaryRole>(allowedCodeRoles[0] || "teacher");
  const [expiresInHours, setExpiresInHours] = useState("24");
  const [maxUses, setMaxUses] = useState("1");
  const [note, setNote] = useState("");
  const [lockedEmail, setLockedEmail] = useState("");
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadCodes = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminSecurityGet("role_codes", {}, token);
      setCodes(Array.isArray(data.codes) ? data.codes : []);
      if (data.settings) setSettings(data.settings);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر تحميل رموز الرتب" : "Failed to load role codes"));
    } finally {
      setLoading(false);
    }
  }, [token, ar]);

  useEffect(() => {
    void loadCodes();
  }, [loadCodes]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setCreatedCode(null);
    try {
      const res = await adminSecurityPost(
        {
          action: "create_role_code",
          role: allowedCodeRoles.includes(role) ? role : allowedCodeRoles[0] || "teacher",
          expiresInHours: Number(expiresInHours) || 24,
          maxUses: Number(maxUses) || 1,
          note: note.trim(),
          lockedEmail: lockedEmail.trim(),
        },
        token,
      );
      setCreatedCode(res.code || null);
      setNote("");
      setLockedEmail("");
      toast.success(
        ar
          ? "تم إنشاء رمز الرتبة! انسخه الآن لأنه يظهر مرة واحدة فقط."
          : "Role code generated! Copy it now — it is shown only once.",
      );
      await loadCodes();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل إنشاء الرمز" : "Failed to generate code"));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (codeId: string) => {
    if (!window.confirm(ar ? "هل تريد إلغاء هذا الرمز نهائياً؟" : "Revoke this code?")) return;
    setBusy(true);
    try {
      await adminSecurityPost({ action: "revoke_role_code", codeId }, token);
      toast.success(ar ? "تم إلغاء الرمز" : "Code revoked");
      await loadCodes();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الإلغاء" : "Revoke failed"));
    } finally {
      setBusy(false);
    }
  };

  const updateSetting = async (patch: Partial<typeof settings>) => {
    setBusy(true);
    try {
      const res = await adminSecurityPost({ action: "update_security_settings", ...patch }, token);
      if (res.settings) setSettings(res.settings);
      toast.success(ar ? "تم حفظ الإعداد" : "Setting saved");
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل التحديث" : "Update failed"));
    } finally {
      setBusy(false);
    }
  };

  const copyCode = () => {
    if (!createdCode) return;
    void navigator.clipboard?.writeText(createdCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border bg-card p-6 shadow-soft space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-bold text-navy flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-gold" />
            {ar ? "إنشاء رموز الرتب المؤقتة" : "Generate Time-Limited Role Codes"}
          </h2>
          <button
            type="button"
            onClick={() => void loadCodes()}
            className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold text-navy"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {ar ? "تحديث" : "Refresh"}
          </button>
        </div>

        <form
          onSubmit={handleGenerate}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end"
        >
          <div>
            <label className="block text-xs font-bold mb-1">{ar ? "الرتبة" : "Role"}</label>
            <select
              value={allowedCodeRoles.includes(role) ? role : allowedCodeRoles[0] || "teacher"}
              onChange={(e) => setRole(e.target.value as PrimaryRole)}
              className="w-full rounded-xl border bg-background px-3 py-2 text-xs font-semibold text-navy"
            >
              {allowedCodeRoles.map((r) => (
                <option key={r} value={r}>
                  {getRoleLabel(r, ar)} ({getRoleLabel(r, !ar)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{ar ? "مدة الصلاحية" : "Expiry"}</label>
            <select
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(e.target.value)}
              className="w-full rounded-xl border bg-background px-3 py-2 text-xs font-semibold text-navy"
            >
              <option value="1">{ar ? "ساعة واحدة" : "1 hour"}</option>
              <option value="24">{ar ? "24 ساعة (افتراضي)" : "24 hours (default)"}</option>
              <option value="168">{ar ? "7 أيام" : "7 days"}</option>
              <option value="720">{ar ? "30 يوماً" : "30 days"}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">
              {ar ? "عدد الاستخدامات" : "Max Uses"}
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              className="w-full rounded-xl border bg-background px-3 py-2 text-xs text-navy"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">
              {ar ? "قفل على بريد محدد (اختياري)" : "Lock to Email (optional)"}
            </label>
            <input
              type="email"
              dir="ltr"
              value={lockedEmail}
              onChange={(e) => setLockedEmail(e.target.value)}
              placeholder="name@school.edu"
              className="w-full rounded-xl border bg-background px-3 py-2 text-xs text-navy"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">
              {ar ? "ملاحظة (لمن هذا الرمز)" : "Note (optional)"}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={ar ? "مثال: أستاذ الرياضيات" : "e.g. Math Teacher"}
              className="w-full rounded-xl border bg-background px-3 py-2 text-xs text-navy"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2 text-xs font-bold text-gold hover:bg-gold hover:text-navy disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              {ar ? "إنشاء رمز آمن جديد" : "Generate Secure Code"}
            </button>
          </div>
        </form>

        {createdCode && (
          <div className="rounded-2xl border-2 border-gold bg-light-gold/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-navy">
                {ar
                  ? "انسخ هذا الرمز الآن — لن يظهر مرة أخرى (يُحفظ كـ Hash فقط في قاعدة البيانات):"
                  : "Copy this code now — it will not be shown again (only its hash is stored):"}
              </p>
              <code
                dir="ltr"
                className="mt-1 inline-block rounded-lg bg-navy px-3 py-1.5 font-mono text-sm font-bold text-gold"
              >
                {createdCode}
              </code>
            </div>
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-xs font-bold text-gold"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? (ar ? "تم النسخ" : "Copied") : ar ? "نسخ الرمز" : "Copy"}
            </button>
          </div>
        )}

        {isDev && (
          <div className="rounded-2xl border bg-off-white p-4 space-y-2.5 text-xs">
            <p className="font-bold text-navy">
              {ar
                ? "إعدادات الأمان والتدقيق (للمطور فقط):"
                : "Security & Audit Settings (Developer Only):"}
            </p>
            <label className="flex items-center gap-2 cursor-pointer text-navy">
              <input
                type="checkbox"
                disabled={busy}
                checked={settings.requireApprovalAfterCode}
                onChange={(e) => void updateSetting({ requireApprovalAfterCode: e.target.checked })}
              />
              {ar
                ? "تطلب موافقة إضافية في قائمة الانتظار بعد استخدام رمز الرتبة"
                : "Require extra approval in Pending queue after redeeming a role code"}
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-navy">
              <input
                type="checkbox"
                disabled={busy}
                checked={settings.activityTrackingEnabled}
                onChange={(e) => void updateSetting({ activityTrackingEnabled: e.target.checked })}
              />
              {ar
                ? "تفعيل تتبع حالة الاتصال وآخر نشاط (مرئي للمطور فقط)"
                : "Track online status & last activity (visible to Developer only)"}
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-navy">
              <input
                type="checkbox"
                disabled={busy}
                checked={settings.principalCanSeeEditOriginals}
                onChange={(e) =>
                  void updateSetting({ principalCanSeeEditOriginals: e.target.checked })
                }
              />
              {ar
                ? "السماح للمدير برؤية النص الأصلي للرسائل المعدّلة في سجل التدقيق"
                : "Allow Principal to see original text of edited messages in audit log"}
            </label>
          </div>
        )}

        <div className="space-y-2">
          <h3 className="text-sm font-bold text-navy">
            {ar ? "سجل الرموز المنشأة:" : "Generated Codes:"}
          </h3>
          {loading ? (
            <p className="text-xs text-muted-foreground">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
          ) : codes.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {ar ? "لا توجد رموز منشأة بعد." : "No role codes created yet."}
            </p>
          ) : (
            <div className="divide-y text-xs">
              {codes.map((c) => (
                <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <RoleBadges role={c.role} ar={ar} />
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-bold ${
                          c.status === "active"
                            ? "bg-emerald-100 text-emerald-800"
                            : c.status === "used"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-destructive/15 text-destructive"
                        }`}
                      >
                        {c.status}
                      </span>
                      <span className="text-muted-foreground">
                        {ar
                          ? `متبقي: ${c.usesLeft}/${c.maxUses}`
                          : `Uses left: ${c.usesLeft}/${c.maxUses}`}
                      </span>
                      <span className="text-muted-foreground">
                        {ar ? "ينتهي:" : "Expires:"}{" "}
                        {new Date(c.expiresAt).toLocaleString(ar ? "ar-IQ" : "en-GB")}
                      </span>
                    </div>
                    {(c.note || c.lockedEmail) && (
                      <p className="text-muted-foreground">
                        {c.note ? `${c.note} ` : ""}
                        {c.lockedEmail
                          ? `(${ar ? "مقفل على:" : "Locked to:"} ${c.lockedEmail})`
                          : ""}
                      </p>
                    )}
                    {Array.isArray(c.usedBy) && c.usedBy.length > 0 && (
                      <p className="text-[11px] text-navy">
                        {ar ? "استخدمه:" : "Used by:"}{" "}
                        {c.usedBy.map((u: any) => u.email || u.userId).join(", ")}
                      </p>
                    )}
                  </div>
                  {c.status === "active" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRevoke(c.id)}
                      className="rounded-full border border-destructive/40 bg-destructive/10 px-3 py-1 font-bold text-destructive hover:bg-destructive hover:text-white"
                    >
                      {ar ? "إلغاء الرمز" : "Revoke"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function BansMutesPanel({
  ar,
  token,
  isPrinOrDev,
  canBanStudents,
}: {
  ar: boolean;
  token: string;
  isPrinOrDev: boolean;
  canBanStudents?: boolean;
}) {
  const canBanAny = isPrinOrDev || Boolean(canBanStudents);
  const [bans, setBans] = useState<any[]>([]);
  const [mutes, setMutes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [banEmail, setBanEmail] = useState("");
  const [banReason, setBanReason] = useState("");
  const [banDuration, setBanDuration] = useState("7");
  const [customDays, setCustomDays] = useState("3");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminSecurityGet("bans_mutes", {}, token);
      setBans(Array.isArray(data.bans) ? data.bans : []);
      setMutes(Array.isArray(data.mutes) ? data.mutes : []);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر التحميل" : "Failed to load"));
    } finally {
      setLoading(false);
    }
  }, [token, ar]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleBanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!banEmail.trim()) return;
    const days = banDuration === "custom" ? Number(customDays) || 1 : Number(banDuration);
    if (
      !window.confirm(
        ar
          ? `تأكيد حظر الحساب (${banEmail.trim()})؟ سيتم إنهاء جلسته فوراً.`
          : `Confirm banning ${banEmail.trim()}? Any active session will end immediately.`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await adminSecurityPost(
        {
          action: "ban_user",
          targetEmail: banEmail.trim().toLowerCase(),
          reason: banReason.trim() || (ar ? "مخالفة" : "Violation"),
          durationDays: days,
        },
        token,
      );
      setBanEmail("");
      setBanReason("");
      toast.success(ar ? "تم حظر الحساب فوراً" : "Account banned immediately");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الحظر" : "Ban failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleUnban = async (b: any) => {
    setBusy(true);
    try {
      await adminSecurityPost(
        { action: "unban_user", targetUserId: b.userId, targetEmail: b.email },
        token,
      );
      toast.success(ar ? "تم رفع الحظر" : "User unbanned");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل رفع الحظر" : "Unban failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleUnmute = async (m: any) => {
    setBusy(true);
    try {
      await adminSecurityPost(
        {
          action: "unmute_user",
          targetUserId: m.userId,
          targetEmail: m.email,
          classId: m.classId,
        },
        token,
      );
      toast.success(ar ? "تم رفع الكتم" : "User unmuted");
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل رفع الكتم" : "Unmute failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {canBanAny && (
        <div className="rounded-3xl border bg-card p-6 shadow-soft space-y-4">
          <h2 className="font-serif text-xl font-bold text-navy flex items-center gap-2">
            <Ban className="h-5 w-5 text-destructive" />
            {isPrinOrDev
              ? ar
                ? "حظر حساب مستخدم"
                : "Ban User Account"
              : ar
                ? "حظر حساب طالب (صلاحية الإشراف)"
                : "Ban Student Account (Supervision)"}
          </h2>
          <form onSubmit={handleBanSubmit} className="grid gap-3 sm:grid-cols-4 items-end">
            <div>
              <label className="block text-xs font-bold mb-1">
                {ar ? "البريد الإلكتروني *" : "User Email *"}
              </label>
              <input
                type="email"
                required
                dir="ltr"
                value={banEmail}
                onChange={(e) => setBanEmail(e.target.value)}
                className="w-full rounded-xl border bg-background px-3 py-2 text-xs text-navy"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{ar ? "السبب *" : "Reason *"}</label>
              <input
                type="text"
                required
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                className="w-full rounded-xl border bg-background px-3 py-2 text-xs text-navy"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">{ar ? "المدة" : "Duration"}</label>
              <select
                value={banDuration}
                onChange={(e) => setBanDuration(e.target.value)}
                className="w-full rounded-xl border bg-background px-3 py-2 text-xs text-navy"
              >
                <option value="1">{ar ? "يوم واحد" : "1 day"}</option>
                <option value="7">{ar ? "7 أيام" : "7 days"}</option>
                <option value="30">{ar ? "30 يوماً" : "30 days"}</option>
                <option value="0">{ar ? "دائم" : "Permanent"}</option>
                <option value="custom">{ar ? "مخصص (أيام)" : "Custom (days)"}</option>
              </select>
            </div>
            {banDuration === "custom" ? (
              <div className="flex gap-2 items-end">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                  className="w-20 rounded-xl border bg-background px-2.5 py-2 text-xs text-navy"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 rounded-xl bg-destructive px-4 py-2 text-xs font-bold text-white"
                >
                  {ar ? "حظر" : "Ban"}
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-destructive px-4 py-2 text-xs font-bold text-white"
              >
                {ar ? "حظر الحساب" : "Ban Account"}
              </button>
            )}
          </form>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {canBanAny && (
          <div className="rounded-3xl border bg-card p-6 shadow-soft space-y-3">
            <h3 className="font-serif text-lg font-bold text-navy flex items-center gap-2">
              <Ban className="h-4 w-4 text-destructive" />
              {ar ? `الحسابات المحظورة (${bans.length})` : `Banned Users (${bans.length})`}
            </h3>
            {loading ? (
              <p className="text-xs text-muted-foreground">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
            ) : bans.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {ar ? "لا يوجد مستخدمون محظورون حالياً." : "No banned users."}
              </p>
            ) : (
              <div className="divide-y text-xs">
                {bans.map((b, i) => (
                  <div key={b.userId || b.email || i} className="py-3 flex justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="font-bold text-navy">{b.email || b.userId}</p>
                      <p className="text-muted-foreground">
                        {ar ? "السبب:" : "Reason:"} {b.reason}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {ar ? "بواسطة:" : "By:"} {b.bannedBy} •{" "}
                        {b.expiresAt
                          ? `${ar ? "ينتهي:" : "Ends:"} ${new Date(b.expiresAt).toLocaleString(ar ? "ar-IQ" : "en-GB")}`
                          : ar
                            ? "حظر دائم"
                            : "Permanent"}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUnban(b)}
                      className="self-start inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-300 px-3 py-1 font-bold text-emerald-800"
                    >
                      <Unlock className="h-3 w-3" />
                      {ar ? "رفع الحظر" : "Unban"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="rounded-3xl border bg-card p-6 shadow-soft space-y-3">
          <h3 className="font-serif text-lg font-bold text-navy flex items-center gap-2">
            <VolumeX className="h-4 w-4 text-gold" />
            {ar ? `الحسابات المكتومة (${mutes.length})` : `Muted Users (${mutes.length})`}
          </h3>
          {loading ? (
            <p className="text-xs text-muted-foreground">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
          ) : mutes.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {ar ? "لا يوجد مستخدمون مكتومون حالياً." : "No muted users."}
            </p>
          ) : (
            <div className="divide-y text-xs">
              {mutes.map((m, i) => (
                <div key={m.userId || m.email || i} className="py-3 flex justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="font-bold text-navy">{m.email || m.userId}</p>
                    <p className="text-muted-foreground">
                      {ar ? "السبب:" : "Reason:"} {m.reason}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {ar ? "بواسطة:" : "By:"} {m.mutedBy} •{" "}
                      {m.expiresAt
                        ? `${ar ? "ينتهي:" : "Ends:"} ${new Date(m.expiresAt).toLocaleString(ar ? "ar-IQ" : "en-GB")}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleUnmute(m)}
                    className="self-start inline-flex items-center gap-1 rounded-full bg-off-white border px-3 py-1 font-bold text-navy"
                  >
                    {ar ? "رفع الكتم" : "Unmute"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReportsPanel({
  ar,
  token,
  isPrinOrDev,
}: {
  ar: boolean;
  token: string;
  isPrinOrDev: boolean;
}) {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminSecurityGet("all_reports", {}, token);
      setReports(Array.isArray(data.reports) ? data.reports : []);
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر تحميل البلاغات" : "Failed to load reports"));
    } finally {
      setLoading(false);
    }
  }, [token, ar]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const act = async (fn: () => Promise<void>, okMsg: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(okMsg);
      await loadReports();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشلت العملية" : "Action failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border bg-card p-6 shadow-soft space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-xl font-bold text-navy flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-destructive" />
          {ar ? `البلاغات الواردة (${reports.length})` : `Moderation Reports (${reports.length})`}
        </h2>
        <button
          type="button"
          onClick={() => void loadReports()}
          className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold text-navy"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {ar ? "تحديث" : "Refresh"}
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-muted-foreground">{ar ? "جارٍ التحميل…" : "Loading…"}</p>
      ) : reports.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {ar ? "لا توجد بلاغات حالياً." : "No reports yet."}
        </p>
      ) : (
        <div className="divide-y text-xs">
          {reports.map((rep) => (
            <div key={rep.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-navy/10 px-2 py-0.5 font-bold text-navy">
                    {rep.source === "forum" ? (ar ? "المنتدى" : "Forum") : ar ? "محادثة" : "Chat"}
                  </span>
                  <span className="font-bold text-navy">{rep.sender_name || "—"}</span>
                  {rep.status === "resolved" && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      {ar ? "تمت المعالجة" : "Resolved"}
                    </span>
                  )}
                </div>
                <p className="text-navy">“{rep.message_text}”</p>
                <p className="text-muted-foreground">
                  {ar ? "السبب:" : "Reason:"} {rep.reason} • {ar ? "المبلّغ:" : "By:"}{" "}
                  {rep.reporter_name}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {rep.status !== "resolved" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(
                        () =>
                          adminSecurityPost(
                            {
                              action: "resolve_report",
                              reportId: rep.id,
                              source: rep.source,
                              classId: rep.classId,
                            },
                            token,
                          ),
                        ar ? "تمت معالجة البلاغ" : "Report resolved",
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-300 px-2.5 py-1 font-bold text-emerald-800"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {ar ? "معالجة" : "Resolve"}
                  </button>
                )}
                {rep.source === "chat" && rep.message_id && rep.classId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          ar ? "حذف الرسالة المبلّغ عنها؟" : "Delete reported message?",
                        )
                      )
                        return;
                      void act(
                        () =>
                          schoolApiPost(
                            {
                              action: "delete_chat",
                              classId: rep.classId,
                              messageId: rep.message_id,
                            },
                            token,
                          ),
                        ar ? "تم حذف الرسالة" : "Message deleted",
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-1 font-bold text-navy"
                  >
                    <Trash2 className="h-3 w-3" />
                    {ar ? "حذف الرسالة" : "Delete Msg"}
                  </button>
                )}
                {rep.sender_id && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(
                        () =>
                          adminSecurityPost(
                            {
                              action: "mute_user_global",
                              targetUserId: rep.sender_id,
                              classId: rep.classId,
                              durationHours: 24,
                              reason: rep.reason,
                            },
                            token,
                          ),
                        ar ? "تم كتم المستخدم" : "User muted",
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-off-white border px-2.5 py-1 font-bold text-navy"
                  >
                    <VolumeX className="h-3 w-3" />
                    {ar ? "كتم" : "Mute"}
                  </button>
                )}
                {isPrinOrDev && rep.sender_id && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(ar ? "حظر هذا المستخدم؟" : "Ban this user?")) return;
                      void act(
                        () =>
                          adminSecurityPost(
                            {
                              action: "ban_user",
                              targetUserId: rep.sender_id,
                              reason: rep.reason,
                              durationDays: 7,
                            },
                            token,
                          ),
                        ar ? "تم حظر المستخدم" : "User banned",
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-destructive/10 border border-destructive/30 px-2.5 py-1 font-bold text-destructive"
                  >
                    <Ban className="h-3 w-3" />
                    {ar ? "حظر" : "Ban"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      !window.confirm(
                        ar
                          ? "حذف البلاغ من القائمة؟ (لن تُحذف الرسالة)"
                          : "Delete report? (Message will NOT be deleted)",
                      )
                    ) {
                      return;
                    }
                    void act(
                      () =>
                        adminSecurityPost(
                          {
                            action: "delete_report",
                            reportId: rep.id,
                            source: rep.source,
                            classId: rep.classId,
                          },
                          token,
                        ),
                      ar ? "تم حذف البلاغ" : "Report deleted",
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-destructive/40 px-2.5 py-1 font-bold text-destructive"
                >
                  <X className="h-3 w-3" />
                  {ar ? "حذف البلاغ" : "Delete Report"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
