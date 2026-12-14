import { Module } from "@nestjs/common";
import { KraController } from "./kra.controller";
import { KraService } from "./kra.service";
import { KraInsightsService } from "./kra.insights.service";

@Module({
  controllers: [KraController],
  providers: [KraService, KraInsightsService],
})
export class KraModule {}
