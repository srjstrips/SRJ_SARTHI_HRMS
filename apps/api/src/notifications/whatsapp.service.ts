import { Injectable, Logger } from "@nestjs/common";

@Injectable()
export class WhatsAppService {
  private readonly log = new Logger("WhatsApp");

  async sendOtp(phone: string, otp: string): Promise<void> {
    const phoneId = process.env.WABA_PHONE_ID;
    const token = process.env.WABA_TOKEN;

    if (!phoneId || !token) {
      this.log.warn(`[DEV] OTP ${otp} -> +91${phone} (WABA not configured)`);
      return;
    }

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${phoneId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: `91${phone}`,
          type: "template",
          template: {
            name: process.env.WABA_TEMPLATE ?? "srj_connect_varification",
            language: { code: process.env.WABA_TEMPLATE_LANG ?? "en" },
            components: [
              { type: "body", parameters: [{ type: "text", text: otp }] },
              {
                type: "button",
                sub_type: "url",
                index: "0",
                parameters: [{ type: "text", text: otp }],
              },
            ],
          },
        }),
      },
    );
    if (!res.ok) {
      const errText = await res.text();
      this.log.error(`WABA send failed: ${res.status} ${errText}`);
      // Log OTP to console as fallback so login still works
      this.log.warn(`[DEV FALLBACK] OTP ${otp} -> +91${phone}`);
    }
  }
}
