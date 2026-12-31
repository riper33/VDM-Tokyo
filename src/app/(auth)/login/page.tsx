"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, Loader2, Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from "sonner";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  // If Supabase redirects an invite/reset email with #access_token=... to /login,
  // immediately forward the full hash & query to /set-password so the user can set their password!
  useEffect(() => {
    const hash = window.location.hash || "";
    const search = window.location.search || "";
    if (
      hash.includes("access_token=") ||
      hash.includes("type=invite") ||
      hash.includes("type=recovery") ||
      search.includes("code=") ||
      search.includes("token_hash=")
    ) {
      window.location.replace(`/set-password${search}${hash}`);
      return;
    }
    if (search.includes("reason=timeout")) {
      setTimedOut(true);
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Email dan password wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        toast.error(error.message || "Gagal masuk. Periksa email dan password Anda.");
        return;
      }

      try {
        localStorage.setItem("vdm-last-activity-at", String(Date.now()));
      } catch {
        // Ignore
      }
      toast.success("Login berhasil. Selamat datang di VDM-Tokyo.");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi saat login.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <img
            src="/logo.jpg"
            alt="Engineer Japan Internet"
            className="mb-3 h-20 w-20 rounded-full object-cover shadow-xl ring-2 ring-amber-400/80"
          />
          <h1 className="text-2xl font-bold tracking-tight text-white">
            VDM-Tokyo
          </h1>
          <p className="mt-1 text-xs font-medium tracking-wide text-amber-300">
            ENGINEER JAPAN INTERNET
          </p>
          <p className="mt-0.5 text-xs text-slate-300">
            SIMCARD · Pocket WiFi · Home WiFi
          </p>
        </div>

        <Card className="border-white/10 shadow-2xl">
          <CardHeader>
            <CardTitle>Masuk ke Sistem Operasional</CardTitle>
            <CardDescription>
              Gunakan akun Supabase Auth yang sudah terdaftar oleh Super Admin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {timedOut && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                Sesi login Anda telah berakhir karena tidak ada aktivitas selama 15 menit. Silakan masuk kembali dengan email dan password Anda.
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="admin@vdm-tokyo.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <span className="text-[11px] text-slate-400">
                    Reset oleh Super Admin
                  </span>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-navy-900"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                variant="electric"
                className="w-full"
                disabled={loading}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Masuk
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-400">
          © {new Date().getFullYear()} VDM-Tokyo · Secured with Supabase Auth & RLS
        </p>
      </div>
    </div>
  );
}
