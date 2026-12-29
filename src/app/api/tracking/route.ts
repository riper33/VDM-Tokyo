import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const YAMATO_TRACKING_URL = "https://track.kuronekoyamato.co.jp/english/tracking";

function stripHtml(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as { trackingNumber?: string };
    const cleanNo = (body.trackingNumber ?? "").replace(/[^\d]/g, "");

    if (cleanNo.length < 8) {
      return NextResponse.json(
        { error: "Masukkan nomor resi Kuroneko Yamato yang valid (minimal 8 digit)." },
        { status: 400 }
      );
    }

    // 1. Cross-check matching customer(s) from our Supabase database
    const supabase = await createClient();
    const { data: matchedCustomers } = await supabase
      .from("customers")
      .select("id, customer_code, full_name, package_name, area_zone, notes")
      .is("deleted_at", null)
      .or(`odp_odc_code.ilike.%${cleanNo}%,notes.ilike.%${cleanNo}%`)
      .limit(5);

    // 2. Query Kuroneko Yamato English tracking page server-side
    let yamatoStatus: string | null = null;
    let yamatoEvents: { status: string; date: string; branch: string }[] = [];
    let fetchWarning: string | null = null;

    try {
      const formBody = new URLSearchParams({
        number00: "1",
        number01: cleanNo,
      });

      const res = await fetch(YAMATO_TRACKING_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          Origin: "https://track.kuronekoyamato.co.jp",
          Referer: YAMATO_TRACKING_URL,
        },
        body: formBody.toString(),
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) {
        fetchWarning = `Server Kuroneko Yamato merespons HTTP ${res.status}.`;
      } else {
        const html = await res.text();

        // Try extracting structured tracking rows from Kuroneko HTML tables
        const rowMatches = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
        for (const tr of rowMatches) {
          const cells = (tr.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) ?? []).map(
            (c) => stripHtml(c)
          );
          if (cells.length >= 3) {
            const joined = cells.join(" ").toLowerCase();
            if (
              /\d{2}\/\d{2}/.test(cells[1] ?? "") ||
              /\d{2}\/\d{2}/.test(cells[0] ?? "") ||
              joined.includes("delivered") ||
              joined.includes("in transit") ||
              joined.includes("accepted") ||
              joined.includes("out for delivery") ||
              joined.includes("arrived") ||
              joined.includes("dispatched") ||
              joined.includes("center")
            ) {
              if (!joined.includes("status") || !joined.includes("date")) {
                yamatoEvents.push({
                  status: cells[0] || "—",
                  date: cells[1] || "—",
                  branch: cells[2] || cells[3] || "—",
                });
              }
            }
          }
        }

        // Detect main status summary keywords if present
        const textOnly = stripHtml(html);
        const statusHit = textOnly.match(
          /(Delivery completed|Delivered|Out for delivery|In transit|Arrived at branch|Dispatched from branch|Shipment accepted|Not registered|No data)/i
        );
        if (statusHit) {
          yamatoStatus = statusHit[1];
        } else if (yamatoEvents.length > 0) {
          yamatoStatus = yamatoEvents[yamatoEvents.length - 1].status;
        } else {
          fetchWarning =
            "Hasil detail dari Kuroneko Yamato sedang dilindungi verifikasi otomatis atau nomor resi belum terdaftar.";
        }
      }
    } catch {
      fetchWarning =
        "Tidak dapat menjangkau server Kuroneko Yamato saat ini (timeout/diblokir).";
    }

    return NextResponse.json({
      trackingNumber: cleanNo,
      officialUrl: YAMATO_TRACKING_URL,
      yamatoStatus,
      yamatoEvents,
      fetchWarning,
      customers: (matchedCustomers ?? []).map((c) => {
        const shipMatch = c.notes?.match(/Pengiriman:\s*([^|]+)/i);
        return {
          id: c.id,
          customer_code: c.customer_code,
          full_name: c.full_name,
          package_name: c.package_name,
          area_zone: c.area_zone,
          sheet_status: shipMatch ? shipMatch[1].trim() : null,
        };
      }),
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal melacak paket." },
      { status: 500 }
    );
  }
}
