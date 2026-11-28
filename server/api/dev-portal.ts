import {
  clearRoleCookie,
  getEnv,
  getSiteDataStore,
  makeRoleCookie,
  signRoleToken,
  supabaseServer,
} from "../../src/lib/server-auth";

interface AttemptRecord {
  count: number;
  lastAttempt: number;
  lockedUntil?: number;
}

const memoryAttempts = new Map<string, AttemptRecord>();
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export default async (req: Request, context?: any) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const clientIp =
    context?.ip ||
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-nf-client-connection-ip") ||
    req.headers.get("client-ip") ||
    "unknown";

  try {
    const body = await req.json().catch(() => ({}));

    if (body?.action === "logout") {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": clearRoleCookie(),
        },
      });
    }

    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const code = typeof body?.code === "string" ? body.code.trim() : "";

    const trackKey = `lockout_${clientIp}_${email}`;
    const now = Date.now();

    let rec = memoryAttempts.get(trackKey);
    try {
      const store = getSiteDataStore();
      const storedRec = (await store.get(trackKey, { type: "json" })) as AttemptRecord | null;
      if (storedRec && (!rec || storedRec.count > rec.count)) {
        rec = storedRec;
      }
    } catch {
      // ignore
    }

    if (rec && rec.lockedUntil && rec.lockedUntil > now) {
      const waitMin = Math.ceil((rec.lockedUntil - now) / 60000);
      return Response.json(
        {
          error: `تم تجاوز عدد المحاولات المسموح بها. يرجى الانتظار ${waitMin} دقيقة.`,
          error_en: `Too many failed attempts. Please wait ${waitMin} minute(s).`,
        },
        { status: 429 },
      );
    }

    const expectedDevCode = getEnv("DEVELOPER_CODE");

    if (!expectedDevCode || !code || code !== expectedDevCode || !email || !email.includes("@")) {
      const currentCount = (rec?.count || 0) + 1;
      const lockedUntil = currentCount >= MAX_ATTEMPTS ? now + LOCKOUT_MS : undefined;
      const updatedRec: AttemptRecord = { count: currentCount, lastAttempt: now, lockedUntil };
      memoryAttempts.set(trackKey, updatedRec);
      try {
        const store = getSiteDataStore();
        await store.setJSON(trackKey, updatedRec);
      } catch {
        // ignore
      }

      return Response.json(
        {
          error: "بيانات الدخول غير صحيحة",
          error_en: "Invalid login credentials",
        },
        { status: 401 },
      );
    }

    memoryAttempts.delete(trackKey);
    try {
      const store = getSiteDataStore();
      await store.delete(trackKey);
    } catch {
      // ignore
    }

    let userId: string | null = null;
    try {
      const sb = supabaseServer();
      const { data: uidData } = await sb.rpc("get_user_id_by_email", { p_email: email });
      if (uidData) {
        userId = uidData;
        await sb
          .from("user_roles")
          .upsert({ user_id: userId, role: "developer" as any }, { onConflict: "user_id,role" });
        await sb
          .from("profiles")
          .update({ status: "approved" as any })
          .eq("id", userId);
      }
    } catch {
      // ignore
    }

    const finalUserId = userId || "dev_" + Buffer.from(email).toString("hex").slice(0, 12);
    const roleToken = signRoleToken({
      role: "developer",
      email,
      userId: finalUserId,
    });

    return new Response(
      JSON.stringify({
        success: true,
        role: "developer",
        email,
        userId: finalUserId,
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
  } catch {
    return Response.json(
      {
        error: "بيانات الدخول غير صحيحة",
        error_en: "Invalid login credentials",
      },
      { status: 401 },
    );
  }
};
