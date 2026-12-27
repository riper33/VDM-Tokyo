import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/app-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionContext();
  if (!session) {
    redirect("/login");
  }

  return (
    <AppShell
      user={{
        email: session.email,
        fullName: session.fullName,
        roleName: session.roleName,
        roleCode: session.roleCode,
        permissions: session.permissions,
      }}
    >
      {children}
    </AppShell>
  );
}
