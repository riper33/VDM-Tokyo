import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

const ALLOWED_ROOMS = new Set(["general", "admin-remote", "affiliate"]);
const MAX_MESSAGES = 200;

export interface ChatMessage {
  id: string;
  room: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  text: string;
  created_at: string;
}

const SendSchema = z.object({
  room: z.enum(["general", "admin-remote", "affiliate"]),
  text: z.string().trim().min(1, "Pesan tidak boleh kosong.").max(2000),
});

function settingKeyForRoom(room: string): string {
  return `team_chat_room:${room}`;
}

export async function GET(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const room = request.nextUrl.searchParams.get("room") ?? "general";
  if (!ALLOWED_ROOMS.has(room)) {
    return NextResponse.json({ error: "Room tidak valid." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("setting_key", settingKeyForRoom(room))
    .maybeSingle();

  const messages = Array.isArray(data?.value)
    ? (data.value as unknown as ChatMessage[])
    : [];

  return NextResponse.json(
    { room, messages },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = SendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Pesan tidak valid." },
        { status: 400 }
      );
    }

    const { room, text } = parsed.data;
    const key = settingKeyForRoom(room);
    const admin = createAdminClient();

    const { data: existing } = await admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", key)
      .maybeSingle();

    const currentMessages = Array.isArray(existing?.value)
      ? (existing.value as unknown as ChatMessage[])
      : [];

    const newMessage: ChatMessage = {
      id: crypto.randomUUID(),
      room,
      sender_id: session.userId,
      sender_name: session.fullName || session.email,
      sender_role: session.roleName || session.roleCode || "Staff",
      text,
      created_at: new Date().toISOString(),
    };

    const nextMessages = [...currentMessages, newMessage].slice(-MAX_MESSAGES);

    const { error: upsertErr } = await admin.from("system_settings").upsert(
      {
        setting_key: key,
        category: "team_chat",
        description: `Pesan room chat internal: ${room}`,
        is_public: false,
        value: nextMessages as unknown as NonNullable<Json>,
        updated_by: session.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, message: newMessage, messages: nextMessages });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengirim pesan." },
      { status: 500 }
    );
  }
}
