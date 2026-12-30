import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { ChatRoomClient } from "@/components/chat/chat-room-client";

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
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("setting_key", "team_chat_room:general")
    .maybeSingle();

  const initialMessages = Array.isArray(data?.value)
    ? (data.value as unknown as {
        id: string;
        room: string;
        sender_id: string;
        sender_name: string;
        sender_role: string;
        text: string;
        created_at: string;
        attachments?: {
          customer_id: string;
          customer_code: string;
          full_name: string;
          package_name: string | null;
          area_zone: string | null;
          customer_status: string;
          payment_status: string;
          tracking_number: string | null;
          sheet_status: string | null;
        }[];
      }[])
    : [];

  return (
    <ChatRoomClient
      currentUserId={session.userId}
      initialRoom="general"
      initialMessages={initialMessages}
    />
  );
}
