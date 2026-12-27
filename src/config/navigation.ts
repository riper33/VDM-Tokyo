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
  phase: 1 | 2 | 3 | 4 | 5;
  permission?: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: "LayoutDashboard", phase: 1 },
  {
    label: "Customers",
    href: "/customers",
    icon: "Users",
    phase: 1,
    permission: "customers.read",
  },
  {
    label: "Billing & Payments",
    href: "/billing",
    icon: "Receipt",
    phase: 1,
    permission: "billing.read",
  },
  {
    label: "Overdue Customers",
    href: "/overdue",
    icon: "AlertTriangle",
    phase: 1,
    permission: "billing.read",
  },
  {
    label: "WhatsApp Center",
    href: "/whatsapp",
    icon: "MessageSquare",
    phase: 1,
    permission: "whatsapp.read",
  },
  {
    label: "Warehouse",
    href: "/warehouse",
    icon: "Package",
    phase: 1,
    permission: "warehouse.read",
  },
  {
    label: "Network Devices",
    href: "/network-devices",
    icon: "Network",
    phase: 1,
    permission: "network.read",
  },
  {
    label: "Technicians",
    href: "/technicians",
    icon: "Wrench",
    phase: 1,
    permission: "technicians.read",
  },
  {
    label: "Work Orders",
    href: "/work-orders",
    icon: "ClipboardList",
    phase: 1,
    permission: "technicians.read",
  },
  {
    label: "Support Tickets",
    href: "/tickets",
    icon: "LifeBuoy",
    phase: 1,
    permission: "tickets.read",
  },
  {
    label: "Reports & Analytics",
    href: "/reports",
    icon: "BarChart3",
    phase: 1,
    permission: "reports.read",
  },
  {
    label: "Data Synchronization",
    href: "/sync",
    icon: "RefreshCw",
    phase: 1,
    permission: "sync.read",
  },
  {
    label: "User Management",
    href: "/users",
    icon: "UserCog",
    phase: 1,
    permission: "users.manage",
  },
  {
    label: "System Settings",
    href: "/settings",
    icon: "Settings",
    phase: 1,
    permission: "settings.manage",
  },
  {
    label: "Audit Logs",
    href: "/audit-logs",
    icon: "ShieldCheck",
    phase: 1,
    permission: "audit.read",
  },
];
