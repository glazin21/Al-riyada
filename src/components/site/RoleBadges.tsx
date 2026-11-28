import { Award, Shield, Star, UserCheck } from "lucide-react";
import {
  ADDON_DEFINITIONS,
  CLASS_ROLE_DEFINITIONS,
  formatClassRoleLabel,
  getRoleBadgeClass,
  getRoleLabel,
  normalizePrimaryRole,
  type ClassRoleAssignment,
  type RoleAddon,
} from "@/lib/permissions";

interface RoleBadgesProps {
  role?: string | null;
  addons?: RoleAddon[];
  classRoles?: ClassRoleAssignment[];
  /** Optional single classRole shortcut (e.g. from a chat message) */
  classRole?: ClassRoleAssignment | null;
  ar: boolean;
  /** Compact size for dense chat / table rows */
  compact?: boolean;
  /** Hide default "Student" badge if a classRole badge (Monitor/Rep) already identifies the student */
  preferClassRoleOverStudent?: boolean;
}

export function RoleBadges({
  role,
  addons,
  classRoles,
  classRole,
  ar,
  compact = true,
  preferClassRoleOverStudent = false,
}: RoleBadgesProps) {
  const norm = normalizePrimaryRole(role);
  const effectiveClassRoles: ClassRoleAssignment[] = classRole
    ? [classRole]
    : Array.isArray(classRoles)
      ? classRoles
      : [];
  const hasSupervision = Array.isArray(addons) && addons.includes("supervision");
  const sizeCls = compact ? "px-2 py-0.5 text-[10px] gap-1" : "px-2.5 py-0.5 text-xs gap-1";

  const showPrimary =
    Boolean(norm) &&
    !(preferClassRoleOverStudent && norm === "student" && effectiveClassRoles.length > 0);

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {showPrimary && norm && (
        <span
          className={`inline-flex items-center rounded-full font-bold whitespace-nowrap ${sizeCls} ${getRoleBadgeClass(norm)}`}
        >
          {(norm === "developer" || norm === "deputy" || norm === "principal") && (
            <Shield className="h-3 w-3 shrink-0 text-gold" aria-hidden />
          )}
          {(norm === "teacher" || norm === "counselor") && (
            <UserCheck className="h-3 w-3 shrink-0 text-navy" aria-hidden />
          )}
          {getRoleLabel(norm, ar)}
        </span>
      )}

      {hasSupervision && (
        <span
          className={`inline-flex items-center rounded-full font-bold whitespace-nowrap ${sizeCls} ${ADDON_DEFINITIONS.supervision.badgeClass}`}
        >
          <Star className="h-3 w-3 shrink-0" aria-hidden />
          {ar ? ADDON_DEFINITIONS.supervision.name_ar : ADDON_DEFINITIONS.supervision.name_en}
        </span>
      )}

      {effectiveClassRoles.map((cr) => (
        <span
          key={`${cr.classId}-${cr.role}`}
          className={`inline-flex items-center rounded-full font-bold whitespace-nowrap ${sizeCls} ${CLASS_ROLE_DEFINITIONS[cr.role].badgeClass}`}
        >
          <Award className="h-3 w-3 shrink-0 text-gold" aria-hidden />
          {formatClassRoleLabel(cr, ar)}
        </span>
      ))}
    </span>
  );
}
