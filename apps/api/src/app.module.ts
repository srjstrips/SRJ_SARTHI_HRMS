import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { ThrottlerModule } from "@nestjs/throttler";
import { APP_GUARD } from "@nestjs/core";
import { AppThrottlerGuard } from "./common/throttler.guard";
import { PrismaModule } from "./prisma/prisma.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { StorageModule } from "./storage/storage.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { MastersModule } from "./masters/masters.module";
import { SignupModule } from "./signup/signup.module";
import { SopModule } from "./sop/sop.module";
import { KaizenModule } from "./kaizen/kaizen.module";
import { KraModule } from "./kra/kra.module";
import { TasksModule } from "./tasks/tasks.module";
import { NoticesModule } from "./notices/notices.module";
import { ComplaintsModule } from "./complaints/complaints.module";
import { ChecklistModule } from "./checklist/checklist.module";
import { LeaveModule } from "./leave/leave.module";
import { ChatModule } from "./chat/chat.module";
import { ProjectsModule } from "./projects/projects.module";
import { TrainingModule } from "./training/training.module";
import { SecurityModule } from "./security/security.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { AttendanceModule } from "./attendance/attendance.module";
import { DriveModule } from "./drive/drive.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }]),
    PrismaModule,
    NotificationsModule,
    StorageModule,
    AuthModule,
    UsersModule,
    MastersModule,
    SignupModule,
    SopModule,
    KaizenModule,
    KraModule,
    TasksModule,
    NoticesModule,
    ComplaintsModule,
    ChecklistModule,
    LeaveModule,
    ChatModule,
    ProjectsModule,
    TrainingModule,
    SecurityModule,
    DashboardModule,
    AttendanceModule,
    DriveModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }],
})
export class AppModule {}
