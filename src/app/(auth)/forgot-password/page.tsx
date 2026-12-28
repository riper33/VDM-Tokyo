"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Wifi, Mail, Loader2, ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Masukkan alamat email terdaftar Anda.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/set-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo }
      );

      if (error) {
        toast.error(
          error.message || "Gagal mengirim email reset password."
        );
        return;
      }

      setSent(true);
      toast.success("Email reset password berhasil dikirim.");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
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
        </div>

        <Card className="border-white/10 shadow-2xl">
          <CardHeader>
            <CardTitle>Lupa Password</CardTitle>
            <CardDescription>
              Masukkan email akun Anda. Kami akan mengirimkan tautan untuk
              membuat password baru.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sent ? (
              <div className="space-y-4 text-center">
                <div className="flex flex-col items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                  <p className="font-semibold">Tautan reset telah dikirim!</p>
                  <p>
                    Silakan periksa inbox (atau folder spam) email{" "}
                    <strong>{email}</strong>, lalu klik tautan untuk mengatur
                    password baru Anda.
                  </p>
                </div>
                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-navy-900 transition hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Kembali ke Halaman Login
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="reset-email">Email Terdaftar</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="reset-email"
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

                <Button
                  type="submit"
                  variant="electric"
                  className="w-full"
                  disabled={loading}
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Kirim Tautan Reset Password
                </Button>

                <div className="text-center">
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-electric-600"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali ke Login
                  </Link>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-400">
          © {new Date().getFullYear()} VDM-Tokyo · Secured with Supabase Auth &amp; RLS
        </p>
      </div>
    </div>
  );
}
