import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

const MAX_PROOF_BYTES = 5 * 1024 * 1024; // 5 MB
const KEY_PREFIX = "vdm_proof:";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface StoredProof {
  id: string;
  kind: string;
  name: string;
  mime_type: string;
  size: number;
  data_base64: string;
  uploaded_by: string;
  uploaded_at: string;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^\w.\-() ]+/g, "_").slice(0, 120) || "bukti.jpg";
}

export async function GET(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "ID bukti tidak valid." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("setting_key", `${KEY_PREFIX}${id}`)
    .maybeSingle();

  const proof = data?.value as unknown as StoredProof | null;
  if (!proof || typeof proof.data_base64 !== "string") {
    return NextResponse.json({ error: "Bukti tidak ditemukan." }, { status: 404 });
  }

  const buffer = Buffer.from(proof.data_base64, "base64");
  const safeName = sanitizeFileName(proof.name);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": proof.mime_type || "image/jpeg",
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition": `inline; filename="${safeName}"`,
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
    const kind = String(formData.get("kind") ?? "proof").trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Foto bukti wajib dipilih." }, { status: 400 });
    }
    if (file.size <= 0) {
      return NextResponse.json({ error: "File kosong." }, { status: 400 });
    }
    if (file.size > MAX_PROOF_BYTES) {
      return NextResponse.json(
        { error: "Ukuran foto maksimal 5 MB." },
        { status: 400 }
      );
    }

    const mimeType = file.type || "image/jpeg";
    if (!mimeType.startsWith("image/") && mimeType !== "application/pdf") {
      return NextResponse.json(
        { error: "Hanya mendukung file foto (JPG/PNG/WEBP) atau PDF." },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    const safeName = sanitizeFileName(file.name);
    const arrayBuffer = await file.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const nowIso = new Date().toISOString();

    const stored: StoredProof = {
      id,
      kind,
      name: safeName,
      mime_type: mimeType,
      size: file.size,
      data_base64: base64,
      uploaded_by: session.userId,
      uploaded_at: nowIso,
    };

    const admin = createAdminClient();
    const { error } = await admin.from("system_settings").upsert(
      {
        setting_key: `${KEY_PREFIX}${id}`,
        category: "proof_photo",
        description: `Bukti ${kind}: ${safeName}`,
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
      id,
      name: safeName,
      url: `/api/proofs?id=${id}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunggah bukti." },
      { status: 500 }
    );
  }
}
