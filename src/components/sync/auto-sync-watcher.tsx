"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

const AUTO_SYNC_INTERVAL_MS = 60_000; // Cek perubahan spreadsheet tiap 60 detik saat tab aktif

export function AutoSyncWatcher({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const runningRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    async function checkSpreadsheetChanges() {
      if (document.visibilityState !== "visible" || runningRef.current) return;
      runningRef.current = true;
      try {
        const res = await fetch("/api/sync/auto-check", { method: "POST" });
        if (!res.ok) return;
        const json = await res.json();
        if (!json.skipped && json.changed) {
          const parts = [
            json.inserted > 0 ? `+${json.inserted} baru` : null,
            json.updated > 0 ? `${json.updated} diperbarui` : null,
            json.deduped > 0 ? `${json.deduped} duplikat dibersihkan` : null,
          ].filter(Boolean);
          toast.info(
            `Perubahan Google Sheets terdeteksi: ${parts.join(", ")}.`
          );
          router.refresh();
        }
      } catch {
        // Ignore transient network errors during background sync check
      } finally {
        runningRef.current = false;
      }
    }

    const initialTimer = window.setTimeout(() => void checkSpreadsheetChanges(), 8_000);
    const interval = window.setInterval(() => void checkSpreadsheetChanges(), AUTO_SYNC_INTERVAL_MS);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [enabled, router]);

  return null;
}
