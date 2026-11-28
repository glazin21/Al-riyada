import {
  Atom,
  BookOpen,
  Calculator,
  FlaskConical,
  Globe,
  GraduationCap,
  Languages,
  Microscope,
  Monitor,
  Palette,
  Pencil,
  Ruler,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  atom: Atom,
  "book-open": BookOpen,
  calculator: Calculator,
  "flask-conical": FlaskConical,
  globe: Globe,
  "graduation-cap": GraduationCap,
  languages: Languages,
  microscope: Microscope,
  monitor: Monitor,
  palette: Palette,
  pencil: Pencil,
  ruler: Ruler,
};

export const ICON_NAMES = Object.keys(ICONS);

export function iconFor(name: string | null | undefined): LucideIcon {
  return (name && ICONS[name]) || BookOpen;
}
