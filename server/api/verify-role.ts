import {
  clearRoleCookie,
  getEnv,
  getRoleLevel,
  getRoleTier,
  makeRoleCookie,
  signRoleToken,
  supabaseServer,
  verifyServerRole,
} from "../../src/lib/server-auth";

export default async (req: Request) => {
  if (req.method === "GET") {
    const verified = await verifyServerRole(req);
    const hasRole = Boolean(verified.role && verified.status !== "banned");
    const tier = hasRole ? getRoleTier(verified.role) : 0;
    const level = hasRole ? getRoleLevel(verified.role) : 0;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    };
    if (!hasRole) {
      // Clear any stale/revoked HttpOnly role cookie automatically
      headers["Set-Cookie"] = clearRoleCookie();
    }
    return new Response(
      JSON.stringify({
        verified: hasRole,
        role: hasRole ? verified.role : null,
        roles: hasRole && verified.role ? [verified.role] : [],
        addons: hasRole ? verified.addons || [] : [],
        classRoles: hasRole ? verified.classRoles || [] : [],
        tier,
        level,
        status: verified.status || (hasRole ? "approved" : "pending"),
        email: verified.email || null,
        userId: verified.userId || null,
        fullName: verified.fullName || null,
        classId: verified.classId ?? null,
        gradeId: verified.gradeId ?? null,
      }),
      { status: 200, headers },
    );
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const { code, targetRole, userId, email } = await req.json().catch(() => ({}));

    if (!code || !targetRole || (!userId && !email)) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }

    const cleanRole = String(targetRole).toUpperCase().trim();

    // Fixed TEACHER_CODE and PRINCIPAL_CODE have been removed.
    // Only the hidden Developer entry uses DEVELOPER_CODE; teacher/principal roles use time-limited hashed codes.
    if (cleanRole !== "DEVELOPER") {
      return Response.json(
        {
          error: "تم إيقاف الرموز الثابتة. استخدم رمزاً مؤقتاً صادراً من المطور أو المدير.",
          error_en: "Fixed role codes are disabled. Use a time-limited role code.",
        },
        { status: 403 },
      );
    }

    const expectedCode = getEnv("DEVELOPER_CODE");
    if (!expectedCode || String(code).trim() !== expectedCode) {
      return Response.json(
        { error: "الرمز السري غير صحيح.", error_en: "Invalid role code" },
        { status: 403 },
      );
    }

    const dbRole = "developer" as const;

    if (userId) {
      try {
        const sb = supabaseServer();
        await sb
          .from("user_roles")
          .upsert({ user_id: userId, role: dbRole as any }, { onConflict: "user_id,role" });
        await sb
          .from("profiles")
          .update({ status: "approved" as any })
          .eq("id", userId);
      } catch {
        // ignore if RLS blocks publishable key; server-signed roleToken still grants verified access
      }
    }

    const roleToken = signRoleToken({
      role: dbRole,
      email: email || undefined,
      userId: userId || undefined,
    });

    return new Response(
      JSON.stringify({
        success: true,
        role: dbRole,
        verified: true,
        email: email || undefined,
        userId: userId || undefined,
        roleToken,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": makeRoleCookie(roleToken),
        },
      },
    );
  } catch (err: any) {
    return Response.json({ error: err?.message || "Server error" }, { status: 500 });
  }
};
