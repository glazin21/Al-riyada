import { useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Download,
  Info,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import {
  calculateSubjectScore,
  exportRowsToCsv,
  normalizeStructure,
  validateMark,
  type PeriodDef,
  type SubjectMarksMap,
  type SubjectStructure,
  type TermGroup,
  type TermLockMap,
} from "@/lib/gradebook";
import { gradebookApiGet, gradebookApiPost } from "@/lib/quick-api";

interface ClassGradeGridPanelProps {
  ar: boolean;
  token: string;
  isPrinOrDev: boolean;
  academicYears: string[];
  activeAcademicYear: string;
  grades: any[];
  classes: any[];
  subjects: any[];
  allowedClassIds: string[];
  onRefreshBootstrap: () => Promise<void> | void;
}

export function ClassGradeGridPanel({
  ar,
  token,
  isPrinOrDev,
  academicYears,
  activeAcademicYear,
  grades,
  classes,
  subjects,
  allowedClassIds,
  onRefreshBootstrap,
}: ClassGradeGridPanelProps) {
  const manageableClasses = isPrinOrDev
    ? classes
    : classes.filter((c) => allowedClassIds.includes(c.id));

  const [selectedYear, setSelectedYear] = useState(activeAcademicYear);
  const [selectedClassId, setSelectedClassId] = useState(manageableClasses[0]?.id || "");
  const classSubjects = subjects.filter((s) => s.class_id === selectedClassId);
  const [selectedSubjectId, setSelectedSubjectId] = useState(classSubjects[0]?.id || "");

  const [students, setStudents] = useState<any[]>([]);
  const [structure, setStructure] = useState<SubjectStructure>(normalizeStructure(null));
  const [locks, setLocks] = useState<Partial<Record<TermGroup, boolean>>>({});
  const [marksByStudent, setMarksByStudent] = useState<Record<string, SubjectMarksMap>>({});
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingCell, setSavingCell] = useState<string | null>(null);
  const [showFormula, setShowFormula] = useState(false);

  // Class-wide structure editor state
  const [structOpen, setStructOpen] = useState(false);
  const [draftStruct, setDraftStruct] = useState<SubjectStructure>(normalizeStructure(null));
  const [confirmRemoveInfo, setConfirmRemoveInfo] = useState<string | null>(null);
  const [savingStruct, setSavingStruct] = useState(false);

  useEffect(() => {
    if (!selectedClassId && manageableClasses[0]?.id) {
      setSelectedClassId(manageableClasses[0].id);
    }
  }, [manageableClasses, selectedClassId]);

  useEffect(() => {
    if (!classSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(classSubjects[0]?.id || "");
    }
  }, [selectedClassId, classSubjects, selectedSubjectId]);

  const loadGrid = async () => {
    if (!selectedClassId || !selectedSubjectId) return;
    setLoading(true);
    try {
      const res = await gradebookApiGet(
        "class_marks",
        {
          classId: selectedClassId,
          subjectId: selectedSubjectId,
          academicYear: selectedYear,
        },
        token,
      );
      setStudents(res.students || []);
      const st = normalizeStructure(res.structure);
      setStructure(st);
      setDraftStruct(st);
      setLocks(res.locks || {});
      setMarksByStudent(res.marksByStudent || {});
      setDrafts({});
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر تحميل جدول الشعبة" : "Failed loading class grid"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadGrid();
  }, [selectedClassId, selectedSubjectId, selectedYear]);

  const clsObj = classes.find((c) => c.id === selectedClassId);
  const subObj = classSubjects.find((s) => s.id === selectedSubjectId);
  const gradeObj = grades.find((g) => g.id === clsObj?.grade_id);

  const handleSaveCell = async (
    studentId: string,
    periodId: string,
    rawVal: string | number | null,
    crossedOut: boolean,
  ) => {
    const check = validateMark(rawVal, structure.maxMark);
    if (!check.valid) {
      toast.error(
        ar
          ? `يجب أن تكون الدرجة بين 0 و ${structure.maxMark}`
          : `Mark must be between 0 and ${structure.maxMark}`,
      );
      return;
    }
    const key = `${studentId}:${periodId}`;
    setSavingCell(key);
    try {
      const res = await gradebookApiPost(
        {
          action: "save_mark",
          studentId,
          academicYear: selectedYear,
          gradeId: clsObj?.grade_id,
          classId: selectedClassId,
          subjectId: selectedSubjectId,
          periodId,
          value: check.parsed,
          crossedOut,
        },
        token,
      );
      setMarksByStudent((prev) => ({
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [periodId]: res.cell,
        },
      }));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ الدرجة" : "Save failed"));
    } finally {
      setSavingCell(null);
    }
  };

  const handleToggleLock = async (termGroup: TermGroup) => {
    if (!isPrinOrDev || !selectedClassId) return;
    const nextLocked = !locks[termGroup];
    try {
      const res = await gradebookApiPost(
        {
          action: "toggle_term_lock",
          academicYear: selectedYear,
          classId: selectedClassId,
          termGroup,
          locked: nextLocked,
        },
        token,
      );
      const map = (res.termLocks || {}) as TermLockMap;
      setLocks(map?.[selectedYear]?.[selectedClassId] || {});
      toast.success(
        nextLocked
          ? ar
            ? "تم قفل الفصل بنجاح"
            : "Term locked"
          : ar
            ? "تم فتح الفصل للتعديل"
            : "Term unlocked",
      );
      await onRefreshBootstrap();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر تغيير حالة القفل" : "Lock toggle failed"));
    }
  };

  const attemptSaveStructure = async (confirmed = false) => {
    if (!selectedClassId || !selectedSubjectId) return;
    const removed = structure.periods.filter(
      (oldP) => !draftStruct.periods.some((newP) => newP.id === oldP.id),
    );
    if (removed.length > 0 && !confirmed) {
      const affectedList = removed
        .map((p) => {
          const count = students.filter((st) => {
            const c = marksByStudent[st.id]?.[p.id];
            return c && c.value !== null && c.value !== undefined;
          }).length;
          return `${ar ? p.label_ar : p.label_en} (${count} ${ar ? "درجة مدخلة" : "entered marks"})`;
        })
        .join("، ");
      setConfirmRemoveInfo(affectedList);
      return;
    }

    setSavingStruct(true);
    try {
      const res = await gradebookApiPost(
        {
          action: "save_subject_structure",
          classId: selectedClassId,
          subjectId: selectedSubjectId,
          structure: draftStruct,
        },
        token,
      );
      setStructure(normalizeStructure(res.structure));
      setStructOpen(false);
      setConfirmRemoveInfo(null);
      toast.success(ar ? "تم حفظ هيكل الفترات للمادة والشعبة" : "Class subject structure saved");
      await onRefreshBootstrap();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ الهيكل" : "Structure save failed"));
    } finally {
      setSavingStruct(false);
    }
  };

  const handleExportClassCsv = () => {
    const headers = [
      ar ? "اسم الطالب" : "Student Name",
      ...structure.periods.map((p) => (ar ? p.label_ar : p.label_en)),
      ar ? "الفصل الأول" : "Term 1",
      ar ? "نصف السنة" : "Half-Year",
      ar ? "الفصل الثاني" : "Term 2",
      ar ? "النهائي" : "Final",
      ar ? "الحالة" : "Status",
    ];
    const rows = students.map((st) => {
      const cells = marksByStudent[st.id] || {};
      const calc = calculateSubjectScore(structure, cells);
      return [
        st.full_name,
        ...structure.periods.map((p) => {
          const c = cells[p.id];
          if (c?.crossedOut) return ar ? "مشطوب" : "Crossed Out";
          return c?.value === null || c?.value === undefined ? "" : c.value;
        }),
        calc.term1.display ?? "",
        calc.halfYear.display ?? "",
        calc.term2.display ?? "",
        calc.finalDisplay ?? "",
        calc.incomplete
          ? ar
            ? "غير مكتمل"
            : "Incomplete"
          : calc.passed === true
            ? ar
              ? "ناجح"
              : "Pass"
            : calc.passed === false
              ? ar
                ? "دون النجاح"
                : "Below Pass"
              : "",
      ];
    });
    const csv = exportRowsToCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${clsObj?.name_ar || "class"}-${subObj?.name_ar || "subject"}-${selectedYear}.csv`;
    a.click();
  };

  return (
    <div className="space-y-6 rounded-3xl border bg-card p-6 shadow-soft text-navy">
      {/* Top Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4">
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold">
              {ar ? "العام الدراسي" : "Academic Year"}
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full rounded-xl border bg-background px-3 py-2 text-xs font-bold"
            >
              {academicYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {ar ? "الصف والشعبة" : "Class & Section"}
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded-xl border bg-background px-3 py-2 text-xs font-bold"
            >
              {manageableClasses.length === 0 ? (
                <option value="">{ar ? "لا توجد شعب مكلف بها" : "No classes available"}</option>
              ) : (
                manageableClasses.map((c) => {
                  const g = grades.find((x) => x.id === c.grade_id);
                  return (
                    <option key={c.id} value={c.id}>
                      {g ? `${ar ? g.name_ar : g.name_en} — ` : ""}
                      {ar ? c.name_ar : c.name_en}
                    </option>
                  );
                })
              )}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {ar ? "المادة الدراسية" : "Subject"}
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full rounded-xl border bg-background px-3 py-2 text-xs font-bold"
            >
              {classSubjects.length === 0 ? (
                <option value="">{ar ? "لا توجد مواد في هذه الشعبة" : "No subjects"}</option>
              ) : (
                classSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {ar ? s.name_ar : s.name_en || s.name_ar}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFormula((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border bg-off-white px-3 py-2 text-xs font-semibold"
          >
            <Info className="h-3.5 w-3.5 text-gold" />
            {ar ? "المعادلة" : "Formula"}
          </button>
          {selectedClassId && selectedSubjectId && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDraftStruct(structure);
                  setConfirmRemoveInfo(null);
                  setStructOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-xl border bg-off-white px-3 py-2 text-xs font-bold text-navy hover:border-gold"
              >
                <Settings2 className="h-3.5 w-3.5 text-gold" />
                {ar ? "هيكلة الفترات للشعبة" : "Edit Class Periods"}
              </button>
              <button
                type="button"
                onClick={handleExportClassCsv}
                className="inline-flex items-center gap-1 rounded-xl bg-navy px-3.5 py-2 text-xs font-bold text-gold"
              >
                <Download className="h-3.5 w-3.5" />
                {ar ? "تصدير CSV" : "Export CSV"}
              </button>
            </>
          )}
        </div>
      </div>

      {showFormula && (
        <div className="rounded-2xl border bg-light-gold px-4 py-3 text-xs leading-relaxed">
          <strong>{ar ? "معادلة الحساب:" : "Formula:"}</strong>{" "}
          {ar
            ? "ف1 = (الشهر 1 + الشهر 2) ÷ 2 | نصف السنة = الدرجة نفسها | ف2 = (الشهر 1 + الشهر 2) ÷ 2 | النهائي = (ف1 + نصف السنة + ف2) ÷ 3. التنقل السريع: Tab أفقياً و Enter عمودياً مع الحفظ التلقائي."
            : "T1 = (M1+M2)/2 | Half-Year = mark | T2 = (M1+M2)/2 | Final = (T1+HY+T2)/3. Fast entry: Tab across periods, Enter saves & moves down."}
        </div>
      )}

      {/* Term Locks Bar */}
      {selectedClassId && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-off-white p-3.5 text-xs">
          <span className="font-bold text-navy">
            {ar ? "حالة قفل الدرجات:" : "Term Grade Locks:"}
          </span>
          {(
            [
              ["term1", ar ? "الفصل الأول" : "First Term"],
              ["half_year", ar ? "نصف السنة" : "Half-Year"],
              ["term2", ar ? "الفصل الثاني" : "Second Term"],
            ] as const
          ).map(([tg, label]) => {
            const isLocked = Boolean(locks[tg]);
            return isPrinOrDev ? (
              <button
                key={tg}
                type="button"
                onClick={() => void handleToggleLock(tg)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold ${
                  isLocked
                    ? "bg-amber-200 text-amber-950 border border-amber-400"
                    : "border bg-card text-navy"
                }`}
              >
                {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                {label}:{" "}
                {isLocked
                  ? ar
                    ? "مقفل (اضغط للفتح)"
                    : "Locked"
                  : ar
                    ? "مفتوح (اضغط للقفل)"
                    : "Open"}
              </button>
            ) : (
              <span
                key={tg}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold ${
                  isLocked ? "bg-amber-100 text-amber-900" : "border bg-card text-muted-foreground"
                }`}
              >
                {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                {label}: {isLocked ? (ar ? "مقفل" : "Locked") : ar ? "مفتوح" : "Open"}
              </span>
            );
          })}
        </div>
      )}

      {/* Class-Wide Structure Editor */}
      {structOpen && (
        <div className="space-y-4 rounded-2xl border-2 border-gold bg-off-white p-5">
          <h3 className="font-serif text-lg font-bold text-navy">
            {ar
              ? `ضبط هيكل الفترات والدرجة القصوى (${subObj?.name_ar || ""} — ${gradeObj?.name_ar || ""} ${clsObj?.name_ar || ""})`
              : "Class-Wide Subject Period & Grading Structure"}
          </h3>
          <div className="grid gap-3 sm:grid-cols-4 text-xs">
            <div>
              <label className="mb-1 block font-bold">{ar ? "الدرجة القصوى" : "Max Mark"}</label>
              <input
                type="number"
                min={1}
                value={draftStruct.maxMark}
                onChange={(e) =>
                  setDraftStruct((s) => ({ ...s, maxMark: Number(e.target.value) || 100 }))
                }
                className="w-full rounded-xl border bg-background px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">{ar ? "درجة النجاح" : "Pass Mark"}</label>
              <input
                type="number"
                min={0}
                max={draftStruct.maxMark}
                value={draftStruct.passMark}
                onChange={(e) =>
                  setDraftStruct((s) => ({ ...s, passMark: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-xl border bg-background px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">
                {ar ? "وزن المادة (بالمعدل)" : "Subject Weight"}
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                value={draftStruct.weight}
                onChange={(e) =>
                  setDraftStruct((s) => ({ ...s, weight: Number(e.target.value) || 1 }))
                }
                className="w-full rounded-xl border bg-background px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">
                {ar ? "التقريب العشري" : "Rounding Decimals"}
              </label>
              <select
                value={draftStruct.roundingDecimals}
                onChange={(e) =>
                  setDraftStruct((s) => ({ ...s, roundingDecimals: Number(e.target.value) }))
                }
                className="w-full rounded-xl border bg-background px-3 py-2"
              >
                <option value={0}>0</option>
                <option value={1}>1</option>
                <option value={2}>2 ({ar ? "الافتراضي" : "Default"})</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">{ar ? "الفترات:" : "Periods:"}</span>
              <button
                type="button"
                onClick={() => {
                  const newP: PeriodDef = {
                    id: `p_${Date.now().toString(36)}`,
                    group: "term1",
                    label_ar: "شهر إضافي",
                    label_en: "Extra Month",
                  };
                  setDraftStruct((s) => ({ ...s, periods: [...s.periods, newP] }));
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1 text-xs font-bold text-gold"
              >
                <Plus className="h-3.5 w-3.5" />
                {ar ? "+ إضافة فترة" : "+ Add Period"}
              </button>
            </div>
            {draftStruct.periods.map((p, idx) => (
              <div key={p.id} className="grid items-center gap-2 sm:grid-cols-4 text-xs">
                <select
                  value={p.group}
                  onChange={(e) => {
                    const g = e.target.value as TermGroup;
                    setDraftStruct((s) => ({
                      ...s,
                      periods: s.periods.map((item, i) =>
                        i === idx ? { ...item, group: g } : item,
                      ),
                    }));
                  }}
                  className="rounded-xl border bg-background px-2.5 py-1.5"
                >
                  <option value="term1">{ar ? "الفصل الأول" : "First Term"}</option>
                  <option value="half_year">{ar ? "نصف السنة" : "Half-Year"}</option>
                  <option value="term2">{ar ? "الفصل الثاني" : "Second Term"}</option>
                </select>
                <input
                  type="text"
                  value={p.label_ar}
                  onChange={(e) =>
                    setDraftStruct((s) => ({
                      ...s,
                      periods: s.periods.map((item, i) =>
                        i === idx ? { ...item, label_ar: e.target.value } : item,
                      ),
                    }))
                  }
                  placeholder={ar ? "الاسم بالعربية" : "Arabic Label"}
                  className="rounded-xl border bg-background px-2.5 py-1.5"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={p.label_en}
                  onChange={(e) =>
                    setDraftStruct((s) => ({
                      ...s,
                      periods: s.periods.map((item, i) =>
                        i === idx ? { ...item, label_en: e.target.value } : item,
                      ),
                    }))
                  }
                  placeholder={ar ? "الاسم بالإنجليزية" : "English Label"}
                  className="rounded-xl border bg-background px-2.5 py-1.5"
                />
                <button
                  type="button"
                  disabled={draftStruct.periods.length <= 1}
                  onClick={() =>
                    setDraftStruct((s) => ({
                      ...s,
                      periods: s.periods.filter((_, i) => i !== idx),
                    }))
                  }
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-destructive/40 px-2.5 py-1.5 text-destructive disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" /> {ar ? "حذف الفترة" : "Remove"}
                </button>
              </div>
            ))}
          </div>

          {confirmRemoveInfo && (
            <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-3 text-xs">
              <p className="font-bold text-amber-950">
                {ar
                  ? `تنبيه: سيتم إخفاء/إزالة الفترات التالية من الجدول: ${confirmRemoveInfo}. لن تُحذف بيانات قديمة إلا من العرض الحالي، هل تؤكد حفظ الهيكل الجديد؟`
                  : `Confirm removing periods: ${confirmRemoveInfo}. Proceed saving new class structure?`}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={savingStruct}
                  onClick={() => void attemptSaveStructure(true)}
                  className="rounded-lg bg-navy px-3 py-1 font-bold text-gold"
                >
                  {ar ? "تأكيد الحفظ" : "Confirm Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRemoveInfo(null)}
                  className="rounded-lg border bg-white px-3 py-1"
                >
                  {ar ? "تراجع" : "Cancel"}
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStructOpen(false)}
              className="rounded-xl border px-4 py-1.5 text-xs font-semibold"
            >
              {ar ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="button"
              disabled={savingStruct}
              onClick={() => void attemptSaveStructure(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-5 py-1.5 text-xs font-bold text-gold"
            >
              {savingStruct && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {ar ? "حفظ هيكل الشعبة" : "Save Structure"}
            </button>
          </div>
        </div>
      )}

      {/* Class Spreadsheet Grid */}
      {loading ? (
        <p className="py-12 text-center text-xs text-muted-foreground">
          {ar ? "جارٍ تحميل درجات الشعبة..." : "Loading class grades..."}
        </p>
      ) : !selectedClassId || !selectedSubjectId ? (
        <div className="rounded-2xl border-2 border-dashed border-gold/40 bg-off-white py-12 text-center text-sm">
          {ar
            ? "اختر شعبة ومادة دراسية لعرض جدول الدرجات."
            : "Select a class and subject to edit class marks."}
        </div>
      ) : students.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-gold/40 bg-off-white py-12 text-center text-sm">
          {ar
            ? "لا يوجد طلبة مسجلون في هذه الشعبة بعد."
            : "No students assigned to this class yet."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border shadow-soft">
          <table className="w-full min-w-[760px] text-xs">
            <thead className="bg-navy text-primary-foreground">
              <tr>
                <th className="p-3 text-start font-bold text-gold">
                  {ar ? "اسم الطالب" : "Student"}
                </th>
                {structure.periods.map((p) => (
                  <th key={p.id} className="p-2.5 text-center font-semibold">
                    <div>{ar ? p.label_ar : p.label_en}</div>
                    {locks[p.group] && <Lock className="mx-auto mt-0.5 h-3 w-3 text-gold" />}
                  </th>
                ))}
                <th className="p-2.5 text-center">{ar ? "ف1" : "T1"}</th>
                <th className="p-2.5 text-center">{ar ? "نصف السنة" : "HY"}</th>
                <th className="p-2.5 text-center">{ar ? "ف2" : "T2"}</th>
                <th className="p-2.5 text-center font-bold text-gold">
                  {ar ? "النهائي" : "Final"}
                </th>
                <th className="p-2.5 text-center">{ar ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody>
              {students.map((st, rowIdx) => {
                const cells = marksByStudent[st.id] || {};
                const calc = calculateSubjectScore(structure, cells);
                return (
                  <tr key={st.id} className="border-t odd:bg-background even:bg-off-white">
                    <td className="p-3 font-bold text-navy whitespace-nowrap">{st.full_name}</td>
                    {structure.periods.map((p, colIdx) => {
                      const cell = cells[p.id] || { value: null, crossedOut: false };
                      const key = `${st.id}:${p.id}`;
                      const locked = Boolean(locks[p.group]);
                      const valStr =
                        drafts[key] !== undefined
                          ? drafts[key]
                          : cell.value === null || cell.value === undefined
                            ? ""
                            : String(cell.value);

                      return (
                        <td key={p.id} className="p-2 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              max={structure.maxMark}
                              data-grid-row={rowIdx}
                              data-grid-col={colIdx}
                              disabled={locked || Boolean(cell.crossedOut) || savingCell === key}
                              value={cell.crossedOut ? "" : valStr}
                              placeholder={cell.crossedOut ? "—" : ""}
                              onChange={(e) =>
                                setDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              onBlur={() => {
                                if (drafts[key] !== undefined) {
                                  void handleSaveCell(
                                    st.id,
                                    p.id,
                                    drafts[key],
                                    Boolean(cell.crossedOut),
                                  );
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void handleSaveCell(
                                    st.id,
                                    p.id,
                                    drafts[key] ?? valStr,
                                    Boolean(cell.crossedOut),
                                  );
                                  const nextEl = document.querySelector<HTMLInputElement>(
                                    `input[data-grid-row="${rowIdx + 1}"][data-grid-col="${colIdx}"]`,
                                  );
                                  nextEl?.focus();
                                  nextEl?.select();
                                }
                              }}
                              className={`w-16 rounded-lg border bg-card px-1.5 py-1 text-center font-bold ${
                                cell.crossedOut ? "line-through opacity-50" : ""
                              } disabled:opacity-50`}
                            />
                            {!locked && (
                              <button
                                type="button"
                                tabIndex={-1}
                                onClick={() =>
                                  void handleSaveCell(st.id, p.id, cell.value, !cell.crossedOut)
                                }
                                title={
                                  cell.crossedOut
                                    ? ar
                                      ? "استرجاع"
                                      : "Restore"
                                    : ar
                                      ? "شطب"
                                      : "Cross out"
                                }
                                className="rounded p-1 text-muted-foreground hover:bg-card hover:text-navy"
                              >
                                {cell.crossedOut ? (
                                  <RotateCcw className="h-3 w-3" />
                                ) : (
                                  <Ban className="h-3 w-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })}
                    <td className="p-2.5 text-center font-semibold">
                      {calc.term1.excluded ? "—" : (calc.term1.display ?? "—")}
                    </td>
                    <td className="p-2.5 text-center font-semibold">
                      {calc.halfYear.excluded ? "—" : (calc.halfYear.display ?? "—")}
                    </td>
                    <td className="p-2.5 text-center font-semibold">
                      {calc.term2.excluded ? "—" : (calc.term2.display ?? "—")}
                    </td>
                    <td className="p-2.5 text-center font-extrabold text-navy">
                      {calc.finalDisplay ?? "—"}
                    </td>
                    <td className="p-2.5 text-center whitespace-nowrap">
                      {calc.incomplete ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                          <AlertCircle className="h-3 w-3" /> {ar ? "غير مكتمل" : "Incomplete"}
                        </span>
                      ) : calc.passed === true ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" /> {ar ? "ناجح" : "Pass"}
                        </span>
                      ) : calc.passed === false ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-bold text-destructive">
                          <AlertCircle className="h-3 w-3" /> {ar ? "دون النجاح" : "Below Pass"}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
