import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_CHAT_ROOMS, type ChatRoomMeta } from "@/lib/chat/types";
import type { Json } from "@/types/database";

const ROOMS_SETTING_KEY = "team_chat_rooms";

const CreateRoomSchema = z.object({
  label: z.string().trim().min(2, "Nama room minimal 2 karakter.").max(40),
  topic: z.string().trim().min(2, "Topik room minimal 2 karakter.").max(120),
});

function slugifyRoomKey(label: string): string {
  const base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return base || `room-${Date.now()}`;
}

async function loadAllRooms(): Promise<{ custom: ChatRoomMeta[]; all: ChatRoomMeta[] }> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("setting_key", ROOMS_SETTING_KEY)
    .maybeSingle();

  const custom = Array.isArray(data?.value)
    ? (data.value as unknown as ChatRoomMeta[])
    : [];

  return { custom, all: [...DEFAULT_CHAT_ROOMS, ...custom] };
}

export async function GET() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.roleCode === "STAFF_VIEWER" || session.roleCode === "AFFILIATE_VIEWER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { all } = await loadAllRooms();
  return NextResponse.json(
    { rooms: all },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.roleCode === "STAFF_VIEWER" || session.roleCode === "AFFILIATE_VIEWER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = CreateRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data room tidak valid." },
        { status: 400 }
      );
    }

    const { custom, all } = await loadAllRooms();
    let key = slugifyRoomKey(parsed.data.label);
    if (all.some((r) => r.key === key)) {
      key = `${key}-${Math.floor(Math.random() * 900 + 100)}`;
    }

    const newRoom: ChatRoomMeta = {
      key,
      label: parsed.data.label,
      topic: parsed.data.topic,
      is_default: false,
      created_by: session.fullName || session.email,
      created_at: new Date().toISOString(),
    };

    const nextCustom = [...custom, newRoom];
    const admin = createAdminClient();
    const { error } = await admin.from("system_settings").upsert(
      {
        setting_key: ROOMS_SETTING_KEY,
        category: "team_chat",
        description: "Daftar room diskusi kustom Team Chat",
        is_public: false,
        value: nextCustom as unknown as NonNullable<Json>,
        updated_by: session.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      room: newRoom,
      rooms: [...DEFAULT_CHAT_ROOMS, ...nextCustom],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membuat room." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.roleCode !== "SUPER_ADMIN" && session.roleCode !== "ADMIN") {
      return NextResponse.json(
        { error: "Hanya Admin / Super Admin yang dapat menghapus room." },
        { status: 403 }
      );
    }

    const key = request.nextUrl.searchParams.get("key") ?? "";
    if (!key || DEFAULT_CHAT_ROOMS.some((r) => r.key === key)) {
      return NextResponse.json(
        { error: "Room default tidak dapat dihapus." },
        { status: 400 }
      );
    }

    const { custom } = await loadAllRooms();
    const nextCustom = custom.filter((r) => r.key !== key);
    const admin = createAdminClient();

    await admin.from("system_settings").upsert(
      {
        setting_key: ROOMS_SETTING_KEY,
        category: "team_chat",
        description: "Daftar room diskusi kustom Team Chat",
        is_public: false,
        value: nextCustom as unknown as NonNullable<Json>,
        updated_by: session.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );

    return NextResponse.json({
      ok: true,
      rooms: [...DEFAULT_CHAT_ROOMS, ...nextCustom],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus room." },
      { status: 500 }
    );
  }
}
