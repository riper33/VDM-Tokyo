import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_CHAT_ROOMS,
  type ChatMessage,
  type ChatReadReceipt,
  type ChatRoomMeta,
} from "@/lib/chat/types";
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

async function enrichRoomsWithSummaries(
  rooms: ChatRoomMeta[],
  userId: string
): Promise<{ rooms: ChatRoomMeta[]; totalUnread: number }> {
  if (rooms.length === 0) return { rooms: [], totalUnread: 0 };

  const admin = createAdminClient();
  const keys = rooms.flatMap((r) => [
    `team_chat_room:${r.key}`,
    `team_chat_reads:${r.key}`,
  ]);

  const { data: rows } = await admin
    .from("system_settings")
    .select("setting_key, value")
    .in("setting_key", keys);

  const byKey = new Map<string, unknown>();
  for (const row of rows ?? []) {
    byKey.set(row.setting_key, row.value);
  }

  let totalUnread = 0;
  const enriched = rooms.map((r) => {
    const rawMsgs = byKey.get(`team_chat_room:${r.key}`);
    const msgs = Array.isArray(rawMsgs) ? (rawMsgs as ChatMessage[]) : [];
    const rawReads = byKey.get(`team_chat_reads:${r.key}`);
    const reads =
      rawReads && typeof rawReads === "object" && !Array.isArray(rawReads)
        ? (rawReads as Record<string, ChatReadReceipt>)
        : {};

    const myLastRead = reads[userId]?.last_read_at ?? "";
    const unreadCount = msgs.filter(
      (m) => m.sender_id !== userId && (!myLastRead || m.created_at > myLastRead)
    ).length;

    totalUnread += unreadCount;
    const latest = msgs[msgs.length - 1];

    return {
      ...r,
      unread_count: unreadCount,
      last_message_text: latest ? latest.text.slice(0, 80) : null,
      last_message_sender: latest
        ? latest.sender_id === userId
          ? "Anda"
          : latest.sender_name
        : null,
      last_message_at: latest ? latest.created_at : null,
    };
  });

  return { rooms: enriched, totalUnread };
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
  const { rooms, totalUnread } = await enrichRoomsWithSummaries(all, session.userId);
  return NextResponse.json(
    { rooms, totalUnread },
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

    const { rooms, totalUnread } = await enrichRoomsWithSummaries(
      [...DEFAULT_CHAT_ROOMS, ...nextCustom],
      session.userId
    );

    return NextResponse.json({
      ok: true,
      room: newRoom,
      rooms,
      totalUnread,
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

    const { rooms, totalUnread } = await enrichRoomsWithSummaries(
      [...DEFAULT_CHAT_ROOMS, ...nextCustom],
      session.userId
    );

    return NextResponse.json({ ok: true, rooms, totalUnread });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus room." },
      { status: 500 }
    );
  }
}
