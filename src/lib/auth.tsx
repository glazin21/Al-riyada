import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import {
  getLegacyTier,
  getRoleLevel,
  normalizePrimaryRole,
  type ClassRoleAssignment,
  type PrimaryRole,
  type RoleAddon,
} from "@/lib/permissions";

type Role = Database["public"]["Enums"]["app_role"];

const AuthCtx = createContext<{ session: Session | null; ready: boolean }>({
  session: null,
  ready: false,
});

const SESSION_MAX_AGE_MS = 12 * 3600 * 1000; // 12 hours

export function getStoredRoleToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("riyada_verified_role");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.roleToken === "string" &&
      parsed.roleToken.startsWith("rt_") &&
      (!parsed.verifiedAt || Date.now() - parsed.verifiedAt < SESSION_MAX_AGE_MS)
    ) {
      return parsed.roleToken;
    }
  } catch {
    // ignore
  }
  return null;
}

/** Single auth listener for the whole app (see AGENTS.md). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const qc = useQueryClient();

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        setSession(data.session);
      } else if (typeof window !== "undefined") {
        try {
          const verifiedRaw = localStorage.getItem("riyada_verified_role");
          if (verifiedRaw) {
            const parsed = JSON.parse(verifiedRaw);
            const expired =
              parsed.verifiedAt && Date.now() - Number(parsed.verifiedAt) > SESSION_MAX_AGE_MS;
            if (expired || !parsed.roleToken || !String(parsed.roleToken).startsWith("rt_")) {
              localStorage.removeItem("riyada_verified_role");
            } else {
              // Validate the token cryptographically with the server
              const checkRes = await fetch("/api/verify-role", {
                headers: { Authorization: `Bearer ${parsed.roleToken}` },
              }).catch(() => null);

              if (checkRes && checkRes.ok) {
                const checkData = await checkRes.json();
                if (checkData?.verified && checkData?.role) {
                  setSession({
                    access_token: parsed.roleToken,
                    token_type: "bearer",
                    expires_in: 3600 * 12,
                    refresh_token: "server_verified",
                    user: {
                      id: checkData.userId || parsed.userId || "usr_" + checkData.role,
                      app_metadata: {},
                      user_metadata: { first_name: "حساب", last_name: "معتمد" },
                      aud: "authenticated",
                      created_at: new Date().toISOString(),
                      email: checkData.email || parsed.email || "",
                    } as any,
                  });
                } else {
                  localStorage.removeItem("riyada_verified_role");
                }
              }
            }
          }
        } catch {
          // ignore
        }
      }
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) {
        setSession(s);
      } else if (event === "SIGNED_OUT") {
        setSession(null);
      }
      if (event === "SIGNED_OUT") {
        localStorage.removeItem("riyada_verified_role");
        qc.removeQueries({ queryKey: ["me"] });
        void router.invalidate();
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED" ||
        event === "MFA_CHALLENGE_VERIFIED"
      ) {
        void router.invalidate();
        void qc.invalidateQueries({ queryKey: ["me"] });
      }
    });

    // Keep signed-in student & staff accounts freshly synced whenever the user returns to the tab
    const onFocusOrVisible = () => {
      if (document.visibilityState && document.visibilityState !== "visible") return;
      void supabase.auth.getSession().then(({ data: sData }) => {
        if (sData.session) {
          setSession(sData.session);
        }
      });
      void qc.invalidateQueries({ queryKey: ["me"] });
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [router, qc]);

  // Lightweight visibility-aware activity heartbeat (at most once per 60s, only while tab is visible)
  useEffect(() => {
    if (!session?.access_token) return;
    const sendBeat = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const tok = getStoredRoleToken() || session.access_token;
      if (!tok) return;
      void fetch("/api/admin-security-api", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify({ action: "heartbeat" }),
      }).catch(() => null);
    };
    sendBeat();
    const timer = setInterval(sendBeat, 60_000);
    return () => clearInterval(timer);
  }, [session?.access_token]);

  return <AuthCtx.Provider value={{ session, ready }}>{children}</AuthCtx.Provider>;
}

export function useSession() {
  return useContext(AuthCtx);
}

/** Highest tier a user's roles allow, before the two-step verification requirement. */
export function tierFromRoles(roles: Role[]): number {
  let max = 0;
  for (const r of roles) {
    const t = getLegacyTier(r);
    if (t > max) max = t;
  }
  return max || 1;
}

export interface Me {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: Database["public"]["Enums"]["account_status"];
  requestedRole: Role;
  gradeId: string | null;
  classId: string | null;
  role: PrimaryRole | null;
  roles: Role[];
  addons: RoleAddon[];
  classRoles: ClassRoleAssignment[];
  level: number;
  /** Tier the account holds. */
  fullTier: number;
  /** Tier the server grants right now (3+ only after two-step verification). */
  tier: number;
  aal: string | null;
}

export function useMe() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: ["me", uid],
    enabled: !!uid,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async (): Promise<Me | null> => {
      if (!uid) return null;

      let roleList: Role[] = [];
      let addons: RoleAddon[] = [];
      let classRoles: ClassRoleAssignment[] = [];
      let status: Database["public"]["Enums"]["account_status"] = "pending";
      let firstName = "";
      let lastName = "";
      let requestedRole: Role = "student";
      let gradeId: string | null = null;
      let classId: string | null = null;
      let serverTier = 0;
      let serverLevel = 0;
      let currentAal: string | null = null;

      const isServerTokenSession = session?.access_token?.startsWith("rt_");

      if (!isServerTokenSession) {
        const [profile, roles, tier, aal] = await Promise.all([
          supabase
            .from("profiles")
            .select("first_name, last_name, status, requested_role, grade_id, class_id")
            .eq("id", uid)
            .maybeSingle(),
          supabase.from("user_roles").select("role").eq("user_id", uid),
          supabase.rpc("my_tier"),
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        ]);
        roleList = (roles.data ?? []).map((r) => r.role);
        status = profile.data?.status ?? "pending";
        firstName =
          profile.data?.first_name ?? (session?.user?.user_metadata?.first_name as string) ?? "";
        lastName =
          profile.data?.last_name ?? (session?.user?.user_metadata?.last_name as string) ?? "";
        requestedRole = profile.data?.requested_role ?? "student";
        gradeId = profile.data?.grade_id ?? null;
        classId = profile.data?.class_id ?? null;
        if (typeof tier.data === "number") serverTier = tier.data;
        currentAal = aal.data?.currentLevel ?? null;
      }

      // Authoritative server-side verification for BOTH HMAC role tokens AND Supabase JWTs.
      // Prevents tier faking and immediately reflects deleted/revoked roles, add-ons, or class roles.
      const roleToken = getStoredRoleToken();
      const activeToken = roleToken || session?.access_token || "";
      if (activeToken) {
        try {
          const checkRes = await fetch("/api/verify-role", {
            cache: "no-store",
            headers: { Authorization: `Bearer ${activeToken}` },
          });
          if (checkRes.ok) {
            const checkData = await checkRes.json();
            if (checkData?.verified && checkData?.role) {
              const verifiedRole = checkData.role as Role;
              roleList = [verifiedRole];
              addons = Array.isArray(checkData.addons) ? checkData.addons : [];
              classRoles = Array.isArray(checkData.classRoles) ? checkData.classRoles : [];
              status = (checkData.status as Me["status"]) || "approved";
              if (typeof checkData.tier === "number") {
                serverTier = checkData.tier;
              }
              if (typeof checkData.level === "number") {
                serverLevel = checkData.level;
              }
              if (checkData.classId !== undefined && checkData.classId !== null) {
                classId = checkData.classId;
              }
              if (checkData.gradeId !== undefined && checkData.gradeId !== null) {
                gradeId = checkData.gradeId;
              }
            } else {
              // Role was deleted, revoked, or account is still pending/banned
              if (roleToken) {
                localStorage.removeItem("riyada_verified_role");
              }
              if (checkData?.status === "banned") {
                void supabase.auth.signOut();
              }
              roleList = [];
              addons = [];
              classRoles = [];
              serverTier = 0;
              serverLevel = 0;
              status = (checkData?.status as Me["status"]) || "pending";
            }
          } else if (roleToken) {
            localStorage.removeItem("riyada_verified_role");
            roleList = [];
            addons = [];
            classRoles = [];
            serverTier = 0;
            serverLevel = 0;
          }
        } catch {
          // keep DB-verified values if temporarily offline
        }
      }

      // Never allow client-side localStorage overrides to spoof roles or tiers
      const calculatedTier = roleList.length > 0 ? tierFromRoles(roleList) : 0;
      const effectiveTier =
        serverTier > 0 ? Math.min(serverTier, calculatedTier || serverTier) : calculatedTier;
      const primaryRole = roleList.length > 0 ? normalizePrimaryRole(roleList[0]) : null;
      const effectiveLevel = serverLevel || (primaryRole ? getRoleLevel(primaryRole) : 0);

      return {
        id: uid,
        email: session?.user.email ?? "",
        firstName,
        lastName,
        status,
        requestedRole,
        gradeId,
        classId,
        role: primaryRole,
        roles: roleList,
        addons,
        classRoles,
        level: effectiveLevel,
        fullTier: effectiveTier,
        tier: effectiveTier,
        aal: currentAal,
      };
    },
  });
}
