import { useEffect, useState, useRef, useCallback } from "react";
import { useLocation } from "@tanstack/react-router";
import { useSession, useMe, getStoredRoleToken } from "@/lib/auth";
import { useI18n } from "@/lib/i18n/context";
import {
  Save,
  X,
  Image as ImageIcon,
  Edit3,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Upload,
  CheckCircle,
  AlertCircle,
  BookOpen,
  Users,
  BarChart2,
  Palette,
  Layers,
  GraduationCap,
  Undo2,
  Redo2,
  GripVertical,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Link as LinkIcon,
  Sliders,
} from "lucide-react";

export interface BannerItem {
  id: string;
  title_ar: string;
  title_en: string;
  subtitle_ar: string;
  subtitle_en: string;
  tagline_ar?: string;
  tagline_en?: string;
  cta_text_ar: string;
  cta_text_en: string;
  cta_url: string;
  image_url: string;
  visible: boolean;
  layer_order?: "front" | "back";
  position?: "top" | "center" | "bottom";
}

export interface StatItem {
  value: string;
  label_ar: string;
  label_en: string;
}

export interface ClassItem {
  id?: string;
  grade_id: string;
  grade_slug?: string;
  slug?: string;
  name_ar: string;
  name_en: string;
  branch?: string;
  teacher_name_ar?: string;
  description_ar?: string;
  delete?: boolean;
}

export interface StaffItem {
  id?: string;
  name_ar: string;
  name_en: string;
  title_ar: string;
  title_en: string;
  bio_ar?: string;
  email?: string;
  photo_url?: string;
  delete?: boolean;
}

export interface CustomSectionItem {
  id: string;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  image_url?: string;
  visible: boolean;
}

export interface ElementOverride {
  text_ar?: string;
  text_en?: string;
  fontSize?: string;
  color?: string;
  bgColor?: string;
  textAlign?: "right" | "center" | "left";
  spacing?: "compact" | "normal" | "relaxed";
  imageUrl?: string;
  href?: string;
  hidden?: boolean;
  deleted?: boolean;
  zIndex?: number;
  order?: number;
}

interface EditorSnapshot {
  banners: BannerItem[];
  stats: StatItem[];
  rulesAr: string;
  rulesEn: string;
  classesList: ClassItem[];
  staffList: StaffItem[];
  customSections: CustomSectionItem[];
  elementEdits: Record<string, ElementOverride>;
}

const PALETTE_COLORS = [
  { label_ar: "كحلي رسمي", label_en: "Navy", value: "#0B1F4B" },
  { label_ar: "كحلي داكن", label_en: "Deep Navy", value: "#07132F" },
  { label_ar: "كحلي متوسط", label_en: "Slate Navy", value: "#1E3A6D" },
  { label_ar: "ذهبي رسمي", label_en: "Gold", value: "#D4A017" },
  { label_ar: "ذهبي فاتح", label_en: "Light Gold", value: "#F4E4A6" },
  { label_ar: "أبيض ناصع", label_en: "White", value: "#FFFFFF" },
  { label_ar: "أبيض عاجي", label_en: "Off-White", value: "#F7F5EE" },
] as const;

const FONT_SIZES = [
  { label_ar: "صغير", label_en: "Small", value: "0.875rem" },
  { label_ar: "عادي", label_en: "Normal", value: "1rem" },
  { label_ar: "متوسط", label_en: "Medium", value: "1.25rem" },
  { label_ar: "كبير", label_en: "Large", value: "1.75rem" },
  { label_ar: "عنوان كبير", label_en: "XL Heading", value: "2.5rem" },
] as const;

function computeElementKey(el: HTMLElement, pathname: string): string {
  const explicitField = el.getAttribute("data-editable-field");
  if (explicitField) return `field:${explicitField}`;
  const sectionId = el.getAttribute("data-section-id");
  if (sectionId) return `section:${sectionId}`;
  const bannerId = el.getAttribute("data-banner-id");
  if (bannerId) return `banner:${bannerId}`;

  const pathParts: string[] = [];
  let curr: HTMLElement | null = el;
  while (curr && curr.id !== "main" && curr !== document.body) {
    const tag = curr.tagName.toLowerCase();
    const parentEl: HTMLElement | null = curr.parentElement;
    if (!parentEl) break;
    const siblings = Array.from(parentEl.children).filter(
      (c: Element) => c.tagName.toLowerCase() === tag,
    );
    const idx = siblings.indexOf(curr);
    pathParts.unshift(`${tag}[${idx}]`);
    curr = parentEl;
  }
  const cleanRoute = pathname.replace(/^\/(ar|en)(?=\/|$)/, "") || "/";
  return `dom:${cleanRoute}:${pathParts.join(">")}`;
}

function resolveElementByKey(key: string, pathname: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  if (key.startsWith("field:")) {
    const f = key.slice(6);
    return document.querySelector(`[data-editable-field="${CSS.escape(f)}"]`) as HTMLElement | null;
  }
  if (key.startsWith("section:")) {
    const s = key.slice(8);
    return document.querySelector(`[data-section-id="${CSS.escape(s)}"]`) as HTMLElement | null;
  }
  if (key.startsWith("banner:")) {
    const b = key.slice(7);
    return document.querySelector(`[data-banner-id="${CSS.escape(b)}"]`) as HTMLElement | null;
  }
  if (key.startsWith("dom:")) {
    const rest = key.slice(4);
    const colonIdx = rest.indexOf(":");
    if (colonIdx < 0) return null;
    const routePart = rest.slice(0, colonIdx);
    const domPath = rest.slice(colonIdx + 1);
    const cleanRoute = pathname.replace(/^\/(ar|en)(?=\/|$)/, "") || "/";
    if (routePart !== cleanRoute) return null;

    const main = document.getElementById("main");
    if (!main) return null;
    const segments = domPath.split(">");
    let curr: Element = main;
    for (const seg of segments) {
      const m = /^([a-z0-9]+)\[(\d+)\]$/i.exec(seg);
      if (!m) return null;
      const [, tag, idxStr] = m;
      const idx = Number(idxStr);
      const matching = Array.from(curr.children).filter((c) => c.tagName.toLowerCase() === tag);
      if (!matching[idx]) return null;
      curr = matching[idx];
    }
    return curr as HTMLElement;
  }
  return null;
}

const CONTAINER_TAGS = new Set([
  "DIV",
  "SECTION",
  "FIGURE",
  "UL",
  "OL",
  "MAIN",
  "ARTICLE",
  "HEADER",
  "FOOTER",
]);

function isContainerElement(el: HTMLElement): boolean {
  if (CONTAINER_TAGS.has(el.tagName)) return true;
  const editableType = el.getAttribute("data-editable-type") || "";
  if (
    editableType === "banner" ||
    editableType === "section" ||
    editableType === "banner-section" ||
    editableType === "stats" ||
    editableType === "image"
  ) {
    return true;
  }
  if (el.hasAttribute("data-banner-id") || el.hasAttribute("data-section-id")) return true;
  return Boolean(el.querySelector("h1, h2, h3, h4, p, img, figure, a, button, ul, ol"));
}

export function applyElementOverridesToDom(
  overrides: Record<string, ElementOverride> | undefined,
  lang: "ar" | "en",
  pathname: string,
  editModeActive: boolean,
) {
  if (typeof document === "undefined" || !overrides) return;
  for (const [key, ov] of Object.entries(overrides)) {
    if (!ov) continue;
    // Never let legacy container text overrides wipe child DOM
    if (key.startsWith("banner:") || key.startsWith("section:")) continue;
    const el = resolveElementByKey(key, pathname);
    if (!el) continue;

    if (ov.deleted) {
      el.style.display = "none";
      continue;
    }

    if (ov.hidden) {
      if (editModeActive) {
        el.style.display = "";
        el.style.opacity = "0.35";
      } else {
        el.style.display = "none";
      }
    } else {
      el.style.display = "";
      el.style.opacity = "";
    }

    const txt = lang === "ar" ? (ov.text_ar ?? ov.text_en) : (ov.text_en ?? ov.text_ar);
    if (
      txt !== undefined &&
      el.tagName !== "IMG" &&
      el.tagName !== "FIGURE" &&
      el.tagName !== "SECTION" &&
      !isContainerElement(el)
    ) {
      if (document.activeElement !== el) {
        el.innerText = txt;
      }
    }

    if (ov.imageUrl !== undefined) {
      if (el.tagName === "IMG") {
        if (ov.imageUrl) (el as HTMLImageElement).src = ov.imageUrl;
      } else {
        let innerImg = el.querySelector("img");
        if (ov.imageUrl) {
          if (!innerImg) {
            el.innerHTML = "";
            innerImg = document.createElement("img");
            innerImg.className = "h-full w-full object-cover";
            innerImg.alt = "";
            el.appendChild(innerImg);
          }
          innerImg.src = ov.imageUrl;
        }
      }
    }

    if (ov.href !== undefined) {
      if (el.tagName === "A") {
        (el as HTMLAnchorElement).href = ov.href;
      } else {
        const innerLink = el.closest("a") || el.querySelector("a");
        if (innerLink) (innerLink as HTMLAnchorElement).href = ov.href;
      }
    }

    if (ov.fontSize) el.style.fontSize = ov.fontSize;
    if (ov.color) el.style.color = ov.color;
    if (ov.bgColor) el.style.backgroundColor = ov.bgColor;
    if (ov.textAlign) el.style.textAlign = ov.textAlign;
    if (ov.spacing === "compact") {
      el.style.paddingTop = "0.25rem";
      el.style.paddingBottom = "0.25rem";
    } else if (ov.spacing === "relaxed") {
      el.style.paddingTop = "1.5rem";
      el.style.paddingBottom = "1.5rem";
    }
    if (typeof ov.zIndex === "number") {
      el.style.position = el.style.position || "relative";
      el.style.zIndex = String(ov.zIndex);
    }
    if (typeof ov.order === "number") {
      el.style.order = String(ov.order);
    }
  }
}

export function WebsiteEditor() {
  const { session } = useSession();
  const { data: me } = useMe();
  const { lang, site } = useI18n();
  const loc = useLocation();
  const ar = lang === "ar";

  const isDeveloper = Boolean(
    session && (me?.roles?.includes("developer" as any) || me?.fullTier === 5),
  );

  const [active, setActive] = useState(false);
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "banners" | "classes" | "rules" | "staff" | "stats" | "sections"
  >("banners");
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState<"success" | "error">("success");
  const [hasChanges, setHasChanges] = useState(false);

  // Selected element on page for Click-to-Edit Side Panel
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string>("");
  const [selectedType, setSelectedType] = useState<
    "text" | "image" | "banner" | "section" | "link"
  >("text");
  const [selectedBannerIdx, setSelectedBannerIdx] = useState<number | null>(null);

  // Drag-and-drop state
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // Live persisted state loaded from server (no fake data!)
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [stats, setStats] = useState<StatItem[]>([]);
  const [rulesAr, setRulesAr] = useState("");
  const [rulesEn, setRulesEn] = useState("");
  const [classesList, setClassesList] = useState<ClassItem[]>([]);
  const [staffList, setStaffList] = useState<StaffItem[]>([]);
  const [customSections, setCustomSections] = useState<CustomSectionItem[]>([]);
  const [elementEdits, setElementEdits] = useState<Record<string, ElementOverride>>(
    () => site.elementEdits || {},
  );

  // Undo / Redo History stack
  const [history, setHistory] = useState<EditorSnapshot[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const isRestoringHistory = useRef(false);

  const pushSnapshot = useCallback(
    (next: Partial<EditorSnapshot>) => {
      if (isRestoringHistory.current) return;
      const snap: EditorSnapshot = {
        banners: next.banners ?? banners,
        stats: next.stats ?? stats,
        rulesAr: next.rulesAr ?? rulesAr,
        rulesEn: next.rulesEn ?? rulesEn,
        classesList: next.classesList ?? classesList,
        staffList: next.staffList ?? staffList,
        customSections: next.customSections ?? customSections,
        elementEdits: next.elementEdits ?? elementEdits,
      };
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        return [...sliced, snap].slice(-30);
      });
      setHistoryIdx((prev) => Math.min(prev + 1, 29));
      setHasChanges(true);
    },
    [
      banners,
      stats,
      rulesAr,
      rulesEn,
      classesList,
      staffList,
      customSections,
      elementEdits,
      historyIdx,
    ],
  );

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    isRestoringHistory.current = true;
    const target = history[historyIdx - 1];
    if (target) {
      setBanners(target.banners);
      setStats(target.stats);
      setRulesAr(target.rulesAr);
      setRulesEn(target.rulesEn);
      setClassesList(target.classesList);
      setStaffList(target.staffList);
      setCustomSections(target.customSections);
      setElementEdits(target.elementEdits);
      setHistoryIdx(historyIdx - 1);
      setHasChanges(true);
    }
    setTimeout(() => {
      isRestoringHistory.current = false;
    }, 50);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    isRestoringHistory.current = true;
    const target = history[historyIdx + 1];
    if (target) {
      setBanners(target.banners);
      setStats(target.stats);
      setRulesAr(target.rulesAr);
      setRulesEn(target.rulesEn);
      setClassesList(target.classesList);
      setStaffList(target.staffList);
      setCustomSections(target.customSections);
      setElementEdits(target.elementEdits);
      setHistoryIdx(historyIdx + 1);
      setHasChanges(true);
    }
    setTimeout(() => {
      isRestoringHistory.current = false;
    }, 50);
  };

  // Load real saved data from backend on mount
  useEffect(() => {
    let cancelled = false;
    fetch("/api/save-site-edits")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const loadedBanners: BannerItem[] = Array.isArray(data.home?.banners)
          ? data.home.banners
          : data.home?.hero
            ? [
                {
                  id: "hero-1",
                  title_ar: data.home.hero.title_ar || "",
                  title_en: data.home.hero.title_en || "",
                  subtitle_ar: data.home.hero.body_ar || "",
                  subtitle_en: data.home.hero.body_en || "",
                  cta_text_ar: data.home.hero.cta_ar || "",
                  cta_text_en: data.home.hero.cta_en || "",
                  cta_url: data.home.hero.cta_to || "/grades",
                  image_url:
                    data.home.hero.image1 &&
                    !String(data.home.hero.image1).includes("/images/placeholders/")
                      ? data.home.hero.image1
                      : "",
                  visible: true,
                  layer_order: "front",
                  position: "center",
                },
              ]
            : [
                {
                  id: "hero-1",
                  title_ar: "ثانوية الريادة للمتفوقين",
                  title_en: "Al-Riyada Secondary School for the Gifted",
                  subtitle_ar: "",
                  subtitle_en: "",
                  cta_text_ar: "المراحل الدراسية",
                  cta_text_en: "View Grades",
                  cta_url: "/grades",
                  image_url: "",
                  visible: true,
                  layer_order: "front",
                  position: "center",
                },
              ];

        const loadedStats: StatItem[] = Array.isArray(data.home?.stats) ? data.home.stats : [];
        const loadedCustomSections: CustomSectionItem[] = Array.isArray(data.home?.customSections)
          ? data.home.customSections
          : [];
        const loadedRulesAr = data.pages?.rules?.body_ar || "";
        const loadedRulesEn = data.pages?.rules?.body_en || "";
        const loadedClasses: ClassItem[] = Array.isArray(data.classesOverrides)
          ? data.classesOverrides
          : [];
        const loadedStaff: StaffItem[] = Array.isArray(data.staffOverrides)
          ? data.staffOverrides
          : [];
        const loadedElements: Record<string, ElementOverride> =
          data.elementEdits && typeof data.elementEdits === "object"
            ? { ...(site.elementEdits || {}), ...data.elementEdits }
            : site.elementEdits || {};

        setBanners(loadedBanners);
        setStats(loadedStats);
        setCustomSections(loadedCustomSections);
        setRulesAr(loadedRulesAr);
        setRulesEn(loadedRulesEn);
        setClassesList(loadedClasses);
        setStaffList(loadedStaff);
        setElementEdits(loadedElements);

        const initialSnap: EditorSnapshot = {
          banners: loadedBanners,
          stats: loadedStats,
          rulesAr: loadedRulesAr,
          rulesEn: loadedRulesEn,
          classesList: loadedClasses,
          staffList: loadedStaff,
          customSections: loadedCustomSections,
          elementEdits: loadedElements,
        };
        setHistory([initialSnap]);
        setHistoryIdx(0);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [site.elementEdits]);

  // Apply saved element overrides to DOM for ALL visitors on route change or update
  useEffect(() => {
    const timer = setTimeout(() => {
      applyElementOverridesToDom(elementEdits, lang, loc.pathname, active);
    }, 60);
    return () => clearTimeout(timer);
  }, [elementEdits, lang, loc.pathname, active]);

  // Warn before leaving page with unsaved changes
  useEffect(() => {
    if (!hasChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasChanges]);

  // Listen for toggle-website-editor custom event from Header
  useEffect(() => {
    const onToggle = () => {
      setActive((prev) => !prev);
    };
    window.addEventListener("toggle-website-editor", onToggle);
    return () => window.removeEventListener("toggle-website-editor", onToggle);
  }, []);

  // Click-to-edit on the page when Edit Mode is active
  useEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;

    if (!active || !isDeveloper) {
      document.body.classList.remove("editor-active");
      main.querySelectorAll("[data-edit-highlighted]").forEach((el) => {
        el.removeAttribute("data-edit-highlighted");
        el.removeAttribute("contenteditable");
        (el as HTMLElement).classList.remove(
          "outline-dashed",
          "outline-2",
          "outline-gold/70",
          "hover:outline-gold",
          "cursor-pointer",
        );
      });
      return;
    }

    document.body.classList.add("editor-active");

    const selectors =
      "h1, h2, h3, h4, p, blockquote, dd, li, a, button, img, figure, [data-editable-field], [data-editable-type]";
    const elements = Array.from(main.querySelectorAll(selectors)) as HTMLElement[];

    elements.forEach((el) => {
      if (
        el.closest("#website-editor-bar") ||
        el.closest("#editor-modal") ||
        el.closest("#editor-side-panel")
      ) {
        return;
      }
      el.setAttribute("data-edit-highlighted", "true");
      el.classList.add(
        "outline-dashed",
        "outline-2",
        "outline-gold/70",
        "hover:outline-gold",
        "cursor-pointer",
      );
    });

    const handlePageClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest("#website-editor-bar") ||
        target.closest("#editor-modal") ||
        target.closest("#editor-side-panel")
      ) {
        return;
      }

      const editable = target.closest("[data-edit-highlighted]") as HTMLElement | null;
      if (!editable) return;

      // Prevent navigation on links/buttons while in Edit Mode
      if (editable.tagName === "A" || editable.closest("a") || editable.tagName === "BUTTON") {
        e.preventDefault();
        e.stopPropagation();
      }

      const key = computeElementKey(editable, loc.pathname);
      setSelectedKey(key);

      // Check if it belongs to a banner
      const bannerEl = editable.closest("[data-banner-index]") as HTMLElement | null;
      if (bannerEl) {
        const bIdx = Number(bannerEl.getAttribute("data-banner-index") || "0");
        setSelectedBannerIdx(bIdx);
      } else {
        setSelectedBannerIdx(null);
      }

      const editableType = editable.getAttribute("data-editable-type");
      if (editable.tagName === "IMG" || editableType === "image") {
        setSelectedType("image");
        setSelectedLabel(ar ? "صورة / بانر" : "Picture / Banner");
      } else if (editableType === "banner" || editableType === "banner-section") {
        setSelectedType("banner");
        setSelectedLabel(ar ? "بانر الموقع" : "Banner");
      } else if (editable.tagName === "SECTION" || editableType === "section") {
        setSelectedType("section");
        setSelectedLabel(ar ? "قسم الصفحة" : "Page Section");
      } else if (editable.tagName === "A") {
        setSelectedType("link");
        setSelectedLabel(ar ? "رابط / زر" : "Link / Button");
      } else if (isContainerElement(editable)) {
        setSelectedType("section");
        setSelectedLabel(ar ? "حاوية / قسم" : "Container / Section");
      } else {
        setSelectedType("text");
        setSelectedLabel(
          editable.tagName.startsWith("H")
            ? ar
              ? "عنوان نصي"
              : "Heading"
            : ar
              ? "نص فقرة"
              : "Text Block",
        );
        editable.setAttribute("contenteditable", "true");
        editable.focus();
      }
    };

    const handlePageInput = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.hasAttribute("data-edit-highlighted")) return;
      if (isContainerElement(target)) return;
      const key = computeElementKey(target, loc.pathname);
      if (key.startsWith("banner:") || key.startsWith("section:")) return;
      const newText = target.innerText;

      // Also sync if this is a banner title/subtitle/cta field
      const fieldAttr = target.getAttribute("data-editable-field") || "";
      let nextBanners = banners;
      const bannerMatch = /^banner\.(\d+)\.(title|subtitle|tagline|cta)$/.exec(fieldAttr);
      if (bannerMatch) {
        const bIdx = Number(bannerMatch[1]);
        const prop = bannerMatch[2];
        nextBanners = banners.map((b, i) => {
          if (i !== bIdx) return b;
          if (prop === "title") return { ...b, [ar ? "title_ar" : "title_en"]: newText };
          if (prop === "subtitle") return { ...b, [ar ? "subtitle_ar" : "subtitle_en"]: newText };
          if (prop === "tagline") return { ...b, [ar ? "tagline_ar" : "tagline_en"]: newText };
          if (prop === "cta") return { ...b, [ar ? "cta_text_ar" : "cta_text_en"]: newText };
          return b;
        });
        setBanners(nextBanners);
      }

      const nextElements: Record<string, ElementOverride> = {
        ...elementEdits,
        [key]: {
          ...(elementEdits[key] || {}),
          [ar ? "text_ar" : "text_en"]: newText,
        },
      };
      setElementEdits(nextElements);
      setHasChanges(true);
    };

    main.addEventListener("click", handlePageClick, true);
    main.addEventListener("input", handlePageInput, true);

    return () => {
      main.removeEventListener("click", handlePageClick, true);
      main.removeEventListener("input", handlePageInput, true);
    };
  }, [active, isDeveloper, loc.pathname, ar, banners, elementEdits]);

  if (!isDeveloper || !active) return null;

  const updateSelectedOverride = (patch: Partial<ElementOverride>) => {
    if (!selectedKey) return;
    const current = elementEdits[selectedKey] || {};
    const updated = { ...current, ...patch };
    const nextMap = { ...elementEdits, [selectedKey]: updated };
    setElementEdits(nextMap);
    pushSnapshot({ elementEdits: nextMap });
    applyElementOverridesToDom(nextMap, lang, loc.pathname, true);
  };

  // Compress and upload image to real storage (/api/upload-image)
  const compressAndUploadFile = async (file: File): Promise<string | null> => {
    if (!file) return null;
    if (!file.type.startsWith("image/")) {
      setMsgType("error");
      setMsg(
        ar ? "يرجى اختيار ملف صورة صالح (JPG, PNG, WebP, SVG)" : "Please select a valid image file",
      );
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsgType("error");
      setMsg(ar ? "حجم الصورة يتجاوز الحد المسموح (5 ميغابايت)" : "Image exceeds 5MB limit");
      return null;
    }

    setUploadingImg(true);
    setMsg(ar ? "جارٍ ضغط ورفع الصورة إلى الخادم…" : "Compressing and uploading image to server…");
    setMsgType("success");

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("File read error"));
        reader.onload = (e) => {
          const img = new Image();
          img.onerror = () => reject(new Error("Invalid image"));
          img.onload = () => {
            const canvas = document.createElement("canvas");
            let width = img.width;
            let height = img.height;
            const maxDim = 1400;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext("2d");
            ctx?.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          };
          img.src = e.target?.result as string;
        };
        reader.readAsDataURL(file);
      });

      const token = getStoredRoleToken() || session?.access_token || "";
      const res = await fetch("/api/upload-image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fileName: file.name,
          fileData: dataUrl,
          mimeType: "image/jpeg",
        }),
      });

      const data = await res.json();
      setUploadingImg(false);

      if (!res.ok || !data.url) {
        setMsgType("error");
        setMsg(
          data.error || (ar ? "فشل رفع الصورة إلى الخادم." : "Failed to upload image to server."),
        );
        return null;
      }

      setMsgType("success");
      setMsg(
        ar
          ? "تم رفع الصورة بنجاح! اضغط 'حفظ التعديلات' لتثبيتها."
          : "Image uploaded! Click 'Save Changes' to publish.",
      );
      return data.url as string;
    } catch (err: any) {
      setUploadingImg(false);
      setMsgType("error");
      setMsg(err?.message || (ar ? "فشل رفع الصورة." : "Image upload failed."));
      return null;
    }
  };

  const handleUploadBannerImage = async (index: number, file: File) => {
    const uploadedUrl = await compressAndUploadFile(file);
    if (!uploadedUrl) return;
    const nextBanners = banners.map((b, i) => (i === index ? { ...b, image_url: uploadedUrl } : b));
    setBanners(nextBanners);
    pushSnapshot({ banners: nextBanners });
  };

  const handleUploadSelectedElementImage = async (file: File) => {
    const uploadedUrl = await compressAndUploadFile(file);
    if (!uploadedUrl) return;

    if (selectedBannerIdx !== null && banners[selectedBannerIdx]) {
      const nextBanners = banners.map((b, i) =>
        i === selectedBannerIdx ? { ...b, image_url: uploadedUrl } : b,
      );
      setBanners(nextBanners);
      pushSnapshot({ banners: nextBanners });
    }
    if (selectedKey) {
      updateSelectedOverride({ imageUrl: uploadedUrl });
    }
  };

  // Banner Actions
  const handleAddBanner = () => {
    const newBanner: BannerItem = {
      id: `banner-${Date.now()}`,
      title_ar: "",
      title_en: "",
      subtitle_ar: "",
      subtitle_en: "",
      cta_text_ar: "",
      cta_text_en: "",
      cta_url: "/grades",
      image_url: "",
      visible: true,
      layer_order: "front",
      position: "center",
    };
    const next = [...banners, newBanner];
    setBanners(next);
    pushSnapshot({ banners: next });
  };

  const handleDeleteBanner = (index: number) => {
    const confirmed = window.confirm(
      ar
        ? "هل أنت متأكد من حذف هذا البانر نهائياً؟"
        : "Are you sure you want to permanently delete this banner?",
    );
    if (!confirmed) return;
    const next = banners.filter((_, i) => i !== index);
    setBanners(next);
    pushSnapshot({ banners: next });
  };

  const handleMoveBanner = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= banners.length) return;
    const next = [...banners];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setBanners(next);
    pushSnapshot({ banners: next });
  };

  const handleDropBanner = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) return;
    const next = [...banners];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDragIdx(null);
    setBanners(next);
    pushSnapshot({ banners: next });
  };

  // Save ALL changes to database and backend
  const handleSaveAll = async () => {
    setSaving(true);
    setMsg("");

    try {
      const activeBanner = banners.find((b) => b.visible) || banners[0];
      const heroUpdate: Record<string, string> = {};
      if (activeBanner) {
        if (activeBanner.title_ar) heroUpdate.title_ar = activeBanner.title_ar;
        if (activeBanner.title_en) heroUpdate.title_en = activeBanner.title_en;
        if (activeBanner.subtitle_ar) heroUpdate.body_ar = activeBanner.subtitle_ar;
        if (activeBanner.subtitle_en) heroUpdate.body_en = activeBanner.subtitle_en;
        if (activeBanner.cta_text_ar) heroUpdate.cta_ar = activeBanner.cta_text_ar;
        if (activeBanner.cta_text_en) heroUpdate.cta_en = activeBanner.cta_text_en;
        if (activeBanner.cta_url) heroUpdate.cta_to = activeBanner.cta_url;
        heroUpdate.image1 = activeBanner.image_url || "";
      }

      const token = getStoredRoleToken() || session?.access_token || "";

      const payload: Record<string, any> = {
        settingEdits: [
          {
            key: "home",
            value: {
              hero: heroUpdate,
              banners,
              stats,
              customSections,
              ...(elementEdits["field:principal.photo"]?.imageUrl !== undefined
                ? { principal: { photo: elementEdits["field:principal.photo"].imageUrl } }
                : {}),
            },
          },
        ],
        elementEdits,
        classEdits: classesList,
        staffEdits: staffList,
      };

      if (rulesAr.trim() || rulesEn.trim()) {
        payload.ruleEdits = {
          title_ar: "اللوائح والسياسات المدرسية",
          title_en: "School Rules and Policies",
          body_ar: rulesAr,
          body_en: rulesEn,
        };
      }

      const res = await fetch("/api/save-site-edits", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      setSaving(false);

      if (!res.ok) {
        setMsgType("error");
        setMsg(
          data.error ||
            (ar
              ? "فشل حفظ التعديلات في الخادم. تحقق من صلاحية المطور."
              : "Failed to save edits to server."),
        );
        return;
      }

      setMsgType("success");
      setMsg(
        ar
          ? "تم حفظ جميع التعديلات في قاعدة البيانات بنجاح وتطبيقها لكل الزوار!"
          : "All changes saved to database and live for all visitors!",
      );
      setHasChanges(false);

      setTimeout(() => {
        window.location.reload();
      }, 900);
    } catch (err: any) {
      setSaving(false);
      setMsgType("error");
      setMsg(
        err?.message || (ar ? "حدث خطأ أثناء الاتصال بالخادم." : "Network error while saving."),
      );
    }
  };

  const handleCancel = () => {
    if (hasChanges) {
      const discard = window.confirm(
        ar
          ? "لديك تعديلات غير محفوظة. هل تريد التراجع وإلغاء وضع التعديل؟"
          : "You have unsaved changes. Discard and exit edit mode?",
      );
      if (!discard) return;
    }
    setActive(false);
    setEditorModalOpen(false);
    setSelectedKey(null);
    if (hasChanges) {
      window.location.reload();
    }
  };

  const selectedOverride: ElementOverride = (selectedKey && elementEdits[selectedKey]) || {};
  const selectedDomEl = selectedKey ? resolveElementByKey(selectedKey, loc.pathname) : null;
  const currentSelectedText =
    (ar ? selectedOverride.text_ar : selectedOverride.text_en) ?? selectedDomEl?.innerText ?? "";

  return (
    <>
      {/* Top Developer Edit Mode Bar */}
      <aside
        id="website-editor-bar"
        aria-label="Website Editor Bar"
        dir={ar ? "rtl" : "ltr"}
        className="fixed top-0 inset-x-0 z-50 bg-navy text-primary-foreground shadow-2xl border-b-2 border-gold py-2.5 px-3 md:px-6"
      >
        <div className="container-page flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Status Indicator & Mode Title */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-xs font-bold text-navy">
              <Edit3 className="h-3.5 w-3.5" />
              {ar ? "وضع التعديل المباشر: مفعّل" : "Edit Mode: ON"}
            </span>

            {hasChanges ? (
              <span
                data-testid="save-status-badge"
                className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300 border border-amber-400/50"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                {ar ? "غير محفوظ (Not saved)" : "Not saved"}
              </span>
            ) : (
              <span
                data-testid="save-status-badge"
                className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300 border border-emerald-400/50"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                {ar ? "محفوظ (Saved)" : "Saved"}
              </span>
            )}

            {/* Undo / Redo */}
            <div className="inline-flex items-center rounded-full border border-primary-foreground/25 bg-deep/60 p-0.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyIdx <= 0}
                title={ar ? "تراجع (Undo)" : "Undo"}
                className="rounded-full p-1.5 hover:bg-primary-foreground/15 disabled:opacity-30"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyIdx >= history.length - 1}
                title={ar ? "إعادة (Redo)" : "Redo"}
                className="rounded-full p-1.5 hover:bg-primary-foreground/15 disabled:opacity-30"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Obvious Quick-Add Buttons & Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                handleAddBanner();
                setActiveTab("banners");
                setEditorModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-gold/80 px-2.5 py-1 font-bold text-gold hover:bg-gold hover:text-navy transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              {ar ? "+ إضافة بانر" : "+ Add banner"}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("classes");
                setEditorModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-primary-foreground/30 px-2.5 py-1 font-semibold text-primary-foreground hover:bg-primary-foreground/10"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              {ar ? "+ إضافة صف" : "+ Add class"}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("rules");
                setEditorModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-primary-foreground/30 px-2.5 py-1 font-semibold text-primary-foreground hover:bg-primary-foreground/10"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              {ar ? "+ إضافة قاعدة" : "+ Add rule"}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("sections");
                setEditorModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-primary-foreground/30 px-2.5 py-1 font-semibold text-primary-foreground hover:bg-primary-foreground/10"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              {ar ? "+ إضافة قسم" : "+ Add section"}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("banners");
                setEditorModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-primary-foreground/15 px-3 py-1 font-semibold text-primary-foreground hover:bg-gold hover:text-navy"
            >
              <Sliders className="h-3.5 w-3.5" />
              {ar ? "لوحة الإدارة الكاملة" : "All Site Items"}
            </button>

            {/* Save Button */}
            <button
              type="button"
              data-testid="editor-save-button"
              onClick={handleSaveAll}
              disabled={saving || uploadingImg}
              className="inline-flex items-center gap-1.5 rounded-full bg-gold px-4 py-1.5 font-bold text-navy hover:bg-light-gold transition-colors shadow-md disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? "حفظ التعديلات" : "Save"}
            </button>

            {/* Cancel Button */}
            <button
              type="button"
              data-testid="editor-cancel-button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1 rounded-full border border-primary-foreground/40 px-3 py-1.5 font-semibold text-primary-foreground hover:bg-destructive hover:border-destructive hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" />
              {ar ? "إلغاء" : "Cancel"}
            </button>
          </div>
        </div>

        {/* Helper Tip & Status Message */}
        <div className="container-page mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-primary-foreground/80">
          <span>
            {ar
              ? "💡 اضغط مباشرة على أي عنوان أو نص أو صورة أو بانر في الصفحة لتعديله فوراً من اللوحة الجانبية."
              : "💡 Click directly on any text, picture, banner, or section on the page to edit it right here."}
          </span>
          {msg && (
            <span
              data-testid="editor-toast-msg"
              className={`rounded-full px-3 py-0.5 font-bold ${
                msgType === "success"
                  ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                  : "bg-destructive text-white"
              }`}
            >
              {msg}
            </span>
          )}
        </div>
      </aside>

      {/* Simple Side Panel for the Selected Item on the Page */}
      {selectedKey && (
        <aside
          id="editor-side-panel"
          dir={ar ? "rtl" : "ltr"}
          className="fixed bottom-4 end-4 top-24 z-50 flex w-80 max-w-[92vw] flex-col rounded-3xl border-2 border-gold bg-card text-navy shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between bg-navy px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-2">
              <Edit3 className="h-4 w-4 text-gold" />
              <span className="text-xs font-bold">{selectedLabel}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedKey(null)}
              className="rounded-full p-1 text-primary-foreground/80 hover:bg-primary-foreground/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {/* Text Editor — strictly for leaf text/link nodes, never containers */}
            {selectedType !== "image" &&
              selectedType !== "banner" &&
              selectedType !== "section" && (
                <div>
                  <label className="block font-bold text-navy mb-1">
                    {ar ? "النص المعروض" : "Text Content"}
                  </label>
                  <textarea
                    rows={3}
                    value={currentSelectedText}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateSelectedOverride({ [ar ? "text_ar" : "text_en"]: val });
                      if (selectedDomEl && !isContainerElement(selectedDomEl)) {
                        selectedDomEl.innerText = val;
                      }
                    }}
                    className="w-full rounded-xl border bg-background p-2.5 text-xs text-navy"
                  />
                </div>
              )}

            {/* Image Upload / Replace (shown for images, banners, or sections) */}
            {(selectedType === "image" ||
              selectedType === "banner" ||
              selectedBannerIdx !== null) && (
              <div className="rounded-2xl border border-gold/50 bg-off-white p-3 space-y-2">
                <label className="block font-bold text-navy">
                  {ar ? "تغيير / رفع الصورة" : "Replace / Upload Picture"}
                </label>
                <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-navy px-3 py-2 text-xs font-bold text-primary-foreground hover:bg-gold hover:text-navy transition-colors">
                  <Upload className="h-4 w-4" />
                  {uploadingImg
                    ? ar
                      ? "جارٍ الرفع…"
                      : "Uploading…"
                    : ar
                      ? "اختر صورة من جهازك"
                      : "Choose Image File"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/svg+xml"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadSelectedElementImage(f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedBannerIdx !== null && banners[selectedBannerIdx]) {
                      const nextBanners = banners.map((b, i) =>
                        i === selectedBannerIdx ? { ...b, image_url: "" } : b,
                      );
                      setBanners(nextBanners);
                      pushSnapshot({ banners: nextBanners });
                    }
                    updateSelectedOverride({ imageUrl: "" });
                  }}
                  className="w-full rounded-xl border border-destructive/40 py-1.5 text-center text-xs font-semibold text-destructive hover:bg-destructive/10"
                >
                  {ar ? "إزالة الصورة الحالية" : "Remove Current Image"}
                </button>
              </div>
            )}

            {/* Link URL */}
            {(selectedType === "link" || selectedBannerIdx !== null) && (
              <div>
                <label className="block font-bold text-navy mb-1 flex items-center gap-1">
                  <LinkIcon className="h-3.5 w-3.5 text-gold" />
                  {ar ? "رابط الزر (URL)" : "Link URL"}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={
                    selectedOverride.href ??
                    (selectedBannerIdx !== null ? banners[selectedBannerIdx]?.cta_url || "" : "")
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    updateSelectedOverride({ href: val });
                    if (selectedBannerIdx !== null && banners[selectedBannerIdx]) {
                      const nextBanners = banners.map((b, i) =>
                        i === selectedBannerIdx ? { ...b, cta_url: val } : b,
                      );
                      setBanners(nextBanners);
                    }
                  }}
                  placeholder="/grades"
                  className="w-full rounded-xl border bg-background p-2 text-xs text-navy"
                />
              </div>
            )}

            {/* Font Size */}
            <div>
              <label className="block font-bold text-navy mb-1">
                {ar ? "حجم الخط" : "Font Size"}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {FONT_SIZES.map((fs) => (
                  <button
                    key={fs.value}
                    type="button"
                    onClick={() => updateSelectedOverride({ fontSize: fs.value })}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                      selectedOverride.fontSize === fs.value
                        ? "bg-navy text-gold border-navy"
                        : "bg-background text-navy hover:bg-off-white"
                    }`}
                  >
                    {ar ? fs.label_ar : fs.label_en}
                  </button>
                ))}
              </div>
            </div>

            {/* Text Color (Strictly Navy, Gold, White shades) */}
            <div>
              <label className="block font-bold text-navy mb-1">
                {ar ? "لون النص (كحلي / ذهبي / أبيض)" : "Text Color (Navy / Gold / White)"}
              </label>
              <div className="flex flex-wrap gap-2">
                {PALETTE_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => updateSelectedOverride({ color: c.value })}
                    title={ar ? c.label_ar : c.label_en}
                    style={{ backgroundColor: c.value }}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      selectedOverride.color === c.value
                        ? "border-gold scale-110 ring-2 ring-navy"
                        : "border-gray-300"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Alignment & Spacing */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-navy mb-1">
                  {ar ? "المحاذاة" : "Alignment"}
                </label>
                <div className="flex rounded-xl border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() => updateSelectedOverride({ textAlign: "right" })}
                    className={`flex-1 rounded-lg py-1 flex justify-center ${
                      selectedOverride.textAlign === "right" ? "bg-navy text-gold" : "text-navy"
                    }`}
                    title={ar ? "يمين" : "Right"}
                  >
                    <AlignRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelectedOverride({ textAlign: "center" })}
                    className={`flex-1 rounded-lg py-1 flex justify-center ${
                      selectedOverride.textAlign === "center" ? "bg-navy text-gold" : "text-navy"
                    }`}
                    title={ar ? "وسط" : "Center"}
                  >
                    <AlignCenter className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelectedOverride({ textAlign: "left" })}
                    className={`flex-1 rounded-lg py-1 flex justify-center ${
                      selectedOverride.textAlign === "left" ? "bg-navy text-gold" : "text-navy"
                    }`}
                    title={ar ? "يسار" : "Left"}
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-navy mb-1">
                  {ar ? "المسافات" : "Spacing"}
                </label>
                <select
                  value={selectedOverride.spacing || "normal"}
                  onChange={(e) =>
                    updateSelectedOverride({
                      spacing: e.target.value as ElementOverride["spacing"],
                    })
                  }
                  className="w-full rounded-xl border bg-background px-2 py-1.5 text-xs text-navy"
                >
                  <option value="compact">{ar ? "مدمج" : "Compact"}</option>
                  <option value="normal">{ar ? "عادي" : "Normal"}</option>
                  <option value="relaxed">{ar ? "واسع" : "Relaxed"}</option>
                </select>
              </div>
            </div>

            {/* Layer Order (Front / Back) & Move Up / Down */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-navy mb-1 flex items-center gap-1">
                  <Layers className="h-3.5 w-3.5 text-gold" />
                  {ar ? "الطبقة" : "Layer"}
                </label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      updateSelectedOverride({ zIndex: 30 });
                      if (selectedBannerIdx !== null && banners[selectedBannerIdx]) {
                        const next = banners.map((b, i) =>
                          i === selectedBannerIdx ? { ...b, layer_order: "front" as const } : b,
                        );
                        setBanners(next);
                      }
                    }}
                    className="flex-1 rounded-lg border bg-background py-1 text-[11px] font-semibold hover:bg-off-white"
                  >
                    {ar ? "للأمام" : "Front"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateSelectedOverride({ zIndex: 1 });
                      if (selectedBannerIdx !== null && banners[selectedBannerIdx]) {
                        const next = banners.map((b, i) =>
                          i === selectedBannerIdx ? { ...b, layer_order: "back" as const } : b,
                        );
                        setBanners(next);
                      }
                    }}
                    className="flex-1 rounded-lg border bg-background py-1 text-[11px] font-semibold hover:bg-off-white"
                  >
                    {ar ? "للخلف" : "Back"}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-navy mb-1">
                  {ar ? "تحريك العنصر" : "Move Order"}
                </label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedDomEl && selectedDomEl.previousElementSibling) {
                        selectedDomEl.parentElement?.insertBefore(
                          selectedDomEl,
                          selectedDomEl.previousElementSibling,
                        );
                      }
                      updateSelectedOverride({ order: (selectedOverride.order || 0) - 1 });
                    }}
                    className="flex-1 rounded-lg border bg-background py-1 flex justify-center hover:bg-off-white"
                    title={ar ? "لأعلى" : "Move Up"}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedDomEl && selectedDomEl.nextElementSibling) {
                        selectedDomEl.parentElement?.insertBefore(
                          selectedDomEl.nextElementSibling,
                          selectedDomEl,
                        );
                      }
                      updateSelectedOverride({ order: (selectedOverride.order || 0) + 1 });
                    }}
                    className="flex-1 rounded-lg border bg-background py-1 flex justify-center hover:bg-off-white"
                    title={ar ? "لأسفل" : "Move Down"}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Show / Hide & Delete with confirmation */}
            <div className="flex items-center gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => updateSelectedOverride({ hidden: !selectedOverride.hidden })}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-bold ${
                  selectedOverride.hidden
                    ? "bg-amber-100 text-amber-900 border-amber-300"
                    : "bg-off-white text-navy"
                }`}
              >
                {selectedOverride.hidden ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                {selectedOverride.hidden ? (ar ? "إظهار" : "Show") : ar ? "إخفاء" : "Hide"}
              </button>

              <button
                type="button"
                onClick={() => {
                  const conf = window.confirm(
                    ar
                      ? "هل أنت متأكد من حذف هذا العنصر من الصفحة؟"
                      : "Are you sure you want to delete this item?",
                  );
                  if (!conf) return;
                  updateSelectedOverride({ deleted: true });
                  setSelectedKey(null);
                }}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-destructive/40 px-3 py-2 font-bold text-destructive hover:bg-destructive hover:text-white transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {ar ? "حذف" : "Delete"}
              </button>
            </div>
          </div>

          <div className="border-t bg-off-white p-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving || uploadingImg}
              className="w-full rounded-xl bg-navy py-2 text-xs font-bold text-gold hover:bg-gold hover:text-navy transition-colors"
            >
              {saving
                ? ar
                  ? "جارٍ الحفظ…"
                  : "Saving…"
                : ar
                  ? "حفظ التعديلات الآن"
                  : "Save Changes Now"}
            </button>
          </div>
        </aside>
      )}

      {/* Full Modal Manager (Banners, Classes, Rules, Staff, Stats, Custom Sections) */}
      {editorModalOpen && (
        <div
          id="editor-modal"
          dir={ar ? "rtl" : "ltr"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-3xl border-2 border-gold bg-card p-6 shadow-2xl overflow-hidden text-navy">
            <div className="flex items-center justify-between border-b pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-navy text-gold">
                  <Edit3 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-navy">
                    {ar ? "لوحة إدارة محتوى الموقع الشاملة" : "Site Content & Structure Manager"}
                  </h2>
                  <p className="text-xs text-gray-text">
                    {ar
                      ? "اسحب وأفلت لإعادة الترتيب، أو أضف وعدّل البانرات والصفوف والقواعد والأقسام."
                      : "Drag and drop to reorder, or add and edit banners, classes, rules, and sections."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditorModalOpen(false)}
                className="rounded-full p-2 text-gray-text hover:bg-off-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex flex-wrap gap-1 border-b py-2 text-xs font-bold">
              {(
                [
                  { id: "banners", ar: "البانرات والصور", en: "Banners & Media" },
                  { id: "classes", ar: "الصفوف والشعب", en: "Classes & Sections" },
                  { id: "rules", ar: "اللوائح والسياسات", en: "Rules & Policies" },
                  { id: "staff", ar: "الكادر التدريسي", en: "Staff Directory" },
                  { id: "stats", ar: "الأرقام الحقيقية", en: "Real Statistics" },
                  { id: "sections", ar: "أقسام إضافية", en: "Custom Sections" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-xl px-3 py-1.5 transition-colors ${
                    activeTab === tab.id ? "bg-navy text-gold" : "text-navy hover:bg-off-white"
                  }`}
                >
                  {ar ? tab.ar : tab.en}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-5">
              {/* TAB 1: BANNERS (with Drag-and-Drop reordering & real upload) */}
              {activeTab === "banners" && (
                <div className="space-y-4">
                  {banners.map((b, idx) => (
                    <div
                      key={b.id}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropBanner(idx)}
                      className="rounded-2xl border-2 border-navy/15 bg-off-white p-5 space-y-4 transition-shadow hover:shadow-md"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy/10 pb-3">
                        <div className="flex items-center gap-2">
                          <GripVertical className="h-4 w-4 cursor-grab text-gray-text" />
                          <span className="font-bold text-sm text-navy">
                            {ar
                              ? `بانر #${idx + 1} (اسحب لإعادة الترتيب)`
                              : `Banner #${idx + 1} (Drag to reorder)`}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleMoveBanner(idx, "up")}
                            disabled={idx === 0}
                            className="rounded-lg p-1.5 border border-navy/20 hover:bg-card disabled:opacity-30"
                          >
                            <ArrowUp className="h-4 w-4 text-navy" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveBanner(idx, "down")}
                            disabled={idx === banners.length - 1}
                            className="rounded-lg p-1.5 border border-navy/20 hover:bg-card disabled:opacity-30"
                          >
                            <ArrowDown className="h-4 w-4 text-navy" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = banners.map((item, i) =>
                                i === idx ? { ...item, visible: !item.visible } : item,
                              );
                              setBanners(next);
                              pushSnapshot({ banners: next });
                            }}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold flex items-center gap-1.5 border ${
                              b.visible
                                ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                : "bg-gray-200 text-gray-700"
                            }`}
                          >
                            {b.visible ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5" />
                            )}
                            {b.visible ? (ar ? "ظاهر" : "Visible") : ar ? "مخفي" : "Hidden"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBanner(idx)}
                            className="rounded-lg p-1.5 border border-destructive/30 text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-semibold text-navy mb-1">
                            {ar ? "العنوان (عربي)" : "Title (Arabic)"}
                          </label>
                          <input
                            type="text"
                            value={b.title_ar}
                            onChange={(e) => {
                              const val = e.target.value;
                              const next = banners.map((item, i) =>
                                i === idx ? { ...item, title_ar: val } : item,
                              );
                              setBanners(next);
                              setHasChanges(true);
                            }}
                            className="w-full rounded-xl border bg-card px-3 py-2 text-sm text-navy"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-navy mb-1">
                            {ar ? "العنوان (إنجليزي)" : "Title (English)"}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={b.title_en}
                            onChange={(e) => {
                              const val = e.target.value;
                              const next = banners.map((item, i) =>
                                i === idx ? { ...item, title_en: val } : item,
                              );
                              setBanners(next);
                              setHasChanges(true);
                            }}
                            className="w-full rounded-xl border bg-card px-3 py-2 text-sm text-navy"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-navy mb-1">
                            {ar ? "النص الفرعي (عربي)" : "Subtitle (Arabic)"}
                          </label>
                          <textarea
                            rows={2}
                            value={b.subtitle_ar}
                            onChange={(e) => {
                              const val = e.target.value;
                              const next = banners.map((item, i) =>
                                i === idx ? { ...item, subtitle_ar: val } : item,
                              );
                              setBanners(next);
                              setHasChanges(true);
                            }}
                            className="w-full rounded-xl border bg-card px-3 py-2 text-sm text-navy resize-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-navy mb-1">
                            {ar ? "النص الفرعي (إنجليزي)" : "Subtitle (English)"}
                          </label>
                          <textarea
                            rows={2}
                            dir="ltr"
                            value={b.subtitle_en}
                            onChange={(e) => {
                              const val = e.target.value;
                              const next = banners.map((item, i) =>
                                i === idx ? { ...item, subtitle_en: val } : item,
                              );
                              setBanners(next);
                              setHasChanges(true);
                            }}
                            className="w-full rounded-xl border bg-card px-3 py-2 text-sm text-navy resize-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-navy mb-1">
                            {ar ? "نص الزر والرابط" : "Button Text & Link"}
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={b.cta_text_ar}
                              placeholder={ar ? "نص الزر" : "Button text"}
                              onChange={(e) => {
                                const val = e.target.value;
                                const next = banners.map((item, i) =>
                                  i === idx ? { ...item, cta_text_ar: val } : item,
                                );
                                setBanners(next);
                                setHasChanges(true);
                              }}
                              className="w-full rounded-xl border bg-card px-3 py-2 text-sm text-navy"
                            />
                            <input
                              type="text"
                              dir="ltr"
                              value={b.cta_url}
                              placeholder="/grades"
                              onChange={(e) => {
                                const val = e.target.value;
                                const next = banners.map((item, i) =>
                                  i === idx ? { ...item, cta_url: val } : item,
                                );
                                setBanners(next);
                                setHasChanges(true);
                              }}
                              className="w-full rounded-xl border bg-card px-3 py-2 text-sm text-navy"
                            />
                          </div>
                        </div>

                        {/* Image Upload */}
                        <div>
                          <label className="block text-xs font-semibold text-navy mb-1">
                            {ar ? "صورة البانر (ترفع وتُحفظ في الخادم)" : "Banner Picture"}
                          </label>
                          <div className="flex items-center gap-3">
                            <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 border-gold bg-navy flex items-center justify-center">
                              {b.image_url ? (
                                <img
                                  src={b.image_url}
                                  alt="Preview"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span className="text-[10px] text-gold font-bold text-center px-1">
                                  {ar ? "لا توجد صورة بعد" : "No image yet"}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-col gap-1.5 flex-1">
                              <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-gold hover:text-navy cursor-pointer transition-colors">
                                <Upload className="h-3.5 w-3.5" />
                                {uploadingImg
                                  ? ar
                                    ? "جارٍ الرفع…"
                                    : "Uploading…"
                                  : ar
                                    ? "رفع أو استبدال صورة"
                                    : "Upload / Replace"}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) void handleUploadBannerImage(idx, file);
                                  }}
                                />
                              </label>
                              {b.image_url && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = banners.map((item, i) =>
                                      i === idx ? { ...item, image_url: "" } : item,
                                    );
                                    setBanners(next);
                                    pushSnapshot({ banners: next });
                                  }}
                                  className="text-xs text-destructive text-start hover:underline"
                                >
                                  {ar ? "إزالة الصورة (عرض بدون صورة)" : "Remove image"}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={handleAddBanner}
                    className="w-full rounded-2xl border-2 border-dashed border-gold py-3 text-center text-sm font-bold text-navy hover:bg-gold/10 transition-colors flex items-center justify-center gap-2"
                  >
                    <Plus className="h-5 w-5 text-gold" />
                    {ar ? "+ إضافة بانر جديد" : "+ Add New Banner"}
                  </button>
                </div>
              )}

              {/* TAB 2: CLASSES & SECTIONS (No fake defaults) */}
              {activeTab === "classes" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-bold text-navy">
                      {ar ? "الصفوف والشعب الدراسية المضافة" : "School Classes & Sections"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const firstGrade = site.grades[0];
                        const next = [
                          ...classesList,
                          {
                            id: `cls_${Date.now()}`,
                            grade_id: firstGrade?.id || "",
                            grade_slug: firstGrade?.slug || "grade-1",
                            name_ar: "",
                            name_en: "",
                            branch: "",
                            teacher_name_ar: "",
                          },
                        ];
                        setClassesList(next);
                        pushSnapshot({ classesList: next });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1.5 text-xs font-bold text-gold hover:bg-gold hover:text-navy"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {ar ? "+ إضافة صف / شعبة" : "+ Add Class"}
                    </button>
                  </div>

                  {classesList.length === 0 ? (
                    <p className="rounded-2xl border border-dashed p-6 text-center text-xs text-gray-text">
                      {ar
                        ? "لا توجد شعب مضافة حالياً. اضغط '+ إضافة صف / شعبة' لإضافة شعبة حقيقية."
                        : "No custom classes added yet. Click '+ Add Class' to create one."}
                    </p>
                  ) : (
                    classesList.map((cls, idx) => (
                      <div
                        key={cls.id || idx}
                        className="rounded-xl border bg-off-white p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-navy">#{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const conf = window.confirm(
                                ar ? "هل أنت متأكد من حذف هذه الشعبة؟" : "Delete this class?",
                              );
                              if (!conf) return;
                              const next = classesList.filter((_, i) => i !== idx);
                              setClassesList(next);
                              pushSnapshot({ classesList: next });
                            }}
                            className="text-destructive hover:bg-destructive/10 p-1 rounded-md"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={cls.grade_slug || cls.grade_id}
                            onChange={(e) => {
                              const g = site.grades.find(
                                (gr) => gr.slug === e.target.value || gr.id === e.target.value,
                              );
                              const next = classesList.map((c, i) =>
                                i === idx
                                  ? {
                                      ...c,
                                      grade_id: g?.id || e.target.value,
                                      grade_slug: g?.slug || "",
                                    }
                                  : c,
                              );
                              setClassesList(next);
                              setHasChanges(true);
                            }}
                            className="rounded-lg border bg-card p-1.5 text-xs text-navy"
                          >
                            {site.grades.map((g) => (
                              <option key={g.id} value={g.slug}>
                                {ar ? g.name_ar : g.name_en}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={cls.name_ar}
                            placeholder={ar ? "اسم الشعبة (مثال: شعبة أ)" : "Section Name (Ar)"}
                            onChange={(e) => {
                              const val = e.target.value;
                              const next = classesList.map((c, i) =>
                                i === idx ? { ...c, name_ar: val, name_en: c.name_en || val } : c,
                              );
                              setClassesList(next);
                              setHasChanges(true);
                            }}
                            className="rounded-lg border bg-card p-1.5 text-xs text-navy"
                          />
                          <input
                            type="text"
                            value={cls.teacher_name_ar || ""}
                            placeholder={ar ? "اسم المشرف (اختياري)" : "Supervisor"}
                            onChange={(e) => {
                              const val = e.target.value;
                              const next = classesList.map((c, i) =>
                                i === idx ? { ...c, teacher_name_ar: val } : c,
                              );
                              setClassesList(next);
                              setHasChanges(true);
                            }}
                            className="rounded-lg border bg-card p-1.5 text-xs text-navy"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 3: RULES & POLICIES */}
              {activeTab === "rules" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-navy">
                      {ar
                        ? "اللوائح والسياسات المدرسية (عربي)"
                        : "School Rules & Policies (Arabic)"}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const nextAr = (rulesAr ? rulesAr + "\n" : "") + "- قاعدة مدرسية جديدة";
                        setRulesAr(nextAr);
                        pushSnapshot({ rulesAr: nextAr });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1 text-xs font-bold text-gold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {ar ? "+ إضافة بند قاعدة" : "+ Add Rule Line"}
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    value={rulesAr}
                    placeholder={
                      ar ? "اكتب اللوائح والضوابط المدرسية الرسمية هنا…" : "Enter Arabic rules..."
                    }
                    onChange={(e) => {
                      setRulesAr(e.target.value);
                      setHasChanges(true);
                    }}
                    className="w-full rounded-xl border bg-background p-3 text-xs leading-relaxed text-navy"
                  />

                  <div>
                    <label className="block text-xs font-bold text-navy mb-1">
                      {ar
                        ? "اللوائح والسياسات المدرسية (إنجليزي)"
                        : "School Rules & Policies (English)"}
                    </label>
                    <textarea
                      rows={5}
                      dir="ltr"
                      value={rulesEn}
                      placeholder="Enter English rules..."
                      onChange={(e) => {
                        setRulesEn(e.target.value);
                        setHasChanges(true);
                      }}
                      className="w-full rounded-xl border bg-background p-3 text-xs leading-relaxed text-navy"
                    />
                  </div>
                </div>
              )}

              {/* TAB 4: STAFF DIRECTORY (No fake names) */}
              {activeTab === "staff" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-bold text-navy">
                      {ar ? "دليل الكادر الإداري والتدريسي" : "Staff Directory"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = [
                          ...staffList,
                          {
                            id: `stf_${Date.now()}`,
                            name_ar: "",
                            name_en: "",
                            title_ar: "",
                            title_en: "",
                            bio_ar: "",
                          },
                        ];
                        setStaffList(next);
                        pushSnapshot({ staffList: next });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1.5 text-xs font-bold text-gold hover:bg-gold hover:text-navy"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {ar ? "+ إضافة عضو كادر" : "+ Add Staff Member"}
                    </button>
                  </div>

                  {staffList.length === 0 ? (
                    <p className="rounded-2xl border border-dashed p-6 text-center text-xs text-gray-text">
                      {ar
                        ? "لا يوجد أعضاء مضافون في القائمة المخصصة. اضغط '+ إضافة عضو كادر' لإضافة الكادر الحقيقي."
                        : "No custom staff entries yet. Click '+ Add Staff Member' to add real staff."}
                    </p>
                  ) : (
                    staffList.map((st, idx) => (
                      <div
                        key={st.id || idx}
                        className="rounded-xl border bg-off-white p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-navy">#{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const conf = window.confirm(
                                ar ? "هل أنت متأكد من حذف هذا العضو؟" : "Delete this staff member?",
                              );
                              if (!conf) return;
                              const next = staffList.filter((_, i) => i !== idx);
                              setStaffList(next);
                              pushSnapshot({ staffList: next });
                            }}
                            className="text-destructive hover:bg-destructive/10 p-1 rounded-md"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={st.name_ar}
                            placeholder={ar ? "الاسم الكامل" : "Full Name"}
                            onChange={(e) => {
                              const val = e.target.value;
                              const next = staffList.map((s, i) =>
                                i === idx ? { ...s, name_ar: val, name_en: s.name_en || val } : s,
                              );
                              setStaffList(next);
                              setHasChanges(true);
                            }}
                            className="rounded-lg border bg-card p-1.5 text-xs text-navy"
                          />
                          <input
                            type="text"
                            value={st.title_ar}
                            placeholder={ar ? "المنصب / الاختصاص" : "Title / Subject"}
                            onChange={(e) => {
                              const val = e.target.value;
                              const next = staffList.map((s, i) =>
                                i === idx
                                  ? { ...s, title_ar: val, title_en: s.title_en || val }
                                  : s,
                              );
                              setStaffList(next);
                              setHasChanges(true);
                            }}
                            className="rounded-lg border bg-card p-1.5 text-xs text-navy"
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 5: REAL STATS (Only real numbers typed by developer) */}
              {activeTab === "stats" && (
                <div className="space-y-4">
                  <p className="text-xs text-gray-text">
                    {ar
                      ? "أدخل الأرقام الحقيقية فقط (مثل عدد القاعات أو المختبرات). لا يتم عرض أي رقم لم تقم بإدخاله."
                      : "Enter only real values you type in. No generated numbers are ever shown."}
                  </p>
                  {stats.map((st, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-xl border bg-off-white p-3"
                    >
                      <input
                        type="text"
                        value={st.value}
                        placeholder={ar ? "الرقم" : "Value"}
                        onChange={(e) => {
                          const val = e.target.value;
                          const next = stats.map((item, i) =>
                            i === idx ? { ...item, value: val } : item,
                          );
                          setStats(next);
                          setHasChanges(true);
                        }}
                        className="w-24 rounded-lg border bg-card p-1.5 text-center font-bold text-sm text-navy"
                      />
                      <input
                        type="text"
                        value={st.label_ar}
                        placeholder={ar ? "البيان (عربي)" : "Label (Ar)"}
                        onChange={(e) => {
                          const val = e.target.value;
                          const next = stats.map((item, i) =>
                            i === idx
                              ? { ...item, label_ar: val, label_en: item.label_en || val }
                              : item,
                          );
                          setStats(next);
                          setHasChanges(true);
                        }}
                        className="flex-1 rounded-lg border bg-card p-1.5 text-xs text-navy"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const conf = window.confirm(
                            ar ? "هل تريد حذف هذا الرقم الإحصائي؟" : "Delete this statistic?",
                          );
                          if (!conf) return;
                          const next = stats.filter((_, i) => i !== idx);
                          setStats(next);
                          pushSnapshot({ stats: next });
                        }}
                        className="text-destructive p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...stats, { value: "", label_ar: "", label_en: "" }];
                      setStats(next);
                      pushSnapshot({ stats: next });
                    }}
                    className="w-full rounded-xl border-2 border-dashed border-gold py-2.5 text-xs font-bold text-navy hover:bg-off-white"
                  >
                    + {ar ? "إضافة إحصائية حقيقية" : "Add Real Statistic"}
                  </button>
                </div>
              )}

              {/* TAB 6: CUSTOM SECTIONS */}
              {activeTab === "sections" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="text-xs font-bold text-navy">
                      {ar ? "أقسام الصفحة المضافة" : "Custom Page Sections"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next: CustomSectionItem[] = [
                          ...customSections,
                          {
                            id: `sec_${Date.now()}`,
                            title_ar: "",
                            title_en: "",
                            body_ar: "",
                            body_en: "",
                            visible: true,
                          },
                        ];
                        setCustomSections(next);
                        pushSnapshot({ customSections: next });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-navy px-3 py-1.5 text-xs font-bold text-gold hover:bg-gold hover:text-navy"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {ar ? "+ إضافة قسم جديد" : "+ Add Section"}
                    </button>
                  </div>

                  {customSections.length === 0 ? (
                    <p className="rounded-2xl border border-dashed p-6 text-center text-xs text-gray-text">
                      {ar
                        ? "لا توجد أقسام إضافية حالياً. اضغط '+ إضافة قسم جديد' لإضافة قسم مخصص للصفحة."
                        : "No custom sections yet. Click '+ Add Section' to create one."}
                    </p>
                  ) : (
                    customSections.map((cs, idx) => (
                      <div key={cs.id} className="rounded-xl border bg-off-white p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-navy">
                            {ar ? `قسم #${idx + 1}` : `Section #${idx + 1}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const conf = window.confirm(
                                ar ? "هل أنت متأكد من حذف هذا القسم؟" : "Delete this section?",
                              );
                              if (!conf) return;
                              const next = customSections.filter((_, i) => i !== idx);
                              setCustomSections(next);
                              pushSnapshot({ customSections: next });
                            }}
                            className="text-destructive p-1"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={cs.title_ar}
                          placeholder={ar ? "عنوان القسم (عربي)" : "Section Title (Ar)"}
                          onChange={(e) => {
                            const val = e.target.value;
                            const next = customSections.map((item, i) =>
                              i === idx
                                ? { ...item, title_ar: val, title_en: item.title_en || val }
                                : item,
                            );
                            setCustomSections(next);
                            setHasChanges(true);
                          }}
                          className="w-full rounded-lg border bg-card p-2 text-xs text-navy"
                        />
                        <textarea
                          rows={3}
                          value={cs.body_ar}
                          placeholder={ar ? "محتوى القسم…" : "Section body text..."}
                          onChange={(e) => {
                            const val = e.target.value;
                            const next = customSections.map((item, i) =>
                              i === idx
                                ? { ...item, body_ar: val, body_en: item.body_en || val }
                                : item,
                            );
                            setCustomSections(next);
                            setHasChanges(true);
                          }}
                          className="w-full rounded-lg border bg-card p-2 text-xs text-navy"
                        />
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="border-t pt-4 flex items-center justify-between">
              <span className="text-xs text-gray-text">
                {ar
                  ? "تُحفظ التعديلات في قاعدة البيانات وتظهر لكل زائر على أي جهاز."
                  : "All edits persist in the database for every visitor."}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditorModalOpen(false)}
                  className="rounded-xl border px-4 py-2 text-xs font-semibold text-navy hover:bg-off-white"
                >
                  {ar ? "إغلاق النافذة" : "Close"}
                </button>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={saving || uploadingImg}
                  className="rounded-xl bg-navy px-5 py-2 text-xs font-bold text-gold hover:bg-gold hover:text-navy transition-colors disabled:opacity-50"
                >
                  {saving ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? "حفظ التعديلات" : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
