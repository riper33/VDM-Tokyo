import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { UsersClient } from "@/components/users/users-client";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "users.manage")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>users.manage</code>) untuk mengelola
        pengguna.
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, is_active, role_id, roles ( id, code, name )")
      .order("created_at", { ascending: false }),
    supabase
      .from("roles")
      .select("id, code, name, description")
      .order("code"),
  ]);

  const normalizedProfiles = (profiles ?? []).map((p) => ({
    id: p.id,
    email: p.email,
    full_name: p.full_name,
    is_active: p.is_active,
    role_id: p.role_id,
    roles: p.roles as { id: string; code: string; name: string } | null,
  }));

  return (
    <UsersClient
      initialProfiles={normalizedProfiles}
      roles={roles ?? []}
      currentUserId={session.userId}
      currentRoleCode={session.roleCode}
    />
  );
}
