import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { normalizeNullable } from "@/lib/validation/phase2";
import { SupplierCreateSchema } from "@/lib/validation/phase4_5";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "warehouse.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = SupplierCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Data supplier tidak valid." }, { status: 400 });
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .insert({
      supplier_code: d.supplier_code,
      name: d.name,
      contact_person: normalizeNullable(d.contact_person),
      phone: normalizeNullable(d.phone),
      email: normalizeNullable(d.email),
      address: normalizeNullable(d.address),
      notes: normalizeNullable(d.notes),
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: error.code === "23505" ? "Kode supplier sudah ada." : error.message },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }

  return NextResponse.json({ supplier: data }, { status: 201 });
}
