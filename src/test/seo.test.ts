import { describe, expect, it } from "vitest";
import { pageSeo } from "@/lib/seo";

describe("public page metadata", () => {
  it("uses English navigation labels for English pages", () => {
    const { meta } = pageSeo({ params: { lang: "en" } }, "about");
    expect(meta[0]?.title).toContain("About");
    expect(meta).toContainEqual({ property: "og:locale", content: "en_GB" });
  });

  it("defaults to Arabic and labels the sign-in page", () => {
    const { meta } = pageSeo({ params: {} }, "auth");
    expect(meta[0]?.title).toContain("تسجيل الدخول");
    expect(meta).toContainEqual({ property: "og:locale", content: "ar_IQ" });
  });
});
