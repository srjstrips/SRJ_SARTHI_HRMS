import { Module } from "@nestjs/common";
import { MulterModule } from "@nestjs/platform-express";
import { TrainingService } from "./training.service";
import { TrainingController } from "./training.controller";
import { PrismaModule } from "../prisma/prisma.module";

@Module({
  imports: [PrismaModule, MulterModule.register({ limits: { fileSize: 20 * 1024 * 1024 } })],
  controllers: [TrainingController],
  providers: [TrainingService],
})
export class TrainingModule {}
