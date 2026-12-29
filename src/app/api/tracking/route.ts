import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const YAMATO_TRACKING_URL = "https://track.kuronekoyamato.co.jp/english/tracking";
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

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

function formatYamatoNumber(digits: string): string {
  if (digits.length === 12) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}`;
  }
  return digits;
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

    // 1. Cross-check matching customer(s) in Supabase
    const supabase = await createClient();
    const { data: matchedCustomers } = await supabase
      .from("customers")
      .select("id, customer_code, full_name, package_name, area_zone, notes")
      .is("deleted_at", null)
      .or(`odp_odc_code.ilike.%${cleanNo}%,notes.ilike.%${cleanNo}%`)
      .limit(5);

    // 2. Two-step live query to Kuroneko Yamato (GET timeid -> POST form)
    let yamatoTitle: string | null = null;
    let yamatoStatus: string | null = null;
    let yamatoNote: string | null = null;
    const yamatoEvents: { status: string; date: string; branch: string }[] = [];
    let fetchWarning: string | null = null;

    try {
      const initRes = await fetch(YAMATO_TRACKING_URL, {
        headers: {
          "User-Agent": BROWSER_UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });

      const cookies =
        typeof initRes.headers.getSetCookie === "function"
          ? initRes.headers
              .getSetCookie()
              .map((c) => c.split(";")[0])
              .join("; ")
          : "";

      const initHtml = await initRes.text();
      const timeid = (initHtml.match(/name="timeid"\s+value="([^"]+)"/i) ?? [])[1];

      if (!timeid) {
        fetchWarning = "Tidak dapat mengambil token sesi dari server Kuroneko Yamato.";
      } else {
        const formBody = new URLSearchParams({
          timeid,
          category: "0",
          number01: cleanNo,
        });

        const res = await fetch(YAMATO_TRACKING_URL, {
          method: "POST",
          headers: {
            "User-Agent": BROWSER_UA,
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            Origin: "https://track.kuronekoyamato.co.jp",
            Referer: YAMATO_TRACKING_URL,
            ...(cookies ? { Cookie: cookies } : {}),
          },
          body: formBody.toString(),
          signal: AbortSignal.timeout(12000),
          cache: "no-store",
        });

        if (!res.ok) {
          fetchWarning = `Server Kuroneko Yamato merespons HTTP ${res.status}.`;
        } else {
          const html = await res.text();

          const titleMatch = html.match(
            /<h3[^>]*class="[^"]*tracking-invoice-block-title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i
          );
          if (titleMatch) yamatoTitle = stripHtml(titleMatch[1]);

          const stateMatch = html.match(
            /<h4[^>]*class="[^"]*tracking-invoice-block-state-title[^"]*"[^>]*>([\s\S]*?)<\/h4>/i
          );
          if (stateMatch) yamatoStatus = stripHtml(stateMatch[1]);

          const noteMatch = html.match(
            /<div[^>]*class="[^"]*tracking-invoice-block-state-summary[^"]*"[^>]*>([\s\S]*?)<\/div>/i
          );
          if (noteMatch) {
            const cleaned = stripHtml(noteMatch[1]);
            if (cleaned) yamatoNote = cleaned;
          }

          // Parse exact <ol><li><div class="item">...</div><div class="date">...</div></li></ol>
          const detailBlockMatch = html.match(
            /<div[^>]*class="[^"]*tracking-invoice-block-detail[^"]*"[^>]*>([\s\S]*?)<\/div>\s*(?:<div[^>]*class="[^"]*tracking-invoice-block-footer|$)/i
          );
          const detailHtml = detailBlockMatch ? detailBlockMatch[1] : html;
          const liMatches = detailHtml.match(/<li[^>]*>[\s\S]*?<\/li>/gi) ?? [];

          for (const li of liMatches) {
            const itemMatch = li.match(
              /<div[^>]*class="[^"]*item[^"]*"[^>]*>([\s\S]*?)<\/div>/i
            );
            const dateMatch = li.match(
              /<div[^>]*class="[^"]*date[^"]*"[^>]*>([\s\S]*?)<\/div>/i
            );
            const placeMatch = li.match(
              /<div[^>]*class="[^"]*(?:place|branch|name)[^"]*"[^>]*>([\s\S]*?)<\/div>/i
            );
            if (itemMatch) {
              yamatoEvents.push({
                status: stripHtml(itemMatch[1]),
                date: dateMatch ? stripHtml(dateMatch[1]) : "",
                branch: placeMatch ? stripHtml(placeMatch[1]) : "",
              });
            }
          }

          if (!yamatoStatus && yamatoEvents.length === 0) {
            fetchWarning =
              "Nomor resi belum terdaftar di Kuroneko Yamato atau belum ada data pengiriman.";
          }
        }
      }
    } catch {
      fetchWarning =
        "Tidak dapat menjangkau server Kuroneko Yamato saat ini (timeout). Coba ulangi beberapa saat lagi.";
    }

    return NextResponse.json({
      trackingNumber: cleanNo,
      formattedNumber: formatYamatoNumber(cleanNo),
      yamatoTitle: yamatoTitle || `1st : ${formatYamatoNumber(cleanNo)}`,
      yamatoStatus,
      yamatoNote,
      yamatoEvents,
      officialUrl: YAMATO_TRACKING_URL,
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
