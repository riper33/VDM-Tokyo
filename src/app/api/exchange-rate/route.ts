import { NextResponse } from "next/server";

export const revalidate = 3600; // Cache 1 hour

export async function GET() {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/JPY", {
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      throw new Error(`Exchange rate API HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: { IDR?: number };
    };

    const rate = data.rates?.IDR;
    if (!rate || !Number.isFinite(rate)) {
      throw new Error("Nilai tukar JPY ke IDR tidak tersedia.");
    }

    return NextResponse.json(
      {
        base: "JPY",
        target: "IDR",
        rate,
        updatedAt: data.time_last_update_utc ?? new Date().toISOString(),
        source: "open.er-api.com",
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=7200",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal mengambil kurs JPY/IDR live.",
      },
      { status: 502 }
    );
  }
}
