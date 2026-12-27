import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import {
  CustomerCreateSchema,
  normalizeNullable,
} from "@/lib/validation/phase2";

export async function GET(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "customers.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";
  const status = sp.get("status")?.trim() ?? "";
  const area = sp.get("area")?.trim() ?? "";
  const pkg = sp.get("package")?.trim() ?? "";

  const supabase = await createClient();
  let query = supabase
    .from("customers")
    .select("*")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(200);

  if (status) query = query.eq("customer_status", status);
  if (area) query = query.eq("area_zone", area);
  if (pkg) query = query.eq("package_name", pkg);
  if (q) {
    const safeQ = q.replace(/[%_,]/g, "");
    query = query.or(
      `customer_code.ilike.%${safeQ}%,full_name.ilike.%${safeQ}%,whatsapp_number.ilike.%${safeQ}%,odp_odc_code.ilike.%${safeQ}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ customers: data ?? [] });
}

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "customers.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = CustomerCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({
      customer_code: d.customer_code,
      full_name: d.full_name,
      whatsapp_number: d.whatsapp_number,
      installation_address: d.installation_address,
      area_zone: normalizeNullable(d.area_zone),
      latitude: d.latitude ?? null,
      longitude: d.longitude ?? null,
      package_id: d.package_id ?? null,
      package_name: normalizeNullable(d.package_name),
      bandwidth_label: normalizeNullable(d.bandwidth_label),
      monthly_price: d.monthly_price,
      installation_date: normalizeNullable(d.installation_date),
      billing_due_day: d.billing_due_day ?? null,
      next_due_date: normalizeNullable(d.next_due_date),
      customer_status: d.customer_status,
      payment_status: d.payment_status,
      installed_by_technician_id: d.installed_by_technician_id ?? null,
      device_serial_number: normalizeNullable(d.device_serial_number),
      device_mac_address: normalizeNullable(d.device_mac_address),
      ip_address: normalizeNullable(d.ip_address),
      odp_odc_code: normalizeNullable(d.odp_odc_code),
      whatsapp_opt_out: d.whatsapp_opt_out,
      notes: normalizeNullable(d.notes),
      source_system: "APP",
    })
    .select("*")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return NextResponse.json(
      {
        error:
          error.code === "23505"
            ? "Customer ID sudah digunakan."
            : error.message,
      },
      { status }
    );
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "CUSTOMER_CREATED",
    entityType: "customers",
    entityId: data.id,
    newValue: {
      customer_code: data.customer_code,
      full_name: data.full_name,
      monthly_price: data.monthly_price,
    },
  });

  return NextResponse.json({ customer: data }, { status: 201 });
}
