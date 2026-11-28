import { useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  BarChart3,
  Calculator,
  CheckCircle2,
  Download,
  History,
  Info,
  Lock,
  Printer,
  RotateCcw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  calculateOverallScore,
  calculateSubjectScore,
  exportRowsToCsv,
  normalizeStructure,
  validateMark,
  type SubjectMarksMap,
  type SubjectStructure,
  type TermLockMap,
} from "@/lib/gradebook";
import { gradebookApiGet, gradebookApiPost } from "@/lib/quick-api";
import { GoldSpinner } from "../LoadingUI";
import { SlidingTabs, SmoothSheet } from "../MotionUI";

interface StudentGradebookModalProps {
  ar: boolean;
  token: string;
  student: any;
  grades: any[];
  classes: any[];
  subjects: any[];
  structures: Record<string, SubjectStructure>;
  termLocks: TermLockMap;
  academicYears: string[];
  activeAcademicYear: string;
  allowedClassIds: string[];
  canEditAny: boolean;
  readOnly?: boolean;
  onStudentUpdated?: () => Promise<void> | void;
  onClose?: () => void;
  inline?: boolean;
}

export function StudentGradebookModal({
  ar,
  token,
  student: initialStudent,
  grades,
  classes,
  subjects,
  structures,
  termLocks,
  academicYears,
  activeAcademicYear,
  allowedClassIds,
  canEditAny,
  readOnly = false,
  onStudentUpdated,
  onClose,
  inline = false,
}: StudentGradebookModalProps) {
  const [student, setStudent] = useState(initialStudent);
  const [selectedYear, setSelectedYear] = useState(activeAcademicYear);
  const [marksByYear, setMarksByYear] = useState<Record<string, any>>({});
  const [gradeHistory, setGradeHistory] = useState<any[]>(initialStudent.grade_history || []);
  const [loadingMarks, setLoadingMarks] = useState(true);
  const [tab, setTab] = useState<"marks" | "charts" | "history">("marks");
  const [chartSubjectId, setChartSubjectId] = useState("");
  const [showFormula, setShowFormula] = useState(false);
  const [draftCells, setDraftCells] = useState<Record<string, string>>({});
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);
  const [overallFlash, setOverallFlash] = useState(false);

  // Confirm grade change state
  const [pendingGradeId, setPendingGradeId] = useState("");
  const [pendingClassId, setPendingClassId] = useState("");
  const [confirmSwitchOpen, setConfirmSwitchOpen] = useState(false);
  const [switchingGrade, setSwitchingGrade] = useState(false);

  useEffect(() => {
    setStudent(initialStudent);
    setGradeHistory(initialStudent.grade_history || []);
  }, [initialStudent]);

  useEffect(() => {
    let active = true;
    setLoadingMarks(true);
    gradebookApiGet("student_marks", { studentId: student.id }, token)
      .then((res) => {
        if (!active) return;
        setMarksByYear(res.marksByYear || {});
        if (Array.isArray(res.gradeHistory)) setGradeHistory(res.gradeHistory);
      })
      .catch((err) => {
        if (active)
          toast.error(err?.message || (ar ? "تعذر تحميل الدرجات" : "Failed loading marks"));
      })
      .finally(() => {
        if (active) setLoadingMarks(false);
      });
    return () => {
      active = false;
    };
  }, [student.id, token, ar]);

  const currentGradeId =
    student.grade_id ||
    grades.find((g) => g.name_ar === student.grade || g.name_en === student.grade)?.id ||
    "";
  const currentClassId =
    student.class_id ||
    classes.find((c) => c.grade_id === currentGradeId && c.name_ar === student.section)?.id ||
    "";

  const classSubjects = subjects.filter((s) => s.class_id === currentClassId);
  const yearMarks = marksByYear[selectedYear] || {};
  const gradeMarks: Record<string, SubjectMarksMap> = yearMarks[currentGradeId] || {};
  const classLocks = termLocks?.[selectedYear]?.[currentClassId] || {};

  const canManageClass =
    !readOnly &&
    (canEditAny || (Boolean(currentClassId) && allowedClassIds.includes(currentClassId)));

  const calcs = classSubjects.map((sub) => {
    const struct = normalizeStructure(structures[`${currentClassId}:${sub.id}`]);
    const cells: SubjectMarksMap = gradeMarks[sub.id] || {};
    const calc = calculateSubjectScore(struct, cells);
    return { subject: sub, structure: struct, cells, calc };
  });

  const overall = calculateOverallScore(
    calcs.map((x) => ({ subjectId: x.subject.id, structure: x.structure, calc: x.calc })),
  );

  useEffect(() => {
    if (!chartSubjectId && classSubjects.length > 0) {
      setChartSubjectId(classSubjects[0].id);
    }
  }, [classSubjects, chartSubjectId]);

  const saveCell = async (
    subjectId: string,
    periodId: string,
    structure: SubjectStructure,
    rawVal: string | number | null,
    crossedOut: boolean,
  ) => {
    const vCheck = validateMark(rawVal, structure.maxMark);
    if (!vCheck.valid) {
      toast.error(
        ar
          ? `يجب أن تكون الدرجة رقماً بين 0 و ${structure.maxMark}`
          : `Mark must be between 0 and ${structure.maxMark}`,
      );
      return;
    }
    const cellKey = `${subjectId}:${periodId}`;
    setSavingCellKey(cellKey);
    try {
      const res = await gradebookApiPost(
        {
          action: "save_mark",
          studentId: student.id,
          academicYear: selectedYear,
          gradeId: currentGradeId,
          classId: currentClassId,
          subjectId,
          periodId,
          value: vCheck.parsed,
          crossedOut,
        },
        token,
      );
      setMarksByYear(res.marksByYear || {});
      setDraftCells((prev) => {
        const next = { ...prev };
        delete next[cellKey];
        return next;
      });
    } catch (err: any) {
      toast.error(err?.message || (ar ? "فشل حفظ الدرجة" : "Failed to save mark"));
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleConfirmGradeSwitch = async () => {
    if (!pendingGradeId || !pendingClassId) return;
    setSwitchingGrade(true);
    try {
      const gObj = grades.find((g) => g.id === pendingGradeId);
      const cObj = classes.find((c) => c.id === pendingClassId);
      const res = await gradebookApiPost(
        {
          action: "change_student_grade",
          studentId: student.id,
          newGradeId: pendingGradeId,
          newClassId: pendingClassId,
          newGradeName: gObj?.name_ar || student.grade,
          newSectionName: cObj?.name_ar || student.section,
          academicYear: selectedYear,
        },
        token,
      );
      setStudent(res.student);
      setGradeHistory(res.student?.grade_history || []);
      setChartSubjectId("");
      setConfirmSwitchOpen(false);
      toast.success(
        ar
          ? "تم تغيير المرحلة والشعبة وتحديث المواد فوراً (الدرجات السابقة محفوظة)."
          : "Grade switched and subjects updated (prior marks preserved).",
      );
      await onStudentUpdated?.();
    } catch (err: any) {
      toast.error(err?.message || (ar ? "تعذر تغيير المرحلة" : "Failed to switch grade"));
    } finally {
      setSwitchingGrade(false);
    }
  };

  const handleExportCsv = () => {
    const periodHeaders = calcs[0]?.structure.periods.map((p) =>
      ar ? p.label_ar : p.label_en,
    ) || [
      ar ? "الشهر 1 (ف1)" : "T1 M1",
      ar ? "الشهر 2 (ف1)" : "T1 M2",
      ar ? "نصف السنة" : "Half-Year",
      ar ? "الشهر 1 (ف2)" : "T2 M1",
      ar ? "الشهر 2 (ف2)" : "T2 M2",
    ];
    const headers = [
      ar ? "المادة" : "Subject",
      ...periodHeaders,
      ar ? "الفصل الأول" : "Term 1",
      ar ? "نصف السنة" : "Half-Year",
      ar ? "الفصل الثاني" : "Term 2",
      ar ? "النهائي" : "Final",
      ar ? "الحالة" : "Status",
    ];
    const rows = calcs.map(({ subject, structure, cells, calc }) => {
      const periodVals = structure.periods.map((p) => {
        const c = cells[p.id];
        if (c?.crossedOut) return ar ? "مشطوب" : "Crossed Out";
        return c?.value === null || c?.value === undefined ? "" : c.value;
      });
      return [
        ar ? subject.name_ar : subject.name_en || subject.name_ar,
        ...periodVals,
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
    rows.push([
      ar ? "المعدل العام (/100)" : "Overall Score (/100)",
      ...Array(headers.length - 2).fill(""),
      overall.overallDisplay ?? "",
    ]);
    const csv = exportRowsToCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${student.full_name}-${selectedYear}.csv`;
    a.click();
  };

  const handlePrintPdf = () => {
    const win = window.open("", "_blank", "width=920,height=720");
    if (!win) return;
    const bodyRows = calcs
      .map(
        ({ subject, structure, cells, calc }) => `
      <tr>
        <td>${ar ? subject.name_ar : subject.name_en || subject.name_ar} (/${structure.maxMark})</td>
        ${structure.periods
          .map((p) => {
            const c = cells[p.id];
            if (c?.crossedOut) return `<td style="text-decoration:line-through;color:#888">—</td>`;
            return `<td>${c?.value === null || c?.value === undefined ? "—" : c.value}</td>`;
          })
          .join("")}
        <td><strong>${calc.term1.display ?? "—"}</strong></td>
        <td><strong>${calc.halfYear.display ?? "—"}</strong></td>
        <td><strong>${calc.term2.display ?? "—"}</strong></td>
        <td><strong>${calc.finalDisplay ?? "—"}</strong></td>
        <td>${calc.incomplete ? (ar ? "غير مكتمل" : "Incomplete") : calc.passed ? (ar ? "ناجح" : "Pass") : calc.passed === false ? (ar ? "راسب" : "Fail") : "—"}</td>
      </tr>
    `,
      )
      .join("");

    win.document.write(`<!DOCTYPE html>
<html dir="${ar ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8" />
<title>${student.full_name} — Report Card</title>
<style>
  body { font-family: Arial, sans-serif; color: #0B1F4B; padding: 28px; }
  .hdr { border-bottom: 3px solid #D4A017; padding-bottom: 14px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }
  h1 { margin: 0; font-size: 22px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: center; }
  th { background: #0B1F4B; color: #D4A017; }
  .summary { margin-top: 20px; padding: 14px; border: 2px solid #D4A017; background: #F7F5EE; font-weight: bold; }
  @media print { button { display: none; } }
</style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>${ar ? "ثانوية الريادة للمتفوقين — بطاقة الدرجات" : "Al-Riyada School — Student Report Card"}</h1>
      <p>${ar ? "الطالب:" : "Student:"} <strong>${student.full_name}</strong> · ${student.grade} (${student.section}) · ${ar ? "العام الدراسي:" : "Year:"} ${selectedYear}</p>
    </div>
    <button onclick="window.print()">${ar ? "طباعة / حفظ PDF" : "Print / Save PDF"}</button>
  </div>
  <table>
    <thead>
      <tr>
        <th>${ar ? "المادة" : "Subject"}</th>
        ${(calcs[0]?.structure.periods || []).map((p) => `<th>${ar ? p.label_ar : p.label_en}</th>`).join("")}
        <th>${ar ? "ف1" : "T1"}</th>
        <th>${ar ? "نصف السنة" : "HY"}</th>
        <th>${ar ? "ف2" : "T2"}</th>
        <th>${ar ? "النهائي" : "Final"}</th>
        <th>${ar ? "التقييم" : "Status"}</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="summary">
    ${ar ? "المعدل العام:" : "Overall Average:"} ${overall.overallDisplay !== null ? `${overall.overallDisplay} / 100` : "—"}
    (${ar ? `المواد المحتسبة: ${overall.countedSubjects} من ${overall.totalActiveSubjects}` : `Counted: ${overall.countedSubjects} of ${overall.totalActiveSubjects}`})
  </div>
</body>
</html>`);
    win.document.close();
  };

  const activeChartSubject = calcs.find((x) => x.subject.id === chartSubjectId);
  const periodLineData = (activeChartSubject?.calc.chartPoints || []).map((pt) => ({
    name: ar ? pt.label_ar : pt.label_en,
    mark: pt.value,
  }));
  const overallBarData = calcs
    .filter((x) => x.calc.normalizedOutOf100Display !== null && !x.calc.excluded)
    .map((x) => ({
      name: ar ? x.subject.name_ar : x.subject.name_en || x.subject.name_ar,
      score: x.calc.normalizedOutOf100Display,
    }));

  const targetClassesForSwitch = classes.filter(
    (c) =>
      c.grade_id === (pendingGradeId || currentGradeId) &&
      (canEditAny || allowedClassIds.includes(c.id)),
  );

  const shell = (
    <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border-2 border-gold bg-card shadow-2xl text-navy">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-off-white p-5">
        <div>
          <h2 className="font-serif text-xl font-bold text-navy">
            {student.full_name} — {student.grade} ({student.section})
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {ar
              ? "يتم حفظ كل مرحلة وعام دراسي بشكل مستقل دون حذف الدرجات السابقة."
              : "Marks are preserved separately per academic year and grade level."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="rounded-xl border bg-background px-3 py-1.5 text-xs font-bold"
          >
            {academicYears.map((y) => (
              <option key={y} value={y}>
                {ar ? `العام ${y}` : `Year ${y}`}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowFormula((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border bg-background px-3 py-1.5 text-xs font-semibold text-navy hover:border-gold"
          >
            <Info className="h-3.5 w-3.5 text-gold" />
            {ar ? "معادلة الحساب" : "Formula"}
          </button>

          {classSubjects.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 rounded-xl border bg-background px-3 py-1.5 text-xs font-semibold text-navy"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1.5 text-xs font-bold text-gold"
              >
                <Printer className="h-3.5 w-3.5" />
                {ar ? "طباعة / PDF" : "Print PDF"}
              </button>
            </>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 hover:bg-background"
              aria-label={ar ? "إغلاق" : "Close"}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Formula Info Box */}
      {showFormula && (
        <div className="border-b bg-light-gold px-5 py-3 text-xs leading-relaxed text-navy">
          <strong>{ar ? "طريقة الحساب الدقيقة:" : "Exact Calculation Formula:"}</strong>{" "}
          {ar
            ? "درجة الفصل الأول = (الشهر الأول + الشهر الثاني) ÷ 2 | نصف السنة = الدرجة نفسها بدون قسمة | الفصل الثاني = (الشهر الأول + الشهر الثاني) ÷ 2 | الدرجة النهائية = (الفصل الأول + نصف السنة + الفصل الثاني) ÷ 3. أي فترة مشطوبة تُستبعد من القسمة، والفراغ لا يساوي صفراً ويُظهر شارة غير مكتمل."
            : "First Term = (M1 + M2) / 2 | Half-Year = score itself | Second Term = (M1 + M2) / 2 | Final = (Term 1 + Half-Year + Term 2) / 3. Crossed-out periods are excluded from division; empty cells are treated as not entered (never 0) and mark the score incomplete."}
        </div>
      )}

      {/* Body Scroll Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {/* Grade / Class live switch bar (for editors) */}
        {!readOnly && canManageClass && (
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border bg-off-white p-3.5 text-xs">
            <div>
              <label className="mb-1 block font-bold">
                {ar ? "نقل لمرحلة أخرى" : "Switch Grade"}
              </label>
              <select
                value={pendingGradeId || currentGradeId}
                onChange={(e) => {
                  setPendingGradeId(e.target.value);
                  const firstCls = classes.find(
                    (c) =>
                      c.grade_id === e.target.value &&
                      (canEditAny || allowedClassIds.includes(c.id)),
                  );
                  setPendingClassId(firstCls?.id || "");
                }}
                className="rounded-xl border bg-background px-3 py-1.5"
              >
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {ar ? g.name_ar : g.name_en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">{ar ? "الشعبة" : "Section"}</label>
              <select
                value={pendingClassId || currentClassId}
                onChange={(e) => setPendingClassId(e.target.value)}
                className="rounded-xl border bg-background px-3 py-1.5"
              >
                <option value="">—</option>
                {targetClassesForSwitch.map((c) => (
                  <option key={c.id} value={c.id}>
                    {ar ? c.name_ar : c.name_en}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={
                !pendingClassId ||
                (pendingClassId === currentClassId &&
                  (!pendingGradeId || pendingGradeId === currentGradeId))
              }
              onClick={() => setConfirmSwitchOpen(true)}
              className="rounded-xl bg-navy px-4 py-1.5 font-bold text-gold disabled:opacity-40"
            >
              {ar ? "تطبيق نقل المرحلة" : "Switch Grade / Class"}
            </button>
          </div>
        )}

        {/* Confirmation Dialog before grade switch */}
        {confirmSwitchOpen && (
          <div className="rounded-2xl border-2 border-gold bg-light-gold p-4 text-xs">
            <p className="font-bold text-navy">
              {ar
                ? "تبقى درجات المرحلة الحالية محفوظة تماماً وتعود تلقائياً إذا أعدت التبديل إليها. هل تريد المتابعة؟"
                : "Marks from the current grade stay saved and return if you switch back. Continue?"}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={switchingGrade}
                onClick={() => void handleConfirmGradeSwitch()}
                className="rounded-xl bg-navy px-4 py-1.5 font-bold text-gold"
              >
                {ar ? "نعم، نقل وتحديث المواد فوراً" : "Confirm Switch"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmSwitchOpen(false)}
                className="rounded-xl border bg-card px-4 py-1.5 font-semibold"
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
            </div>
          </div>
        )}

        {/* Modal Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SlidingTabs
            activeId={tab}
            onChange={(id) => setTab(id)}
            items={[
              { id: "marks" as const, label: ar ? "جدول الدرجات" : "Marks Table" },
              {
                id: "charts" as const,
                label: (
                  <>
                    <BarChart3 className="h-3.5 w-3.5" />
                    {ar ? "الرسوم البيانية" : "Charts"}
                  </>
                ),
              },
              {
                id: "history" as const,
                label: (
                  <>
                    <History className="h-3.5 w-3.5" />
                    {ar ? "سجل المراحل السابقة" : "Grade History"}
                  </>
                ),
              },
            ]}
          />

          {/* Overall score + button */}
          <div
            className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-2 text-xs transition-colors ${
              overallFlash ? "border-gold bg-light-gold" : "bg-off-white"
            }`}
          >
            <div>
              <span className="text-muted-foreground">{ar ? "المعدل العام:" : "Overall:"}</span>{" "}
              <strong className="text-base text-navy">
                {overall.overallDisplay !== null ? `${overall.overallDisplay} / 100` : "—"}
              </strong>
              <span className="ms-2 text-[11px] text-muted-foreground">
                (
                {ar
                  ? `${overall.countedSubjects} من ${overall.totalActiveSubjects} مادة`
                  : `${overall.countedSubjects}/${overall.totalActiveSubjects} subjects`}
                )
              </span>
              {overall.incomplete && (
                <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                  {ar ? "غير مكتمل" : "Incomplete"}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setOverallFlash(true);
                setTimeout(() => setOverallFlash(false), 900);
                toast.success(
                  ar
                    ? `المعدل العام: ${overall.overallDisplay ?? "—"} / 100 (${overall.countedSubjects} مادة محتسبة)`
                    : `Overall calculated: ${overall.overallDisplay ?? "—"} / 100`,
                );
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1 font-bold text-gold"
            >
              <Calculator className="h-3.5 w-3.5" />
              {ar ? "حساب المعدل العام تلقائياً" : "Auto-calculate overall"}
            </button>
          </div>
        </div>

        {loadingMarks ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <GoldSpinner size="md" label={ar ? "جارٍ تحميل الدرجات..." : "Loading marks..."} />
            <p className="text-xs text-muted-foreground">
              {ar ? "جارٍ تحميل الدرجات..." : "Loading marks..."}
            </p>
          </div>
        ) : tab === "marks" ? (
          classSubjects.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-gold/50 bg-off-white p-8 text-center text-sm">
              {ar
                ? "لا توجد مواد دراسية مضافة لهذه الشعبة بعد. يتم أخذ المواد تلقائياً من صفحة الشعبة."
                : "No subjects added to this class yet. Subjects load automatically from the class page."}
            </div>
          ) : (
            <div className="space-y-4">
              {calcs.map(({ subject, structure, cells, calc }) => (
                <div
                  key={subject.id}
                  className="overflow-hidden rounded-2xl border bg-card shadow-soft"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-navy px-4 py-2.5 text-xs text-primary-foreground">
                    <div className="flex items-center gap-2">
                      <span className="font-serif text-sm font-bold text-gold">
                        {ar ? subject.name_ar : subject.name_en || subject.name_ar}
                      </span>
                      <span className="opacity-80">
                        /{structure.maxMark} ·{" "}
                        {ar ? `النجاح: ${structure.passMark}` : `Pass: ${structure.passMark}`}
                        {structure.weight !== 1 ? ` · ×${structure.weight}` : ""}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span>
                        {ar ? "ف1:" : "T1:"}{" "}
                        <strong>
                          {calc.term1.excluded
                            ? ar
                              ? "مستبعد"
                              : "Excl."
                            : (calc.term1.display ?? "—")}
                        </strong>
                      </span>
                      <span>
                        {ar ? "نصف السنة:" : "HY:"}{" "}
                        <strong>
                          {calc.halfYear.excluded
                            ? ar
                              ? "مستبعد"
                              : "Excl."
                            : (calc.halfYear.display ?? "—")}
                        </strong>
                      </span>
                      <span>
                        {ar ? "ف2:" : "T2:"}{" "}
                        <strong>
                          {calc.term2.excluded
                            ? ar
                              ? "مستبعد"
                              : "Excl."
                            : (calc.term2.display ?? "—")}
                        </strong>
                      </span>
                      <span className="rounded-full bg-gold px-2.5 py-0.5 font-bold text-navy">
                        {ar ? "النهائي:" : "Final:"} {calc.finalDisplay ?? "—"}
                      </span>
                      {calc.incomplete && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-bold text-navy">
                          <AlertCircle className="h-3 w-3" />
                          {ar ? "غير مكتمل" : "Incomplete"}
                        </span>
                      )}
                      {calc.passed === true && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-white">
                          <CheckCircle2 className="h-3 w-3" />
                          {ar ? "ناجح" : "Pass"}
                        </span>
                      )}
                      {calc.passed === false && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive px-2 py-0.5 text-[11px] font-bold text-white">
                          <AlertCircle className="h-3 w-3" />
                          {ar ? "دون النجاح" : "Below Pass"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto p-3">
                    <div
                      className="grid min-w-[540px] gap-2"
                      style={{
                        gridTemplateColumns: `repeat(${structure.periods.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {structure.periods.map((p) => {
                        const cell = cells[p.id] || { value: null, crossedOut: false };
                        const cellKey = `${subject.id}:${p.id}`;
                        const isLocked = Boolean(classLocks[p.group]);
                        const editable = canManageClass && !isLocked;
                        const inputVal =
                          draftCells[cellKey] !== undefined
                            ? draftCells[cellKey]
                            : cell.value === null || cell.value === undefined
                              ? ""
                              : String(cell.value);

                        return (
                          <div
                            key={p.id}
                            className={`rounded-xl border p-2 text-center text-xs ${
                              cell.crossedOut ? "bg-muted/50 opacity-75" : "bg-off-white"
                            }`}
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px] font-bold text-navy">
                              <span className={`truncate ${cell.crossedOut ? "line-through" : ""}`}>
                                {ar ? p.label_ar : p.label_en}
                              </span>
                              {isLocked && <Lock className="h-3 w-3 shrink-0 text-amber-700" />}
                            </div>
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              max={structure.maxMark}
                              disabled={
                                !editable || Boolean(cell.crossedOut) || savingCellKey === cellKey
                              }
                              value={cell.crossedOut ? "" : inputVal}
                              placeholder={cell.crossedOut ? "—" : ar ? "فارغ" : "Empty"}
                              onChange={(e) =>
                                setDraftCells((prev) => ({ ...prev, [cellKey]: e.target.value }))
                              }
                              onBlur={() => {
                                if (draftCells[cellKey] !== undefined) {
                                  void saveCell(
                                    subject.id,
                                    p.id,
                                    structure,
                                    draftCells[cellKey],
                                    Boolean(cell.crossedOut),
                                  );
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void saveCell(
                                    subject.id,
                                    p.id,
                                    structure,
                                    draftCells[cellKey] ?? inputVal,
                                    Boolean(cell.crossedOut),
                                  );
                                }
                              }}
                              className={`w-full rounded-lg border bg-background px-2 py-1.5 text-center font-bold ${
                                cell.crossedOut ? "line-through" : ""
                              } disabled:opacity-60`}
                            />
                            {editable && (
                              <button
                                type="button"
                                disabled={savingCellKey === cellKey}
                                onClick={() =>
                                  void saveCell(
                                    subject.id,
                                    p.id,
                                    structure,
                                    cell.value,
                                    !cell.crossedOut,
                                  )
                                }
                                className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-navy/80 hover:underline"
                              >
                                {cell.crossedOut ? (
                                  <>
                                    <RotateCcw className="h-2.5 w-2.5" />{" "}
                                    {ar ? "استرجاع" : "Restore"}
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-2.5 w-2.5" /> {ar ? "شطب" : "Cross out"}
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : tab === "charts" ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border bg-off-white p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-navy">
                  {ar ? "تطور درجات المادة عبر الفترات" : "Subject Score Progression"}
                </h3>
                <select
                  value={chartSubjectId}
                  onChange={(e) => setChartSubjectId(e.target.value)}
                  className="rounded-lg border bg-background px-2.5 py-1 text-xs"
                >
                  {classSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {ar ? s.name_ar : s.name_en || s.name_ar}
                    </option>
                  ))}
                </select>
              </div>
              {periodLineData.some((d) => d.mark !== null) ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={periodLineData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, activeChartSubject?.structure.maxMark || 100]} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="mark"
                        stroke="#0B1F4B"
                        strokeWidth={2.5}
                        dot={{ fill: "#D4A017", r: 4 }}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="py-12 text-center text-xs text-muted-foreground">
                  {ar ? "لا توجد درجات مدخلة بعد لرسم المنحنى" : "No entered marks yet"}
                </p>
              )}
            </div>

            <div className="rounded-2xl border bg-off-white p-4">
              <h3 className="mb-3 text-sm font-bold text-navy">
                {ar ? "المعدل النهائي لكل مادة (من 100)" : "Subject Final Scores (/100)"}
              </h3>
              {overallBarData.length > 0 ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overallBarData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Bar dataKey="score" fill="#0B1F4B" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="py-12 text-center text-xs text-muted-foreground">
                  {ar ? "لا توجد درجات مواد محتسبة بعد" : "No calculated subject scores yet"}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <h3 className="font-serif text-base font-bold text-navy">
              {ar
                ? "الدرجات المحفوظة حسب المراحل والسنوات (للقراءة فقط)"
                : "Preserved Marks Across Grades & Years"}
            </h3>
            {gradeHistory.length > 0 && (
              <div className="rounded-2xl border bg-off-white p-4 text-xs space-y-1.5">
                <p className="font-bold">{ar ? "سجل انتقالات المرحلة:" : "Grade Transitions:"}</p>
                {gradeHistory.map((h, i) => (
                  <p key={i} className="text-muted-foreground">
                    • {h.grade} ({h.section}) — {h.academic_year} (
                    {new Date(h.switched_at).toLocaleDateString(ar ? "ar-IQ" : "en-US")})
                  </p>
                ))}
              </div>
            )}

            {Object.keys(marksByYear).length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                {ar ? "لا توجد سجلات درجات سابقة بعد" : "No archived marks yet"}
              </p>
            ) : (
              Object.entries(marksByYear).map(([yr, gradeObj]) => (
                <div key={yr} className="rounded-2xl border bg-off-white p-4 space-y-3">
                  <h4 className="font-bold text-navy">
                    {ar ? `العام الدراسي: ${yr}` : `Academic Year: ${yr}`}
                  </h4>
                  {Object.entries(gradeObj as Record<string, any>).map(([gId, subMap]) => {
                    const gObj = grades.find((g) => g.id === gId);
                    return (
                      <div key={gId} className="rounded-xl border bg-card p-3 text-xs space-y-1">
                        <p className="font-bold text-gold">
                          {gObj ? (ar ? gObj.name_ar : gObj.name_en) : gId}
                        </p>
                        {Object.entries(subMap as Record<string, SubjectMarksMap>).map(
                          ([subId, cells]) => {
                            const subObj = subjects.find((s) => s.id === subId);
                            const st = normalizeStructure(
                              Object.values(structures).find((_, idx) =>
                                Object.keys(structures)[idx]?.endsWith(`:${subId}`),
                              ),
                            );
                            const calc = calculateSubjectScore(st, cells);
                            return (
                              <div
                                key={subId}
                                className="flex flex-wrap justify-between border-t pt-1"
                              >
                                <span>
                                  {subObj ? (ar ? subObj.name_ar : subObj.name_en) : subId}
                                </span>
                                <span>
                                  ف1: <strong>{calc.term1.display ?? "—"}</strong> · نص:{" "}
                                  <strong>{calc.halfYear.display ?? "—"}</strong> · ف2:{" "}
                                  <strong>{calc.term2.display ?? "—"}</strong> · النهائي:{" "}
                                  <strong>{calc.finalDisplay ?? "—"}</strong>
                                </span>
                              </div>
                            );
                          },
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (inline) return shell;

  return (
    <SmoothSheet open onClose={() => onClose?.()} panelClassName="max-w-6xl">
      {shell}
    </SmoothSheet>
  );
}
