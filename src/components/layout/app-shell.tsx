"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Receipt,
  AlertTriangle,
  MessageSquare,
  Package,
  Network,
  Wrench,
  ClipboardList,
  LifeBuoy,
  BarChart3,
  RefreshCw,
  UserCog,
  Settings,
  ShieldCheck,
  Truck,
  MessagesSquare,
  Menu,
  X,
  LogOut,
  Wifi,
  Loader2,
} from "lucide-react";
import { SIDEBAR_NAV_ITEMS, type NavItem } from "@/config/navigation";
import { createClient } from "@/lib/supabase/client";
import { ExchangeRateBadge } from "@/components/layout/exchange-rate-badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { IdleSessionGuard } from "@/components/auth/idle-session-guard";
import { AutoSyncWatcher } from "@/components/sync/auto-sync-watcher";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ICON_MAP = {
  LayoutDashboard,
  Users,
  Receipt,
  AlertTriangle,
  MessageSquare,
  Package,
  Network,
  Wrench,
  ClipboardList,
  LifeBuoy,
  BarChart3,
  RefreshCw,
  UserCog,
  Settings,
  ShieldCheck,
  Truck,
  MessagesSquare,
};

interface AppShellProps {
  children: React.ReactNode;
  user: {
    email: string;
    fullName: string;
    roleName: string | null;
    roleCode: string | null;
    permissions: string[];
  };
}

export function AppShell({ children, user }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [chatUnread, setChatUnread] = useState(0);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    async function pollUnread() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/chat/rooms", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const json = await res.json();
        if (typeof json.totalUnread === "number") {
          setChatUnread(json.totalUnread);
        }
      } catch {
        // Ignore transient hiccups
      }
    }

    function handleUnreadEvent(e: Event) {
      const detail = (e as CustomEvent<number>).detail;
      if (typeof detail === "number") setChatUnread(detail);
    }

    void pollUnread();
    const timer = setInterval(pollUnread, 15000);
    window.addEventListener("vdm-chat-unread-updated", handleUnreadEvent);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("vdm-chat-unread-updated", handleUnreadEvent);
    };
  }, []);

  const visibleItems = SIDEBAR_NAV_ITEMS.filter((item) => {
    if (user.roleCode === "SUPER_ADMIN") return true;
    if (item.href === "/audit-logs") {
      return (
        user.roleCode === "STAFF_VIEWER" ||
        user.permissions.includes("approvals.manage") ||
        user.permissions.includes("audit.read")
      );
    }
    if (
      item.hiddenForRoles &&
      user.roleCode &&
      item.hiddenForRoles.includes(user.roleCode)
    ) {
      return false;
    }
    if (!item.permission) return true;
    if (!user.roleCode) return item.href === "/";
    return user.permissions.includes(item.permission);
  });

  async function handleLogout() {
    try {
      localStorage.removeItem("vdm-last-activity-at");
    } catch {
      // Ignore
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    toast.success("Berhasil keluar dari VDM-Tokyo.");
    router.push("/login");
    router.refresh();
  }

  function renderNavLinks(onSelect?: () => void) {
    const groups: { key: NavItem["group"]; label: string }[] = [
      { key: "utama", label: "Operasional Utama" },
      { key: "sistem", label: "Sistem & Akses" },
      { key: "lanjutan", label: "Modul Lanjutan" },
    ];

    return groups.map((group) => {
      const items = visibleItems.filter((item) => item.group === group.key);
      if (items.length === 0) return null;
      return (
        <div key={group.key} className="mb-3">
          <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400/80">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {items.map((item: NavItem) => {
              const Icon = ICON_MAP[item.icon];
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const isPending = pendingHref === item.href && !active;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    if (!active) setPendingHref(item.href);
                    onSelect?.();
                  }}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-electric-500 text-white shadow-sm"
                      : isPending
                        ? "bg-navy-800 text-white"
                        : "text-slate-300 hover:bg-navy-800 hover:text-white"
                  )}
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {(user.roleCode && item.labelByRole?.[user.roleCode]) ?? item.label}
                    </span>
                  </span>
                  {item.href === "/chat" && chatUnread > 0 && !isPending && (
                    <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white shadow-sm">
                      {chatUnread > 99 ? "99+" : chatUnread}
                    </span>
                  )}
                  {isPending && (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-electric-200" />
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      );
    });
  }

  return (
    <div className="flex min-h-screen bg-[#F3F5F9]">
      <IdleSessionGuard timeoutMinutes={15} />
      <AutoSyncWatcher
        enabled={
          user.roleCode === "SUPER_ADMIN" ||
          user.roleCode === "ADMIN" ||
          user.roleCode === "STAFF_VIEWER"
        }
      />
      {/* Desktop Sidebar — sticky viewport height so scrolling content never stretches sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-navy-900 text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-4">
          <img
            src="/logo.jpg"
            alt="Engineer Japan Internet"
            className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-amber-400/70 shadow-sm"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-wide text-white">
              VDM-Tokyo
            </p>
            <p className="truncate text-[10px] font-medium text-amber-300/90">
              Engineer Japan Internet
            </p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {renderNavLinks()}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="mb-3 rounded-lg bg-navy-800/80 p-3">
            <p className="truncate text-xs font-semibold text-white">
              {user.fullName}
            </p>
            <p className="truncate text-[11px] text-slate-400">{user.email}</p>
            <span className="mt-1.5 inline-block rounded-full bg-electric-500/20 px-2 py-0.5 text-[10px] font-semibold text-electric-100">
              {user.roleName ?? "Role belum ditetapkan"}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-navy-800 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-navy-900 text-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
              <div className="flex items-center gap-3">
                <img
                  src="/logo.jpg"
                  alt="Engineer Japan Internet"
                  className="h-9 w-9 rounded-full object-cover ring-2 ring-amber-400/70"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">VDM-Tokyo</p>
                  <p className="text-[10px] text-amber-300/90">
                    Engineer Japan Internet
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-navy-800"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {renderNavLinks(() => setMobileOpen(false))}
            </nav>
            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-navy-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:h-16 sm:px-4 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="shrink-0 rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-navy-900 lg:text-base">
                VDM-Tokyo
                <span className="hidden sm:inline"> · Engineer Japan Internet</span>
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                SIMCARD · Pocket WiFi · Home WiFi — Google Sheets &amp; Supabase
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ExchangeRateBadge />
            <ThemeToggle />
            <span className="hidden rounded-full bg-electric-50 px-3 py-1 text-xs font-medium text-electric-700 md:inline-flex">
              {user.roleName ?? "Pending Role"}
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-x-clip p-3 sm:p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
