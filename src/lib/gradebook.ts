export type TermGroup = "term1" | "half_year" | "term2";

export interface PeriodDef {
  id: string;
  group: TermGroup;
  label_ar: string;
  label_en: string;
}

export interface SubjectStructure {
  maxMark: number;
  passMark: number;
  weight: number;
  roundingDecimals: number;
  periods: PeriodDef[];
}

export interface MarkCell {
  value: number | null;
  crossedOut?: boolean;
}

export type SubjectMarksMap = Record<string, MarkCell | undefined>;

export interface TermCalculation {
  group: TermGroup;
  label_ar: string;
  label_en: string;
  raw: number | null;
  display: number | null;
  enteredCount: number;
  activeCount: number;
  totalPeriods: number;
  excluded: boolean;
  incomplete: boolean;
}

export interface ChartPoint {
  periodId: string;
  label_ar: string;
  label_en: string;
  value: number | null;
}

export interface SubjectCalculation {
  term1: TermCalculation;
  halfYear: TermCalculation;
  term2: TermCalculation;
  finalRaw: number | null;
  finalDisplay: number | null;
  normalizedOutOf100Raw: number | null;
  normalizedOutOf100Display: number | null;
  countedParts: number;
  totalActiveParts: number;
  excluded: boolean;
  incomplete: boolean;
  passed: boolean | null;
  chartPoints: ChartPoint[];
}

export interface OverallCalculation {
  overallRaw: number | null;
  overallDisplay: number | null;
  countedSubjects: number;
  totalActiveSubjects: number;
  incomplete: boolean;
}

export type TermLockMap = Record<string, Record<string, Partial<Record<TermGroup, boolean>>>>;

export const DEFAULT_ACADEMIC_YEAR = "2026-2027";

export function createDefaultStructure(): SubjectStructure {
  return {
    maxMark: 100,
    passMark: 50,
    weight: 1,
    roundingDecimals: 2,
    periods: [
      { id: "t1_m1", group: "term1", label_ar: "الشهر الأول (ف1)", label_en: "T1 Month 1" },
      { id: "t1_m2", group: "term1", label_ar: "الشهر الثاني (ف1)", label_en: "T1 Month 2" },
      { id: "half_year", group: "half_year", label_ar: "نصف السنة", label_en: "Half-Year" },
      { id: "t2_m1", group: "term2", label_ar: "الشهر الأول (ف2)", label_en: "T2 Month 1" },
      { id: "t2_m2", group: "term2", label_ar: "الشهر الثاني (ف2)", label_en: "T2 Month 2" },
    ],
  };
}

export function normalizeStructure(raw?: Partial<SubjectStructure> | null): SubjectStructure {
  const def = createDefaultStructure();
  if (!raw || typeof raw !== "object") return def;
  const maxMark = typeof raw.maxMark === "number" && raw.maxMark > 0 ? raw.maxMark : def.maxMark;
  const passMark =
    typeof raw.passMark === "number" && raw.passMark >= 0 && raw.passMark <= maxMark
      ? raw.passMark
      : Math.min(def.passMark, maxMark);
  const weight = typeof raw.weight === "number" && raw.weight > 0 ? raw.weight : 1;
  const roundingDecimals =
    typeof raw.roundingDecimals === "number" &&
    raw.roundingDecimals >= 0 &&
    raw.roundingDecimals <= 4
      ? Math.floor(raw.roundingDecimals)
      : 2;
  const periods =
    Array.isArray(raw.periods) && raw.periods.length > 0
      ? raw.periods
          .filter(
            (p) =>
              p &&
              typeof p.id === "string" &&
              p.id.trim().length > 0 &&
              (p.group === "term1" || p.group === "half_year" || p.group === "term2"),
          )
          .map((p) => ({
            id: p.id.trim(),
            group: p.group,
            label_ar: String(p.label_ar || p.label_en || p.id).trim(),
            label_en: String(p.label_en || p.label_ar || p.id).trim(),
          }))
      : def.periods;

  return {
    maxMark,
    passMark,
    weight,
    roundingDecimals,
    periods: periods.length > 0 ? periods : def.periods,
  };
}

export function roundDisplay(value: number, decimals = 2): number {
  const d = Math.max(0, Math.min(4, Math.floor(decimals)));
  const factor = Math.pow(10, d);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function validateMark(
  raw: unknown,
  maxMark = 100,
): { valid: boolean; parsed: number | null; error?: string } {
  if (raw === null || raw === undefined) {
    return { valid: true, parsed: null };
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "") return { valid: true, parsed: null };
    const n = Number(trimmed);
    if (!Number.isFinite(n)) {
      return { valid: false, parsed: null, error: "Invalid number" };
    }
    if (n < 0 || n > maxMark) {
      return { valid: false, parsed: null, error: `Mark must be between 0 and ${maxMark}` };
    }
    return { valid: true, parsed: n };
  }
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0 || raw > maxMark) {
      return { valid: false, parsed: null, error: `Mark must be between 0 and ${maxMark}` };
    }
    return { valid: true, parsed: raw };
  }
  return { valid: false, parsed: null, error: "Invalid mark type" };
}

function calcTermGroup(
  group: TermGroup,
  label_ar: string,
  label_en: string,
  periods: PeriodDef[],
  cells: SubjectMarksMap,
  decimals: number,
): TermCalculation {
  const groupPeriods = periods.filter((p) => p.group === group);
  if (groupPeriods.length === 0) {
    return {
      group,
      label_ar,
      label_en,
      raw: null,
      display: null,
      enteredCount: 0,
      activeCount: 0,
      totalPeriods: 0,
      excluded: true,
      incomplete: false,
    };
  }

  let activeCount = 0;
  let sum = 0;
  let enteredCount = 0;

  for (const p of groupPeriods) {
    const cell = cells[p.id];
    if (cell?.crossedOut) continue;
    activeCount++;
    if (cell && typeof cell.value === "number" && Number.isFinite(cell.value)) {
      sum += cell.value;
      enteredCount++;
    }
  }

  // All periods in this group were crossed out -> exclude whole term group
  if (activeCount === 0) {
    return {
      group,
      label_ar,
      label_en,
      raw: null,
      display: null,
      enteredCount: 0,
      activeCount: 0,
      totalPeriods: groupPeriods.length,
      excluded: true,
      incomplete: false,
    };
  }

  const raw = enteredCount > 0 ? sum / enteredCount : null;
  const incomplete = enteredCount < activeCount;

  return {
    group,
    label_ar,
    label_en,
    raw,
    display: raw !== null ? roundDisplay(raw, decimals) : null,
    enteredCount,
    activeCount,
    totalPeriods: groupPeriods.length,
    excluded: false,
    incomplete,
  };
}

export function calculateSubjectScore(
  rawStructure: SubjectStructure,
  rawCells: SubjectMarksMap = {},
): SubjectCalculation {
  const structure = normalizeStructure(rawStructure);
  const cells = rawCells || {};
  const d = structure.roundingDecimals;

  const term1 = calcTermGroup("term1", "الفصل الأول", "First Term", structure.periods, cells, d);
  const halfYear = calcTermGroup(
    "half_year",
    "نصف السنة",
    "Half-Year",
    structure.periods,
    cells,
    d,
  );
  const term2 = calcTermGroup("term2", "الفصل الثاني", "Second Term", structure.periods, cells, d);

  const activeGroups = [term1, halfYear, term2].filter((g) => !g.excluded);
  const groupsWithScores = activeGroups.filter((g) => g.raw !== null);

  if (activeGroups.length === 0) {
    return {
      term1,
      halfYear,
      term2,
      finalRaw: null,
      finalDisplay: null,
      normalizedOutOf100Raw: null,
      normalizedOutOf100Display: null,
      countedParts: 0,
      totalActiveParts: 0,
      excluded: true,
      incomplete: false,
      passed: null,
      chartPoints: structure.periods.map((p) => ({
        periodId: p.id,
        label_ar: p.label_ar,
        label_en: p.label_en,
        value: null,
      })),
    };
  }

  // Average unrounded term scores over the active terms that have entered values
  const finalRaw =
    groupsWithScores.length > 0
      ? groupsWithScores.reduce((acc, g) => acc + (g.raw ?? 0), 0) / groupsWithScores.length
      : null;

  const finalDisplay = finalRaw !== null ? roundDisplay(finalRaw, d) : null;
  const normalizedOutOf100Raw = finalRaw !== null ? (finalRaw / structure.maxMark) * 100 : null;
  const normalizedOutOf100Display =
    normalizedOutOf100Raw !== null ? roundDisplay(normalizedOutOf100Raw, d) : null;

  const incomplete =
    groupsWithScores.length < activeGroups.length || activeGroups.some((g) => g.incomplete);

  const passed = finalRaw !== null ? finalRaw >= structure.passMark : null;

  const chartPoints: ChartPoint[] = [
    ...structure.periods.map((p) => {
      const cell = cells[p.id];
      const val =
        cell && !cell.crossedOut && typeof cell.value === "number" && Number.isFinite(cell.value)
          ? cell.value
          : null;
      return {
        periodId: p.id,
        label_ar: p.label_ar,
        label_en: p.label_en,
        value: val,
      };
    }),
    {
      periodId: "__final__",
      label_ar: "النهائي",
      label_en: "Final",
      value: finalDisplay,
    },
  ];

  return {
    term1,
    halfYear,
    term2,
    finalRaw,
    finalDisplay,
    normalizedOutOf100Raw,
    normalizedOutOf100Display,
    countedParts: groupsWithScores.length,
    totalActiveParts: activeGroups.length,
    excluded: false,
    incomplete,
    passed,
    chartPoints,
  };
}

export function calculateOverallScore(
  entries: Array<{ subjectId: string; structure: SubjectStructure; calc: SubjectCalculation }>,
  roundingDecimals = 2,
): OverallCalculation {
  const activeEntries = entries.filter((e) => !e.calc.excluded);
  if (activeEntries.length === 0) {
    return {
      overallRaw: null,
      overallDisplay: null,
      countedSubjects: 0,
      totalActiveSubjects: 0,
      incomplete: false,
    };
  }

  let weightSum = 0;
  let weightedScoreSum = 0;
  let countedSubjects = 0;
  let anyIncomplete = false;

  for (const entry of activeEntries) {
    if (entry.calc.incomplete) anyIncomplete = true;
    if (entry.calc.normalizedOutOf100Raw === null) {
      anyIncomplete = true;
      continue;
    }
    const w = entry.structure.weight > 0 ? entry.structure.weight : 1;
    weightSum += w;
    weightedScoreSum += entry.calc.normalizedOutOf100Raw * w;
    countedSubjects++;
  }

  const overallRaw = weightSum > 0 ? weightedScoreSum / weightSum : null;
  const overallDisplay = overallRaw !== null ? roundDisplay(overallRaw, roundingDecimals) : null;

  return {
    overallRaw,
    overallDisplay,
    countedSubjects,
    totalActiveSubjects: activeEntries.length,
    incomplete: anyIncomplete || countedSubjects < activeEntries.length,
  };
}

function csvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportRowsToCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const lines = [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))];
  return `\uFEFF${lines.join("\r\n")}`;
}
