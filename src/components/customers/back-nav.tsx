"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";

export function BackNavigationBar({
  fallbackHref = "/customers",
  label = "Kembali",
}: {
  fallbackHref?: string;
  label?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => {
        startTransition(() => {
          if (typeof window !== "undefined" && window.history.length > 1) {
            router.back();
          } else {
            router.push(fallbackHref);
          }
        });
      }}
      className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-electric-700 hover:underline disabled:opacity-60"
      disabled={isPending}
    >
      {isPending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <ArrowLeft className="h-3.5 w-3.5" />
      )}
      {isPending ? "Memuat..." : label}
    </button>
  );
}
