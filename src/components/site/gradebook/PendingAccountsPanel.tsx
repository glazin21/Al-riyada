import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  CheckCircle2,
  Edit2,
  Loader2,
  MailCheck,
  Search,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { gradebookApiPost } from "@/lib/quick-api";

export interface PendingAccountItem {
  userId: string;
  email: string;
  emailConfirmed: boolean;
  createdAt: string;
  fullName: string;
  requestedRole: string;
  requestedGradeId: string | null;
  requestedGradeNameAr: string;
  requestedGradeNameEn: string;
  requestedClassId: string | null;
  requestedSection: string;
  guardianName: string;
  guardianPhone: string;
  possibleDuplicates: Array<{ type: string; id: string; label: string; email?: string }>;
}

interface PendingAccountsPanelProps {
  ar: boolean;
  token: string;
  isPrinOrDev: boolean;
  pendingStudents: PendingAccountItem[];
  pendingStaff: PendingAccountItem[];
  grades: any[];
  classes: any[];
  onRefresh: () => Promise<void> | void;
}

export function PendingAccountsPanel({
  ar,
  token,
  isPrinOrDev,
  pendingStudents,
  pendingStaff,
  grades,
  classes,
  onRefresh,
}: PendingAccountsPanelProps) {
  const [subTab, setSubTab] = useState<"students" | "staff">("students");
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sendEmail, setSendEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  // Approve with changes modal state
  const [editingItem, setEditingItem] = useState<PendingAccountItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editGradeId, setEditGradeId] = useState("");
  const [editClassId, setEditClassId] = useState("");

  // Reject reason modal state
  const [rejectTarget, setRejectTarget] = useState<{
    mode: "single" | "bulk";
    userId?: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [confirmBulkApprove, setConfirmBulkApprove] = useState(false);

  const list = subTab === "students" ? pendingStudents : pendingStaff;
  const filtered = list.filter((item) => {
    const q = search.trim().toLowerCase();
    if (q && !item.fullName.toLowerCase().includes(q) && !item.email.toLowerCase().includes(q)) {
      return false;
    }
    if (gradeFilter !== "all" && item.requestedGradeId !== gradeFilter) return false;
    if (
      sectionFilter.trim() &&
      !item.requestedSection.toLowerCase().includes(sectionFilter.trim().toLowerCase())
    ) {
      return false;
    }
    if (dateFilter && !(item.createdAt || "").startsWith(dateFilter)) return false;
    return true;
  });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    const visibleIds = filtered.map((x) => x.userId);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const handleQuickApprove = async (item: PendingAccountItem) => {
    setBusy(true);
    try {
      await gradebookApiPost(
        {
          action: "approve_pending",
          userId: item.userId,
          sendEmail,
        },
        token,
      );
      toast.success(ar ? `تم اعتماد ${item.fullName}` : `Approved ${item.fullName}`);
      setSelectedIds((prev) => prev.filter((id) => id !== item.userId));
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الاعتماد" : "Approval failed"));
    } finally {
      setBusy(false);
    }
  };

  const openApproveWithChanges = (item: PendingAccountItem) => {
    setEditingItem(item);
    setEditName(item.fullName);
    setEditGradeId(item.requestedGradeId || grades[0]?.id || "");
    setEditClassId(item.requestedClassId || "");
  };

  const handleConfirmApproveChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setBusy(true);
    try {
      const targetCls = classes.find((c) => c.id === editClassId);
      await gradebookApiPost(
        {
          action: "approve_pending",
          userId: editingItem.userId,
          sendEmail,
          overrides: {
            fullName: editName.trim(),
            gradeId: editGradeId || null,
            classId: editClassId || null,
            section: targetCls?.name_ar || editingItem.requestedSection || "A",
          },
        },
        token,
      );
      toast.success(ar ? "تم الاعتماد مع التعديلات" : "Approved with changes");
      setEditingItem(null);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الاعتماد" : "Approval failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusy(true);
    try {
      if (rejectTarget.mode === "single" && rejectTarget.userId) {
        await gradebookApiPost(
          {
            action: "reject_pending",
            userId: rejectTarget.userId,
            reason: rejectReason.trim(),
            sendEmail,
          },
          token,
        );
        toast.success(ar ? "تم رفض الطلب وحظر الوصول" : "Account rejected");
      } else if (rejectTarget.mode === "bulk" && selectedIds.length > 0) {
        await gradebookApiPost(
          {
            action: "bulk_pending",
            sendEmail,
            items: selectedIds.map((userId) => ({
              userId,
              decision: "reject",
              reason: rejectReason.trim(),
            })),
          },
          token,
        );
        toast.success(
          ar ? `تم رفض ${selectedIds.length} حساب` : `Rejected ${selectedIds.length} accounts`,
        );
        setSelectedIds([]);
      }
      setRejectTarget(null);
      setRejectReason("");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الرفض" : "Rejection failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      await gradebookApiPost(
        {
          action: "bulk_pending",
          sendEmail,
          items: selectedIds.map((userId) => ({ userId, decision: "approve" })),
        },
        token,
      );
      toast.success(
        ar ? `تم اعتماد ${selectedIds.length} حساب` : `Approved ${selectedIds.length} accounts`,
      );
      setSelectedIds([]);
      setConfirmBulkApprove(false);
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل الاعتماد الجماعي" : "Bulk approval failed"));
    } finally {
      setBusy(false);
    }
  };

  const modalClassesForGrade = classes.filter((c) => !editGradeId || c.grade_id === editGradeId);

  return (
    <div className="space-y-6 rounded-3xl border bg-card p-6 shadow-soft text-navy">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-xl font-bold">
            <UserCheck className="h-5 w-5 text-gold" />
            {ar ? "قائمة الحسابات بانتظار الاعتماد" : "Pending Accounts Verification"}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {ar
              ? "يظهر هنا كل من سجل حديثاً تلقائياً دون الحاجة لكتابة البريد يدوياً."
              : "Every newly registered account appears here automatically for verification."}
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
          />
          {ar ? "إرسال إشعار بريد إلكتروني بالنتيجة" : "Send result email (optional)"}
        </label>
      </div>

      {/* Sub-tabs for Pending Students vs Pending Staff (Prin/Dev only) */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setSubTab("students");
            setSelectedIds([]);
          }}
          className={`rounded-full px-4 py-2 text-xs font-bold ${
            subTab === "students" ? "bg-navy text-gold" : "border bg-off-white text-navy"
          }`}
        >
          {ar ? "حسابات الطلبة" : "Pending Students"} ({pendingStudents.length})
        </button>
        {isPrinOrDev && (
          <button
            type="button"
            onClick={() => {
              setSubTab("staff");
              setSelectedIds([]);
            }}
            className={`rounded-full px-4 py-2 text-xs font-bold ${
              subTab === "staff" ? "bg-navy text-gold" : "border bg-off-white text-navy"
            }`}
          >
            {ar ? "المدرسون والإدارة" : "Pending Teachers & Principals"} ({pendingStaff.length})
          </button>
        )}
      </div>

      {/* Search & Filters */}
      <div className="grid gap-3 rounded-2xl border bg-off-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={ar ? "بحث بالاسم أو البريد..." : "Search name or email..."}
            className="w-full rounded-xl border bg-background py-2 pe-3 ps-9 text-xs"
          />
        </div>
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="rounded-xl border bg-background px-3 py-2 text-xs"
        >
          <option value="all">{ar ? "كل المراحل" : "All Grades"}</option>
          {grades.map((g) => (
            <option key={g.id} value={g.id}>
              {ar ? g.name_ar : g.name_en}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          placeholder={ar ? "تصفية حسب الشعبة..." : "Filter section..."}
          className="rounded-xl border bg-background px-3 py-2 text-xs"
        />
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-xl border bg-background px-3 py-2 text-xs"
        />
      </div>

      {/* Bulk action bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-gold bg-light-gold px-4 py-3 text-xs font-bold text-navy">
          <span>
            {ar ? `تم تحديد ${selectedIds.length} حساب` : `${selectedIds.length} selected`}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {confirmBulkApprove ? (
              <>
                <span>{ar ? "تأكيد الاعتماد الجماعي؟" : "Confirm bulk approve?"}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBulkApprove()}
                  className="rounded-xl bg-navy px-3 py-1.5 text-gold"
                >
                  {ar ? "نعم، اعتماد الكل" : "Yes, Approve"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkApprove(false)}
                  className="rounded-xl border bg-card px-3 py-1.5"
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmBulkApprove(true)}
                  className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1.5 text-gold"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {ar ? "اعتماد المحدد" : "Approve Selected"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRejectTarget({ mode: "bulk" })}
                  className="inline-flex items-center gap-1 rounded-xl bg-destructive px-3 py-1.5 text-white"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  {ar ? "رفض المحدد" : "Reject Selected"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-gold/40 bg-off-white py-12 text-center">
          <p className="font-serif text-base font-bold text-navy">
            {ar ? "لا توجد حسابات بانتظار الاعتماد" : "No pending accounts"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <label className="inline-flex items-center gap-2 px-1 text-xs font-semibold text-muted-foreground">
            <input
              type="checkbox"
              checked={filtered.length > 0 && filtered.every((x) => selectedIds.includes(x.userId))}
              onChange={toggleSelectAll}
            />
            {ar ? "تحديد الكل" : "Select All"}
          </label>

          {filtered.map((item) => (
            <div
              key={item.userId}
              className="flex flex-col gap-3 rounded-2xl border bg-off-white p-4 shadow-soft lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(item.userId)}
                  onChange={() => toggleSelect(item.userId)}
                  className="mt-1 h-4 w-4 accent-navy"
                />
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-navy">{item.fullName}</span>
                    <span className="rounded-full bg-navy px-2 py-0.5 text-[11px] font-semibold text-gold">
                      {item.requestedRole}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        item.emailConfirmed
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      <MailCheck className="h-3 w-3" />
                      {item.emailConfirmed
                        ? ar
                          ? "البريد مؤكد"
                          : "Email Verified"
                        : ar
                          ? "البريد غير مؤكد"
                          : "Email Unverified"}
                    </span>
                    {item.possibleDuplicates.length > 0 && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-950"
                        title={item.possibleDuplicates
                          .map((d) => `${d.label} (${d.email || ""})`)
                          .join(", ")}
                      >
                        <AlertTriangle className="h-3 w-3" />
                        {ar
                          ? `تنبيه تكرار محتمل (${item.possibleDuplicates.length})`
                          : `Possible Duplicate (${item.possibleDuplicates.length})`}
                      </span>
                    )}
                  </div>

                  <p className="text-muted-foreground" dir="ltr">
                    {item.email} ·{" "}
                    {item.createdAt
                      ? new Date(item.createdAt).toLocaleString(ar ? "ar-IQ" : "en-US")
                      : ""}
                  </p>

                  <div className="flex flex-wrap gap-3 text-navy/90">
                    {(item.requestedGradeNameAr || item.requestedSection) && (
                      <span>
                        <strong>{ar ? "الصف/الشعبة:" : "Requested Class:"}</strong>{" "}
                        {ar ? item.requestedGradeNameAr : item.requestedGradeNameEn}{" "}
                        {item.requestedSection ? `— ${item.requestedSection}` : ""}
                      </span>
                    )}
                    {item.guardianName && (
                      <span>
                        <strong>{ar ? "ولي الأمر:" : "Guardian:"}</strong> {item.guardianName}
                      </span>
                    )}
                    {item.guardianPhone && (
                      <span dir="ltr">
                        <strong>{ar ? "الهاتف:" : "Phone:"}</strong> {item.guardianPhone}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleQuickApprove(item)}
                  className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1.5 text-xs font-bold text-gold hover:bg-deep disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {ar ? "اعتماد" : "Approve"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openApproveWithChanges(item)}
                  className="inline-flex items-center gap-1 rounded-xl border bg-card px-3 py-1.5 text-xs font-semibold text-navy hover:border-gold"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  {ar ? "تعديل واعتماد" : "Approve w/ Changes"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRejectTarget({ mode: "single", userId: item.userId })}
                  className="inline-flex items-center gap-1 rounded-xl border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  {ar ? "رفض" : "Reject"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Approve With Changes Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleConfirmApproveChanges}
            className="w-full max-w-md space-y-4 rounded-3xl border-2 border-gold bg-card p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-serif text-lg font-bold text-navy">
                {ar ? "اعتماد الحساب مع تعديل البيانات" : "Approve with Changes"}
              </h3>
              <button type="button" onClick={() => setEditingItem(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">
                {ar ? "الاسم الثلاثي" : "Full Name"}
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold">{ar ? "المرحلة" : "Grade"}</label>
                <select
                  value={editGradeId}
                  onChange={(e) => {
                    setEditGradeId(e.target.value);
                    setEditClassId("");
                  }}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                >
                  <option value="">—</option>
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {ar ? g.name_ar : g.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">{ar ? "الشعبة" : "Section"}</label>
                <select
                  value={editClassId}
                  onChange={(e) => setEditClassId(e.target.value)}
                  className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
                >
                  <option value="">{ar ? "— غير محدد —" : "— Unassigned —"}</option>
                  {modalClassesForGrade.map((c) => (
                    <option key={c.id} value={c.id}>
                      {ar ? c.name_ar : c.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-5 py-2 text-xs font-bold text-gold"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {ar ? "حفظ واعتماد" : "Save & Approve"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-md space-y-4 rounded-3xl border-2 border-destructive/60 bg-card p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-serif text-lg font-bold text-destructive">
                {ar ? "رفض طلب الانضمام" : "Reject Pending Account"}
              </h3>
              <button type="button" onClick={() => setRejectTarget(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-navy">
                {ar ? "سبب الرفض (اختياري)" : "Reason for rejection (optional)"}
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full rounded-xl border bg-background p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold"
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-destructive px-5 py-2 text-xs font-bold text-white"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {ar ? "تأكيد الرفض" : "Confirm Reject"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
