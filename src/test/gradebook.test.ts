import { describe, expect, it } from "vitest";
import {
  calculateOverallScore,
  calculateSubjectScore,
  createDefaultStructure,
  exportRowsToCsv,
  normalizeStructure,
  roundDisplay,
  validateMark,
} from "@/lib/gradebook";

describe("gradebook calculation engine", () => {
  it("computes exact scores when all 5 periods are entered", () => {
    const s = createDefaultStructure();
    const res = calculateSubjectScore(s, {
      t1_m1: { value: 80 },
      t1_m2: { value: 90 },
      half_year: { value: 70 },
      t2_m1: { value: 85 },
      t2_m2: { value: 95 },
    });
    // Term 1 = (80+90)/2 = 85; Half-Year = 70; Term 2 = (85+95)/2 = 90; Final = (85+70+90)/3 = 81.6666...
    expect(res.term1.raw).toBe(85);
    expect(res.halfYear.raw).toBe(70);
    expect(res.term2.raw).toBe(90);
    expect(res.finalDisplay).toBe(81.67);
    expect(res.incomplete).toBe(false);
    expect(res.excluded).toBe(false);
    expect(res.passed).toBe(true);
    expect(res.countedParts).toBe(3);
    expect(res.totalActiveParts).toBe(3);
  });

  it("excludes a single crossed-out period from its term division", () => {
    const s = createDefaultStructure();
    const res = calculateSubjectScore(s, {
      t1_m1: { value: 84 },
      t1_m2: { value: 10, crossedOut: true },
      half_year: { value: 90 },
      t2_m1: { value: 75 },
      t2_m2: { value: 85 },
    });
    // Term 1 = 84 / 1 = 84; Half-Year = 90; Term 2 = 80; Final = (84+90+80)/3 = 84.67
    expect(res.term1.raw).toBe(84);
    expect(res.term1.incomplete).toBe(false);
    expect(res.halfYear.raw).toBe(90);
    expect(res.term2.raw).toBe(80);
    expect(res.finalDisplay).toBe(84.67);
    expect(res.incomplete).toBe(false);
    // Chart skips crossed-out point (null)
    expect(res.chartPoints.find((p) => p.periodId === "t1_m2")?.value).toBeNull();
  });

  it("leaves out a whole term when all of its periods are crossed out and divides by remaining terms", () => {
    const s = createDefaultStructure();
    const res = calculateSubjectScore(s, {
      t1_m1: { value: 50, crossedOut: true },
      t1_m2: { value: 60, crossedOut: true },
      half_year: { value: 80 },
      t2_m1: { value: 90 },
      t2_m2: { value: 90 },
    });
    // Term 1 excluded; Half-Year = 80; Term 2 = 90; Final = (80+90)/2 = 85
    expect(res.term1.excluded).toBe(true);
    expect(res.totalActiveParts).toBe(2);
    expect(res.countedParts).toBe(2);
    expect(res.finalDisplay).toBe(85);
    expect(res.incomplete).toBe(false);
  });

  it("distinguishes empty boxes (incomplete, skipped) from a real zero (0 counted)", () => {
    const s = createDefaultStructure();

    // Empty box case: T1 Month 2 not entered yet
    const emptyCase = calculateSubjectScore(s, {
      t1_m1: { value: 80 },
      t1_m2: { value: null },
      half_year: { value: 90 },
      t2_m1: { value: null },
      t2_m2: { value: null },
    });
    // Term 1 uses entered 80/1 = 80; Half-Year = 90; Term 2 has 0 entered (null); Final = (80+90)/2 = 85, incomplete = true
    expect(emptyCase.term1.raw).toBe(80);
    expect(emptyCase.term1.incomplete).toBe(true);
    expect(emptyCase.term2.raw).toBeNull();
    expect(emptyCase.finalDisplay).toBe(85);
    expect(emptyCase.incomplete).toBe(true);
    expect(emptyCase.countedParts).toBe(2);
    expect(emptyCase.totalActiveParts).toBe(3);

    // Real zero case: every box filled with 0 counts as 0 and is complete
    const zeroCase = calculateSubjectScore(s, {
      t1_m1: { value: 0 },
      t1_m2: { value: 0 },
      half_year: { value: 0 },
      t2_m1: { value: 0 },
      t2_m2: { value: 0 },
    });
    expect(zeroCase.term1.raw).toBe(0);
    expect(zeroCase.finalDisplay).toBe(0);
    expect(zeroCase.incomplete).toBe(false);
    expect(zeroCase.passed).toBe(false);
  });

  it("supports custom class periods, different max marks, weights, and display-only rounding", () => {
    const mathStruct = normalizeStructure({
      maxMark: 50,
      passMark: 25,
      weight: 2,
      roundingDecimals: 1,
      periods: [
        { id: "t1_m1", group: "term1", label_ar: "ش1", label_en: "M1" },
        { id: "t1_m2", group: "term1", label_ar: "ش2", label_en: "M2" },
        { id: "t1_m3", group: "term1", label_ar: "ش3", label_en: "M3" },
        { id: "half_year", group: "half_year", label_ar: "نصف", label_en: "HY" },
        { id: "t2_m1", group: "term2", label_ar: "ش1 ف2", label_en: "T2 M1" },
        { id: "t2_m2", group: "term2", label_ar: "ش2 ف2", label_en: "T2 M2" },
      ],
    });
    const mathCalc = calculateSubjectScore(mathStruct, {
      t1_m1: { value: 40 },
      t1_m2: { value: 45 },
      t1_m3: { value: 50 },
      half_year: { value: 45 },
      t2_m1: { value: 40 },
      t2_m2: { value: 44 },
    });
    // Term1 = (40+45+50)/3 = 45; HY = 45; Term2 = 42; Final = (45+45+42)/3 = 44 / 50 -> 88 / 100
    expect(mathCalc.finalDisplay).toBe(44);
    expect(mathCalc.normalizedOutOf100Raw).toBeCloseTo(88, 6);
    expect(mathCalc.passed).toBe(true);

    // Art with /20 max and weight 1: Term1 = 10.5, HY = 10, Term2 = 10 -> 10.16666... / 20 -> 50.8333... / 100
    const artStruct = normalizeStructure({
      maxMark: 20,
      passMark: 10,
      weight: 1,
      roundingDecimals: 2,
    });
    const artCalc = calculateSubjectScore(artStruct, {
      t1_m1: { value: 10 },
      t1_m2: { value: 11 },
      half_year: { value: 10 },
      t2_m1: { value: 10 },
      t2_m2: { value: 10 },
    });
    expect(artCalc.term1.raw).toBe(10.5);
    expect(artCalc.finalDisplay).toBe(10.17); // displayed rounded to 2 decimals

    // Overall weighted uses UNROUNDED normalized values: (88 * 2 + 50.8333333 * 1) / 3 = 75.6111...
    const overall = calculateOverallScore(
      [
        { subjectId: "math", structure: mathStruct, calc: mathCalc },
        { subjectId: "art", structure: artStruct, calc: artCalc },
      ],
      2,
    );
    expect(overall.countedSubjects).toBe(2);
    expect(overall.totalActiveSubjects).toBe(2);
    expect(overall.incomplete).toBe(false);
    expect(overall.overallDisplay).toBe(75.61);

    // Check 0 and 1 decimal rounding helpers
    expect(roundDisplay(75.655, 2)).toBe(75.66);
    expect(roundDisplay(75.655, 0)).toBe(76);
  });

  it("validates marks strictly against bounds 0..maxMark", () => {
    expect(validateMark("", 100)).toEqual({ valid: true, parsed: null });
    expect(validateMark("0", 50)).toEqual({ valid: true, parsed: 0 });
    expect(validateMark("49.5", 50)).toEqual({ valid: true, parsed: 49.5 });
    expect(validateMark("-1", 100).valid).toBe(false);
    expect(validateMark("51", 50).valid).toBe(false);
    expect(validateMark("abc", 100).valid).toBe(false);
  });

  it("verifies exact example: M1=80, M2=60, Half-Year=90, T2 M1=70, T2 M2=50 => 73.33", () => {
    const s = createDefaultStructure();
    const res = calculateSubjectScore(s, {
      t1_m1: { value: 80 },
      t1_m2: { value: 60 },
      half_year: { value: 90 },
      t2_m1: { value: 70 },
      t2_m2: { value: 50 },
    });
    // First term = (80+60)/2 = 70; Half-Year = 90; Second term = (70+50)/2 = 60; Final = (70+90+60)/3 = 73.3333... -> 73.33
    expect(res.term1.raw).toBe(70);
    expect(res.halfYear.raw).toBe(90);
    expect(res.term2.raw).toBe(60);
    expect(res.finalDisplay).toBe(73.33);
    expect(res.incomplete).toBe(false);
  });

  it("exports CSV with UTF-8 BOM and proper escaping", () => {
    const csv = exportRowsToCsv(["الطالب", "المعدل"], [['علي "أحمد"', 92.5]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"علي ""أحمد""",92.5');
  });
});
