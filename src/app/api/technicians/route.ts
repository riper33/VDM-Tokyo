import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { normalizeNullable } from "@/lib/validation/phase2";
import { TechnicianCreateSchema } from "@/lib/validation/phase4_5";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "technicians.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = TechnicianCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data teknisi tidak lengkap atau tidak valid." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("technicians")
    .insert({
      technician_code: d.technician_code,
      full_name: d.full_name,
      whatsapp_number: d.whatsapp_number,
      work_area: normalizeNullable(d.work_area),
      status: d.status,
      work_schedule: normalizeNullable(d.work_schedule),
      notes: normalizeNullable(d.notes),
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      {
        error:
          error.code === "23505"
            ? "Technician ID sudah terdaftar."
            : error.message,
      },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }

  return NextResponse.json({ technician: data }, { status: 201 });
}
