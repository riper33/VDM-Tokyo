import { google } from "googleapis";
import { getGoogleSheetsEnv } from "@/lib/env";

export interface SheetTabReadResult {
  tabName: string;
  headers: string[];
  rows: { rowNumber: number; values: string[] }[];
}

export interface SheetReadResult {
  matchedTabs: string[];
  tabs: SheetTabReadResult[];
  headers: string[];
  rows: { tabName: string; rowNumber: number; values: string[]; headers: string[] }[];
}

const MONTH_INDEX: Record<string, number> = {
  januari: 1, january: 1, jan: 1,
  februari: 2, february: 2, feb: 2,
  maret: 3, march: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, june: 6, jun: 6,
  juli: 7, july: 7, jul: 7,
  agustus: 8, august: 8, aug: 8,
  september: 9, sep: 9,
  oktober: 10, october: 10, oct: 10,
  november: 11, nov: 11,
  desember: 12, december: 12, dec: 12,
};

/**
 * Matches sheet tab names containing ONLY Indonesian or English month + 4-digit year.
 * Example matches: "Desember 2026", "March 2025", "January 2025"
 */
export const MONTH_YEAR_TAB_REGEX =
  /^(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|january|february|march|may|june|july|august|october|december)\s+(\d{4})$/i;

export function isMonthYearTab(title: string): boolean {
  return MONTH_YEAR_TAB_REGEX.test(title.trim());
}

function tabSortKey(title: string): number {
  const m = title.trim().match(MONTH_YEAR_TAB_REGEX);
  if (!m) return 0;
  const month = MONTH_INDEX[m[1].toLowerCase()] ?? 0;
  const year = Number(m[2]);
  return year * 100 + month;
}

function createSheetsApi() {
  const env = getGoogleSheetsEnv();
  if (!env.isConfigured) {
    throw new Error(
      "Google Sheets belum dikonfigurasi. Isi GOOGLE_SHEETS_SPREADSHEET_ID serta Service Account atau OAuth2 Refresh Token."
    );
  }

  let auth;
  if (env.authMode === "SERVICE_ACCOUNT") {
    auth = new google.auth.JWT({
      email: env.clientEmail,
      key: env.privateKey,
      scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
    });
  } else {
    const oauth2 = new google.auth.OAuth2(
      env.oauthClientId,
      env.oauthClientSecret
    );
    oauth2.setCredentials({ refresh_token: env.oauthRefreshToken });
    auth = oauth2;
  }

  return {
    sheets: google.sheets({ version: "v4", auth }),
    env,
  };
}

export async function readCustomerSheetRows(): Promise<SheetReadResult> {
  const { sheets, env } = createSheetsApi();

  // 1. Discover sheet tabs and keep only Month + Year tabs sorted OLDEST -> NEWEST
  // so duplicate SMARTPIT IDs are always overwritten by the newest month tab.
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: env.spreadsheetId,
    fields: "sheets(properties(title))",
  });

  const allTitles = (meta.data.sheets ?? [])
    .map((s) => s.properties?.title?.trim() ?? "")
    .filter(Boolean);

  const matchedTabs = (
    env.filterMonthYearTabs
      ? allTitles.filter(isMonthYearTab)
      : allTitles.filter((t) => t === env.tabName)
  ).sort((a, b) => tabSortKey(a) - tabSortKey(b));

  if (matchedTabs.length === 0) {
    return { matchedTabs: [], tabs: [], headers: [], rows: [] };
  }

  // 2. Single batchGet request reads ALL matched tabs in ONE API call (fast & avoids 429 quota)
  const ranges = matchedTabs.map((title) => {
    const safeTitle = title.replace(/'/g, "''");
    return `'${safeTitle}'!A${env.headerRow}:O`;
  });

  const batchRes = await sheets.spreadsheets.values.batchGet({
    spreadsheetId: env.spreadsheetId,
    ranges,
    valueRenderOption: "FORMATTED_VALUE",
  });

  const valueRanges = batchRes.data.valueRanges ?? [];
  const tabs: SheetTabReadResult[] = [];
  const combinedRows: SheetReadResult["rows"] = [];

  valueRanges.forEach((vr, tabIdx) => {
    const title = matchedTabs[tabIdx];
    const values = (vr.values ?? []) as string[][];
    if (values.length === 0) return;

    const headers = values[0].map((cell) => String(cell ?? ""));
    const nameIdx = headers.findIndex((h) => h.toLowerCase().includes("nama"));
    const effectiveNameIdx = nameIdx >= 0 ? nameIdx : 1;

    const dataRows = values
      .slice(1)
      .map((rowValues, idx) => ({
        rowNumber: env.headerRow + 1 + idx,
        values: rowValues.map((c) => String(c ?? "")),
      }))
      .filter((row) => {
        const name = (row.values[effectiveNameIdx] ?? "").trim();
        if (!name) return false;
        const low = name.toLowerCase();
        if (low === "nama" || low === "total" || low === "cancel" || low.startsWith("total ")) {
          return false;
        }
        return true;
      });

    tabs.push({ tabName: title, headers, rows: dataRows });
    for (const r of dataRows) {
      combinedRows.push({
        tabName: title,
        rowNumber: r.rowNumber,
        values: r.values,
        headers,
      });
    }
  });

  return {
    matchedTabs,
    tabs,
    headers: tabs[0]?.headers ?? [],
    rows: combinedRows,
  };
}
