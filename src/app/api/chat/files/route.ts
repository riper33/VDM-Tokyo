import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per file (stored strictly in PostgreSQL DB)
const RETENTION_DAYS = 60; // Auto-delete after 2 months (60 days)
const FILE_KEY_PREFIX = "team_chat_file:";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROOM_KEY_REGEX = /^[a-z0-9][a-z0-9-]{0,48}$/;

interface StoredChatFile {
  id: string;
  room: string;
  name: string;
  mime_type: string;
  size: number;
  data_base64: string;
  uploaded_by: string;
  uploaded_at: string;
  expires_at?: string;
}

const ALLOWED_MIME_PREFIXES = ["image/"];
const ALLOWED_EXACT_MIMES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/x-zip-compressed",
]);

function isAllowedMime(mime: string, fileName: string): boolean {
  const lower = mime.toLowerCase();
  if (ALLOWED_MIME_PREFIXES.some((p) => lower.startsWith(p))) return true;
  if (ALLOWED_EXACT_MIMES.has(lower)) return true;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return [
    "jpg",
    "jpeg",
    "png",
    "gif",
    "webp",
    "pdf",
    "txt",
    "csv",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "ppt",
    "pptx",
    "zip",
  ].includes(ext);
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^\w.\-() ]+/g, "_").slice(0, 120) || "lampiran";
}

export async function GET(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "ID file tidak valid." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("setting_key", `${FILE_KEY_PREFIX}${id}`)
    .maybeSingle();

  const file = data?.value as unknown as StoredChatFile | null;
  if (!file || typeof file.data_base64 !== "string") {
    return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  }

  const uploadedMs = file.uploaded_at ? Date.parse(file.uploaded_at) : NaN;
  const expiresMs = file.expires_at ? Date.parse(file.expires_at) : NaN;
  const cutoffMs = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const isExpired =
    (Number.isFinite(expiresMs) && expiresMs <= Date.now()) ||
    (Number.isFinite(uploadedMs) && uploadedMs <= cutoffMs);

  if (isExpired) {
    await admin
      .from("system_settings")
      .delete()
      .eq("setting_key", `${FILE_KEY_PREFIX}${id}`);
    return NextResponse.json(
      { error: "Lampiran telah dihapus otomatis karena melewati masa simpan 2 bulan." },
      { status: 410 }
    );
  }

  const buffer = Buffer.from(file.data_base64, "base64");
  const safeName = sanitizeFileName(file.name);
  const isInline =
    file.mime_type.startsWith("image/") || file.mime_type === "application/pdf";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": file.mime_type || "application/octet-stream",
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition": `${isInline ? "inline" : "attachment"}; filename="${safeName}"`,
      "Cache-Control": "private, max-age=86400",
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const room = String(formData.get("room") ?? "general").trim();

    if (!ROOM_KEY_REGEX.test(room)) {
      return NextResponse.json({ error: "Room tidak valid." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File wajib dipilih." }, { status: 400 });
    }
    if (file.size <= 0) {
      return NextResponse.json({ error: "File kosong." }, { status: 400 });
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file maksimal 5 MB." },
        { status: 400 }
      );
    }

    const safeName = sanitizeFileName(file.name);
    const mimeType = file.type || "application/octet-stream";
    if (!isAllowedMime(mimeType, safeName)) {
      return NextResponse.json(
        {
          error:
            "Format file tidak didukung. Gunakan foto (JPG/PNG/WEBP/GIF) atau dokumen (PDF/DOC/XLS/CSV/TXT/ZIP).",
        },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    const arrayBuffer = await file.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAtIso = new Date(
      now.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000
    ).toISOString();

    const stored: StoredChatFile = {
      id,
      room,
      name: safeName,
      mime_type: mimeType,
      size: file.size,
      data_base64: base64,
      uploaded_by: session.userId,
      uploaded_at: nowIso,
      expires_at: expiresAtIso,
    };

    const admin = createAdminClient();
    const { error } = await admin.from("system_settings").upsert(
      {
        setting_key: `${FILE_KEY_PREFIX}${id}`,
        category: "team_chat_file",
        description: `Lampiran Team Chat (DB-only, retensi 2 bulan): ${safeName}`,
        is_public: false,
        value: stored as unknown as NonNullable<Json>,
        updated_by: session.userId,
        updated_at: nowIso,
      },
      { onConflict: "setting_key" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      file: {
        id,
        name: safeName,
        mime_type: mimeType,
        size: file.size,
        url: `/api/chat/files?id=${id}`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunggah file." },
      { status: 500 }
    );
  }
}
