import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";

export default function SetPasswordPage() {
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
        </div>

        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Akses Ubah Password Dinonaktifkan</p>
              <p className="mt-1">
                Seluruh pembuatan, perubahan, dan reset password akun hanya dapat dilakukan oleh{" "}
                <strong>Super Admin</strong> melalui menu{" "}
                <strong>User Management</strong>.
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-500 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-electric-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Halaman Login
          </Link>
        </div>
      </div>
    </div>
  );
}
