import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";

/**
 * Throttle per IP + account (username/phone) so one office NAT address
 * is not locked out by many employees logging in, while brute force on a
 * single account or number is still limited.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const b = req.body ?? {};
    const who = String(b.username ?? b.phone ?? "").toLowerCase();
    return `${req.ip}|${who}`;
  }
}
