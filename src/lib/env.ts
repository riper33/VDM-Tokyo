export function getPublicSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Konfigurasi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY wajib diisi."
    );
  }

  return { url, publishableKey };
}

export function getGoogleSheetsEnv() {
  const spreadsheetId =
    process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() || "";
  const tabName = process.env.GOOGLE_SHEETS_TAB_NAME?.trim() || "Desember 2026";
  const headerRow = Number(process.env.GOOGLE_SHEETS_HEADER_ROW || "2") || 2;
  const filterMonthYearTabs =
    (process.env.GOOGLE_SHEETS_FILTER_MONTH_YEAR_TABS ?? "true")
      .trim()
      .toLowerCase() !== "false";

  // Option A: Service Account (recommended for server/Vercel)
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || "";
  const rawPrivateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "";
  const privateKey = rawPrivateKey.replace(/\\n/g, "\n").trim();
  const hasServiceAccount = Boolean(clientEmail && privateKey);

  // Option B: OAuth2 Refresh Token (e.g. kevintaurus33@gmail.com)
  const oauthClientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || "";
  const oauthClientSecret =
    process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || "";
  const oauthRefreshToken =
    process.env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim() || "";
  const hasOAuth = Boolean(
    oauthClientId && oauthClientSecret && oauthRefreshToken
  );

  const isConfigured = Boolean(spreadsheetId && (hasServiceAccount || hasOAuth));

  return {
    spreadsheetId,
    tabName,
    headerRow,
    filterMonthYearTabs,
    clientEmail,
    privateKey,
    oauthClientId,
    oauthClientSecret,
    oauthRefreshToken,
    authMode: hasServiceAccount ? "SERVICE_ACCOUNT" : hasOAuth ? "OAUTH2" : "NONE",
    isConfigured,
  };
}

export function getServerSupabaseSecretKey(): string | null {
  return (
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    null
  );
}
