import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const preferredRegion = "hnd1"; // Tokyo, Japan

const YAMATO_TNEKO_URL = "https://toi.kuronekoyamato.co.jp/cgi-bin/tneko";
const YAMATO_ENGLISH_URL = "https://track.kuronekoyamato.co.jp/english/tracking";
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const JP_TO_EN_STATUS: Record<string, string> = {
  "荷物受付": "Shipment Accepted",
  "発送済み": "Shipped Out",
  "発送": "Shipped Out",
  "作業店通過": "In Transit",
  "輸送中": "In Transit",
  "配達中": "Out for Delivery",
  "持戻": "Delivery Attempted (On Hold)",
  "持戻（ご不在）": "Delivery Attempted (Absent)",
  "ご不在": "Recipient Absent",
  "配達完了": "Delivered",
  "投函完了": "Delivered to Mailbox",
  "投函予定": "Scheduled for Mailbox",
  "調査中": "Under Investigation",
  "返品": "Returned to Sender",
  "保管中": "Held at Branch",
  "来店": "Picked Up at Branch",
  "伝票番号未登録": "Not Registered",
};

function translateStatus(raw: string): string {
  const trimmed = raw.trim();
  if (JP_TO_EN_STATUS[trimmed]) return JP_TO_EN_STATUS[trimmed];
  for (const [jp, en] of Object.entries(JP_TO_EN_STATUS)) {
    if (trimmed.includes(jp)) return en;
  }
  return trimmed;
}

function formatJpDate(raw: string): string {
  return raw
    .replace(/(\d{1,2})月(\d{1,2})日/, (_, m: string, d: string) => {
      return `${m.padStart(2, "0")}/${d.padStart(2, "0")}`;
    })
    .replace(/\s+/g, " ")
    .trim();
}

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

function parseYamatoHtml(html: string): {
  yamatoTitle: string | null;
  yamatoStatus: string | null;
  yamatoNote: string | null;
  yamatoEvents: { status: string; date: string; branch: string }[];
} {
  let yamatoTitle: string | null = null;
  let yamatoStatus: string | null = null;
  let yamatoNote: string | null = null;
  const yamatoEvents: { status: string; date: string; branch: string }[] = [];

  const titleMatch = html.match(
    /<h3[^>]*class="[^"]*tracking-invoice-block-title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i
  );
  if (titleMatch) {
    yamatoTitle = stripHtml(titleMatch[1]).replace(/件目/, "st");
  }

  const stateMatch = html.match(
    /<h4[^>]*class="[^"]*tracking-invoice-block-state-title[^"]*"[^>]*>([\s\S]*?)<\/h4>/i
  );
  if (stateMatch) {
    yamatoStatus = translateStatus(stripHtml(stateMatch[1]));
  }

  const noteMatch = html.match(
    /<div[^>]*class="[^"]*tracking-invoice-block-state-summary[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  );
  if (noteMatch) {
    const cleaned = stripHtml(noteMatch[1]);
    if (cleaned) yamatoNote = cleaned;
  }

  const detailBlockMatch = html.match(
    /<div[^>]*class="[^"]*tracking-invoice-block-detail[^"]*"[^>]*>([\s\S]*?)<\/ol>/i
  );
  const sourceHtml = detailBlockMatch ? detailBlockMatch[1] : html;

  const itemDateRegex =
    /<li[^>]*>\s*<div[^>]*class="[^"]*item[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<div[^>]*class="[^"]*date[^"]*"[^>]*>([\s\S]*?)<\/div>(?:\s*<div[^>]*class="[^"]*(?:place|branch|name)[^"]*"[^>]*>([\s\S]*?)<\/div>)?[\s\S]*?<\/li>/gi;

  let m: RegExpExecArray | null;
  while ((m = itemDateRegex.exec(sourceHtml)) !== null) {
    yamatoEvents.push({
      status: translateStatus(stripHtml(m[1])),
      date: formatJpDate(stripHtml(m[2])),
      branch: m[3] ? stripHtml(m[3]) : "",
    });
  }

  if (!yamatoStatus && yamatoEvents.length > 0) {
    yamatoStatus = yamatoEvents[yamatoEvents.length - 1].status;
  }

  return { yamatoTitle, yamatoStatus, yamatoNote, yamatoEvents };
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

    // 2. Primary query: classic single-POST tneko CGI (no timeid/cookie session error!)
    let parsed = {
      yamatoTitle: null as string | null,
      yamatoStatus: null as string | null,
      yamatoNote: null as string | null,
      yamatoEvents: [] as { status: string; date: string; branch: string }[],
    };
    let fetchWarning: string | null = null;

    try {
      const tnekoRes = await fetch(YAMATO_TNEKO_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": BROWSER_UA,
          Origin: "https://toi.kuronekoyamato.co.jp",
          Referer: YAMATO_TNEKO_URL,
        },
        body: `number00=1&number01=${cleanNo}`,
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      });

      if (tnekoRes.ok) {
        const html = await tnekoRes.text();
        parsed = parseYamatoHtml(html);
        if (!parsed.yamatoStatus && parsed.yamatoEvents.length === 0) {
          fetchWarning =
            "Nomor resi belum terdaftar di Kuroneko Yamato atau belum ada riwayat pengiriman.";
        }
      } else {
        fetchWarning = `Server Kuroneko Yamato merespons HTTP ${tnekoRes.status}.`;
      }
    } catch (err) {
      fetchWarning = `Gagal menghubungi server Kuroneko Yamato (${err instanceof Error ? err.message : "timeout"}).`;
    }

    return NextResponse.json({
      trackingNumber: cleanNo,
      formattedNumber: formatYamatoNumber(cleanNo),
      yamatoTitle: `1st : ${formatYamatoNumber(cleanNo)}`,
      yamatoStatus: parsed.yamatoStatus,
      yamatoNote: parsed.yamatoNote,
      yamatoEvents: parsed.yamatoEvents,
      officialUrl: YAMATO_ENGLISH_URL,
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
