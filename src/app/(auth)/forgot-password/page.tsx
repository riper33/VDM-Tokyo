import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ForgotPasswordPage() {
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
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              Reset Password Dikelola Super Admin
            </CardTitle>
            <CardDescription>
              Demi keamanan operasional, seluruh role tidak dapat mengubah atau mereset password secara mandiri.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
              Jika Anda lupa atau perlu mengganti password akun, silakan hubungi{" "}
              <strong>Super Admin</strong> untuk dilakukan reset melalui menu{" "}
              <strong>User Management</strong>. Setiap perubahan password tercatat dalam riwayat audit.
            </div>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-500 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-electric-600"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Halaman Login
            </Link>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-400">
          © {new Date().getFullYear()} VDM-Tokyo · Secured with Supabase Auth &amp; RLS
        </p>
      </div>
    </div>
  );
}
