import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// Visitor forms insert through the publishable key, so row-level security still applies:
// anyone may submit, only the right staff tier can read.
function anonDb() {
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

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const emailRe = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export const submitContact = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => {
    const d = (raw ?? {}) as Record<string, unknown>;
    const out = {
      name: s(d.name, 100),
      email: s(d.email, 200),
      subject: s(d.subject, 200),
      message: s(d.message, 4000),
      website: s(d.website, 200),
    };
    if (out.name.length < 2 || !emailRe.test(out.email) || out.message.length < 10)
      throw new Error("INVALID");
    return out;
  })
  .handler(async ({ data }) => {
    // Honeypot: bots fill the hidden field. Pretend success so they don't retry.
    if (data.website) return { ok: true };
    const { error } = await anonDb()
      .from("contact_messages")
      .insert({ name: data.name, email: data.email, subject: data.subject, message: data.message });
    if (error) {
      console.error("[contact]", error.message);
      throw new Error("FAILED");
    }
    return { ok: true };
  });

const CATEGORIES = ["bullying", "safety", "wellbeing", "other"] as const;

export const submitConcern = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => {
    const d = (raw ?? {}) as Record<string, unknown>;
    const category = CATEGORIES.includes(d.category as (typeof CATEGORIES)[number])
      ? (d.category as string)
      : "other";
    const out = {
      category,
      message: s(d.message, 4000),
      contact: s(d.contact, 200),
      website: s(d.website, 200),
    };
    if (out.message.length < 10) throw new Error("INVALID");
    return out;
  })
  .handler(async ({ data }) => {
    if (data.website) return { ok: true };
    // Anonymous by design: nothing about the sender (account, address, device) is stored.
    const { error } = await anonDb()
      .from("concerns")
      .insert({ category: data.category, message: data.message, contact: data.contact });
    if (error) {
      console.error("[concern]", error.message);
      throw new Error("FAILED");
    }
    return { ok: true };
  });
