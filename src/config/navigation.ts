export interface NavItem {
  label: string;
  href: string;
  icon:
    | "LayoutDashboard"
    | "Users"
    | "Receipt"
    | "AlertTriangle"
    | "MessageSquare"
    | "Package"
    | "Network"
    | "Wrench"
    | "ClipboardList"
    | "LifeBuoy"
    | "BarChart3"
    | "RefreshCw"
    | "UserCog"
    | "Settings"
    | "ShieldCheck";
  group: "utama" | "keuangan" | "operasional" | "sistem";
  permission?: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: "LayoutDashboard", group: "utama" },
  {
    label: "Customers",
    href: "/customers",
    icon: "Users",
    group: "utama",
    permission: "customers.read",
  },
  {
    label: "Data Synchronization",
    href: "/sync",
    icon: "RefreshCw",
    group: "utama",
    permission: "sync.read",
  },
  {
    label: "Reports & Analytics",
    href: "/reports",
    icon: "BarChart3",
    group: "utama",
    permission: "reports.read",
  },
  {
    label: "WhatsApp Center",
    href: "/whatsapp",
    icon: "MessageSquare",
    group: "keuangan",
    permission: "whatsapp.read",
  },
  {
    label: "Billing & Payments",
    href: "/billing",
    icon: "Receipt",
    group: "keuangan",
    permission: "billing.read",
  },
  {
    label: "Overdue Customers",
    href: "/overdue",
    icon: "AlertTriangle",
    group: "keuangan",
    permission: "billing.read",
  },
  {
    label: "Support Tickets",
    href: "/tickets",
    icon: "LifeBuoy",
    group: "operasional",
    permission: "tickets.read",
  },
  {
    label: "Warehouse",
    href: "/warehouse",
    icon: "Package",
    group: "operasional",
    permission: "warehouse.read",
  },
  {
    label: "Network Devices",
    href: "/network-devices",
    icon: "Network",
    group: "operasional",
    permission: "network.read",
  },
  {
    label: "Technicians",
    href: "/technicians",
    icon: "Wrench",
    group: "operasional",
    permission: "technicians.read",
  },
  {
    label: "Work Orders",
    href: "/work-orders",
    icon: "ClipboardList",
    group: "operasional",
    permission: "technicians.read",
  },
  {
    label: "User Management",
    href: "/users",
    icon: "UserCog",
    group: "sistem",
    permission: "users.manage",
  },
  {
    label: "System Settings",
    href: "/settings",
    icon: "Settings",
    group: "sistem",
    permission: "settings.manage",
  },
  {
    label: "Audit Logs",
    href: "/audit-logs",
    icon: "ShieldCheck",
    group: "sistem",
    permission: "audit.read",
  },
];
