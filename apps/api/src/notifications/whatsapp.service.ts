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
            name: "sarthi_otp",
            language: { code: "en" },
            components: [
              { type: "body", parameters: [{ type: "text", text: otp }] },
            ],
          },
        }),
      },
    );
    if (!res.ok) {
      this.log.error(`WABA send failed: ${res.status} ${await res.text()}`);
      throw new Error("Failed to send OTP");
    }
  }
}
