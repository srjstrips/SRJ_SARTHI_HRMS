import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../prisma/prisma.service";
import { PushService } from "../notifications/push.service";

/** Every 6 hours, nudges users who still have pending/in-progress tasks. */
@Injectable()
export class TasksReminderCron {
  private readonly log = new Logger("TasksReminderCron");

  constructor(
    private prisma: PrismaService,
    private push: PushService,
  ) {}

  @Cron(CronExpression.EVERY_6_HOURS)
  async remindPendingTasks() {
    const pending = await this.prisma.task.findMany({
      where: { status: { in: ["pending", "in_progress"] } },
      select: { assignedToId: true },
    });
    if (!pending.length) return;

    // Group task count by user so each person gets one push, not one per task.
    const countByUser = new Map<number, number>();
    for (const t of pending) {
      countByUser.set(t.assignedToId, (countByUser.get(t.assignedToId) ?? 0) + 1);
    }

    for (const [userId, count] of countByUser) {
      await this.push
        .sendToUsers([userId], {
          title: "Pending tasks waiting",
          body: `You have ${count} task${count > 1 ? "s" : ""} still pending. Tap to review.`,
          data: { type: "task_reminder" },
        })
        .catch((e) => this.log.warn(`reminder failed for user ${userId}: ${e?.message}`));
    }

    this.log.log(`Sent task reminders to ${countByUser.size} users`);
  }
}
