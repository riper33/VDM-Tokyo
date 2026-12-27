import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { getGoogleSheetsEnv, getServerSupabaseSecretKey } from "@/lib/env";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "settings.manage")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>settings.manage</code>) untuk membuka System Settings.
      </div>
    );
  }

  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("system_settings")
    .select("*")
    .order("category", { ascending: true });

  const sheetsEnv = getGoogleSheetsEnv();
  const waConfigured = Boolean(
    process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-navy-900">System Settings</h2>
        <p className="text-sm text-slate-500">
          Kredensial sensitif (API Secret, Service Role Key, Private Key, Access Token) hanya disimpan di environment server dan tidak pernah ditampilkan di frontend.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Supabase Server Secret</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={getServerSupabaseSecretKey() ? "success" : "warning"}>
              {getServerSupabaseSecretKey() ? "CONFIGURED" : "NOT SET"}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Google Sheets API</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={sheetsEnv.isConfigured ? "success" : "warning"}>
              {sheetsEnv.isConfigured ? "CONFIGURED" : "NOT SET"}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">WhatsApp Cloud API</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={waConfigured ? "success" : "info"}>
              {waConfigured ? "CONFIGURED" : "PHASE 3 / NOT SET"}
            </Badge>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Konfigurasi Non-Rahasia (Database)</CardTitle>
          <CardDescription>Pengaturan operasional yang tersimpan di tabel system_settings.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(settings ?? []).map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-navy-900">{item.setting_key}</p>
                <Badge variant="default">{item.category}</Badge>
              </div>
              {item.description && (
                <p className="mt-1 text-slate-500">{item.description}</p>
              )}
              <pre className="mt-2 overflow-x-auto rounded bg-white p-2 text-[11px] text-slate-700 border border-slate-200">
                {JSON.stringify(item.value, null, 2)}
              </pre>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
