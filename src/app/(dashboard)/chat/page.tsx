import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { ChatRoomClient } from "@/components/chat/chat-room-client";
import {
  DEFAULT_CHAT_ROOMS,
  type ChatMessage,
  type ChatReadReceipt,
  type ChatRoomMeta,
} from "@/lib/chat/types";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (session.roleCode === "STAFF_VIEWER" || session.roleCode === "AFFILIATE_VIEWER") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Akses Team Chat dibatasi untuk peran Anda.
      </div>
    );
  }

  const admin = createAdminClient();
  const [{ data: roomSetting }, { data: msgSetting }, { data: readSetting }] = await Promise.all([
    admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", "team_chat_rooms")
      .maybeSingle(),
    admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", "team_chat_room:general")
      .maybeSingle(),
    admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", "team_chat_reads:general")
      .maybeSingle(),
  ]);

  const customRooms = Array.isArray(roomSetting?.value)
    ? (roomSetting.value as unknown as ChatRoomMeta[])
    : [];

  const initialMessages = Array.isArray(msgSetting?.value)
    ? (msgSetting.value as unknown as ChatMessage[])
    : [];

  const initialReads =
    readSetting?.value &&
    typeof readSetting.value === "object" &&
    !Array.isArray(readSetting.value)
      ? (readSetting.value as unknown as Record<string, ChatReadReceipt>)
      : {};

  return (
    <ChatRoomClient
      currentUserId={session.userId}
      currentRoleCode={session.roleCode}
      initialRooms={[...DEFAULT_CHAT_ROOMS, ...customRooms]}
      initialRoom="general"
      initialMessages={initialMessages}
      initialReads={initialReads}
    />
  );
}
