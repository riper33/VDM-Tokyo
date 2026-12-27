import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { normalizeNullable } from "@/lib/validation/phase2";
import { NetworkDeviceCreateSchema } from "@/lib/validation/phase4_5";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "network.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = NetworkDeviceCreateSchema.safeParse(body);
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
    .from("network_devices")
    .insert({
      device_code: d.device_code,
      hostname: d.hostname,
      ip_address: normalizeNullable(d.ip_address),
      mac_address: normalizeNullable(d.mac_address),
      device_type: d.device_type,
      brand: normalizeNullable(d.brand),
      model: normalizeNullable(d.model),
      location: normalizeNullable(d.location),
      latitude: d.latitude ?? null,
      longitude: d.longitude ?? null,
      parent_device_id: d.parent_device_id ?? null,
      warehouse_item_id: d.warehouse_item_id ?? null,
      status: d.status,
      firmware_version: normalizeNullable(d.firmware_version),
      notes: normalizeNullable(d.notes),
      last_seen_at: d.status === "ONLINE" ? new Date().toISOString() : null,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      {
        error:
          error.code === "23505"
            ? "Device ID sudah digunakan."
            : error.message,
      },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "NETWORK_DEVICE_CREATED",
    entityType: "network_devices",
    entityId: data.id,
    newValue: { device_code: data.device_code, hostname: data.hostname, device_type: data.device_type },
  });

  return NextResponse.json({ device: data }, { status: 201 });
}
