import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../integrations/supabase/types";
import {
  getLegacyTier,
  getRoleLevel,
  normalizePrimaryRole,
  type ClassRoleAssignment,
  type PrimaryRole,
  type RoleAddon,
} from "./permissions";

export function getEnv(key: string): string {
  try {
    const cfEnv = (globalThis as any).__CF_ENV__?.[key] ?? (globalThis as any).__env__?.[key];
    if (cfEnv) return String(cfEnv).trim();
  } catch {
    // ignore
  }
  return (process.env[key] || "").trim();
}

function getSigningSecret(): string {
  const dev = getEnv("DEVELOPER_CODE");
  const svc = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  const combined = `${dev}|${svc}`;
  if (combined === "|") {
    return "riyada-fallback-ephemeral-" + getEnv("SUPABASE_PUBLISHABLE_KEY");
  }
  return crypto.createHash("sha256").update(combined).digest("hex");
}

export interface VerifiedRolePayload {
  role: PrimaryRole;
  email?: string | undefined;
  userId?: string | undefined;
  iat?: number | undefined;
  exp: number;
}

export function getRoleTier(role: ServerVerifiedUser["role"] | string | null | undefined): number {
  return getLegacyTier(role);
}

export { getRoleLevel };

export interface UserExtendedRoleRecord {
  primaryRole?: PrimaryRole | null;
  addons?: RoleAddon[];
  classRoles?: ClassRoleAssignment[];
  updatedAt?: string;
}

export async function getAllExtendedRoles(
  store: any,
): Promise<Record<string, UserExtendedRoleRecord>> {
  try {
    const raw = (await store.get("user_extended_roles", {
      type: "json",
      consistency: "strong",
    })) as Record<string, UserExtendedRoleRecord> | null;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export async function getUserExtendedRoleRecord(
  store: any,
  userId?: string | null,
  email?: string | null,
): Promise<UserExtendedRoleRecord> {
  if (!userId && !email) return {};
  const map = await getAllExtendedRoles(store);
  const byId = userId ? map[String(userId)] : undefined;
  const emailKey = email ? String(email).trim().toLowerCase() : "";
  const byEmail = emailKey ? map[emailKey] : undefined;
  if (!byId && !byEmail) return {};
  return {
    primaryRole: byId?.primaryRole ?? byEmail?.primaryRole ?? undefined,
    addons: Array.from(new Set([...(byEmail?.addons || []), ...(byId?.addons || [])])),
    classRoles: byId?.classRoles?.length ? byId.classRoles : byEmail?.classRoles || [],
  };
}

export async function saveUserExtendedRoleRecord(
  store: any,
  target: { userId?: string | null; email?: string | null },
  patch: Partial<UserExtendedRoleRecord>,
): Promise<UserExtendedRoleRecord> {
  const map = await getAllExtendedRoles(store);
  const uid = target.userId ? String(target.userId).trim() : "";
  const emailKey = target.email ? String(target.email).trim().toLowerCase() : "";
  const prev = (uid && map[uid]) || (emailKey && map[emailKey]) || {};
  const next: UserExtendedRoleRecord = {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (uid) map[uid] = next;
  if (emailKey) map[emailKey] = next;
  await store.setJSON("user_extended_roles", map);
  return next;
}

export async function clearUserExtendedRoleRecord(
  store: any,
  target: { userId?: string | null; email?: string | null },
): Promise<void> {
  try {
    const map = await getAllExtendedRoles(store);
    const uid = target.userId ? String(target.userId).trim() : "";
    const emailKey = target.email ? String(target.email).trim().toLowerCase() : "";
    if (uid) delete map[uid];
    if (emailKey) delete map[emailKey];
    await store.setJSON("user_extended_roles", map);
  } catch {
    // ignore
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Authoritatively assigns a user's primary role in both Postgres `user_roles` (when enum supports it)
 * and Postgres-backed `user_extended_roles` store so new roles work cleanly before and after enum migration.
 */
export async function syncUserPrimaryRole(
  sb: ReturnType<typeof supabaseServer>,
  store: any,
  target: { userId?: string | null; email?: string | null },
  newRole: PrimaryRole,
  status: "approved" | "pending" | "banned" = "approved",
): Promise<void> {
  const uid = target.userId ? String(target.userId).trim() : "";
  const email = target.email ? String(target.email).trim().toLowerCase() : "";

  await saveUserExtendedRoleRecord(
    store,
    { userId: uid || null, email: email || null },
    {
      primaryRole: newRole,
    },
  );

  if (uid && UUID_RE.test(uid)) {
    await sb.from("user_roles").delete().eq("user_id", uid);
    const { error: insErr } = await sb
      .from("user_roles")
      .insert({ user_id: uid, role: newRole as any });
    if (insErr) {
      // If Postgres app_role enum hasn't been migrated yet for deputy/counselor,
      // store a safe non-escalating legacy row so auth_roles exists without granting extra DB powers.
      const safeFallback = newRole === "deputy" ? "vice_principal" : "student";
      try {
        await sb.from("user_roles").insert({ user_id: uid, role: safeFallback as any });
      } catch {
        // ignore fallback error
      }
    }
    await sb
      .from("profiles")
      .update({ status: status as any })
      .eq("id", uid);
  }
}

export async function recordRoleRevocation(
  store: any,
  target: { userId?: string | null; email?: string | null; deletedRole?: boolean },
): Promise<void> {
  try {
    const revMap =
      ((await store.get("role_revocations", {
        type: "json",
        consistency: "strong",
      })) as Record<string, { revokedAt: number; deletedRole?: boolean }>) || {};
    const entry = { revokedAt: Date.now(), deletedRole: Boolean(target.deletedRole) };
    if (target.userId) revMap[String(target.userId)] = entry;
    if (target.email) revMap[String(target.email).trim().toLowerCase()] = entry;
    await store.setJSON("role_revocations", revMap);
  } catch {
    // non-fatal if store unavailable
  }
}

async function isRoleTokenRevoked(payload: VerifiedRolePayload): Promise<boolean> {
  try {
    const store = getSiteDataStore();
    const revMap = (await store.get("role_revocations", {
      type: "json",
      consistency: "strong",
    })) as Record<string, { revokedAt: number; deletedRole?: boolean }> | null;
    if (!revMap) return false;
    const issuedAt = typeof payload.iat === "number" ? payload.iat : 0;
    const byId = payload.userId ? revMap[String(payload.userId)] : undefined;
    const byEmail = payload.email ? revMap[String(payload.email).trim().toLowerCase()] : undefined;
    const rec = byId || byEmail;
    if (!rec) return false;
    if (rec.revokedAt >= issuedAt) return true;
    return false;
  } catch {
    return false;
  }
}

export function signRoleToken(data: {
  role: VerifiedRolePayload["role"];
  email?: string | undefined;
  userId?: string | undefined;
  ttlMs?: number | undefined;
}): string {
  const now = Date.now();
  const payload: VerifiedRolePayload = {
    role: data.role,
    email: data.email,
    userId: data.userId,
    iat: now,
    exp: now + (data.ttlMs ?? 12 * 3600 * 1000),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");
  return `rt_${payloadB64}.${sig}`;
}

export function verifyRoleToken(token: string | undefined | null): VerifiedRolePayload | null {
  if (!token || typeof token !== "string") return null;
  const clean = token.trim();
  if (!clean.startsWith("rt_")) return null;
  const raw = clean.slice(3);
  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return null;
  const payloadB64 = raw.slice(0, dotIdx);
  const sigB64 = raw.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");

  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as VerifiedRolePayload;
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function makeRoleCookie(token: string, maxAgeSec = 12 * 3600): string {
  return `riyada_role_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function clearRoleCookie(): string {
  return `riyada_role_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) {
      return decodeURIComponent(v.join("="));
    }
  }
  return null;
}

export function supabaseServer(userJwt?: string) {
  const url = getEnv("SUPABASE_URL") || getEnv("VITE_SUPABASE_URL");
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  const pubKey = getEnv("SUPABASE_PUBLISHABLE_KEY") || getEnv("VITE_SUPABASE_PUBLISHABLE_KEY");
  const key = serviceKey || pubKey;

  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (userJwt && !userJwt.startsWith("rt_") && !userJwt.startsWith("verified_")) {
          h.set("Authorization", `Bearer ${userJwt}`);
        } else if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export interface ServerVerifiedUser {
  role: PrimaryRole | null;
  addons?: RoleAddon[];
  classRoles?: ClassRoleAssignment[];
  userId?: string | undefined;
  email?: string | undefined;
  fullName?: string | undefined;
  status?: "approved" | "pending" | "banned" | undefined;
  classId?: string | null | undefined;
  gradeId?: string | null | undefined;
  mutedUntil?: string | null | undefined;
}

async function checkActiveBan(
  userId?: string | null,
  email?: string | null,
): Promise<{ banned: boolean; expiresAt?: string | null }> {
  if (!userId && !email) return { banned: false };
  try {
    const store = getSiteDataStore();
    const bans = (await store.get("user_bans", {
      type: "json",
      consistency: "strong",
    })) as Record<string, any> | null;
    if (!bans) return { banned: false };
    const emailKey = email ? String(email).trim().toLowerCase() : "";
    const rec = (userId && bans[String(userId)]) || (emailKey && bans[emailKey]);
    if (!rec) return { banned: false };
    if (rec.expiresAt && new Date(rec.expiresAt).getTime() <= Date.now()) {
      if (userId) delete bans[String(userId)];
      if (emailKey) delete bans[emailKey];
      await store.setJSON("user_bans", bans);
      if (userId && UUID_RE.test(userId)) {
        try {
          const sb = supabaseServer();
          await sb
            .from("profiles")
            .update({ status: "approved" })
            .eq("id", userId)
            .eq("status", "banned");
        } catch {
          // ignore
        }
      }
      return { banned: false };
    }
    return { banned: true, expiresAt: rec.expiresAt || null };
  } catch {
    return { banned: false };
  }
}

export async function verifyServerRole(
  req: Request,
  body?: Record<string, any>,
): Promise<ServerVerifiedUser> {
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  const cookieToken = parseCookie(req.headers.get("cookie"), "riyada_role_token");
  const store = getSiteDataStore();

  const enrichProfile = async (
    base: ServerVerifiedUser,
    uid?: string,
  ): Promise<ServerVerifiedUser> => {
    const banCheck = await checkActiveBan(uid || base.userId, base.email);
    if (banCheck.banned) {
      return {
        role: null,
        addons: [],
        classRoles: [],
        userId: uid || base.userId,
        email: base.email,
        status: "banned",
      };
    }

    const ext = await getUserExtendedRoleRecord(store, uid || base.userId, base.email);
    let result: ServerVerifiedUser = {
      ...base,
      addons: ext.addons || [],
      classRoles: ext.classRoles || [],
    };

    if (!uid || !UUID_RE.test(uid)) return result;
    try {
      const sb = supabaseServer();
      const { data: profile } = await sb
        .from("profiles")
        .select("first_name, last_name, status, class_id, grade_id, muted_until")
        .eq("id", uid)
        .maybeSingle();
      if (profile) {
        if (profile.status === "banned") {
          return {
            role: null,
            addons: [],
            classRoles: [],
            userId: uid,
            email: base.email,
            status: "banned",
          };
        }
        const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim();
        // Scope student class roles strictly to the student's current classId
        const scopedClassRoles = (result.classRoles || []).filter(
          (cr) => !profile.class_id || cr.classId === profile.class_id,
        );
        result = {
          ...result,
          fullName: fullName || result.fullName || result.email,
          status: (profile.status as ServerVerifiedUser["status"]) || result.status,
          classId: profile.class_id ?? null,
          gradeId: profile.grade_id ?? null,
          mutedUntil: profile.muted_until ?? null,
          classRoles: scopedClassRoles,
        };
      }
    } catch {
      // ignore if profile lookup unavailable
    }
    return result;
  };

  // 1. Check HMAC-signed role token from Authorization header or HttpOnly cookie
  const fromBearer = verifyRoleToken(bearer);
  if (fromBearer) {
    if (await isRoleTokenRevoked(fromBearer)) {
      return {
        role: null,
        addons: [],
        classRoles: [],
        userId: fromBearer.userId,
        email: fromBearer.email,
        status: "pending",
      };
    }
    return enrichProfile(
      {
        role: normalizePrimaryRole(fromBearer.role),
        userId: fromBearer.userId,
        email: fromBearer.email,
        fullName: fromBearer.email,
        status: "approved",
      },
      fromBearer.userId,
    );
  }
  const fromCookie = verifyRoleToken(cookieToken);
  if (fromCookie) {
    if (await isRoleTokenRevoked(fromCookie)) {
      return {
        role: null,
        addons: [],
        classRoles: [],
        userId: fromCookie.userId,
        email: fromCookie.email,
        status: "pending",
      };
    }
    return enrichProfile(
      {
        role: normalizePrimaryRole(fromCookie.role),
        userId: fromCookie.userId,
        email: fromCookie.email,
        fullName: fromCookie.email,
        status: "approved",
      },
      fromCookie.userId,
    );
  }

  // 2. Check hidden Developer code ONLY (fixed TEACHER_CODE and PRINCIPAL_CODE removed)
  const rawDevCode = body ? body["developerCode"] : undefined;
  const codeCandidate = typeof rawDevCode === "string" ? rawDevCode.trim() : "";
  const devCode = getEnv("DEVELOPER_CODE");

  if (codeCandidate && devCode && codeCandidate === devCode) {
    return {
      role: "developer",
      addons: [],
      classRoles: [],
      status: "approved",
      fullName: "Developer",
    };
  }

  // 3. Check real Supabase Auth JWT token against user_roles, user_extended_roles, and profiles
  if (
    bearer &&
    !bearer.startsWith("rt_") &&
    !bearer.startsWith("verified_") &&
    bearer.includes(".")
  ) {
    try {
      const hasService = Boolean(getEnv("SUPABASE_SERVICE_ROLE_KEY"));
      const authSb = hasService ? supabaseServer() : supabaseServer(bearer);
      const dbSb = hasService ? supabaseServer() : supabaseServer(bearer);
      const { data: userData } = await authSb.auth.getUser(bearer);
      const user = userData?.user;
      const uid = user?.id;
      const uEmail = user?.email;
      if (uid) {
        const [{ data: roles }, { data: profile }, ext] = await Promise.all([
          dbSb.from("user_roles").select("role").eq("user_id", uid),
          dbSb
            .from("profiles")
            .select(
              "first_name, last_name, status, requested_role, class_id, grade_id, muted_until",
            )
            .eq("id", uid)
            .maybeSingle(),
          getUserExtendedRoleRecord(store, uid, uEmail),
        ]);

        const banCheck = await checkActiveBan(uid, uEmail);
        if (banCheck.banned || profile?.status === "banned") {
          return {
            role: null,
            addons: [],
            classRoles: [],
            userId: uid,
            email: uEmail,
            status: "banned",
          };
        }

        const metaFirst = String(user?.user_metadata?.first_name || "").trim();
        const metaLast = String(user?.user_metadata?.last_name || "").trim();
        const fullName =
          [profile?.first_name || metaFirst, profile?.last_name || metaLast]
            .filter(Boolean)
            .join(" ")
            .trim() ||
          uEmail ||
          "";

        const list = (roles || [])
          .map((r) => normalizePrimaryRole(String(r.role)))
          .filter(Boolean) as PrimaryRole[];

        let resolvedRole: PrimaryRole | null = null;
        if (ext.primaryRole) {
          resolvedRole = normalizePrimaryRole(ext.primaryRole);
        } else if (list.length > 0) {
          list.sort((a, b) => getRoleLevel(b) - getRoleLevel(a));
          resolvedRole = list[0];
        } else if (user?.email_confirmed_at && profile?.status === "approved") {
          // SECURITY: Never grant elevated staff/principal/deputy/developer roles from requested_role!
          resolvedRole = profile.requested_role === "parent" ? "parent" : "student";
        }

        const hasAssignedRole = list.length > 0 || Boolean(ext.primaryRole);
        const effectiveStatus: ServerVerifiedUser["status"] =
          hasAssignedRole && (!profile || profile.status === "pending")
            ? "approved"
            : (profile?.status as ServerVerifiedUser["status"]) || "pending";

        if (!user?.email_confirmed_at && !hasAssignedRole) {
          return {
            role: null,
            addons: [],
            classRoles: [],
            userId: uid,
            email: uEmail,
            fullName,
            status: "pending",
            classId: profile?.class_id ?? null,
            gradeId: profile?.grade_id ?? null,
            mutedUntil: profile?.muted_until ?? null,
          };
        }

        // Student class roles only apply to the student's actual assigned class
        const scopedClassRoles =
          resolvedRole === "student"
            ? (ext.classRoles || []).filter(
                (cr) => profile?.class_id && cr.classId === profile.class_id,
              )
            : [];

        return {
          role: resolvedRole,
          addons: ext.addons || [],
          classRoles: scopedClassRoles,
          userId: uid,
          email: uEmail,
          fullName,
          status: effectiveStatus,
          classId: profile?.class_id ?? null,
          gradeId: profile?.grade_id ?? null,
          mutedUntil: profile?.muted_until ?? null,
        };
      }
    } catch {
      // ignore invalid JWT
    }
  }

  return { role: null, addons: [], classRoles: [] };
}

function makeKvStoreAdapter(kv: any, prefix: string) {
  const k = (key: string) => `${prefix}:${key}`;
  return {
    async get(
      key: string,
      opts?: { type?: "json" | "text" | "arrayBuffer"; consistency?: string },
    ) {
      const type = opts?.type || "text";
      return kv.get(k(key), { type });
    },
    async getWithMetadata(
      key: string,
      opts?: { type?: "json" | "text" | "arrayBuffer"; consistency?: string },
    ) {
      const type = opts?.type || "text";
      const res = await kv.getWithMetadata(k(key), { type });
      if (!res || res.value === null) return null;
      return { data: res.value, metadata: res.metadata || {} };
    },
    async getMetadata(key: string, _opts?: { consistency?: string }) {
      const res = await kv.getWithMetadata(k(key), { type: "text" });
      if (!res || res.value === null) return null;
      return { metadata: res.metadata || {} };
    },
    async set(key: string, data: ArrayBuffer | string, opts?: { metadata?: Record<string, any> }) {
      await kv.put(k(key), data, opts?.metadata ? { metadata: opts.metadata } : undefined);
    },
    async setJSON(key: string, data: unknown, opts?: { metadata?: Record<string, any> }) {
      await kv.put(
        k(key),
        JSON.stringify(data),
        opts?.metadata ? { metadata: opts.metadata } : undefined,
      );
    },
    async delete(key: string) {
      await kv.delete(k(key));
    },
  };
}

function makeSupabaseDataStore(kvFallback?: any) {
  const sb = supabaseServer();
  const dbKey = (key: string) => `kv:${key}`;
  return {
    async get(
      key: string,
      opts?: { type?: "json" | "text" | "arrayBuffer"; consistency?: string },
    ) {
      const { data, error } = await sb
        .from("site_settings")
        .select("value")
        .eq("key", dbKey(key))
        .maybeSingle();
      if (!error && data && data.value !== undefined && data.value !== null) {
        if (opts?.type === "text") {
          return typeof data.value === "string" ? data.value : JSON.stringify(data.value);
        }
        return data.value as any;
      }
      if (kvFallback) {
        return kvFallback.get(key, opts);
      }
      return null;
    },
    async getWithMetadata(
      key: string,
      opts?: { type?: "json" | "text" | "arrayBuffer"; consistency?: string },
    ) {
      const val = await this.get(key, opts);
      if (val === null || val === undefined) return null;
      return { data: val, metadata: {} };
    },
    async getMetadata(key: string, _opts?: { consistency?: string }) {
      const val = await this.get(key, { type: "json" });
      if (val === null || val === undefined) return null;
      return { metadata: {} };
    },
    async set(key: string, data: ArrayBuffer | string, opts?: { metadata?: Record<string, any> }) {
      const val = typeof data === "string" ? data : Buffer.from(data).toString("base64");
      const { error } = await sb
        .from("site_settings")
        .upsert(
          { key: dbKey(key), value: val as any, updated_at: new Date().toISOString() },
          { onConflict: "key" },
        );
      if (error) {
        throw new Error(`Database store write failed (${key}): ${error.message}`);
      }
      if (kvFallback) {
        try {
          await kvFallback.set(key, data, opts);
        } catch {
          // ignore secondary cache mirror failure
        }
      }
    },
    async setJSON(key: string, data: unknown, opts?: { metadata?: Record<string, any> }) {
      const { error } = await sb
        .from("site_settings")
        .upsert(
          { key: dbKey(key), value: data as any, updated_at: new Date().toISOString() },
          { onConflict: "key" },
        );
      if (error) {
        throw new Error(`Database store write failed (${key}): ${error.message}`);
      }
      if (kvFallback) {
        try {
          await kvFallback.setJSON(key, data, opts);
        } catch {
          // ignore secondary cache mirror failure
        }
      }
    },
    async delete(key: string) {
      const { error } = await sb.from("site_settings").delete().eq("key", dbKey(key));
      if (error) {
        throw new Error(`Database store delete failed (${key}): ${error.message}`);
      }
      if (kvFallback) {
        try {
          await kvFallback.delete(key);
        } catch {
          // ignore
        }
      }
    },
  };
}

function getSafeStore(name: string) {
  const cfKv = (globalThis as any).__CF_ENV__?.RIYADA_KV ?? (globalThis as any).__env__?.RIYADA_KV;
  const kvAdapter = cfKv ? makeKvStoreAdapter(cfKv, name) : undefined;

  if (
    name === "site-data" &&
    getEnv("SUPABASE_SERVICE_ROLE_KEY") &&
    (getEnv("SUPABASE_URL") || getEnv("VITE_SUPABASE_URL"))
  ) {
    return makeSupabaseDataStore(kvAdapter);
  }
  if (kvAdapter) {
    return kvAdapter;
  }
  throw new Error(
    `Storage backend unavailable for "${name}": configure Cloudflare KV (RIYADA_KV) or Supabase credentials.`,
  );
}

export function getSiteDataStore() {
  return getSafeStore("site-data");
}

export function getSiteMediaStore() {
  return getSafeStore("site-media");
}
