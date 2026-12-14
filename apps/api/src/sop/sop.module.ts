import { Module } from "@nestjs/common";
import { SopController } from "./sop.controller";
import { SopService } from "./sop.service";
import { SopHodResolver } from "./sop.hod-resolver";
import { SopPdfService } from "./sop.pdf.service";

@Module({
  controllers: [SopController],
  providers: [SopService, SopHodResolver, SopPdfService],
  exports: [SopService],
})
export class SopModule {}
