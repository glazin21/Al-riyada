export type NavDirection = "forward" | "back" | "fade";

/**
 * Ordered navigation bar positions so clicking a later tab slides forward
 * and clicking an earlier tab slides back (automatically mirrored in RTL via CSS).
 */
const TAB_ORDER: { prefix: string; index: number }[] = [
  { prefix: "/about", index: 1 },
  { prefix: "/grades", index: 2 },
  { prefix: "/classes", index: 2 },
  { prefix: "/subjects", index: 2 },
  { prefix: "/news", index: 3 },
  { prefix: "/events", index: 4 },
  { prefix: "/honor", index: 5 },
  { prefix: "/forum", index: 6 },
  { prefix: "/contact", index: 7 },
  { prefix: "/rules", index: 8 },
  { prefix: "/safety", index: 9 },
  { prefix: "/exams", index: 10 },
  { prefix: "/gallery", index: 11 },
  { prefix: "/staff", index: 12 },
  { prefix: "/concern", index: 13 },
  { prefix: "/privacy", index: 14 },
  { prefix: "/students", index: 15 },
  { prefix: "/account", index: 16 },
  { prefix: "/auth", index: 16 },
];

function stripLangPrefix(pathname: string): string {
  const cleaned = pathname.replace(/^\/(ar|en)(?=\/|$)/, "") || "/";
  return cleaned.length > 1 && cleaned.endsWith("/") ? cleaned.slice(0, -1) : cleaned;
}

export function getTabIndex(pathname: string): number {
  const rest = stripLangPrefix(pathname);
  if (rest === "/" || rest === "") return 0;
  for (const entry of TAB_ORDER) {
    if (rest === entry.prefix || rest.startsWith(`${entry.prefix}/`)) {
      return entry.index;
    }
  }
  return -1;
}

export function computeNavDirection(
  fromPath?: string | null,
  toPath?: string | null,
): NavDirection {
  if (!fromPath || !toPath || fromPath === toPath) return "fade";
  const fromClean = stripLangPrefix(fromPath);
  const toClean = stripLangPrefix(toPath);
  if (fromClean === toClean) return "fade";

  const fromIdx = getTabIndex(fromPath);
  const toIdx = getTabIndex(toPath);

  if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
    return toIdx > fromIdx ? "forward" : "back";
  }

  const fromDepth = fromClean.split("/").filter(Boolean).length;
  const toDepth = toClean.split("/").filter(Boolean).length;
  if (toDepth > fromDepth) return "forward";
  if (toDepth < fromDepth) return "back";
  return "fade";
}

export function applyNavDirection(fromPath?: string | null, toPath?: string | null): NavDirection {
  const dir = computeNavDirection(fromPath, toPath);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.navDir = dir;
  }
  return dir;
}

/**
 * On low-end devices or data-saver mode, disable motion blur during tab transitions
 * while preserving the crisp 60 fps slide + fade.
 */
export function applyLowPerfDetection(): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  const cores = navigator.hardwareConcurrency || 8;
  const memory = (navigator as any).deviceMemory as number | undefined;
  const saveData = Boolean((navigator as any).connection?.saveData);
  const isLowPerf = saveData || cores <= 4 || (typeof memory === "number" && memory <= 4);
  if (isLowPerf) {
    document.documentElement.dataset.lowPerf = "1";
  } else {
    delete document.documentElement.dataset.lowPerf;
  }
}
