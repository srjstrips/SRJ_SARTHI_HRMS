import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";

const SEND_FAILED = "We could not send the WhatsApp OTP right now. Please try again in a minute, or contact HR.";

@Injectable()
export class WhatsAppService {
  private readonly log = new Logger("WhatsApp");

  async sendOtp(phone: string, otp: string): Promise<void> {
    const phoneId = process.env.WABA_PHONE_ID;
    const token = process.env.WABA_TOKEN;
    if (!phoneId || !token) {
      // Local development only: print the OTP so a developer can sign in. Never in production.
      if (process.env.NODE_ENV === "production") {
        this.log.error("WhatsApp (WABA) is not configured; cannot send OTP");
        throw new ServiceUnavailableException(SEND_FAILED);
      }
      this.log.warn(`[DEV] OTP ${otp} -> +91${phone} (WABA not configured)`);
      return;
    }
    try {
      await this.deliver(phone, otp, phoneId, token);
    } catch (e) {
      if (e instanceof ServiceUnavailableException) throw e;
      this.log.error(`WABA request error: ${(e as Error).message}`);
      throw new ServiceUnavailableException(SEND_FAILED);
    }
  }

  private async deliver(phone: string, otp: string, phoneId: string, token: string): Promise<void> {
    const templateName = process.env.WABA_TEMPLATE ?? "srj_connect_varification";
    const templateLang = process.env.WABA_TEMPLATE_LANG ?? "en";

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
        throw new ServiceUnavailableException(SEND_FAILED);
      } else {
        this.log.log(`OTP sent successfully (no-button retry)`);
      }
    } else {
      this.log.log(`OTP sent successfully to +91${phone}`);
    }
  }
}
