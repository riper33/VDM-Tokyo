"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Wifi, Loader2, CheckCircle2, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export default function SetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    // Handle invite/recovery session automatically via Supabase client
    async function init() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        setReady(true);
      }
      setChecking(false);
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setReady(true);
        setChecking(false);
      }
    });

    void init();
    return () => subscription.unsubscribe();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Password minimal 8 karakter.");
      return;
    }
    if (password !== confirm) {
      toast.error("Konfirmasi password tidak cocok.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        toast.error(error.message);
        return;
      }
      setDone(true);
      toast.success("Password berhasil dibuat! Mengarahkan ke dashboard...");
      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 1200);
    } catch {
      toast.error("Gagal menyimpan password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900 px-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-8 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/logo.jpg"
            alt="Engineer Japan Internet"
            className="mb-3 h-16 w-16 rounded-full object-cover shadow-md ring-2 ring-amber-400/80"
          />
          <h1 className="text-xl font-bold text-navy-900">VDM-Tokyo</h1>
          <p className="mt-0.5 text-[11px] font-semibold tracking-wide text-amber-600">
            ENGINEER JAPAN INTERNET
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Atur Password Akun Operasional Anda
          </p>
        </div>

        {checking ? (
          <div className="flex flex-col items-center gap-2 py-8 text-xs text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-electric-500" />
            Memverifikasi tautan undangan...
          </div>
        ) : done ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-emerald-700">
            <CheckCircle2 className="h-10 w-10" />
            <p className="font-semibold">Password berhasil disimpan!</p>
          </div>
        ) : !ready ? (
          <div className="space-y-4 text-center">
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
              Tautan undangan tidak valid atau sudah kedaluwarsa. Minta Super Admin
              mengirim ulang undangan dari menu User Management.
            </p>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => router.push("/login")}
            >
              Kembali ke Login
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">Password Baru</Label>
              <Input
                id="password"
                type="password"
                placeholder="Minimal 8 karakter"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm">Konfirmasi Password</Label>
              <Input
                id="confirm"
                type="password"
                placeholder="Ulangi password baru"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>
            <Button
              type="submit"
              variant="electric"
              className="w-full"
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              Simpan Password & Masuk
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
