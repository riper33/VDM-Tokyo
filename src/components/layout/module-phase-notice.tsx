import Link from "next/link";
import { Layers, ArrowLeft } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function ModulePhaseNotice({
  title,
  phase,
  description,
  features,
}: {
  title: string;
  phase: number;
  description: string;
  features: string[];
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-medium text-electric-700 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Kembali ke Dashboard
      </Link>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-electric-500" />
            <CardTitle>{title}</CardTitle>
            <Badge variant="info">Phase {phase}</Badge>
          </div>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-600">
          <p className="text-xs text-slate-500">
            Skema database PostgreSQL dan kebijakan RLS untuk modul ini{" "}
            <strong className="text-navy-900">sudah selesai dibuat</strong> di
            Supabase. Antarmuka & workflow lengkap akan diimplementasikan pada{" "}
            <strong>Phase {phase}</strong>:
          </p>
          <ul className="list-inside list-disc space-y-1 text-xs">
            {features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
