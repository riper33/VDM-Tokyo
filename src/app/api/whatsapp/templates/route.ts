import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { CreateTemplateSchema } from "@/lib/validation/phase3";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "whatsapp.send")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = CreateTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data template tidak lengkap atau tidak valid." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("whatsapp_templates")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: error.code === "23505" ? "Template code sudah ada." : error.message },
      { status: error.code === "23505" ? 409 : 500 }
    );
  }

  return NextResponse.json({ template: data }, { status: 201 });
}
