import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { TicketsClient, type TicketRow } from "@/components/tickets/tickets-client";

export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "tickets.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>tickets.read</code>).
      </div>
    );
  }

  const supabase = await createClient();
  const [ticketsRes, custRes, techRes] = await Promise.all([
    supabase
      .from("support_tickets")
      .select(
        `
        id, ticket_number, category, priority, status, subject, description,
        resolution_notes, reported_at,
        customers ( customer_code, full_name ),
        technicians ( technician_code, full_name )
      `
      )
      .is("deleted_at", null)
      .order("reported_at", { ascending: false })
      .limit(150),
    supabase
      .from("customers")
      .select("id, customer_code, full_name")
      .is("deleted_at", null)
      .order("customer_code")
      .limit(200),
    supabase
      .from("technicians")
      .select("id, technician_code, full_name")
      .is("deleted_at", null)
      .order("full_name"),
  ]);

  return (
    <TicketsClient
      tickets={(ticketsRes.data ?? []) as unknown as TicketRow[]}
      customers={custRes.data ?? []}
      technicians={techRes.data ?? []}
      canWrite={hasPermission(session, "tickets.write")}
      canUpdateStatus={
        hasPermission(session, "tickets.write") ||
        session.roleCode === "TECHNICIAN"
      }
    />
  );
}
