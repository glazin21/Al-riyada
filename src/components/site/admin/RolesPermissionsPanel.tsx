import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle,
  ChevronDown,
  Loader2,
  Mail,
  Minus,
  Plus,
  Shield,
  Star,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  ADDON_DEFINITIONS,
  CLASS_ROLE_DEFINITIONS,
  PERMISSION_CATALOG,
  PRIMARY_ROLE_ORDER,
  ROLE_DEFINITIONS,
  formatClassRoleLabel,
  getRoleLabel,
  isStaffRoleName,
  type ClassRoleAssignment,
  type ClassStudentRoleType,
  type PrimaryRole,
  type RoleAddon,
} from "@/lib/permissions";
import { adminSecurityGet, adminSecurityPost } from "@/lib/quick-api";
import { RoleBadges } from "@/components/site/RoleBadges";
import { SmoothSheet } from "@/components/site/MotionUI";

interface UpgradeAccountItem {
  id: string;
  email: string;
  fullName: string;
  role: PrimaryRole;
  addons: RoleAddon[];
  classRoles: ClassRoleAssignment[];
  classId: string | null;
  gradeId: string | null;
  status: string;
}

interface UpgradeGradeItem {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
}

interface UpgradeClassItem {
  id: string;
  grade_id: string | null;
  name_ar: string;
  name_en: string;
  gradeNameAr: string;
  gradeNameEn: string;
  maxMonitors: number;
  maxRepresentatives: number;
  monitorIds: string[];
  representativeIds: string[];
}

interface UpgradeCapabilities {
  canChangeMainRole: boolean;
  assignableMainRoles: PrimaryRole[];
  canToggleSupervision: boolean;
  canAssignClassRoles: boolean;
  canViewMatrix: boolean;
  isAdmin: boolean;
}

export interface UpgradeAccountsSectionProps {
  ar: boolean;
  token: string;
  isDev: boolean;
  onRolesUpdated?: () => void;
  /** Compact embedded mode for inside the Accounts card */
  embedded?: boolean;
}

/**
 * Unified "Upgrade accounts" (ترقية الحسابات) bar & role editor:
 * - Single combined input: type an email OR pick from the live dropdown list of registered accounts/students.
 * - Grant/remove Main Role, Supervision add-on, and Class Monitor (مراقب الصف) / Class Representative (ممثل الصف)
 *   in one go, then press Save changes with a confirmation listing every change.
 */
export function UpgradeAccountsSection({
  ar,
  token,
  isDev,
  onRolesUpdated,
  embedded = false,
}: UpgradeAccountsSectionProps) {
  const supervisionDef = ADDON_DEFINITIONS.supervision;

  const [loadingCtx, setLoadingCtx] = useState(true);
  const [ctxError, setCtxError] = useState("");
  const [accounts, setAccounts] = useState<UpgradeAccountItem[]>([]);
  const [grades, setGrades] = useState<UpgradeGradeItem[]>([]);
  const [classes, setClasses] = useState<UpgradeClassItem[]>([]);
  const [caps, setCaps] = useState<UpgradeCapabilities>({
    canChangeMainRole: false,
    assignableMainRoles: [],
    canToggleSupervision: false,
    canAssignClassRoles: false,
    canViewMatrix: isDev,
    isAdmin: false,
  });

  // Single unified combobox input (type email OR pick from dropdown list)
  const [accountInput, setAccountInput] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [lookupFeedback, setLookupFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const comboboxRef = useRef<HTMLDivElement | null>(null);

  // Staged edits for the selected account
  const [draftRole, setDraftRole] = useState<PrimaryRole>("student");
  const [draftSupervision, setDraftSupervision] = useState(false);
  const [draftClassRoles, setDraftClassRoles] = useState<ClassRoleAssignment[]>([]);
  const [pickGradeId, setPickGradeId] = useState("");
  const [pickClassId, setPickClassId] = useState("");

  // Save & confirmation dialog state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadContext = useCallback(async () => {
    setLoadingCtx(true);
    setCtxError("");
    try {
      const res = await adminSecurityGet("role_upgrade_context", {}, token);
      const nextAccounts: UpgradeAccountItem[] = Array.isArray(res?.accounts) ? res.accounts : [];
      const nextGrades: UpgradeGradeItem[] = Array.isArray(res?.grades) ? res.grades : [];
      const nextClasses: UpgradeClassItem[] = Array.isArray(res?.classes) ? res.classes : [];
      setAccounts(nextAccounts);
      setGrades(nextGrades);
      setClasses(nextClasses);
      if (res?.capabilities) {
        setCaps(res.capabilities);
      }
      if (nextGrades.length > 0 && !pickGradeId) {
        setPickGradeId(nextGrades[0].id);
      }
    } catch (err: any) {
      setCtxError(err?.message || (ar ? "تعذر تحميل قائمة الحسابات." : "Failed to load accounts."));
    } finally {
      setLoadingCtx(false);
    }
  }, [token, ar, pickGradeId]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (comboboxRef.current && !comboboxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedId) || null,
    [accounts, selectedId],
  );

  // Sync draft state whenever selectedAccount changes or refreshes
  useEffect(() => {
    if (!selectedAccount) return;
    setDraftRole(selectedAccount.role);
    setDraftSupervision(selectedAccount.addons.includes("supervision"));
    setDraftClassRoles(selectedAccount.classRoles || []);

    const preferredClassId =
      selectedAccount.classRoles?.[0]?.classId || selectedAccount.classId || "";
    const matchedClass = classes.find((c) => c.id === preferredClassId);
    if (matchedClass) {
      setPickGradeId(matchedClass.grade_id || "");
      setPickClassId(matchedClass.id);
    } else if (classes.length > 0) {
      const firstCls = classes[0];
      setPickGradeId(firstCls.grade_id || "");
      setPickClassId(firstCls.id);
    }
  }, [selectedAccount, classes]);

  const filteredAccounts = useMemo(() => {
    const q = accountInput.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        getRoleLabel(a.role, true).toLowerCase().includes(q) ||
        getRoleLabel(a.role, false).toLowerCase().includes(q),
    );
  }, [accounts, accountInput]);

  const sectionsForPickedGrade = useMemo(() => {
    if (!pickGradeId) return classes;
    return classes.filter((c) => c.grade_id === pickGradeId);
  }, [classes, pickGradeId]);

  const handleSelectAccount = (acc: UpgradeAccountItem) => {
    setSelectedId(acc.id);
    setAccountInput(acc.email);
    setDropdownOpen(false);
    setLookupFeedback(null);
  };

  const handleMatchTypedEmail = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = accountInput.trim().toLowerCase();
    if (!clean) return;
    const found = accounts.find((a) => a.email.toLowerCase() === clean);
    if (!found) {
      setSelectedId("");
      setLookupFeedback({
        type: "error",
        text: ar
          ? `لا يوجد حساب موثّق بالبريد (${clean}) ضمن نطاق صلاحياتك.`
          : `No verified account found for (${clean}) within your permission scope.`,
      });
      return;
    }
    setSelectedId(found.id);
    setDropdownOpen(false);
    setLookupFeedback({
      type: "success",
      text: ar ? `تم اختيار الحساب: ${found.fullName}` : `Selected account: ${found.fullName}`,
    });
  };

  const handleStageAddClassRole = (roleType: ClassStudentRoleType) => {
    if (!pickClassId) {
      toast.error(ar ? "اختر الصف والشعبة أولاً." : "Please pick a grade and section first.");
      return;
    }
    const clsObj = classes.find((c) => c.id === pickClassId);
    if (!clsObj) return;
    const alreadyExists = draftClassRoles.some(
      (cr) => cr.classId === clsObj.id && cr.role === roleType,
    );
    if (alreadyExists) return;

    const sameClassOnly = draftClassRoles.filter((cr) => cr.classId === clsObj.id);
    setDraftClassRoles([
      ...sameClassOnly,
      {
        role: roleType,
        classId: clsObj.id,
        gradeId: clsObj.grade_id,
        gradeNameAr: clsObj.gradeNameAr,
        gradeNameEn: clsObj.gradeNameEn,
        sectionNameAr: clsObj.name_ar,
        sectionNameEn: clsObj.name_en,
      },
    ]);
  };

  const handleStageRemoveClassRole = (classId: string, roleType: ClassStudentRoleType) => {
    setDraftClassRoles((prev) =>
      prev.filter((cr) => !(cr.classId === classId && cr.role === roleType)),
    );
  };

  const changeSummary = useMemo(() => {
    if (!selectedAccount) {
      return {
        hasChanges: false,
        mainRoleChanged: false,
        supervisionChanged: false,
        addedClassRoles: [] as ClassRoleAssignment[],
        removedClassRoles: [] as ClassRoleAssignment[],
        effectiveDraftClassRoles: [] as ClassRoleAssignment[],
      };
    }

    const effectiveMainRole = caps.canChangeMainRole ? draftRole : selectedAccount.role;
    const mainRoleChanged = caps.canChangeMainRole && effectiveMainRole !== selectedAccount.role;

    const currentSup = selectedAccount.addons.includes("supervision");
    const supervisionChanged = caps.canToggleSupervision && draftSupervision !== currentSup;

    const effectiveDraftClassRoles = isStaffRoleName(effectiveMainRole)
      ? []
      : caps.canAssignClassRoles
        ? draftClassRoles
        : selectedAccount.classRoles;

    const beforeKeys = new Set(
      (selectedAccount.classRoles || []).map((cr) => `${cr.classId}:${cr.role}`),
    );
    const afterKeys = new Set(effectiveDraftClassRoles.map((cr) => `${cr.classId}:${cr.role}`));

    const addedClassRoles = effectiveDraftClassRoles.filter(
      (cr) => !beforeKeys.has(`${cr.classId}:${cr.role}`),
    );
    const removedClassRoles = (selectedAccount.classRoles || []).filter(
      (cr) => !afterKeys.has(`${cr.classId}:${cr.role}`),
    );

    const hasChanges =
      mainRoleChanged ||
      supervisionChanged ||
      addedClassRoles.length > 0 ||
      removedClassRoles.length > 0;

    return {
      hasChanges,
      mainRoleChanged,
      supervisionChanged,
      addedClassRoles,
      removedClassRoles,
      effectiveDraftClassRoles,
    };
  }, [selectedAccount, caps, draftRole, draftSupervision, draftClassRoles]);

  const handleConfirmSave = async () => {
    if (!selectedAccount || !changeSummary.hasChanges) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        action: "upgrade_account_roles",
        targetUserId: selectedAccount.id,
        targetEmail: selectedAccount.email,
      };
      if (caps.canChangeMainRole) {
        payload.mainRole = draftRole;
      }
      if (caps.canToggleSupervision) {
        payload.supervision = draftSupervision;
      }
      if (caps.canAssignClassRoles) {
        payload.classRoles = changeSummary.effectiveDraftClassRoles.map((cr) => ({
          role: cr.role,
          classId: cr.classId,
        }));
      }

      await adminSecurityPost(payload, token);
      toast.success(
        ar
          ? `تم حفظ تغييرات الأدوار للحساب (${selectedAccount.fullName}) وتفعيلها فوراً.`
          : `Role changes saved for ${selectedAccount.fullName} and applied immediately.`,
      );
      setConfirmOpen(false);
      await loadContext();
      onRolesUpdated?.();
    } catch (err: any) {
      toast.error(
        err?.message || (ar ? "تعذر حفظ تغييرات الأدوار." : "Failed to save role changes."),
      );
    } finally {
      setSaving(false);
    }
  };

  const effectiveMainRole = selectedAccount
    ? caps.canChangeMainRole
      ? draftRole
      : selectedAccount.role
    : "student";
  const canEditClassRolesForSelected =
    Boolean(selectedAccount) && caps.canAssignClassRoles && !isStaffRoleName(effectiveMainRole);

  return (
    <>
      <section
        data-testid="upgrade-accounts-section"
        className={
          embedded
            ? "rounded-2xl border border-gold/50 bg-off-white p-4 sm:p-5 space-y-4"
            : "rounded-3xl border-2 border-gold/50 bg-card p-6 shadow-soft space-y-5"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg font-bold text-navy flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-gold" />
              {ar ? "ترقية الحسابات ومنح الرتب" : "Upgrade Accounts & Assign Roles"}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {ar
                ? "اكتب البريد الإلكتروني أو اختر من قائمة الحسابات والطلبة المسجلين لمنح أو إزالة الرتب."
                : "Type an email or pick from the registered accounts/students dropdown to assign or remove roles."}
            </p>
          </div>
          {!loadingCtx && (
            <span className="rounded-full border border-gold/60 bg-card px-3 py-1 text-[11px] font-bold text-navy">
              {ar
                ? `${accounts.length} حساب مسجل`
                : `${accounts.length} verified account${accounts.length === 1 ? "" : "s"}`}
            </span>
          )}
        </div>

        {ctxError && (
          <div className="flex items-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {ctxError}
          </div>
        )}

        {/* Unified Bar (mirrors clean single-bar layout: combined Email / Account Combobox + Select button) */}
        <form
          onSubmit={handleMatchTypedEmail}
          className="grid gap-3 md:grid-cols-12 items-end rounded-2xl border bg-card p-3.5"
        >
          <div className="md:col-span-9 space-y-1.5" ref={comboboxRef}>
            <label className="block text-xs font-bold text-navy">
              {ar
                ? "البريد الإلكتروني للمستخدم أو اختر من القائمة"
                : "User Email or Choose from Registered Accounts"}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy/50" />
              <input
                type="text"
                dir="ltr"
                value={accountInput}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setAccountInput(e.target.value);
                  setDropdownOpen(true);
                  if (lookupFeedback) setLookupFeedback(null);
                  const exact = accounts.find(
                    (a) => a.email.toLowerCase() === e.target.value.trim().toLowerCase(),
                  );
                  if (exact) setSelectedId(exact.id);
                }}
                placeholder={
                  loadingCtx
                    ? ar
                      ? "جارٍ تحميل الحسابات…"
                      : "Loading accounts…"
                    : ar
                      ? "اكتب البريد الإلكتروني أو ابحث بالاسم…"
                      : "Type email or search by name…"
                }
                className="w-full rounded-xl border bg-background ps-9 pe-16 py-2.5 text-xs text-navy focus:border-gold focus:outline-none"
              />
              <div className="absolute end-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {accountInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountInput("");
                      setSelectedId("");
                      setLookupFeedback(null);
                      setDropdownOpen(true);
                    }}
                    className="rounded-full p-1 text-navy/60 hover:bg-off-white hover:text-navy"
                    title={ar ? "مسح" : "Clear"}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDropdownOpen((v) => !v)}
                  className="rounded-full p-1 text-navy/70 hover:bg-off-white"
                  title={ar ? "عرض قائمة الحسابات" : "Show accounts list"}
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${dropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>
              </div>

              {/* Dropdown List Appearing Directly Inside/Under the Input */}
              {dropdownOpen && (
                <div className="absolute z-40 mt-1.5 w-full rounded-2xl border-2 border-gold/60 bg-card shadow-2xl overflow-hidden">
                  <div className="flex items-center justify-between border-b bg-off-white px-3.5 py-2 text-[11px] font-bold text-navy">
                    <span>
                      {ar
                        ? "الحسابات والطلبة المسجلون (انقر للاختيار)"
                        : "Registered Accounts & Students (Click to Select)"}
                    </span>
                    <span className="text-muted-foreground">{filteredAccounts.length}</span>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y">
                    {loadingCtx ? (
                      <div className="flex items-center justify-center gap-2 p-4 text-xs text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin text-gold" />
                        {ar ? "جارٍ التحميل…" : "Loading…"}
                      </div>
                    ) : filteredAccounts.length === 0 ? (
                      <p className="p-4 text-center text-xs text-muted-foreground">
                        {ar
                          ? "لا توجد حسابات مطابقة في القائمة."
                          : "No matching verified accounts."}
                      </p>
                    ) : (
                      filteredAccounts.map((acc) => {
                        const isSel = acc.id === selectedId;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => handleSelectAccount(acc)}
                            className={`flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-start text-xs transition-colors ${
                              isSel ? "bg-light-gold/40" : "hover:bg-off-white"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-navy truncate">{acc.fullName}</div>
                              <div className="text-[11px] text-muted-foreground truncate" dir="ltr">
                                {acc.email}
                              </div>
                            </div>
                            <RoleBadges
                              role={acc.role}
                              addons={acc.addons}
                              classRoles={acc.classRoles}
                              ar={ar}
                            />
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={loadingCtx || !accountInput.trim()}
              className="w-full rounded-xl bg-navy px-4 py-2.5 text-xs font-bold text-gold hover:bg-gold hover:text-navy transition-colors disabled:opacity-40"
            >
              {ar ? "تحديد الحساب" : "Select Account"}
            </button>
          </div>

          {lookupFeedback && (
            <div className="md:col-span-12">
              <p
                className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                  lookupFeedback.type === "error" ? "text-destructive" : "text-navy"
                }`}
              >
                {lookupFeedback.type === "error" ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle className="h-3.5 w-3.5 shrink-0 text-gold" />
                )}
                {lookupFeedback.text}
              </p>
            </div>
          )}
        </form>

        {/* Role Editor for the Selected Account */}
        {selectedAccount && (
          <div className="rounded-2xl border bg-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
              <div>
                <div className="text-sm font-bold text-navy">{selectedAccount.fullName}</div>
                <div className="text-xs text-muted-foreground" dir="ltr">
                  {selectedAccount.email}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-navy/70">
                  {ar ? "الرتب الحالية:" : "Current roles:"}
                </span>
                <RoleBadges
                  role={selectedAccount.role}
                  addons={selectedAccount.addons}
                  classRoles={selectedAccount.classRoles}
                  ar={ar}
                  compact={false}
                />
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {/* Main Role Selector */}
              {caps.canChangeMainRole && (
                <div className="rounded-2xl border bg-off-white/70 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                    <Shield className="h-4 w-4 text-gold" />
                    {ar ? "الرتبة الرئيسية" : "Main Role"}
                  </div>
                  <select
                    aria-label={ar ? "الرتبة الرئيسية" : "Main Role"}
                    value={draftRole}
                    onChange={(e) => setDraftRole(e.target.value as PrimaryRole)}
                    className="w-full rounded-xl border bg-card px-3 py-2 text-xs font-semibold text-navy"
                  >
                    {caps.assignableMainRoles.map((r) => (
                      <option key={r} value={r}>
                        {getRoleLabel(r, ar)} ({getRoleLabel(r, !ar)})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {ar
                      ? ROLE_DEFINITIONS[draftRole]?.description_ar
                      : ROLE_DEFINITIONS[draftRole]?.description_en}
                  </p>
                </div>
              )}

              {/* Supervision Add-on */}
              {caps.canToggleSupervision && (
                <div className="rounded-2xl border bg-off-white/70 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                    <Star className="h-4 w-4 text-gold" />
                    {ar ? "صلاحية إضافية" : "Add-on"}
                  </div>
                  <label className="flex items-start gap-2.5 rounded-xl border border-gold/60 bg-card p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSupervision}
                      onChange={(e) => setDraftSupervision(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-navy"
                    />
                    <div className="space-y-0.5">
                      <span className="block text-xs font-bold text-navy">
                        {ar ? supervisionDef.name_ar : supervisionDef.name_en}
                      </span>
                      <span className="block text-[11px] text-navy/80 leading-relaxed">
                        {ar ? supervisionDef.description_ar : supervisionDef.description_en}
                      </span>
                    </div>
                  </label>
                </div>
              )}

              {/* Class Monitor (مراقب الصف) & Class Representative (ممثل الصف) */}
              {caps.canAssignClassRoles && (
                <div
                  className={`rounded-2xl border bg-off-white/70 p-4 space-y-3 ${
                    !caps.canChangeMainRole && !caps.canToggleSupervision ? "lg:col-span-3" : ""
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-navy">
                      <Award className="h-4 w-4 text-gold" />
                      {ar ? "مراقب الصف و ممثل الصف" : "Class Monitor & Class Representative"}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {ar
                        ? "لا يملكان أي صلاحية إضافية سوى الكتابة في المحادثة المقفلة على الطلبة."
                        : "No extra powers except typing in locked chat."}
                    </p>
                  </div>

                  {!canEditClassRolesForSelected ? (
                    <p className="text-[11px] text-muted-foreground">
                      {ar
                        ? "مراقب الصف وممثل الصف مخصصان لحسابات الطلبة فقط."
                        : "Class Monitor and Class Representative apply to student accounts only."}
                    </p>
                  ) : (
                    <>
                      {/* Staged Class Roles */}
                      <div className="flex flex-wrap gap-1.5">
                        {draftClassRoles.length === 0 ? (
                          <span className="text-[11px] text-muted-foreground">
                            {ar ? "لا توجد رتبة صف مضافة حالياً." : "No class role assigned yet."}
                          </span>
                        ) : (
                          draftClassRoles.map((cr) => (
                            <span
                              key={`${cr.classId}-${cr.role}`}
                              className="inline-flex items-center gap-1.5 rounded-full border border-gold bg-light-gold/50 px-2.5 py-1 text-[11px] font-bold text-navy"
                            >
                              {formatClassRoleLabel(cr, ar)}
                              <button
                                type="button"
                                onClick={() => handleStageRemoveClassRole(cr.classId, cr.role)}
                                aria-label={ar ? "إزالة" : "Remove"}
                                className="rounded-full p-0.5 text-navy/70 hover:bg-navy hover:text-gold"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))
                        )}
                      </div>

                      {/* Pick Grade & Section */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-navy mb-1">
                            {ar ? "الصف" : "Grade"}
                          </label>
                          <select
                            value={pickGradeId}
                            onChange={(e) => {
                              const nextG = e.target.value;
                              setPickGradeId(nextG);
                              const firstSec = classes.find((c) => !nextG || c.grade_id === nextG);
                              setPickClassId(firstSec?.id || "");
                            }}
                            className="w-full rounded-xl border bg-card px-2.5 py-1.5 text-xs text-navy"
                          >
                            {grades.map((g) => (
                              <option key={g.id} value={g.id}>
                                {ar ? g.name_ar : g.name_en || g.name_ar}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-navy mb-1">
                            {ar ? "الشعبة" : "Section"}
                          </label>
                          <select
                            value={pickClassId}
                            onChange={(e) => setPickClassId(e.target.value)}
                            className="w-full rounded-xl border bg-card px-2.5 py-1.5 text-xs text-navy"
                          >
                            <option value="">{ar ? "— اختر الشعبة —" : "— Select —"}</option>
                            {sectionsForPickedGrade.map((c) => (
                              <option key={c.id} value={c.id}>
                                {ar ? c.name_ar : c.name_en || c.name_ar}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!pickClassId}
                          onClick={() => handleStageAddClassRole("monitor")}
                          className="inline-flex items-center gap-1 rounded-xl border border-gold bg-navy px-3 py-1.5 text-[11px] font-bold text-gold hover:bg-gold hover:text-navy transition-colors disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                          {ar ? "مراقب الصف" : "Class Monitor"}
                        </button>
                        <button
                          type="button"
                          disabled={!pickClassId}
                          onClick={() => handleStageAddClassRole("representative")}
                          className="inline-flex items-center gap-1 rounded-xl border border-gold bg-card px-3 py-1.5 text-[11px] font-bold text-navy hover:bg-gold transition-colors disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                          {ar ? "ممثل الصف" : "Class Representative"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Save Changes Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3.5">
              <span className="text-xs text-muted-foreground">
                {changeSummary.hasChanges
                  ? ar
                    ? "لديك تغييرات جاهزة — اضغط «حفظ التغييرات» للمراجعة والتأكيد."
                    : "Changes staged — click Save changes to review and confirm."
                  : ar
                    ? "اختر الرتب المطلوبة أعلاه ثم اضغط «حفظ التغييرات»."
                    : "Choose roles above, then click Save changes."}
              </span>
              <button
                type="button"
                disabled={!changeSummary.hasChanges || saving}
                onClick={() => setConfirmOpen(true)}
                className="inline-flex items-center gap-2 rounded-full bg-navy px-6 py-2.5 text-xs font-bold text-gold shadow-soft hover:bg-gold hover:text-navy transition-colors disabled:opacity-40"
              >
                <Check className="h-4 w-4" />
                {ar ? "حفظ التغييرات" : "Save changes"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Confirmation Modal Listing Every Change */}
      <SmoothSheet
        open={confirmOpen && Boolean(selectedAccount)}
        onClose={() => !saving && setConfirmOpen(false)}
        panelClassName="max-w-lg"
      >
        {selectedAccount && (
          <div className="w-full rounded-t-3xl sm:rounded-3xl border-2 border-gold bg-card p-6 shadow-2xl text-navy space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-serif text-lg font-bold text-navy flex items-center gap-2">
                <Shield className="h-5 w-5 text-gold" />
                {ar ? "تأكيد تغييرات الأدوار" : "Confirm Role Changes"}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmOpen(false)}
                className="rounded-full p-1 hover:bg-off-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-off-white p-3.5 text-xs">
              <div className="font-bold text-navy">{selectedAccount.fullName}</div>
              <div className="text-muted-foreground" dir="ltr">
                {selectedAccount.email}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-bold text-navy">
                {ar
                  ? "التغييرات التي سيتم تطبيقها فوراً:"
                  : "Changes that will take effect immediately:"}
              </p>
              <ul className="space-y-1.5 rounded-2xl border bg-background p-3.5">
                {changeSummary.mainRoleChanged && (
                  <li className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-navy">
                      {ar ? "الرتبة الرئيسية:" : "Main role:"}
                    </span>
                    <span className="rounded-full bg-off-white border px-2 py-0.5">
                      {getRoleLabel(selectedAccount.role, ar)}
                    </span>
                    <span className="text-gold font-bold">→</span>
                    <span className="rounded-full bg-navy px-2 py-0.5 font-bold text-gold">
                      {getRoleLabel(draftRole, ar)}
                    </span>
                  </li>
                )}
                {changeSummary.supervisionChanged && (
                  <li className="flex items-center gap-1.5">
                    <span className="font-bold text-navy">{ar ? "الإشراف:" : "Supervision:"}</span>
                    <span className="rounded-full bg-light-gold px-2.5 py-0.5 font-bold text-navy">
                      {draftSupervision
                        ? ar
                          ? "+ إضافة صلاحية الإشراف"
                          : "+ Add Supervision"
                        : ar
                          ? "- إزالة صلاحية الإشراف"
                          : "- Remove Supervision"}
                    </span>
                  </li>
                )}
                {changeSummary.addedClassRoles.map((cr) => (
                  <li key={`add-${cr.classId}-${cr.role}`} className="flex items-center gap-1.5">
                    <span className="font-bold text-navy">{ar ? "+ إضافة:" : "+ Add:"}</span>
                    <span className="rounded-full bg-navy px-2.5 py-0.5 font-bold text-gold">
                      {formatClassRoleLabel(cr, ar)}
                    </span>
                  </li>
                ))}
                {changeSummary.removedClassRoles.map((cr) => (
                  <li key={`rem-${cr.classId}-${cr.role}`} className="flex items-center gap-1.5">
                    <span className="font-bold text-destructive">
                      {ar ? "- إزالة:" : "- Remove:"}
                    </span>
                    <span className="rounded-full border border-destructive/40 bg-destructive/10 px-2.5 py-0.5 font-bold text-destructive">
                      {formatClassRoleLabel(cr, ar)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2 border-t pt-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmOpen(false)}
                className="rounded-full border px-4 py-2 text-xs font-bold text-navy hover:bg-off-white"
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmSave()}
                className="inline-flex items-center gap-1.5 rounded-full bg-navy px-5 py-2 text-xs font-bold text-gold hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {ar ? "تأكيد وحفظ التغييرات" : "Confirm & Save"}
              </button>
            </div>
          </div>
        )}
      </SmoothSheet>
    </>
  );
}

interface RolesPermissionsPanelProps {
  ar: boolean;
  token: string;
  isDev: boolean;
  onRolesUpdated?: () => void;
}

/**
 * Full Roles Panel:
 * 1. "Upgrade accounts" (ترقية الحسابات) — unified account picker + role editor.
 * 2. Developer-only Roles & Permissions Matrix (single source of truth).
 */
export function RolesPermissionsPanel({
  ar,
  token,
  isDev,
  onRolesUpdated,
}: RolesPermissionsPanelProps) {
  const roles = PRIMARY_ROLE_ORDER.map((id) => ROLE_DEFINITIONS[id]);
  const supervisionDef = ADDON_DEFINITIONS.supervision;
  const classRoleDefs = [CLASS_ROLE_DEFINITIONS.monitor, CLASS_ROLE_DEFINITIONS.representative];

  return (
    <div className="space-y-6">
      <UpgradeAccountsSection ar={ar} token={token} isDev={isDev} onRolesUpdated={onRolesUpdated} />

      {isDev && (
        <div className="rounded-3xl border bg-card p-6 shadow-soft space-y-5">
          <div>
            <h2 className="font-serif text-xl font-bold text-navy flex items-center gap-2">
              <Shield className="h-5 w-5 text-gold" />
              {ar
                ? "الأدوار والصلاحيات (المصدر الموحّد)"
                : "Roles & Permissions (Single Source of Truth)"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {ar
                ? "جدول واحد موحّد يُطبّق على الواجهة وعلى الخادم معاً. لا يمكن لأي مستخدم تعديل رتبة من هو في مستواه أو أعلى منه، ولا تعديل رتبته بنفسه."
                : "One shared permission table enforced across both the interface and server checks. Nobody can change their own role or modify anyone at the same level or above."}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {roles.map((r) => (
              <div key={r.id} className="rounded-2xl border bg-off-white p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <RoleBadges role={r.id} ar={ar} compact={false} />
                  <span className="rounded-full bg-card border px-2 py-0.5 text-[11px] font-bold text-navy">
                    {ar ? `المستوى ${r.level}` : `Level ${r.level}`}
                  </span>
                </div>
                <p className="text-xs text-navy/85 leading-relaxed">
                  {ar ? r.description_ar : r.description_en}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl border-2 border-gold bg-light-gold/30 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-navy text-xs">
                <Star className="h-4 w-4 text-gold" />
                {ar ? `إضافة: ${supervisionDef.name_ar}` : `Add-on: ${supervisionDef.name_en}`}
              </div>
              <p className="text-xs text-navy/90 leading-relaxed">
                {ar ? supervisionDef.description_ar : supervisionDef.description_en}
              </p>
            </div>
            {classRoleDefs.map((cr) => (
              <div
                key={cr.id}
                className="rounded-2xl border border-gold/60 bg-off-white p-4 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 font-bold text-navy text-xs">
                  <Award className="h-4 w-4 text-gold" />
                  {ar ? cr.name_ar : cr.name_en}
                </div>
                <p className="text-xs text-navy/85 leading-relaxed">
                  {ar ? cr.description_ar : cr.description_en}
                </p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border">
            <table className="w-full min-w-[920px] text-xs">
              <thead className="bg-navy text-white">
                <tr>
                  <th className="p-3 text-start font-bold">{ar ? "الصلاحية" : "Permission"}</th>
                  {roles.map((r) => (
                    <th key={r.id} className="p-2.5 text-center font-bold whitespace-nowrap">
                      {ar ? r.name_ar : r.name_en}
                    </th>
                  ))}
                  <th className="p-2.5 text-center font-bold bg-gold/20 text-gold whitespace-nowrap">
                    {ar ? "+ الإشراف (للطلبة)" : "+ Supervision (Students)"}
                  </th>
                  <th className="p-2.5 text-center font-bold whitespace-nowrap">
                    {ar ? "مراقب / ممثل الصف" : "Monitor / Rep"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {PERMISSION_CATALOG.map((p) => (
                  <tr
                    key={p.key}
                    className={p.devOnly ? "bg-light-gold/25" : "odd:bg-card even:bg-off-white/60"}
                  >
                    <td className="p-3">
                      <div className="font-bold text-navy">{ar ? p.label_ar : p.label_en}</div>
                      <div className="text-[10px] text-muted-foreground font-mono" dir="ltr">
                        {p.key} · {ar ? p.group_ar : p.group_en}
                      </div>
                    </td>
                    {roles.map((r) => {
                      const has = r.permissions.includes(p.key);
                      return (
                        <td key={r.id} className="p-2 text-center">
                          {has ? (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-navy text-gold">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <Minus className="mx-auto h-3.5 w-3.5 text-muted-foreground/40" />
                          )}
                        </td>
                      );
                    })}
                    <td className="p-2 text-center bg-light-gold/15">
                      {supervisionDef.permissions.includes(p.key) ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-gold text-navy">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <Minus className="mx-auto h-3.5 w-3.5 text-muted-foreground/40" />
                      )}
                    </td>
                    <td className="p-2 text-center">
                      {CLASS_ROLE_DEFINITIONS.monitor.permissions.includes(p.key) ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-navy/15 text-navy border border-gold">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : (
                        <Minus className="mx-auto h-3.5 w-3.5 text-muted-foreground/40" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
