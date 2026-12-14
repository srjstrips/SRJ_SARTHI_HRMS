import { Injectable, Logger } from "@nestjs/common";

@Injectable()
export class TelegramService {
  private readonly log = new Logger("Telegram");

  async send(message: string, chatId?: string) {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const defaultChatId = chatId ?? process.env.TELEGRAM_CHAT_ID;

    if (!token || !defaultChatId) {
      this.log.warn(`[DEV] Telegram: ${message}`);
      return;
    }

    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: defaultChatId, text: message, parse_mode: "HTML" }),
      });
      if (!res.ok) {
        this.log.error(`Telegram send failed: ${res.status} ${await res.text()}`);
      }
    } catch (e: any) {
      this.log.error(`Telegram error: ${e?.message}`);
    }
  }

  async alertSecurityEvent(eventType: string, detail: string) {
    await this.send(`🚨 <b>Security Alert</b>\nEvent: <code>${eventType}</code>\n${detail}`);
  }
}
