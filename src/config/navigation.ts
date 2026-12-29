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
    | "ShieldCheck"
    | "Truck"
    | "MessagesSquare";
  group: "utama" | "sistem" | "lanjutan";
  permission?: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  // Utama — langsung dipakai dengan 15.056+ data real Google Sheets
  { label: "Dashboard", href: "/", icon: "LayoutDashboard", group: "utama" },
  {
    label: "Customers",
    href: "/customers",
    icon: "Users",
    group: "utama",
    permission: "customers.read",
  },
  {
    label: "Overdue Customers",
    href: "/overdue",
    icon: "AlertTriangle",
    group: "utama",
    permission: "billing.read",
  },
  {
    label: "WhatsApp Center",
    href: "/whatsapp",
    icon: "MessageSquare",
    group: "utama",
    permission: "whatsapp.read",
  },
  {
    label: "Tracking Paket",
    href: "/tracking",
    icon: "Truck",
    group: "utama",
  },
  {
    label: "Team Chat",
    href: "/chat",
    icon: "MessagesSquare",
    group: "utama",
  },
  {
    label: "Reports & Analytics",
    href: "/reports",
    icon: "BarChart3",
    group: "utama",
    permission: "reports.read",
  },
  {
    label: "Data Synchronization",
    href: "/sync",
    icon: "RefreshCw",
    group: "utama",
    permission: "sync.read",
  },

  // Sistem & Hak Akses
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

  // Modul Operasional Lanjutan (opsional bila mulai digunakan)
  {
    label: "Billing & Payments",
    href: "/billing",
    icon: "Receipt",
    group: "lanjutan",
    permission: "billing.read",
  },
  {
    label: "Warehouse",
    href: "/warehouse",
    icon: "Package",
    group: "lanjutan",
    permission: "warehouse.read",
  },
  {
    label: "Network Devices",
    href: "/network-devices",
    icon: "Network",
    group: "lanjutan",
    permission: "network.read",
  },
  {
    label: "Admin Staf",
    href: "/technicians",
    icon: "Wrench",
    group: "lanjutan",
    permission: "technicians.read",
  },
  {
    label: "Work Orders",
    href: "/work-orders",
    icon: "ClipboardList",
    group: "lanjutan",
    permission: "technicians.read",
  },
  {
    label: "Support Tickets",
    href: "/tickets",
    icon: "LifeBuoy",
    group: "lanjutan",
    permission: "tickets.read",
  },
];
