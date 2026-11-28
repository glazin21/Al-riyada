import crypto from "node:crypto";
import {
  getEnv,
  getSiteMediaStore,
  supabaseServer,
  verifyServerRole,
} from "../../src/lib/server-auth";

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"];
const BUCKET_NAME = "school-media";

export default async (req: Request) => {
  const url = new URL(req.url);

  // GET: Serve uploaded image binary from storage
  if (req.method === "GET") {
    const key = url.searchParams.get("key") || "";
    if (!key || !/^[a-zA-Z0-9._-]+$/.test(key)) {
      return new Response("Invalid media key", { status: 400 });
    }

    try {
      const store = getSiteMediaStore();
      const entry = await store.getWithMetadata(key, {
        type: "arrayBuffer",
        consistency: "strong",
      });
      if (entry === null || !entry.data) {
        return new Response("Image not found", { status: 404 });
      }
      const contentType =
        entry.metadata && typeof entry.metadata.contentType === "string"
          ? entry.metadata.contentType
          : "image/jpeg";

      return new Response(entry.data, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    } catch (err: any) {
      return new Response(err?.message || "Failed to load image", { status: 500 });
    }
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const verified = await verifyServerRole(req, body);

    if (
      verified.role !== "developer" &&
      verified.role !== "deputy" &&
      verified.role !== "principal" &&
      verified.role !== "teacher"
    ) {
      return Response.json(
        {
          error: "غير مصرح لك برفع الصور. يتطلب صلاحية معتمدة من الخادم.",
          error_en: "Unauthorized. Server-verified staff/admin role required.",
        },
        { status: 403 },
      );
    }

    const { fileName, fileData, mimeType } = body;

    if (!fileData || !mimeType || typeof fileData !== "string" || typeof mimeType !== "string") {
      return Response.json(
        { error: "ملف الصورة مطلوب", error_en: "Image file is required." },
        { status: 400 },
      );
    }

    const cleanMime = mimeType.toLowerCase().trim();
    if (!ALLOWED_MIME_TYPES.includes(cleanMime)) {
      return Response.json(
        {
          error: "نوع الملف غير مدعوم. يرجى اختيار صورة JPG, PNG, WEBP, أو SVG.",
          error_en: "Unsupported image format. Allowed: JPG, PNG, WEBP, SVG.",
        },
        { status: 400 },
      );
    }

    const base64Clean = fileData.includes(",") ? fileData.split(",")[1] : fileData;
    const buffer = Buffer.from(base64Clean, "base64");

    if (buffer.byteLength === 0 || buffer.byteLength > MAX_SIZE_BYTES) {
      return Response.json(
        {
          error: "حجم الصورة غير صالح أو يتجاوز الحد الأقصى (5 ميجابايت).",
          error_en: "Image is empty or exceeds the 5MB limit.",
        },
        { status: 400 },
      );
    }

    const ext =
      cleanMime === "image/png"
        ? "png"
        : cleanMime === "image/webp"
          ? "webp"
          : cleanMime === "image/svg+xml"
            ? "svg"
            : "jpg";
    const key = `img_${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;

    // Prefer strongly-consistent Supabase Storage when SUPABASE_SERVICE_ROLE_KEY is configured
    if (
      getEnv("SUPABASE_SERVICE_ROLE_KEY") &&
      (getEnv("SUPABASE_URL") || getEnv("VITE_SUPABASE_URL"))
    ) {
      const sb = supabaseServer();
      const { data: bucketInfo } = await sb.storage.getBucket(BUCKET_NAME);
      if (!bucketInfo) {
        const { error: createErr } = await sb.storage.createBucket(BUCKET_NAME, {
          public: true,
          fileSizeLimit: MAX_SIZE_BYTES,
        });
        if (createErr && !/already exists/i.test(createErr.message)) {
          return Response.json(
            {
              error: `فشل تهيئة حاوية الصور: ${createErr.message}`,
              error_en: `Storage bucket setup failed: ${createErr.message}`,
            },
            { status: 500 },
          );
        }
      }

      const { error: upErr } = await sb.storage.from(BUCKET_NAME).upload(key, buffer, {
        contentType: cleanMime,
        upsert: true,
      });
      if (upErr) {
        return Response.json(
          {
            error: `فشل رفع الصورة إلى التخزين السحابي: ${upErr.message}`,
            error_en: `Supabase Storage upload failed: ${upErr.message}`,
          },
          { status: 500 },
        );
      }

      const { data: pubData } = sb.storage.from(BUCKET_NAME).getPublicUrl(key);
      return Response.json({
        success: true,
        url: pubData.publicUrl,
        key,
        size: buffer.byteLength,
        mimeType: cleanMime,
        fileName: fileName || key,
        storage: "supabase",
      });
    }

    const store = getSiteMediaStore();
    const arrayBuffer = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ) as ArrayBuffer;

    await store.set(key, arrayBuffer, {
      metadata: {
        contentType: cleanMime,
        fileName: String(fileName || key).slice(0, 120),
        uploadedBy: verified.email || verified.userId || "developer",
        uploadedAt: new Date().toISOString(),
      },
    });

    // Verify the image is immediately readable
    const check = await store.getMetadata(key, { consistency: "strong" });
    if (!check) {
      return Response.json(
        {
          error: "تعذر تأكيد حفظ الصورة في وحدة التخزين.",
          error_en: "Could not verify image write to storage.",
        },
        { status: 500 },
      );
    }

    const publicUrl = `/api/upload-image?key=${encodeURIComponent(key)}`;

    return Response.json({
      success: true,
      url: publicUrl,
      key,
      size: buffer.byteLength,
      mimeType: cleanMime,
      fileName: fileName || key,
    });
  } catch (err: any) {
    return Response.json(
      {
        error: err?.message || "فشل معالجة وحفظ الصورة في الخادم.",
        error_en: err?.message || "Failed to process and store image on server.",
      },
      { status: 500 },
    );
  }
};
