import { Injectable, Logger } from "@nestjs/common";

@Injectable()
export class WhatsAppService {
  private readonly log = new Logger("WhatsApp");

  async sendOtp(phone: string, otp: string): Promise<void> {
    const phoneId = process.env.WABA_PHONE_ID;
    const token = process.env.WABA_TOKEN;
    const templateName = process.env.WABA_TEMPLATE ?? "srj_connect_varification";
    const templateLang = process.env.WABA_TEMPLATE_LANG ?? "en";

    if (!phoneId || !token) {
      this.log.warn(`[DEV] OTP ${otp} -> +91${phone} (WABA not configured)`);
      return;
    }

    this.log.log(`Sending OTP to +91${phone} via template ${templateName}`);

    // Try with URL button parameter first (required by srj_connect_varification template)
    const payload = {
      messaging_product: "whatsapp",
      to: `91${phone}`,
      type: "template",
      template: {
        name: templateName,
        language: { code: templateLang },
        components: [
          { type: "body", parameters: [{ type: "text", text: otp }] },
          {
            type: "button",
            sub_type: "url",
            index: 0,
            parameters: [{ type: "text", text: otp }],
          },
        ],
      },
    };

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${phoneId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      this.log.error(`WABA send failed ${res.status}: ${errText}`);

      // Retry without button component (for templates without URL button)
      const payloadNoButton = {
        ...payload,
        template: {
          ...payload.template,
          components: [
            { type: "body", parameters: [{ type: "text", text: otp }] },
          ],
        },
      };
      const res2 = await fetch(
        `https://graph.facebook.com/v21.0/${phoneId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payloadNoButton),
        },
      );
      if (!res2.ok) {
        const err2 = await res2.text();
        this.log.error(`WABA retry (no button) failed ${res2.status}: ${err2}`);
        this.log.warn(`[DEV FALLBACK] OTP ${otp} -> +91${phone}`);
      } else {
        this.log.log(`OTP sent successfully (no-button retry)`);
      }
    } else {
      this.log.log(`OTP sent successfully to +91${phone}`);
    }
  }
}
