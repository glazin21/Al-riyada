import { getStoredRoleToken } from "./auth";

export function resolveAuthToken(session: { access_token?: string } | null | undefined): string {
  return getStoredRoleToken() || session?.access_token || "";
}

async function compressImageIfNeeded(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });

  if (file.type === "image/svg+xml" || file.size <= 350 * 1024) {
    return { dataUrl: rawUrl, mimeType: file.type || "image/jpeg" };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({ dataUrl: rawUrl, mimeType: file.type || "image/jpeg" });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outMime = file.type === "image/png" ? "image/png" : "image/jpeg";
      resolve({ dataUrl: canvas.toDataURL(outMime, 0.85), mimeType: outMime });
    };
    img.onerror = () => resolve({ dataUrl: rawUrl, mimeType: file.type || "image/jpeg" });
    img.src = rawUrl;
  });
}

export async function uploadQuickImage(file: File, token: string): Promise<string> {
  const { dataUrl, mimeType } = await compressImageIfNeeded(file);
  const res = await fetch("/api/upload-image", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      fileData: dataUrl,
      fileName: file.name,
      mimeType,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.url) {
    throw new Error(json.error || json.error_en || "Image upload failed");
  }
  return json.url as string;
}

export async function saveQuickEdits(payload: Record<string, any>, token: string) {
  const res = await fetch("/api/save-site-edits", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || json.error_en || "Save failed");
  }
  return json;
}

export async function fetchSiteOverrides() {
  const res = await fetch("/api/save-site-edits", {
    cache: "no-store",
  });
  if (!res.ok) return {};
  return res.json().catch(() => ({}));
}

export async function schoolApiGet(
  resource: string,
  params: Record<string, string> = {},
  token?: string,
) {
  const sp = new URLSearchParams({ resource, ...params });
  const res = await fetch(`/api/school-api?${sp.toString()}`, {
    cache: "no-store",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || json.error_en || "Request failed") as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function schoolApiPost(payload: Record<string, any>, token: string) {
  const res = await fetch("/api/school-api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || json.error_en || "Save failed") as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function gradebookApiGet(
  resource: string,
  params: Record<string, string> = {},
  token?: string,
) {
  const sp = new URLSearchParams({ resource, ...params });
  const res = await fetch(`/api/gradebook-api?${sp.toString()}`, {
    cache: "no-store",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || json.error_en || "Request failed") as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function adminSecurityGet(
  resource: string,
  params: Record<string, string> = {},
  token?: string,
) {
  const sp = new URLSearchParams({ resource, ...params });
  const res = await fetch(`/api/admin-security-api?${sp.toString()}`, {
    cache: "no-store",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || json.error_en || "Request failed") as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function adminSecurityPost(payload: Record<string, any>, token: string) {
  const res = await fetch("/api/admin-security-api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || json.error_en || "Save failed") as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function gradebookApiPost(payload: Record<string, any>, token: string) {
  const res = await fetch("/api/gradebook-api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || json.error_en || "Save failed") as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return json;
}
