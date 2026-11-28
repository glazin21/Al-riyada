import { describe, expect, it } from "vitest";
import { computeNavDirection, getTabIndex } from "@/lib/tab-direction";

describe("tab-direction", () => {
  it("orders primary navigation tabs consistently for Arabic and English", () => {
    expect(getTabIndex("/ar")).toBe(0);
    expect(getTabIndex("/en/")).toBe(0);
    expect(getTabIndex("/ar/about")).toBe(1);
    expect(getTabIndex("/en/grades")).toBe(2);
    expect(getTabIndex("/ar/classes/grade-5/b")).toBe(2);
    expect(getTabIndex("/ar/news")).toBe(3);
    expect(getTabIndex("/en/events")).toBe(4);
    expect(getTabIndex("/ar/honor")).toBe(5);
    expect(getTabIndex("/ar/forum")).toBe(6);
    expect(getTabIndex("/en/contact")).toBe(7);
  });

  it("returns forward when clicking a tab further along and back when clicking an earlier tab", () => {
    expect(computeNavDirection("/ar", "/ar/news")).toBe("forward");
    expect(computeNavDirection("/ar/news", "/ar/about")).toBe("back");
    expect(computeNavDirection("/en/about", "/en/contact")).toBe("forward");
    expect(computeNavDirection("/en/contact", "/en")).toBe("back");
  });

  it("falls back to route depth within the same tab group (e.g. Grades -> Class Page -> Back)", () => {
    expect(computeNavDirection("/ar/grades", "/ar/classes/grade-5/b")).toBe("forward");
    expect(computeNavDirection("/ar/classes/grade-5/b", "/ar/grades")).toBe("back");
  });

  it("returns fade when staying on the same route", () => {
    expect(computeNavDirection("/ar/about", "/ar/about")).toBe("fade");
    expect(computeNavDirection("/en", "/en/")).toBe("fade");
  });
});
