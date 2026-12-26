import { Module } from "@nestjs/common";
import { TasksController } from "./tasks.controller";
import { TasksService } from "./tasks.service";
import { TasksReminderCron } from "./tasks.reminder.cron";

@Module({
  controllers: [TasksController],
  providers: [TasksService, TasksReminderCron],
})
export class TasksModule {}
