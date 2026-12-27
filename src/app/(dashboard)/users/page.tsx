import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "users.manage")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>users.manage</code>) untuk mengelola pengguna.
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, is_active, roles ( code, name )")
      .order("created_at", { ascending: false }),
    supabase.from("roles").select("code, name, description").order("code"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-navy-900">User & Role Management</h2>
        <p className="text-sm text-slate-500">
          Daftar akun operasional VDM-Tokyo beserta 6 role RBAC yang aktif di Supabase.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Role Sistem (RBAC)</CardTitle>
          <CardDescription>Hak akses ditegakkan langsung melalui Row Level Security di PostgreSQL.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(roles ?? []).map((r) => (
            <div key={r.code} className="rounded-lg border border-slate-200 p-3 text-xs">
              <Badge variant="navy">{r.code}</Badge>
              <p className="mt-2 font-semibold text-navy-900">{r.name}</p>
              <p className="mt-0.5 text-slate-500">{r.description}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Pengguna Terdaftar</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {!profiles || profiles.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Belum ada profil pengguna terdaftar.
            </p>
          ) : (
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Nama</th>
                  <th className="py-2.5 pr-4 font-medium">Email</th>
                  <th className="py-2.5 pr-4 font-medium">Role</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profiles.map((p) => {
                  const role = p.roles as { code: string; name: string } | null;
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-4 font-medium">{p.full_name}</td>
                      <td className="py-2.5 pr-4 text-slate-600">{p.email}</td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="info">{role?.name ?? "Belum ditetapkan"}</Badge>
                      </td>
                      <td className="py-2.5">
                        <Badge variant={p.is_active ? "success" : "danger"}>
                          {p.is_active ? "AKTIF" : "NONAKTIF"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
