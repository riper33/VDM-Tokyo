import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { canApproveChanges, loadApprovalRequests } from "@/lib/approvals";
import {
  AuditLogsClient,
  type AuditLogRow,
} from "@/components/audit/audit-logs-client";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  const canApprove = canApproveChanges(session);
  if (!hasPermission(session, "audit.read") && !canApprove) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>audit.read</code>) untuk melihat Audit Logs.
      </div>
    );
  }

  const admin = createAdminClient();
  const [{ data: logs }, approvals] = await Promise.all([
    admin
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    loadApprovalRequests(),
  ]);

  return (
    <AuditLogsClient
      logs={(logs ?? []) as unknown as AuditLogRow[]}
      initialApprovals={approvals}
      canApprove={canApprove}
    />
  );
}
