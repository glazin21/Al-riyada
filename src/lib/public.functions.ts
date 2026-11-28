import { createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { getSiteDataStore } from "./server-auth";
import {
  DEFAULT_GENERAL,
  themeCss,
  type GeneralSettings,
  type HomeSettings,
  type NavItem,
  type SocialSettings,
  type TextOverrides,
  type ThemeSettings,
} from "./site";
import type { SiteData } from "./i18n/context";

function db() {
  const url = process.env["SUPABASE_URL"] || import.meta.env["VITE_SUPABASE_URL"];
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] || import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

function siteBlobStore() {
  return getSiteDataStore();
}

function must<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) {
    console.error("[public read]", res.error.message);
    throw new Error("Could not load content");
  }
  return res.data as NonNullable<T>;
}

const idOrSlugRe = /^[a-zA-Z0-9_\u0600-\u06FF-]{1,120}$/;
const slugRe = /^[a-zA-Z0-9_\u0600-\u06FF-]{1,120}$/;
const str = (v: unknown, re: RegExp) => {
  if (typeof v !== "string") return "";
  try {
    const dec = decodeURIComponent(v).trim();
    return re.test(dec) ? dec : dec.slice(0, 120);
  } catch {
    return String(v).slice(0, 120);
  }
};

export const getSite = createServerFn({ method: "GET" }).handler(async (): Promise<SiteData> => {
  const c = db();
  const [settings, gradesRes] = await Promise.all([
    c
      .from("site_settings")
      .select("key, value")
      .in("key", ["general", "social", "nav", "texts", "theme"]),
    c.from("grades").select("id, slug, name_ar, name_en, stage, icon").order("sort"),
  ]);
  const map = new Map(must(settings).map((r) => [r.key, r.value as unknown]));
  let gradesList = must(gradesRes);
  let elementEdits: Record<string, any> = {};

  try {
    const store = siteBlobStore();
    const [generalBlob, socialBlob, navBlob, textsBlob, themeBlob, gradesBlob, elementsBlob] =
      await Promise.all([
        store.get("setting_general", { type: "json", consistency: "strong" }),
        store.get("setting_social", { type: "json", consistency: "strong" }),
        store.get("setting_nav", { type: "json", consistency: "strong" }),
        store.get("setting_texts", { type: "json", consistency: "strong" }),
        store.get("setting_theme", { type: "json", consistency: "strong" }),
        store.get("grades_overrides", { type: "json", consistency: "strong" }),
        store.get("setting_element_edits", { type: "json", consistency: "strong" }),
      ]);
    if (generalBlob)
      map.set("general", { ...((map.get("general") as object) ?? {}), ...(generalBlob as object) });
    if (socialBlob)
      map.set("social", { ...((map.get("social") as object) ?? {}), ...(socialBlob as object) });
    if (Array.isArray(navBlob) && navBlob.length > 0) map.set("nav", navBlob);
    if (textsBlob)
      map.set("texts", { ...((map.get("texts") as object) ?? {}), ...(textsBlob as object) });
    if (themeBlob)
      map.set("theme", { ...((map.get("theme") as object) ?? {}), ...(themeBlob as object) });
    if (Array.isArray(gradesBlob) && gradesBlob.length > 0) {
      gradesList = gradesBlob as any;
    }
    if (elementsBlob && typeof elementsBlob === "object") {
      elementEdits = elementsBlob as Record<string, any>;
    }
  } catch {
    // ignore
  }

  const mergedGeneral: GeneralSettings = {
    ...DEFAULT_GENERAL,
    ...((map.get("general") as Partial<GeneralSettings>) ?? {}),
  };
  if (
    !mergedGeneral.logo_url ||
    mergedGeneral.logo_url === "/favicon.svg" ||
    mergedGeneral.logo_url === "/og-image.svg"
  ) {
    mergedGeneral.logo_url = "/images/logo.jpg";
  }

  const DEFAULT_NAV: NavItem[] = [
    { to: "/", label_ar: "الرئيسية", label_en: "Home" },
    { to: "/about", label_ar: "عن المدرسة", label_en: "About" },
    { to: "/grades", label_ar: "الصفوف", label_en: "Grades" },
    { to: "/news", label_ar: "الأخبار", label_en: "News" },
    { to: "/events", label_ar: "الفعاليات", label_en: "Events" },
    { to: "/honor", label_ar: "لوحة الشرف", label_en: "Honor Board" },
    { to: "/forum", label_ar: "المنتدى", label_en: "Forum" },
    { to: "/contact", label_ar: "تواصل معنا", label_en: "Contact" },
  ];

  const rawNav = Array.isArray(map.get("nav")) ? (map.get("nav") as NavItem[]) : [];
  const sourceNav = rawNav.length > 0 ? rawNav : DEFAULT_NAV;
  const cleanNav = sourceNav
    .filter((item) => item && item.to !== "/activities")
    .map((item) => (item.to === "/forums" ? { ...item, to: "/forum" } : item));

  return {
    general: mergedGeneral,
    social: (map.get("social") as SocialSettings) ?? {},
    nav: cleanNav,
    texts: (map.get("texts") as TextOverrides) ?? {},
    themeCss: themeCss((map.get("theme") as ThemeSettings) ?? {}),
    grades: gradesList,
    elementEdits,
  };
});

const FAKE_SEED_POST_IDS = new Set([
  "e37500f3-8967-4036-9a1c-317d06a2db1c",
  "3e0ecf32-04c2-4d17-b29f-21dc10c6c8c5",
  "96b471b5-e78a-4d63-8524-80e3c7513416",
  "c1ea5cf0-fbee-4fdd-9a46-cb1ae3fe0b18",
]);

const FAKE_SEED_HONOR_IDS = new Set([
  "4d839b18-33bf-47ef-916e-dfa550faf8c6",
  "c4af30e2-5f1a-48b5-b727-038e5b8c8da7",
]);

function mergePosts(basePosts: any[], overrides: any[] | null): any[] {
  const cleanBase = basePosts.filter((p) => !FAKE_SEED_POST_IDS.has(p.id));
  if (!Array.isArray(overrides) || overrides.length === 0) return cleanBase;
  const deletedIds = new Set(overrides.filter((p) => p._deleted).map((p) => p.id));
  const activeOverrides = overrides.filter((p) => !p._deleted);
  const overrideMap = new Map(activeOverrides.map((p) => [p.id, p]));

  const merged = cleanBase
    .filter((p) => !deletedIds.has(p.id))
    .map((p) => (overrideMap.has(p.id) ? { ...p, ...overrideMap.get(p.id) } : p));

  const baseIds = new Set(cleanBase.map((p) => p.id));
  for (const ov of activeOverrides) {
    if (!baseIds.has(ov.id)) {
      merged.unshift(ov);
    }
  }
  return merged;
}

export const getHome = createServerFn({ method: "GET" }).handler(async () => {
  const c = db();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" }).format(new Date());
  const [home, subjects, honor, posts, events] = await Promise.all([
    c.from("site_settings").select("value").eq("key", "home").maybeSingle(),
    c
      .from("subjects")
      .select(
        "id, name_ar, name_en, teacher_name_ar, teacher_name_en, image_url, alt_ar, alt_en, icon, class:classes(slug, name_ar, name_en)",
      )
      .order("sort")
      .limit(12),
    c
      .from("honor_board")
      .select(
        "id, first_name_ar, first_name_en, grade_label_ar, grade_label_en, achievement_ar, achievement_en, photo_url, alt_ar, alt_en",
      )
      .order("sort")
      .limit(4),
    c
      .from("posts")
      .select("id, kind, title_ar, title_en, body_ar, body_en, published_at, pinned, author_id")
      .is("class_id", null)
      .is("subject_id", null)
      .order("pinned", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(6),
    c
      .from("events")
      .select(
        "id, title_ar, title_en, description_ar, description_en, location_ar, location_en, starts_on, ends_on",
      )
      .gte("starts_on", today)
      .order("starts_on")
      .limit(4),
  ]);

  let homeVal = (must(home)?.value ?? null) as unknown as HomeSettings | null;
  if (homeVal) {
    if (
      Array.isArray(homeVal.stats) &&
      homeVal.stats.some((s) => s.value === "620" || s.value === "48")
    ) {
      homeVal = { ...homeVal, stats: [] };
    }
    if (homeVal.principal?.name_ar === "د. حيدر عبد الأمير الموسوي") {
      homeVal = {
        ...homeVal,
        principal: {
          ...homeVal.principal,
          name_ar: "إدارة ثانوية الريادة للمتفوقين",
          name_en: "Al-Riyada School Administration",
          photo: "",
        },
      };
    }
  }
  let postsList: any[] = must(posts).filter((p) => !FAKE_SEED_POST_IDS.has(p.id));
  let honorList = must(honor).filter((h) => !FAKE_SEED_HONOR_IDS.has(h.id));
  let eventsList: any[] = must(events);

  try {
    const store = siteBlobStore();
    const [homeBlob, postsBlob, honorBlob, newsMeta, eventsMeta] = await Promise.all([
      store.get("setting_home", {
        type: "json",
        consistency: "strong",
      }) as Promise<HomeSettings | null>,
      store.get("posts_overrides", { type: "json", consistency: "strong" }) as Promise<
        any[] | null
      >,
      store.get("honor_overrides", { type: "json", consistency: "strong" }) as Promise<
        any[] | null
      >,
      store.get("news_meta", { type: "json", consistency: "strong" }) as Promise<Record<
        string,
        any
      > | null>,
      store.get("events_meta", { type: "json", consistency: "strong" }) as Promise<Record<
        string,
        any
      > | null>,
    ]);
    if (homeBlob) {
      homeVal = homeVal ? { ...homeVal, ...homeBlob } : homeBlob;
    }
    if (postsBlob) {
      postsList = mergePosts(postsList, postsBlob).slice(0, 6);
    }
    if (newsMeta) {
      postsList = postsList.map((p) => ({
        ...p,
        author_name: newsMeta[p.id]?.author_name || "",
        photos: Array.isArray(newsMeta[p.id]?.photos) ? newsMeta[p.id].photos : [],
      }));
    }
    if (Array.isArray(honorBlob) && honorBlob.length > 0) {
      honorList = honorBlob.slice(0, 4);
    }
    if (eventsMeta) {
      eventsList = eventsList.map((ev) => ({
        ...ev,
        event_time: eventsMeta[ev.id]?.event_time || "",
        photo_url: eventsMeta[ev.id]?.photo_url || null,
      }));
    }
  } catch {
    // ignore
  }

  return {
    home: homeVal,
    subjects: must(subjects),
    honor: honorList,
    posts: [] as any[],
    upcomingEvents: eventsList,
  };
});

export const getPage = createServerFn({ method: "GET" })
  .inputValidator((slug: string) => str(slug, slugRe))
  .handler(async ({ data: slug }) => {
    let page = must(
      await db()
        .from("pages")
        .select("slug, title_ar, title_en, body_ar, body_en, updated_at, updated_by_name")
        .eq("slug", slug)
        .maybeSingle(),
    );
    if (page) {
      if (page.updated_by_name === "أ. رنا محمود التميمي") {
        page.updated_by_name = "إدارة المدرسة";
      }
      if (page.body_ar) {
        page.body_ar = page.body_ar.replace("أو التنورة ", "");
      }
      if (page.body_en) {
        page.body_en = page.body_en.replace(" or skirt", "");
      }
    }
    try {
      const store = siteBlobStore();
      const pageBlob = (await store.get(`page_${slug}`, {
        type: "json",
        consistency: "strong",
      })) as any;
      if (pageBlob) {
        page = page
          ? { ...page, ...pageBlob }
          : {
              slug,
              title_ar: "",
              title_en: "",
              body_ar: "",
              body_en: "",
              updated_at: new Date().toISOString(),
              updated_by_name: "Developer",
              ...pageBlob,
            };
      }
    } catch {
      // ignore
    }
    return page;
  });

export const listPosts = createServerFn({ method: "GET" }).handler(async () => {
  let posts = must(
    await db()
      .from("posts")
      .select("id, kind, title_ar, title_en, body_ar, body_en, published_at, pinned")
      .is("class_id", null)
      .is("subject_id", null)
      .order("pinned", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(100),
  );
  try {
    const store = siteBlobStore();
    const postsBlob = (await store.get("posts_overrides", {
      type: "json",
      consistency: "strong",
    })) as any[] | null;
    posts = mergePosts(posts, postsBlob);
  } catch {
    // ignore
  }
  return posts;
});

export const getPost = createServerFn({ method: "GET" })
  .inputValidator((id: string) => str(id, idOrSlugRe))
  .handler(async ({ data: id }) => {
    const store = siteBlobStore();
    try {
      const postsBlob = (await store.get("posts_overrides", {
        type: "json",
        consistency: "strong",
      })) as any[] | null;
      if (Array.isArray(postsBlob)) {
        const match = postsBlob.find((p) => p.id === id && !p._deleted);
        if (match) return match;
      }
    } catch {
      // ignore
    }
    const post = must(
      await db()
        .from("posts")
        .select("id, kind, title_ar, title_en, body_ar, body_en, published_at, pinned, author_id")
        .eq("id", id)
        .maybeSingle(),
    );
    if (!post) return null;
    try {
      const newsMeta = (await store.get("news_meta", {
        type: "json",
        consistency: "strong",
      })) as Record<string, any> | null;
      if (newsMeta?.[post.id]) {
        return {
          ...post,
          author_name: newsMeta[post.id].author_name || "",
          photos: Array.isArray(newsMeta[post.id].photos) ? newsMeta[post.id].photos : [],
        };
      }
    } catch {
      // ignore
    }
    return { ...post, author_name: "", photos: [] as any[] };
  });

export const listEvents = createServerFn({ method: "GET" }).handler(async () =>
  must(
    await db()
      .from("events")
      .select(
        "id, title_ar, title_en, description_ar, description_en, location_ar, location_en, starts_on, ends_on",
      )
      .order("starts_on"),
  ),
);

export const listExams = createServerFn({ method: "GET" }).handler(async () =>
  must(
    await db()
      .from("exams")
      .select(
        "id, grade_id, class_id, subject_ar, subject_en, exam_date, start_time, end_time, notes_ar, notes_en",
      )
      .order("exam_date")
      .order("start_time"),
  ),
);

export const listGrades = createServerFn({ method: "GET" }).handler(async () => {
  let grades = must(
    await db()
      .from("grades")
      .select(
        "id, slug, name_ar, name_en, description_ar, description_en, stage, icon, classes(id, slug, name_ar, name_en, branch, sort)",
      )
      .order("sort"),
  );
  try {
    const store = siteBlobStore();
    const classesBlob = (await store.get("classes_overrides", {
      type: "json",
      consistency: "strong",
    })) as any[] | null;
    if (Array.isArray(classesBlob) && classesBlob.length > 0) {
      grades = grades.map((g) => {
        const dbClasses = g.classes || [];
        const dbSlugs = new Set(dbClasses.map((dc) => dc.slug));
        const extra = classesBlob.filter(
          (c) =>
            !dbSlugs.has(c.slug) &&
            (c.grade_id === g.id || c.grade_slug === g.slug || c.grade_id === g.name_ar),
        );
        return { ...g, classes: [...dbClasses, ...extra] };
      });
    }
  } catch {
    // ignore
  }
  return grades;
});

export const getGrade = createServerFn({ method: "GET" })
  .inputValidator((slug: string) => str(slug, slugRe))
  .handler(async ({ data: slug }) => {
    const grade = must(
      await db()
        .from("grades")
        .select(
          "id, slug, name_ar, name_en, description_ar, description_en, stage, icon, classes(id, slug, name_ar, name_en, description_ar, description_en, branch, sort, subjects(id))",
        )
        .eq("slug", slug)
        .maybeSingle(),
    );
    if (!grade) return null;
    try {
      const store = siteBlobStore();
      const classesBlob = (await store.get("classes_overrides", {
        type: "json",
        consistency: "strong",
      })) as any[] | null;
      if (Array.isArray(classesBlob) && classesBlob.length > 0) {
        const dbClasses = grade.classes || [];
        const dbSlugs = new Set(dbClasses.map((dc) => dc.slug));
        const extra = classesBlob
          .filter(
            (c) =>
              !dbSlugs.has(c.slug) &&
              (c.grade_id === grade.id ||
                c.grade_slug === grade.slug ||
                c.grade_id === grade.name_ar),
          )
          .map((c) => ({ ...c, subjects: c.subjects || [] }));
        grade.classes = [...dbClasses, ...extra];
      }
    } catch {
      // ignore
    }
    grade.classes.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    return grade;
  });

async function loadFullClassBundle(cls: any, store: any) {
  const c = db();
  cls.subjects = Array.isArray(cls.subjects) ? cls.subjects : [];
  cls.subjects.sort((a: any, b: any) => (a.sort ?? 0) - (b.sort ?? 0));
  const [periods, slots, posts, classMeta] = await Promise.all([
    c.from("periods").select("id, name_ar, name_en, start_time, end_time, sort").order("sort"),
    c
      .from("timetable_entries")
      .select("id, day, period_id, room, subject_id")
      .eq("class_id", cls.id),
    c
      .from("posts")
      .select("id, title_ar, title_en, body_ar, body_en, published_at, pinned, subject_id")
      .eq("class_id", cls.id)
      .order("published_at", { ascending: false })
      .limit(20),
    store.get(`class_meta:${cls.id}`, { type: "json", consistency: "strong" }).catch(() => null),
  ]);
  return {
    notFound: false as const,
    cls,
    periods: must(periods),
    slots: must(slots),
    posts: must(posts),
    classMeta: (classMeta as any) || {
      schedule_image_url: "",
      section_code: "",
      teacher_emails: [],
    },
  };
}

export const getClass = createServerFn({ method: "GET" })
  .inputValidator((slug: string) => str(slug, slugRe))
  .handler(async ({ data: slug }) => {
    const c = db();
    const store = siteBlobStore();
    if (!slug) {
      return {
        notFound: true as const,
        cls: null,
        periods: [],
        slots: [],
        posts: [],
        classMeta: null,
      };
    }

    const cls = must(
      await c
        .from("classes")
        .select(
          "id, slug, name_ar, name_en, description_ar, description_en, branch, grade:grades(id, slug, name_ar, name_en), supervisor:staff(name_ar, name_en, title_ar, title_en, email, photo_url), subjects(id, name_ar, name_en, teacher_name_ar, teacher_name_en, image_url, alt_ar, alt_en, icon, room, weekly_hours, sort)",
        )
        .eq("slug", slug)
        .maybeSingle(),
    );

    if (!cls) {
      try {
        const classesBlob = (await store.get("classes_overrides", {
          type: "json",
          consistency: "strong",
        })) as any[] | null;
        const found = Array.isArray(classesBlob)
          ? classesBlob.find((item) => item.slug === slug || item.id === slug)
          : null;
        if (found) {
          return {
            notFound: false as const,
            cls: {
              ...found,
              grade: found.grade_slug
                ? {
                    id: found.grade_id,
                    slug: found.grade_slug,
                    name_ar: found.grade_slug,
                    name_en: found.grade_slug,
                  }
                : null,
              supervisor: null,
              subjects: found.subjects || [],
            },
            periods: [],
            slots: [],
            posts: [],
            classMeta: { schedule_image_url: "", section_code: found.slug, teacher_emails: [] },
          };
        }
      } catch {
        // ignore
      }
      return {
        notFound: true as const,
        cls: null,
        periods: [],
        slots: [],
        posts: [],
        classMeta: null,
      };
    }

    return loadFullClassBundle(cls, store);
  });

export const getClassByGradeSection = createServerFn({ method: "GET" })
  .inputValidator((input: { grade: string; section: string }) => ({
    grade: str(input?.grade, slugRe),
    section: str(input?.section, slugRe),
  }))
  .handler(async ({ data: { grade, section } }) => {
    const c = db();
    const store = siteBlobStore();
    const gradeRow = must(
      await c.from("grades").select("id, slug, name_ar, name_en").eq("slug", grade).maybeSingle(),
    );

    const combinedSlug = `${grade}-${section}`.toLowerCase();
    const secLower = section.toLowerCase();

    const candidates = must(
      await c
        .from("classes")
        .select(
          "id, slug, name_ar, name_en, description_ar, description_en, branch, grade:grades(id, slug, name_ar, name_en), supervisor:staff(name_ar, name_en, title_ar, title_en, email, photo_url), subjects(id, name_ar, name_en, teacher_name_ar, teacher_name_en, image_url, alt_ar, alt_en, icon, room, weekly_hours, sort)",
        )
        .eq(gradeRow?.id ? "grade_id" : "slug", gradeRow?.id || combinedSlug),
    );

    let cls =
      candidates.find((item: any) => item.slug.toLowerCase() === combinedSlug) ||
      candidates.find((item: any) => item.slug.toLowerCase() === secLower) ||
      candidates.find(
        (item: any) =>
          item.name_ar?.toLowerCase() === secLower ||
          item.name_en?.toLowerCase() === secLower ||
          item.name_ar?.toLowerCase().endsWith(` ${secLower}`) ||
          item.name_en?.toLowerCase().endsWith(` ${secLower}`),
      ) ||
      null;

    if (!cls) {
      // Also check class_meta section_code for each candidate in this grade
      for (const item of candidates) {
        const meta = (await store
          .get(`class_meta:${item.id}`, { type: "json", consistency: "strong" })
          .catch(() => null)) as { section_code?: string } | null;
        if (meta?.section_code && meta.section_code.toLowerCase() === secLower) {
          cls = item;
          break;
        }
      }
    }

    if (!cls) {
      return {
        notFound: true as const,
        cls: null,
        gradeRow: gradeRow || null,
        periods: [],
        slots: [],
        posts: [],
        classMeta: null,
      };
    }

    const bundle = await loadFullClassBundle(cls, store);
    return { ...bundle, gradeRow: gradeRow || cls.grade || null };
  });

export const getSubject = createServerFn({ method: "GET" })
  .inputValidator((id: string) => str(id, idOrSlugRe))
  .handler(async ({ data: id }) => {
    const c = db();
    const store = siteBlobStore();
    const subject = must(
      await c
        .from("subjects")
        .select(
          "id, class_id, name_ar, name_en, description_ar, description_en, teacher_name_ar, teacher_name_en, image_url, alt_ar, alt_en, icon, room, weekly_hours, class:classes(id, slug, name_ar, name_en, grade:grades(id, slug, name_ar, name_en)), teacher:staff(name_ar, name_en, title_ar, title_en, email, bio_ar, bio_en, photo_url)",
        )
        .eq("id", id)
        .maybeSingle(),
    );
    if (!subject) {
      return {
        notFound: true as const,
        subject: null,
        homework: [],
        resources: [],
        posts: [],
      };
    }
    const [homework, resources, posts, postsMeta] = await Promise.all([
      c
        .from("homework")
        .select("id, title_ar, title_en, body_ar, body_en, due_date, created_at")
        .eq("subject_id", id)
        .order("due_date", { ascending: false }),
      c
        .from("resources")
        .select("id, title_ar, title_en, file_name, mime, size_bytes, created_at")
        .eq("subject_id", id)
        .order("created_at", { ascending: false }),
      c
        .from("posts")
        .select("id, title_ar, title_en, body_ar, body_en, published_at, pinned, author_id")
        .eq("subject_id", id)
        .order("published_at", { ascending: false })
        .limit(30),
      store
        .get(`subject_posts_meta:${id}`, { type: "json", consistency: "strong" })
        .catch(() => null),
    ]);
    const meta = (postsMeta as Record<string, any>) || {};
    const enrichedPosts = must(posts).map((p) => ({
      ...p,
      author_name: meta[p.id]?.author_name || subject.teacher_name_ar || "",
      photos: Array.isArray(meta[p.id]?.photos) ? meta[p.id].photos : [],
    }));
    return {
      notFound: false as const,
      subject,
      homework: must(homework),
      resources: must(resources),
      posts: enrichedPosts,
    };
  });

export const listHonor = createServerFn({ method: "GET" }).handler(async () => {
  let honor = must(
    await db()
      .from("honor_board")
      .select(
        "id, first_name_ar, first_name_en, grade_label_ar, grade_label_en, achievement_ar, achievement_en, photo_url, alt_ar, alt_en",
      )
      .order("sort"),
  ).filter((h) => !FAKE_SEED_HONOR_IDS.has(h.id));
  try {
    const store = siteBlobStore();
    const honorBlob = (await store.get("honor_overrides", {
      type: "json",
      consistency: "strong",
    })) as any[] | null;
    if (Array.isArray(honorBlob)) {
      honor = honorBlob;
    }
  } catch {
    // ignore
  }
  return honor;
});

export const listGallery = createServerFn({ method: "GET" }).handler(async () => {
  let gallery = must(
    await db()
      .from("gallery")
      .select("id, album_ar, album_en, alt_ar, alt_en, image_url, sort")
      .order("sort"),
  ).filter((g) => g.image_url && !g.image_url.includes("/images/placeholders/"));
  try {
    const store = siteBlobStore();
    const galleryBlob = (await store.get("gallery_overrides", {
      type: "json",
      consistency: "strong",
    })) as any[] | null;
    if (Array.isArray(galleryBlob)) {
      gallery = galleryBlob;
    }
  } catch {
    // ignore
  }
  return gallery;
});

export const listStaff = createServerFn({ method: "GET" }).handler(async () => {
  let staff = must(
    await db()
      .from("staff")
      .select("id, name_ar, name_en, title_ar, title_en, email, photo_url, bio_ar, bio_en")
      .eq("in_directory", true)
      .order("sort"),
  ).filter((s) => !s.id.startsWith("b0000000-0000-4000-8000-00000000000"));
  try {
    const store = siteBlobStore();
    const staffBlob = (await store.get("staff_overrides", {
      type: "json",
      consistency: "strong",
    })) as any[] | null;
    if (Array.isArray(staffBlob)) {
      staff = staffBlob;
    }
  } catch {
    // ignore
  }
  return staff;
});
