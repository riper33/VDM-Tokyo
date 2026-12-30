import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ChatAttachment, ChatMessage, ChatReadReceipt } from "@/lib/chat/types";
import type { Json } from "@/types/database";

const MAX_MESSAGES = 300;
const ROOM_KEY_REGEX = /^[a-z0-9][a-z0-9-]{0,48}$/;

function readsKeyForRoom(room: string): string {
  return `team_chat_reads:${room}`;
}

function parseReads(raw: unknown): Record<string, ChatReadReceipt> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, ChatReadReceipt>;
}

const SendSchema = z
  .object({
    room: z.string().trim().regex(ROOM_KEY_REGEX, "Room tidak valid."),
    text: z.string().trim().max(2000).default(""),
    reply_to: z
      .object({
        id: z.string().min(1),
        sender_name: z.string().min(1),
        text: z.string(),
        created_at: z.string().optional(),
      })
      .nullable()
      .optional(),
    files: z
      .array(
        z.object({
          id: z.string().uuid(),
          name: z.string().min(1).max(160),
          mime_type: z.string().min(1).max(120),
          size: z.number().int().positive(),
          url: z.string().startsWith("/api/chat/files?id="),
        })
      )
      .max(5)
      .optional(),
  })
  .refine((d) => d.text.length > 0 || (d.files && d.files.length > 0), {
    message: "Pesan atau lampiran tidak boleh kosong.",
  });

function settingKeyForRoom(room: string): string {
  return `team_chat_room:${room}`;
}

function extractReferenceNumbers(text: string): string[] {
  const matches = text.match(/\b\d[\d-]{8,16}\d\b/g) ?? [];
  const cleaned = matches
    .map((m) => m.replace(/[^\d]/g, ""))
    .filter((d) => d.length >= 10 && d.length <= 14);
  return Array.from(new Set(cleaned)).slice(0, 3);
}

export async function GET(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const room = request.nextUrl.searchParams.get("room") ?? "general";
  if (!ROOM_KEY_REGEX.test(room)) {
    return NextResponse.json({ error: "Room tidak valid." }, { status: 400 });
  }

  const admin = createAdminClient();
  const readsKey = readsKeyForRoom(room);
  const [{ data }, { data: readsData }] = await Promise.all([
    admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", settingKeyForRoom(room))
      .maybeSingle(),
    admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", readsKey)
      .maybeSingle(),
  ]);

  const messages = Array.isArray(data?.value)
    ? (data.value as unknown as ChatMessage[])
    : [];

  const reads = parseReads(readsData?.value);
  const latestMsg = messages[messages.length - 1];
  const myRead = reads[session.userId];
  const needsReadUpdate =
    latestMsg &&
    (!myRead || myRead.last_read_at < latestMsg.created_at);

  if (needsReadUpdate) {
    const nowIso = new Date().toISOString();
    reads[session.userId] = {
      user_id: session.userId,
      name: session.fullName || session.email,
      last_read_at: nowIso,
    };
    await admin.from("system_settings").upsert(
      {
        setting_key: readsKey,
        category: "team_chat",
        description: `Tanda baca room chat internal: ${room}`,
        is_public: false,
        value: reads as unknown as NonNullable<Json>,
        updated_by: session.userId,
        updated_at: nowIso,
      },
      { onConflict: "setting_key" }
    );
  }

  return NextResponse.json(
    { room, messages, reads },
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

    const { room, text, reply_to, files } = parsed.data;
    const key = settingKeyForRoom(room);
    const admin = createAdminClient();

    // Auto-detect SMARTPIT or Tracking numbers mentioned in the chat message
    const refs = extractReferenceNumbers(text);
    const attachments: ChatAttachment[] = [];
    const seenCustIds = new Set<string>();

    for (const ref of refs) {
      const { data: found } = await admin
        .from("customers")
        .select(
          "id, customer_code, full_name, package_name, area_zone, customer_status, payment_status, odp_odc_code, notes"
        )
        .is("deleted_at", null)
        .or(
          `customer_code.ilike.%${ref}%,odp_odc_code.ilike.%${ref}%,notes.ilike.%${ref}%`
        )
        .limit(2);

      for (const c of found ?? []) {
        if (seenCustIds.has(c.id)) continue;
        seenCustIds.add(c.id);
        const shipMatch = c.notes?.match(/Pengiriman:\s*([^|]+)/i);
        attachments.push({
          customer_id: c.id,
          customer_code: c.customer_code,
          full_name: c.full_name,
          package_name: c.package_name,
          area_zone: c.area_zone,
          customer_status: c.customer_status,
          payment_status: c.payment_status,
          tracking_number: c.odp_odc_code || (ref.length === 12 ? ref : null),
          sheet_status: shipMatch ? shipMatch[1].trim() : null,
        });
      }
    }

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
      ...(reply_to
        ? {
            reply_to: {
              id: reply_to.id,
              sender_name: reply_to.sender_name,
              text: reply_to.text.slice(0, 140),
              created_at: reply_to.created_at,
            },
          }
        : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
      ...(files && files.length > 0 ? { files } : {}),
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

    const readsKey = readsKeyForRoom(room);
    const { data: readsData } = await admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", readsKey)
      .maybeSingle();
    const reads = parseReads(readsData?.value);
    reads[session.userId] = {
      user_id: session.userId,
      name: session.fullName || session.email,
      last_read_at: newMessage.created_at,
    };
    await admin.from("system_settings").upsert(
      {
        setting_key: readsKey,
        category: "team_chat",
        description: `Tanda baca room chat internal: ${room}`,
        is_public: false,
        value: reads as unknown as NonNullable<Json>,
        updated_by: session.userId,
        updated_at: newMessage.created_at,
      },
      { onConflict: "setting_key" }
    );

    return NextResponse.json({ ok: true, message: newMessage, messages: nextMessages, reads });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengirim pesan." },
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

    const room = request.nextUrl.searchParams.get("room") ?? "";
    const messageId = request.nextUrl.searchParams.get("id") ?? "";
    if (!ROOM_KEY_REGEX.test(room) || !messageId) {
      return NextResponse.json({ error: "Parameter tidak valid." }, { status: 400 });
    }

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

    const target = currentMessages.find((m) => m.id === messageId);
    if (!target) {
      return NextResponse.json({ error: "Pesan tidak ditemukan." }, { status: 404 });
    }

    if (target.sender_id !== session.userId && session.roleCode !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Anda hanya dapat menghapus pesan Anda sendiri." },
        { status: 403 }
      );
    }

    const nextMessages = currentMessages.filter((m) => m.id !== messageId);
    await admin.from("system_settings").upsert(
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

    if (target.files && target.files.length > 0) {
      const fileKeys = target.files.map((f) => `team_chat_file:${f.id}`);
      await admin.from("system_settings").delete().in("setting_key", fileKeys);
    }

    return NextResponse.json({ ok: true, messages: nextMessages });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus pesan." },
      { status: 500 }
    );
  }
}
