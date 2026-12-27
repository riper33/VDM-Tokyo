import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateTimeID } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "audit.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>audit.read</code>) untuk melihat Audit Logs.
      </div>
    );
  }

  const supabase = await createClient();
  const { data: logs } = await supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-navy-900">Audit Logs</h2>
        <p className="text-sm text-slate-500">
          Catatan aktivitas penting: login, perubahan pelanggan, billing, stok, WhatsApp, dan sinkronisasi.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>50 Aktivitas Terbaru</CardTitle>
          <CardDescription>Log bersifat append-only untuk keperluan audit operasional.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {!logs || logs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Belum ada aktivitas audit tercatat.
            </p>
          ) : (
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Waktu</th>
                  <th className="py-2.5 pr-4 font-medium">Aktor</th>
                  <th className="py-2.5 pr-4 font-medium">Aksi</th>
                  <th className="py-2.5 pr-4 font-medium">Entitas</th>
                  <th className="py-2.5 font-medium">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 whitespace-nowrap text-slate-600">
                      {formatDateTimeID(log.created_at)}
                    </td>
                    <td className="py-2.5 pr-4">{log.actor_email ?? "SYSTEM"}</td>
                    <td className="py-2.5 pr-4">
                      <Badge variant="navy">{log.action}</Badge>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 8)}…)` : ""}
                    </td>
                    <td className="py-2.5 text-slate-500">{log.ip_address ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
