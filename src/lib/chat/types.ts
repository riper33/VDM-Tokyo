export interface ChatRoomMeta {
  key: string;
  label: string;
  topic: string;
  is_default?: boolean;
  created_by?: string | null;
  created_at?: string;
  unread_count?: number;
  last_message_text?: string | null;
  last_message_sender?: string | null;
  last_message_at?: string | null;
}

export const DEFAULT_CHAT_ROOMS: ChatRoomMeta[] = [
  {
    key: "general",
    label: "Umum",
    topic: "Koordinasi seluruh tim VDM-Tokyo",
    is_default: true,
  },
  {
    key: "admin-remote",
    label: "Admin Remote",
    topic: "Diskusi operasional admin & staf",
    is_default: true,
  },
  {
    key: "affiliate",
    label: "Affiliate & Partner",
    topic: "Komunikasi partner, order, dan komisi",
    is_default: true,
  },
];

export interface ChatAttachment {
  customer_id: string;
  customer_code: string;
  full_name: string;
  package_name: string | null;
  area_zone: string | null;
  customer_status: string;
  payment_status: string;
  tracking_number: string | null;
  sheet_status: string | null;
}

export interface ChatReplyRef {
  id: string;
  sender_name: string;
  text: string;
  created_at?: string;
}

export interface ChatReadReceipt {
  user_id: string;
  name: string;
  last_read_at: string;
}

export interface ChatFileAttachment {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  url: string;
}

export interface ChatMessage {
  id: string;
  room: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  text: string;
  created_at: string;
  reply_to?: ChatReplyRef | null;
  attachments?: ChatAttachment[];
  files?: ChatFileAttachment[];
}
