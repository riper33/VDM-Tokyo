import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface SessionContext {
  userId: string;
  email: string;
  username: string | null;
  fullName: string;
  roleCode: string | null;
  roleName: string | null;
  accountType: "SYSTEM" | "STAFF" | "AFFILIATE";
  accountStatus: "ACTIVE" | "INACTIVE" | "BLOCKED";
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
      username,
      full_name,
      role_id,
      is_active,
      account_type,
      account_status,
      roles (
        id,
        code,
        name
      )
    ` as never
    )
    .eq("id", user.id)
    .maybeSingle();

  const p = profile as {
    id: string;
    email: string;
    username: string | null;
    full_name: string;
    role_id: string | null;
    is_active: boolean;
    account_type?: "SYSTEM" | "STAFF" | "AFFILIATE";
    account_status?: "ACTIVE" | "INACTIVE" | "BLOCKED";
    roles: { id: string; code: string; name: string } | null;
  } | null;

  // Enforce deactivation & blocking immediately on server-side!
  if (p && (!p.is_active || (p.account_status && p.account_status !== "ACTIVE"))) {
    return null;
  }

  const role = p?.roles ?? null;
  const permSet = new Set<string>();

  if (role?.code === "SUPER_ADMIN") {
    const { data: allPerms } = await supabase.from("permissions").select("code");
    (allPerms ?? []).forEach((perm) => permSet.add(perm.code));
  } else if (role?.id) {
    const [{ data: rolePerms }, { data: overrides }] = await Promise.all([
      supabase
        .from("role_permissions")
        .select("permissions ( code )")
        .eq("role_id", role.id),
      supabase
        .from("user_permission_overrides" as never)
        .select("granted, permissions ( code )")
        .eq("user_id", user.id),
    ]);

    (rolePerms ?? []).forEach((rp) => {
      const perm = rp.permissions as { code: string } | null;
      if (perm?.code) permSet.add(perm.code);
    });

    // Apply per-user overrides set by SUPER_ADMIN
    ((overrides ?? []) as unknown as { granted: boolean; permissions: { code: string } | null }[]).forEach(
      (ov) => {
        const code = ov.permissions?.code;
        if (!code) return;
        if (ov.granted) permSet.add(code);
        else permSet.delete(code);
      }
    );
  }

  return {
    userId: user.id,
    email: p?.email ?? user.email ?? "",
    username: p?.username ?? null,
    fullName:
      p?.full_name ??
      (typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : user.email?.split("@")[0] ?? "User"),
    roleCode: role?.code ?? null,
    roleName: role?.name ?? null,
    accountType: p?.account_type ?? "SYSTEM",
    accountStatus: p?.account_status ?? "ACTIVE",
    permissions: Array.from(permSet),
  };
});

export function hasPermission(
  session: SessionContext | null,
  permission: string
): boolean {
  if (!session) return false;
  if (session.accountStatus !== "ACTIVE") return false;
  if (session.roleCode === "SUPER_ADMIN") return true;
  return session.permissions.includes(permission);
}
