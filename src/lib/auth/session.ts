import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface SessionContext {
  userId: string;
  email: string;
  fullName: string;
  roleCode: string | null;
  roleName: string | null;
  permissions: string[];
}

export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      `
      id,
      email,
      full_name,
      role_id,
      is_active,
      roles (
        id,
        code,
        name
      )
    `
    )
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.roles as
    | { id: string; code: string; name: string }
    | null
    | undefined;

  let permissions: string[] = [];

  if (role?.code === "SUPER_ADMIN") {
    const { data: allPerms } = await supabase.from("permissions").select("code");
    permissions = (allPerms ?? []).map((p) => p.code);
  } else if (role?.id) {
    const { data: rolePerms } = await supabase
      .from("role_permissions")
      .select("permissions ( code )")
      .eq("role_id", role.id);

    permissions = (rolePerms ?? [])
      .map((rp) => {
        const perm = rp.permissions as { code: string } | null;
        return perm?.code ?? null;
      })
      .filter((code): code is string => Boolean(code));
  }

  return {
    userId: user.id,
    email: profile?.email ?? user.email ?? "",
    fullName:
      profile?.full_name ??
      (typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : user.email?.split("@")[0] ?? "User"),
    roleCode: role?.code ?? null,
    roleName: role?.name ?? null,
    permissions,
  };
});

export function hasPermission(
  session: SessionContext | null,
  permission: string
): boolean {
  if (!session) return false;
  if (session.roleCode === "SUPER_ADMIN") return true;
  return session.permissions.includes(permission);
}
