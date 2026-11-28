import { createFileRoute, redirect } from "@tanstack/react-router";
import { readLangCookie } from "@/lib/i18n/lang";

// "/" sends visitors to their remembered language, Arabic by default.
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/$lang", params: { lang: readLangCookie() ?? "ar" } });
  },
  head: () => ({
    meta: [
      { title: "ثانوية الريادة للمتفوقين | Al-Riyada Secondary School for the Gifted" },
      { name: "description", content: "الموقع الرسمي لثانوية الريادة للمتفوقين في العراق." },
      { property: "og:title", content: "ثانوية الريادة للمتفوقين" },
      {
        property: "og:description",
        content: "Official website of Al-Riyada Secondary School for the Gifted, Iraq.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});
