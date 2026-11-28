import { supabaseServer } from "../../src/lib/server-auth";

/**
 * Direct auth helper: public sign-up ALWAYS creates a normal student account (pending verification).
 * Any client-supplied role or legacy roleCode is strictly ignored on the server.
 */
export default async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const { email, password, firstName, lastName, gradeId } = await req.json().catch(() => ({}));

    if (!email || !password) {
      return Response.json({ error: "Email and password are required" }, { status: 400 });
    }

    const sb = supabaseServer();
    let sessionData: any = null;

    const { data: signInData, error: signInErr } = await sb.auth.signInWithPassword({
      email: String(email).trim(),
      password,
    });

    if (!signInErr && signInData.session) {
      // Block banned accounts with one generic error message
      const { data: prof } = await sb
        .from("profiles")
        .select("status")
        .eq("id", signInData.user.id)
        .maybeSingle();
      if (prof?.status === "banned") {
        return Response.json(
          {
            error: "لا يمكن تسجيل الدخول إلى هذا الحساب حالياً.",
            error_en: "This account cannot sign in at this time.",
          },
          { status: 403 },
        );
      }
      sessionData = signInData;
    } else {
      const { data: signUpData, error: signUpErr } = await sb.auth.signUp({
        email: String(email).trim(),
        password,
        options: {
          data: {
            first_name: String(firstName || "").slice(0, 60),
            last_name: String(lastName || "").slice(0, 80),
            // SECURITY: Always force student — ignore any role supplied by client
            requested_role: "student",
            grade_id: gradeId || null,
          },
        },
      });

      if (signUpErr) {
        return Response.json({ error: signUpErr.message }, { status: 400 });
      }
      sessionData = signUpData;
    }

    return Response.json({
      success: true,
      session: sessionData.session,
      user: sessionData.user,
    });
  } catch (err: any) {
    return Response.json({ error: err?.message || "Server error" }, { status: 500 });
  }
};
