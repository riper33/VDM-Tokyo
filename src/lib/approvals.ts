import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

export const APPROVALS_SETTING_KEY = "pending_approval_requests";

export type ApprovalRequestType =
  | "CUSTOMER_EDIT"
  | "PAYMENT_INPUT"
  | "UNIT_EXCHANGE_TICKET";

export interface ApprovalRequestItem {
  id: string;
  request_type: ApprovalRequestType;
  status: "PENDING" | "APPROVED" | "REJECTED";
  customer_id: string | null;
  customer_code: string | null;
  customer_name: string | null;
  summary: string;
  payload: Record<string, unknown>;
  requested_by_id: string;
  requested_by_name: string;
  requested_by_email: string;
  requested_by_role: string | null;
  requested_at: string;
  reviewed_by_id?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
}

const DEFAULT_APPROVER_KEYWORDS = ["ian", "darius", "rini", "steven", "iky"];

export function canApproveChanges(session: {
  roleCode: string | null;
  permissions: string[];
  email: string;
  fullName: string;
}): boolean {
  if (session.roleCode === "SUPER_ADMIN" || session.roleCode === "ADMIN") {
    return true;
  }
  if (session.permissions.includes("approvals.manage")) {
    return true;
  }
  const haystack = `${session.fullName} ${session.email}`.toLowerCase();
  return DEFAULT_APPROVER_KEYWORDS.some((kw) => haystack.includes(kw));
}

export function requiresApproval(session: {
  roleCode: string | null;
  email: string;
  fullName: string;
}): boolean {
  if (session.roleCode === "AFFILIATE_VIEWER") return true;
  const haystack = `${session.fullName} ${session.email}`.toLowerCase();
  return haystack.includes("watiah");
}

export async function loadApprovalRequests(): Promise<ApprovalRequestItem[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("setting_key", APPROVALS_SETTING_KEY)
    .maybeSingle();

  return Array.isArray(data?.value)
    ? (data.value as unknown as ApprovalRequestItem[])
    : [];
}

export async function saveApprovalRequests(
  items: ApprovalRequestItem[],
  updatedBy: string
): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("system_settings").upsert(
    {
      setting_key: APPROVALS_SETTING_KEY,
      category: "approvals",
      description: "Antrean persetujuan perubahan data pelanggan, pembayaran, dan penukaran unit",
      is_public: false,
      value: items.slice(0, 300) as unknown as NonNullable<Json>,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" }
  );
  if (error) throw new Error(error.message);
}

export async function createApprovalRequest(
  item: Omit<ApprovalRequestItem, "id" | "status" | "requested_at">
): Promise<ApprovalRequestItem> {
  const current = await loadApprovalRequests();
  const newItem: ApprovalRequestItem = {
    ...item,
    id: crypto.randomUUID(),
    status: "PENDING",
    requested_at: new Date().toISOString(),
  };
  await saveApprovalRequests([newItem, ...current], item.requested_by_id);
  return newItem;
}
