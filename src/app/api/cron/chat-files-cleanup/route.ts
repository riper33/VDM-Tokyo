import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ChatMessage } from "@/lib/chat/types";
import type { Json } from "@/types/database";

const RETENTION_DAYS = 60; // 2 bulan
const FILE_KEY_PREFIX = "team_chat_file:";
const ROOM_KEY_PREFIX = "team_chat_room:";

interface StoredChatFileMeta {
  id: string;
  uploaded_at?: string;
  expires_at?: string;
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const admin = createAdminClient();
    const cutoffMs = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const nowMs = Date.now();

    const { data: fileRows, error: listErr } = await admin
      .from("system_settings")
      .select("setting_key, updated_at, value")
      .like("setting_key", `${FILE_KEY_PREFIX}%`);

    if (listErr) {
      return NextResponse.json({ error: listErr.message }, { status: 500 });
    }

    const expiredKeys: string[] = [];
    const expiredIds = new Set<string>();

    for (const row of fileRows ?? []) {
      const meta = row.value as unknown as StoredChatFileMeta | null;
      const expiresMs = meta?.expires_at ? Date.parse(meta.expires_at) : NaN;
      const uploadedMs = meta?.uploaded_at
        ? Date.parse(meta.uploaded_at)
        : row.updated_at
          ? Date.parse(row.updated_at)
          : NaN;

      const isExpired =
        (Number.isFinite(expiresMs) && expiresMs <= nowMs) ||
        (Number.isFinite(uploadedMs) && uploadedMs <= cutoffMs);

      if (isExpired) {
        expiredKeys.push(row.setting_key);
        expiredIds.add(row.setting_key.slice(FILE_KEY_PREFIX.length));
      }
    }

    if (expiredKeys.length > 0) {
      const { error: delErr } = await admin
        .from("system_settings")
        .delete()
        .in("setting_key", expiredKeys);
      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
      }

      // Clean expired file references inside room message arrays
      const { data: roomRows } = await admin
        .from("system_settings")
        .select("setting_key, value")
        .like("setting_key", `${ROOM_KEY_PREFIX}%`);

      for (const roomRow of roomRows ?? []) {
        const msgs = Array.isArray(roomRow.value)
          ? (roomRow.value as unknown as ChatMessage[])
          : [];
        let changed = false;
        const cleaned = msgs.map((m) => {
          if (!m.files || m.files.length === 0) return m;
          const remaining = m.files.filter((f) => !expiredIds.has(f.id));
          if (remaining.length !== m.files.length) {
            changed = true;
            return {
              ...m,
              files: remaining,
              text:
                m.text ||
                "[Lampiran dihapus otomatis setelah 2 bulan]",
            };
          }
          return m;
        });

        if (changed) {
          await admin
            .from("system_settings")
            .update({
              value: cleaned as unknown as NonNullable<Json>,
              updated_at: new Date().toISOString(),
            })
            .eq("setting_key", roomRow.setting_key);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      retentionDays: RETENTION_DAYS,
      scanned: fileRows?.length ?? 0,
      deletedCount: expiredKeys.length,
      executedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cleanup gagal." },
      { status: 500 }
    );
  }
}
