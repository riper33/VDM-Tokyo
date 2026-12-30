import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { TechniciansClient } from "@/components/technicians/technicians-client";
import { ensureApprovalPermissionExists } from "@/lib/approvals";
import { ADMIN_STAFF_OPTIONS } from "@/lib/utils";

export const dynamic = "force-dynamic";

type StaffMeta = { role_label?: string; role_id?: string | null; email?: string | null };

export default async function TechniciansPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "technicians.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>technicians.read</code>).
      </div>
    );
  }

  await ensureApprovalPermissionExists();
  const supabase = await createClient();
  const admin = createAdminClient();
  const [
    { data: techs },
    { data: orders },
    { data: roleSetting },
    { data: roles },
    { data: permissions },
    { data: rolePerms },
    { data: profiles },
    { data: userOverrides },
    { data: authUsersRes },
  ] = await Promise.all([
    supabase
      .from("technicians")
      .select("id, technician_code, full_name, whatsapp_number, work_area, status, work_schedule")
      .is("deleted_at", null)
      .order("technician_code"),
    supabase.from("work_orders").select("technician_id").is("deleted_at", null),
    admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", "admin_staff_roles")
      .maybeSingle(),
    admin.from("roles").select("id, code, name").order("code"),
    admin.from("permissions").select("id, code, module, description").order("code"),
    admin.from("role_permissions").select("role_id, permission_id"),
    admin
      .from("profiles")
      .select("id, email, full_name, role_id, is_active, account_status, last_login_at, roles ( id, code, name )" as never),
    admin
      .from("user_permission_overrides" as never)
      .select("user_id, permission_id, granted"),
    admin.auth.admin.listUsers({ perPage: 200 }),
  ]);

  const lastSignInMap = new Map<string, string | null>();
  for (const au of authUsersRes?.users ?? []) {
    lastSignInMap.set(au.id, au.last_sign_in_at ?? null);
  }

  const rawMap =
    roleSetting?.value &&
    typeof roleSetting.value === "object" &&
    !Array.isArray(roleSetting.value)
      ? (roleSetting.value as Record<string, string | StaffMeta>)
      : {};

  const getMeta = (code: string): StaffMeta => {
    const entry = rawMap[code];
    if (!entry) return {};
    if (typeof entry === "string") return { role_label: entry };
    return entry;
  };

  const profileList = (profiles ?? []) as unknown as {
    id: string;
    email: string;
    full_name: string;
    role_id: string | null;
    is_active: boolean;
    account_status?: string;
    last_login_at?: string | null;
    roles: { id: string; code: string; name: string } | null;
  }[];

  const profileByEmail = new Map<
    string,
    {
      id: string;
      email: string;
      role_id: string | null;
      role_name: string | null;
      is_active: boolean;
      account_status: string;
      last_login_at: string | null;
    }
  >();
  for (const p of profileList) {
    profileByEmail.set(p.email.toLowerCase(), {
      id: p.id,
      email: p.email,
      role_id: p.role_id,
      role_name: p.roles?.name ?? null,
      is_active: p.is_active,
      account_status: p.account_status ?? (p.is_active ? "ACTIVE" : "INACTIVE"),
      last_login_at: lastSignInMap.get(p.id) ?? p.last_login_at ?? null,
    });
  }

  const rolePermMap: Record<string, string[]> = {};
  for (const rp of rolePerms ?? []) {
    if (!rolePermMap[rp.role_id]) rolePermMap[rp.role_id] = [];
    rolePermMap[rp.role_id].push(rp.permission_id);
  }

  const userOverrideMap: Record<string, Record<string, boolean>> = {};
  for (const ov of (userOverrides ?? []) as unknown as {
    user_id: string;
    permission_id: string;
    granted: boolean;
  }[]) {
    if (!userOverrideMap[ov.user_id]) userOverrideMap[ov.user_id] = {};
    userOverrideMap[ov.user_id][ov.permission_id] = ov.granted;
  }

  const countMap = new Map<string, number>();
  (orders ?? []).forEach((o) => {
    if (o.technician_id) {
      countMap.set(o.technician_id, (countMap.get(o.technician_id) ?? 0) + 1);
    }
  });

  const dbStaff = (techs ?? []).map((t) => {
    const meta = getMeta(t.technician_code);
    const prof = meta.email ? profileByEmail.get(meta.email.toLowerCase()) : undefined;
    return {
      ...t,
      email: meta.email ?? null,
      profile_id: prof?.id ?? null,
      role_id: prof?.role_id ?? meta.role_id ?? null,
      role_label: prof?.role_name ?? meta.role_label ?? "Staff (Read Only)",
      has_login_account: Boolean(prof),
      account_status: prof?.account_status ?? t.status,
      last_login_at: prof?.last_login_at ?? null,
      work_orders_count: countMap.get(t.id) ?? 0,
    };
  });

  const existingCodes = new Set(dbStaff.map((s) => s.technician_code.toUpperCase()));
  const existingNames = new Set(dbStaff.map((s) => s.full_name.trim().toLowerCase()));

  const defaultStaff = ADMIN_STAFF_OPTIONS.map((name, idx) => ({
    name,
    code: `STAF-0${idx + 1}`,
    idx,
  }))
    .filter(
      ({ name, code }) =>
        !existingNames.has(name.toLowerCase()) && !existingCodes.has(code)
    )
    .map(({ name, code, idx }) => {
      const meta = getMeta(code);
      const prof = meta.email ? profileByEmail.get(meta.email.toLowerCase()) : undefined;
      return {
        id: `default-staff-${idx + 1}`,
        technician_code: code,
        full_name: name,
        whatsapp_number: "—",
        work_area: "Japan / Remote Admin",
        status: "ACTIVE",
        work_schedule: "Operasional Harian",
        email: meta.email ?? null,
        role_id: prof?.role_id ?? meta.role_id ?? null,
        role_label: prof?.role_name ?? meta.role_label ?? "Staff (Read Only)",
        has_login_account: Boolean(prof),
        account_status: prof?.account_status ?? "ACTIVE",
        last_login_at: prof?.last_login_at ?? null,
        work_orders_count: 0,
      };
    });

  return (
    <TechniciansClient
      technicians={[...dbStaff, ...defaultStaff]}
      roles={roles ?? []}
      permissions={permissions ?? []}
      rolePermMap={rolePermMap}
      userOverrideMap={userOverrideMap}
      canWrite={
        hasPermission(session, "technicians.write") ||
        session.roleCode === "SUPER_ADMIN"
      }
    />
  );
}
