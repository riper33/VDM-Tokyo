export interface WhatsAppEnvConfig {
  apiVersion: string;
  phoneNumberId: string;
  businessAccountId: string;
  accessToken: string;
  webhookVerifyToken: string;
  appSecret: string;
  isConfigured: boolean;
}

export function getWhatsAppEnv(): WhatsAppEnvConfig {
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || "v22.0";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  const businessAccountId =
    process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || "";
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  const webhookVerifyToken =
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || "";
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || "";

  return {
    apiVersion,
    phoneNumberId,
    businessAccountId,
    accessToken,
    webhookVerifyToken,
    appSecret,
    isConfigured: Boolean(phoneNumberId && accessToken),
  };
}

export function normalizePhoneE164(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function renderTemplateBody(
  body: string,
  vars: Record<string, string>
): string {
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    return vars[key] ?? `{{${key}}}`;
  });
}

export function isWithinSendWindowWIB(
  startHHMMSS: string,
  endHHMMSS: string
): boolean {
  const nowStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());

  const start = startHHMMSS.slice(0, 8);
  const end = endHHMMSS.slice(0, 8);
  return nowStr >= start && nowStr <= end;
}

export interface CloudApiSendResult {
  ok: boolean;
  providerMessageId?: string;
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Official WhatsApp Business Cloud API sender.
 * NEVER fakes or simulates a successful send when unconfigured or rejected.
 */
export async function sendWhatsAppCloudMessage(params: {
  to: string;
  type: "template" | "text";
  bodyText?: string;
  templateName?: string;
  languageCode?: string;
  templateParameters?: string[];
}): Promise<CloudApiSendResult> {
  const env = getWhatsAppEnv();
  if (!env.isConfigured) {
    return {
      ok: false,
      errorCode: "NOT_CONFIGURED",
      errorMessage:
        "WhatsApp Business Cloud API belum dikonfigurasi (WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN kosong). Pesan TIDAK dikirim.",
    };
  }

  const endpoint = `https://graph.facebook.com/${env.apiVersion}/${env.phoneNumberId}/messages`;
  const to = normalizePhoneE164(params.to);

  const payload =
    params.type === "template" && params.templateName
      ? {
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: params.templateName,
            language: { code: params.languageCode || "id" },
            ...(params.templateParameters && params.templateParameters.length > 0
              ? {
                  components: [
                    {
                      type: "body",
                      parameters: params.templateParameters.map((text) => ({
                        type: "text",
                        text,
                      })),
                    },
                  ],
                }
              : {}),
          },
        }
      : {
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: { body: params.bodyText ?? "" },
        };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const json = (await res.json()) as {
      messages?: { id?: string }[];
      error?: { code?: number; message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        errorCode: String(json.error?.code ?? res.status),
        errorMessage:
          json.error?.message ?? `HTTP ${res.status} dari Meta Cloud API.`,
      };
    }

    const messageId = json.messages?.[0]?.id;
    if (!messageId) {
      return {
        ok: false,
        errorCode: "NO_MESSAGE_ID",
        errorMessage:
          "Meta Cloud API tidak mengembalikan message ID. Status tidak dianggap terkirim.",
      };
    }

    return { ok: true, providerMessageId: messageId };
  } catch (err) {
    return {
      ok: false,
      errorCode: "NETWORK_ERROR",
      errorMessage:
        err instanceof Error
          ? err.message
          : "Gagal menghubungi WhatsApp Cloud API.",
    };
  }
}
