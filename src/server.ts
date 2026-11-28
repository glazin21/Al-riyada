import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import devPortalHandler from "../server/api/dev-portal";
import directAuthHandler from "../server/api/direct-auth";
import forumActionsHandler from "../server/api/forum-actions";
import saveSiteEditsHandler from "../server/api/save-site-edits";
import studentRecordsHandler from "../server/api/student-records";
import uploadImageHandler from "../server/api/upload-image";
import verifyRoleHandler from "../server/api/verify-role";
import schoolApiHandler from "../server/api/school-api";
import gradebookApiHandler from "../server/api/gradebook-api";
import adminSecurityApiHandler from "../server/api/admin-security-api";

const API_ROUTES: Record<string, (req: Request, ctx?: any) => Promise<Response>> = {
  "/api/dev-portal": devPortalHandler,
  "/api/direct-auth": directAuthHandler,
  "/api/forum-actions": forumActionsHandler,
  "/api/save-site-edits": saveSiteEditsHandler,
  "/api/student-records": studentRecordsHandler,
  "/api/upload-image": uploadImageHandler,
  "/api/verify-role": verifyRoleHandler,
  "/api/school-api": schoolApiHandler,
  "/api/gradebook-api": gradebookApiHandler,
  "/api/admin-security-api": adminSecurityApiHandler,
};

// Keep generated auth integrations compatible with the public configuration
// supplied at build time, while preferring explicit server runtime settings.
process.env["SUPABASE_URL"] ||= import.meta.env["VITE_SUPABASE_URL"];
process.env["SUPABASE_PUBLISHABLE_KEY"] ||= import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const resolvedEnv =
      env || (request as any)?.runtime?.cloudflare?.env || (globalThis as any).__env__;
    if (resolvedEnv) {
      (globalThis as any).__CF_ENV__ = resolvedEnv;
    }
    try {
      const url = new URL(request.url);
      const apiHandler = API_ROUTES[url.pathname];
      if (apiHandler) {
        return await apiHandler(request, {
          ip: request.headers.get("cf-connecting-ip") || "unknown",
        });
      }
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
