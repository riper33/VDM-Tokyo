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

/**
 * Matches sheet tab names containing ONLY Indonesian (or English) month + 4-digit year.
 * Example matches: "Desember 2026", "Januari 2027", "Februari 2027"
 */
export const MONTH_YEAR_TAB_REGEX =
  /^(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|january|february|march|may|june|july|august|october|december)\s+\d{4}$/i;

export function isMonthYearTab(title: string): boolean {
  return MONTH_YEAR_TAB_REGEX.test(title.trim());
}

function createSheetsApi() {
  const env = getGoogleSheetsEnv();
  if (!env.isConfigured) {
    throw new Error(
      "Google Sheets belum dikonfigurasi. Isi GOOGLE_SHEETS_SPREADSHEET_ID serta Service Account atau OAuth2 Refresh Token (kevintaurus33@gmail.com)."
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

  // 1. Discover sheet tabs and keep only Month + Year tabs (e.g. "Desember 2026")
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: env.spreadsheetId,
    fields: "sheets(properties(title))",
  });

  const allTitles = (meta.data.sheets ?? [])
    .map((s) => s.properties?.title?.trim() ?? "")
    .filter(Boolean);

  const matchedTabs = env.filterMonthYearTabs
    ? allTitles.filter(isMonthYearTab)
    : allTitles.filter((t) => t === env.tabName);

  if (matchedTabs.length === 0) {
    return { matchedTabs: [], tabs: [], headers: [], rows: [] };
  }

  const tabs: SheetTabReadResult[] = [];
  const combinedRows: SheetReadResult["rows"] = [];

  for (const title of matchedTabs) {
    const safeTitle = title.replace(/'/g, "''");
    const range = `'${safeTitle}'!A${env.headerRow}:M`;

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: env.spreadsheetId,
      range,
      valueRenderOption: "FORMATTED_VALUE",
    });

    const values = (response.data.values ?? []) as string[][];
    if (values.length === 0) continue;

    const headers = values[0].map((cell) => String(cell ?? ""));
    const dataRows = values
      .slice(1)
      .map((rowValues, idx) => ({
        rowNumber: env.headerRow + 1 + idx,
        values: rowValues.map((c) => String(c ?? "")),
      }))
      .filter((row) => {
        // Ignore empty rows or summary rows without a customer name (col B)
        const hasName = (row.values[1] ?? "").trim() !== "";
        const hasNoOrSmartpit =
          (row.values[0] ?? "").trim() !== "" ||
          (row.values[6] ?? "").trim() !== "";
        return hasName && hasNoOrSmartpit;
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
  }

  return {
    matchedTabs,
    tabs,
    headers: tabs[0]?.headers ?? [],
    rows: combinedRows,
  };
}
