import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import {
  BillingClient,
  type InvoiceItem,
  type PaymentItem,
} from "@/components/billing/billing-client";
import type { PickedCustomer } from "@/components/customers/customer-picker";

export const dynamic = "force-dynamic";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "billing.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>billing.read</code>) untuk mengakses
        Billing &amp; Payments.
      </div>
    );
  }

  const sp = await searchParams;
  const initialSearch = sp.search?.trim() ?? "";

  const supabase = await createClient();
  const [invoicesRes, paymentsRes, methodsRes, prefilledCustRes] =
    await Promise.all([
      supabase
        .from("invoices")
        .select(
          `
          id, invoice_number, customer_id, billing_period_start, due_date,
          amount_due, amount_paid, status,
          customers ( id, customer_code, full_name, whatsapp_number )
        `
        )
        .is("deleted_at", null)
        .order("due_date", { ascending: false })
        .limit(200),
      supabase
        .from("payments")
        .select(
          `
          id, payment_number, invoice_id, amount, payment_date,
          reference_number, proof_storage_path, verification_status,
          invoices ( invoice_number ),
          customers ( customer_code, full_name ),
          payment_methods ( name )
        `
        )
        .order("payment_date", { ascending: false })
        .limit(100),
      supabase
        .from("payment_methods")
        .select("id, code, name")
        .eq("is_active", true)
        .order("name"),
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
    <BillingClient
      invoices={(invoicesRes.data ?? []) as unknown as InvoiceItem[]}
      payments={(paymentsRes.data ?? []) as unknown as PaymentItem[]}
      paymentMethods={methodsRes.data ?? []}
      initialSearch={initialSearch}
      initialCustomer={
        (prefilledCustRes.data as unknown as PickedCustomer | null) ?? null
      }
      canWrite={hasPermission(session, "billing.write")}
    />
  );
}
