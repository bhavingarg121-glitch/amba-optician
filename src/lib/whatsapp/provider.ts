import crypto from "crypto";
import { getServerEnv, isWhatsAppConfigured } from "@/lib/env";

export interface SendTemplateParams {
  to: string;
  templateName: string;
  languageCode: string;
  variables: string[];
  renderedBody: string;
}

export interface SendTextParams {
  to: string;
  body: string;
}

export interface ProviderSendResult {
  success: boolean;
  provider: "mock" | "meta_cloud";
  simulated: boolean;
  providerMessageId: string | null;
  status: "sent" | "failed";
  errorReason?: string;
  isPermanentFailure?: boolean;
}

export interface WhatsAppProvider {
  readonly name: "mock" | "meta_cloud";
  readonly simulated: boolean;
  sendTemplate(params: SendTemplateParams): Promise<ProviderSendResult>;
  sendText(params: SendTextParams): Promise<ProviderSendResult>;
  testConnection(): Promise<{ ok: boolean; details: string }>;
}

export class MockWhatsAppProvider implements WhatsAppProvider {
  readonly name = "mock" as const;
  readonly simulated = true;

  async sendTemplate(params: SendTemplateParams): Promise<ProviderSendResult> {
    if (!params.to || !params.to.startsWith("+")) {
      return {
        success: false,
        provider: "mock",
        simulated: true,
        providerMessageId: null,
        status: "failed",
        errorReason: "Invalid E.164 phone number",
        isPermanentFailure: true,
      };
    }
    return {
      success: true,
      provider: "mock",
      simulated: true,
      providerMessageId: `mock_wamid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      status: "sent",
    };
  }

  async sendText(params: SendTextParams): Promise<ProviderSendResult> {
    if (!params.to || !params.body.trim()) {
      return {
        success: false,
        provider: "mock",
        simulated: true,
        providerMessageId: null,
        status: "failed",
        errorReason: "Missing recipient or message body",
        isPermanentFailure: true,
      };
    }
    return {
      success: true,
      provider: "mock",
      simulated: true,
      providerMessageId: `mock_wamid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      status: "sent",
    };
  }

  async testConnection() {
    return {
      ok: true,
      details:
        "MockWhatsAppProvider active (Test Mode). No real WhatsApp messages are sent.",
    };
  }
}

export class MetaWhatsAppCloudProvider implements WhatsAppProvider {
  readonly name = "meta_cloud" as const;
  readonly simulated = false;

  private get config() {
    const env = getServerEnv();
    return {
      version: env.whatsappApiVersion,
      phoneNumberId: env.whatsappPhoneNumberId,
      accessToken: env.whatsappAccessToken,
    };
  }

  async sendTemplate(params: SendTemplateParams): Promise<ProviderSendResult> {
    const { version, phoneNumberId, accessToken } = this.config;
    if (!phoneNumberId || !accessToken) {
      return {
        success: false,
        provider: "meta_cloud",
        simulated: false,
        providerMessageId: null,
        status: "failed",
        errorReason: "Meta Cloud API credentials are not configured",
        isPermanentFailure: true,
      };
    }

    try {
      const response = await fetch(
        `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: params.to.replace("+", ""),
            type: "template",
            template: {
              name: params.templateName,
              language: { code: params.languageCode || "en" },
              components:
                params.variables.length > 0
                  ? [
                      {
                        type: "body",
                        parameters: params.variables.map((v) => ({
                          type: "text",
                          text: v,
                        })),
                      },
                    ]
                  : [],
            },
          }),
        }
      );

      const data = (await response.json()) as {
        messages?: Array<{ id: string }>;
        error?: { message: string; code?: number };
      };

      if (!response.ok) {
        const code = data.error?.code ?? 0;
        const isPermanent =
          response.status === 400 || response.status === 401 || code === 131026;
        return {
          success: false,
          provider: "meta_cloud",
          simulated: false,
          providerMessageId: null,
          status: "failed",
          errorReason: data.error?.message ?? `HTTP ${response.status}`,
          isPermanentFailure: isPermanent,
        };
      }

      return {
        success: true,
        provider: "meta_cloud",
        simulated: false,
        providerMessageId: data.messages?.[0]?.id ?? null,
        status: "sent",
      };
    } catch (err) {
      return {
        success: false,
        provider: "meta_cloud",
        simulated: false,
        providerMessageId: null,
        status: "failed",
        errorReason: err instanceof Error ? err.message : "Network error",
        isPermanentFailure: false,
      };
    }
  }

  async sendText(params: SendTextParams): Promise<ProviderSendResult> {
    const { version, phoneNumberId, accessToken } = this.config;
    if (!phoneNumberId || !accessToken) {
      return {
        success: false,
        provider: "meta_cloud",
        simulated: false,
        providerMessageId: null,
        status: "failed",
        errorReason: "Meta Cloud API credentials are not configured",
        isPermanentFailure: true,
      };
    }

    try {
      const response = await fetch(
        `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: params.to.replace("+", ""),
            type: "text",
            text: { body: params.body },
          }),
        }
      );

      const data = (await response.json()) as {
        messages?: Array<{ id: string }>;
        error?: { message: string };
      };

      if (!response.ok) {
        return {
          success: false,
          provider: "meta_cloud",
          simulated: false,
          providerMessageId: null,
          status: "failed",
          errorReason: data.error?.message ?? `HTTP ${response.status}`,
          isPermanentFailure: response.status === 400 || response.status === 401,
        };
      }

      return {
        success: true,
        provider: "meta_cloud",
        simulated: false,
        providerMessageId: data.messages?.[0]?.id ?? null,
        status: "sent",
      };
    } catch (err) {
      return {
        success: false,
        provider: "meta_cloud",
        simulated: false,
        providerMessageId: null,
        status: "failed",
        errorReason: err instanceof Error ? err.message : "Network error",
        isPermanentFailure: false,
      };
    }
  }

  async testConnection() {
    const { version, phoneNumberId, accessToken } = this.config;
    if (!phoneNumberId || !accessToken) {
      return { ok: false, details: "Missing Phone Number ID or Access Token" };
    }
    try {
      const res = await fetch(
        `https://graph.facebook.com/${version}/${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) {
        return { ok: false, details: `Meta API returned HTTP ${res.status}` };
      }
      const info = (await res.json()) as {
        display_phone_number?: string;
        verified_name?: string;
        quality_rating?: string;
      };
      return {
        ok: true,
        details: `Connected: ${info.verified_name ?? "Verified"} (${info.display_phone_number ?? phoneNumberId}) • Quality: ${info.quality_rating ?? "UNKNOWN"}`,
      };
    } catch (err) {
      return {
        ok: false,
        details: err instanceof Error ? err.message : "Connection failed",
      };
    }
  }
}

export function getWhatsAppProvider(forceTestMode?: boolean): WhatsAppProvider {
  if (process.env.NODE_ENV === "production") {
    return new MetaWhatsAppCloudProvider();
  }
  if (forceTestMode || !isWhatsAppConfigured()) {
    return new MockWhatsAppProvider();
  }
  return new MetaWhatsAppCloudProvider();
}

export function renderTemplateBody(body: string, variables: string[]): string {
  return body.replace(/\{\{(\d+)\}\}/g, (_, indexStr) => {
    const idx = Number(indexStr) - 1;
    return variables[idx] ?? `{{${indexStr}}}`;
  });
}

export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!signatureHeader || !appSecret) return false;
  const expected =
    "sha256=" +
    crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
