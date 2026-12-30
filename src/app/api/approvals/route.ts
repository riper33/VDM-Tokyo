import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";
import {
  canApproveChanges,
  loadApprovalRequests,
  saveApprovalRequests,
} from "@/lib/approvals";

const ReviewSchema = z.object({
  id: z.string().uuid(),
  decision: z.enum(["APPROVE", "REJECT"]),
  review_note: z.string().max(300).optional(),
});

export async function GET() {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const items = await loadApprovalRequests();
  const canApprove = canApproveChanges(session);

  return NextResponse.json(
    {
      canApprove,
      requests: canApprove
        ? items
        : items.filter((r) => r.requested_by_id === session.userId),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canApproveChanges(session)) {
    return NextResponse.json(
      {
        error:
          "Anda tidak memiliki izin Approve. Aktifkan switch approvals.manage di User Management / Admin Staf.",
      },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = ReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
      { status: 400 }
    );
  }

  const { id, decision, review_note } = parsed.data;
  const items = await loadApprovalRequests();
  const idx = items.findIndex((r) => r.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Permintaan tidak ditemukan." }, { status: 404 });
  }

  const target = items[idx];
  if (target.status !== "PENDING") {
    return NextResponse.json(
      { error: `Permintaan sudah berstatus ${target.status}.` },
      { status: 409 }
    );
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  if (decision === "APPROVE") {
    if (target.request_type === "CUSTOMER_EDIT" && target.customer_id) {
      const { error } = await admin
        .from("customers")
        .update({
          ...target.payload,
          updated_at: nowIso,
        } as never)
        .eq("id", target.customer_id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    } else if (target.request_type === "PAYMENT_INPUT" && target.customer_id) {
      const p = target.payload as {
        amount_due: number;
        due_date: string;
        mark_paid?: boolean;
        payment_method_label?: string | null;
        reference_number?: string | null;
        notes?: string | null;
        proof_storage_path?: string | null;
      };
      const ym = p.due_date.slice(0, 7).replace("-", "");
      const suffix = String(Math.floor(1000 + Math.random() * 9000));
      const invNum = `INV-VDM-${ym}-${suffix}`;
      const [y, m] = p.due_date.slice(0, 7).split("-").map(Number);
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const markPaid = Boolean(p.mark_paid);

      const { data: inv, error: invErr } = await admin
        .from("invoices")
        .insert({
          invoice_number: invNum,
          customer_id: target.customer_id,
          billing_period_start: `${p.due_date.slice(0, 7)}-01`,
          billing_period_end: `${p.due_date.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`,
          issue_date: nowIso.slice(0, 10),
          due_date: p.due_date,
          amount_due: p.amount_due,
          amount_paid: markPaid ? p.amount_due : 0,
          status: markPaid ? "PAID" : "UNPAID",
          notes: p.notes ?? null,
          created_by: session.userId,
        })
        .select("id")
        .single();

      if (invErr || !inv) {
        return NextResponse.json(
          { error: invErr?.message ?? "Gagal menerapkan invoice." },
          { status: 500 }
        );
      }

      if (markPaid) {
        const noteText = [
          p.payment_method_label ? `Metode: ${p.payment_method_label}` : null,
          p.notes || null,
          `Disetujui dari permintaan ${target.requested_by_name}`,
        ]
          .filter(Boolean)
          .join(" | ");

        await admin.from("payments").insert({
          payment_number: `PAY-VDM-${ym}-${suffix}`,
          invoice_id: inv.id,
          customer_id: target.customer_id,
          amount: p.amount_due,
          payment_date: nowIso,
          reference_number: p.reference_number ?? null,
          proof_storage_path: p.proof_storage_path ?? null,
          notes: noteText,
          verification_status: "VERIFIED",
          verified_by: session.userId,
          verified_at: nowIso,
          created_by: session.userId,
        });

        await admin
          .from("customers")
          .update({ payment_status: "PAID" })
          .eq("id", target.customer_id);
      }
    } else if (target.request_type === "UNIT_EXCHANGE_TICKET") {
      const p = target.payload as {
        category: string;
        priority: string;
        subject: string;
        description: string;
        assigned_technician_id?: string | null;
      };
      const ticketNumber = `TKT-VDM-${Date.now().toString().slice(-8)}`;
      const { error } = await admin.from("support_tickets").insert({
        ticket_number: ticketNumber,
        customer_id: target.customer_id,
        category: p.category,
        priority: p.priority || "HIGH",
        status: "OPEN",
        subject: p.subject,
        description: p.description,
        assigned_technician_id: p.assigned_technician_id ?? null,
        created_by: target.requested_by_id,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }
  }

  items[idx] = {
    ...target,
    status: decision === "APPROVE" ? "APPROVED" : "REJECTED",
    reviewed_by_id: session.userId,
    reviewed_by_name: session.fullName || session.email,
    reviewed_at: nowIso,
    review_note: review_note?.trim() || null,
  };

  await saveApprovalRequests(items, session.userId);

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action:
      decision === "APPROVE"
        ? `APPROVAL_APPROVED_${target.request_type}`
        : `APPROVAL_REJECTED_${target.request_type}`,
    entityType: "approvals",
    entityId: target.id,
    oldValue: { status: "PENDING", requested_by: target.requested_by_name },
    newValue: {
      status: items[idx].status,
      customer_code: target.customer_code,
      summary: target.summary,
      review_note: items[idx].review_note,
    },
  });

  return NextResponse.json({ ok: true, request: items[idx], requests: items });
}
