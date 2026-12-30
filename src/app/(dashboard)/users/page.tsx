import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionContext } from "@/lib/auth/session";
import { UsersClient } from "@/components/users/users-client";
import { ensureApprovalPermissionExists } from "@/lib/approvals";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (session.roleCode !== "SUPER_ADMIN") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Halaman User Management hanya dapat diakses oleh <strong>Super Admin</strong>.
      </div>
    );
  }

  await ensureApprovalPermissionExists();
  const admin = createAdminClient();
  const [{ data: profiles }, { data: roles }, { data: permissions }, { data: authUsersRes }] =
    await Promise.all([
      admin
        .from("profiles")
        .select(
          "id, email, username, full_name, is_active, account_type, account_status, last_login_at, role_id, roles ( id, code, name )" as never
        )
        .order("created_at", { ascending: false }),
      admin.from("roles").select("id, code, name, description").order("code"),
      admin.from("permissions").select("id, code, module, description").order("code"),
      admin.auth.admin.listUsers({ perPage: 200 }),
    ]);

  const lastSignInMap = new Map<string, string | null>();
  for (const au of authUsersRes?.users ?? []) {
    lastSignInMap.set(au.id, au.last_sign_in_at ?? null);
  }

  const normalizedProfiles = (
    (profiles ?? []) as unknown as {
      id: string;
      email: string;
      username: string | null;
      full_name: string;
      is_active: boolean;
      account_type: string;
      account_status: string;
      last_login_at: string | null;
      role_id: string | null;
      roles: { id: string; code: string; name: string } | null;
    }[]
  ).map((p) => ({
    ...p,
    last_login_at: lastSignInMap.get(p.id) ?? p.last_login_at ?? null,
  }));

  return (
    <UsersClient
      initialProfiles={normalizedProfiles}
      roles={roles ?? []}
      permissions={permissions ?? []}
      currentUserId={session.userId}
      currentRoleCode={session.roleCode}
    />
  );
}
