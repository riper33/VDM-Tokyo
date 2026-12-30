import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { createApprovalRequest, requiresApproval } from "@/lib/approvals";
import {
  CustomerUpdateSchema,
  normalizeNullable,
} from "@/lib/validation/phase2";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "customers.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({ customer: data });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "customers.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = CustomerUpdateSchema.safeParse(body);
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

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });
  }

  const d = parsed.data;
  const payload: Record<string, unknown> = {};
  if (d.customer_code !== undefined) {
    payload.customer_code = d.customer_code
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u00A0]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (d.full_name !== undefined) payload.full_name = d.full_name;
  if (d.whatsapp_number !== undefined) payload.whatsapp_number = d.whatsapp_number;
  if (d.installation_address !== undefined) payload.installation_address = d.installation_address;
  if (d.area_zone !== undefined) payload.area_zone = normalizeNullable(d.area_zone);
  if (d.latitude !== undefined) payload.latitude = d.latitude;
  if (d.longitude !== undefined) payload.longitude = d.longitude;
  if (d.package_id !== undefined) payload.package_id = d.package_id;
  if (d.package_name !== undefined) payload.package_name = normalizeNullable(d.package_name);
  if (d.bandwidth_label !== undefined) payload.bandwidth_label = normalizeNullable(d.bandwidth_label);
  if (d.monthly_price !== undefined) payload.monthly_price = d.monthly_price;
  if (d.installation_date !== undefined) payload.installation_date = normalizeNullable(d.installation_date);
  if (d.billing_due_day !== undefined) payload.billing_due_day = d.billing_due_day;
  if (d.next_due_date !== undefined) payload.next_due_date = normalizeNullable(d.next_due_date);
  if (d.customer_status !== undefined) payload.customer_status = d.customer_status;
  if (d.payment_status !== undefined) payload.payment_status = d.payment_status;
  if (d.installed_by_technician_id !== undefined) payload.installed_by_technician_id = d.installed_by_technician_id;
  if (d.device_serial_number !== undefined) payload.device_serial_number = normalizeNullable(d.device_serial_number);
  if (d.device_mac_address !== undefined) payload.device_mac_address = normalizeNullable(d.device_mac_address);
  if (d.ip_address !== undefined) payload.ip_address = normalizeNullable(d.ip_address);
  if (d.odp_odc_code !== undefined) payload.odp_odc_code = normalizeNullable(d.odp_odc_code);
  if (d.whatsapp_opt_out !== undefined) payload.whatsapp_opt_out = d.whatsapp_opt_out;
  if (d.notes !== undefined) payload.notes = normalizeNullable(d.notes);

  if (requiresApproval(session)) {
    const req = await createApprovalRequest({
      request_type: "CUSTOMER_EDIT",
      customer_id: id,
      customer_code: existing.customer_code,
      customer_name: existing.full_name,
      summary: `Perubahan data pelanggan ${existing.full_name} (${existing.customer_code})`,
      payload,
      requested_by_id: session.userId,
      requested_by_name: session.fullName || session.email,
      requested_by_email: session.email,
      requested_by_role: session.roleCode,
    });

    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "APPROVAL_REQUESTED_CUSTOMER_EDIT",
      entityType: "approvals",
      entityId: req.id,
      oldValue: { full_name: existing.full_name, customer_status: existing.customer_status, payment_status: existing.payment_status },
      newValue: payload,
    });

    return NextResponse.json({
      pendingApproval: true,
      approval: req,
      message: "Perubahan data pelanggan dikirim dan menunggu persetujuan Admin Staf.",
    });
  }

  const { data, error } = await supabase
    .from("customers")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "CUSTOMER_UPDATED",
    entityType: "customers",
    entityId: id,
    oldValue: {
      full_name: existing.full_name,
      customer_status: existing.customer_status,
      monthly_price: existing.monthly_price,
    },
    newValue: {
      full_name: data.full_name,
      customer_status: data.customer_status,
      monthly_price: data.monthly_price,
    },
  });

  return NextResponse.json({ customer: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "customers.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("customers")
    .update({
      customer_status: "ARCHIVED",
      deleted_at: new Date().toISOString(),
    })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id, customer_code, full_name")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "CUSTOMER_ARCHIVED",
    entityType: "customers",
    entityId: id,
    oldValue: data,
  });

  return NextResponse.json({ archived: true, id: data.id });
}
