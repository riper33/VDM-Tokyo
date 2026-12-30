import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { TicketsClient, type TicketRow } from "@/components/tickets/tickets-client";
import type { PickedCustomer } from "@/components/customers/customer-picker";

export const dynamic = "force-dynamic";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "tickets.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>tickets.read</code>).
      </div>
    );
  }

  const sp = await searchParams;
  const initialSearch = sp.search?.trim() ?? "";

  const supabase = await createClient();
  const [ticketsRes, techRes, prefilledCustRes] = await Promise.all([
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
      .from("technicians")
      .select("id, technician_code, full_name")
      .is("deleted_at", null)
      .order("full_name"),
    initialSearch
      ? supabase
          .from("customers")
          .select(
            "id, customer_code, full_name, whatsapp_number, package_name, monthly_price, payment_status"
          )
          .is("deleted_at", null)
          .ilike("customer_code", `%${initialSearch.replace(/[%_,]/g, "")}%`)
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return (
    <TicketsClient
      tickets={(ticketsRes.data ?? []) as unknown as TicketRow[]}
      technicians={techRes.data ?? []}
      initialSearch={initialSearch}
      initialCustomer={
        (prefilledCustRes.data as unknown as PickedCustomer | null) ?? null
      }
      canWrite={hasPermission(session, "tickets.write")}
      canUpdateStatus={
        hasPermission(session, "tickets.write") ||
        session.roleCode === "TECHNICIAN"
      }
    />
  );
}
