"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

const LAST_ACTIVITY_KEY = "vdm-last-activity-at";
const DEFAULT_IDLE_MINUTES = 15;
const WARNING_BEFORE_MS = 60 * 1000;
const CHECK_INTERVAL_MS = 10 * 1000;

export function IdleSessionGuard({
  timeoutMinutes = DEFAULT_IDLE_MINUTES,
}: {
  timeoutMinutes?: number;
}) {
  const timeoutMs = timeoutMinutes * 60 * 1000;
  const warnedRef = useRef(false);
  const signingOutRef = useRef(false);

  useEffect(() => {
    const readLastActivity = (): number => {
      try {
        const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
        const parsed = raw ? Number(raw) : 0;
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      } catch {
        return 0;
      }
    };

    const writeLastActivity = (ts: number) => {
      try {
        localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
      } catch {
        // Ignore storage restrictions
      }
    };

    async function forceLogout() {
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      try {
        localStorage.removeItem(LAST_ACTIVITY_KEY);
      } catch {
        // Ignore
      }
      try {
        const supabase = createClient();
        await supabase.auth.signOut();
      } catch {
        // Even if signOut network fails, send user back to login
      }
      window.location.replace("/login?reason=timeout");
    }

    // Check on mount in case the tab/browser was left closed past the idle limit
    const now = Date.now();
    const initialLast = readLastActivity();
    if (initialLast > 0 && now - initialLast >= timeoutMs) {
      void forceLogout();
      return;
    }
    writeLastActivity(now);

    let throttleTs = now;
    const handleActivity = () => {
      const t = Date.now();
      if (t - throttleTs < 5000) return;
      throttleTs = t;
      warnedRef.current = false;
      writeLastActivity(t);
    };

    const events: (keyof WindowEventMap)[] = [
      "mousedown",
      "keydown",
      "touchstart",
      "scroll",
      "click",
    ];
    for (const ev of events) {
      window.addEventListener(ev, handleActivity, { passive: true });
    }

    const timer = window.setInterval(() => {
      const last = readLastActivity();
      if (last === 0) return;
      const elapsed = Date.now() - last;
      const remaining = timeoutMs - elapsed;

      if (remaining <= 0) {
        void forceLogout();
        return;
      }

      if (remaining <= WARNING_BEFORE_MS && !warnedRef.current) {
        warnedRef.current = true;
        toast.warning(
          "Sesi Anda akan berakhir dalam 1 menit karena tidak ada aktivitas.",
          { duration: 10000 }
        );
      }
    }, CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      for (const ev of events) {
        window.removeEventListener(ev, handleActivity);
      }
    };
  }, [timeoutMs]);

  return null;
}
