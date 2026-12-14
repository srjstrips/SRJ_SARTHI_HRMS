import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { KraService } from "./kra.service";
import { KraInsightsService } from "./kra.insights.service";
import {
  SelfRatingSchema,
  HodRatingSchema,
  DirectorRatingSchema,
  KraPointCreateSchema,
  currentMonth,
} from "@sarthi/shared";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";
import { Role } from "@sarthi/shared";
import { ZodValidationPipe } from "../common/zod.pipe";

@Controller("kra")
@UseGuards(JwtAuthGuard)
export class KraController {
  constructor(
    private kra: KraService,
    private insights: KraInsightsService,
  ) {}

  @Get("points")
  myPoints(@Req() req: AuthedRequest) {
    return this.kra.pointsForUser(req.user.sub);
  }

  @Post("points")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR)
  createPoint(
    @Body(new ZodValidationPipe(KraPointCreateSchema))
    body: z.infer<typeof KraPointCreateSchema>,
  ) {
    return this.kra.createPoint(body);
  }

  @Get("self")
  mySelfRatings(
    @Req() req: AuthedRequest,
    @Query("month") month?: string,
  ) {
    return this.kra.mySelfRatings(req.user.sub, month ?? currentMonth());
  }

  @Post("self")
  submitSelf(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(SelfRatingSchema)) body: z.infer<typeof SelfRatingSchema>,
  ) {
    return this.kra.submitSelfRating(req.user, body);
  }

  @Get("team-pending")
  @UseGuards(RolesGuard)
  @Roles(Role.HOD, Role.SUPER_ADMIN)
  teamPending(@Req() req: AuthedRequest, @Query("month") month?: string) {
    return this.kra.teamPendingForHod(req.user.sub, month ?? currentMonth());
  }

  @Post("hod-rating")
  @UseGuards(RolesGuard)
  @Roles(Role.HOD, Role.SUPER_ADMIN)
  submitHodRating(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(HodRatingSchema)) body: z.infer<typeof HodRatingSchema>,
  ) {
    return this.kra.submitHodRating(req.user, body);
  }

  @Post("director-rating")
  @UseGuards(RolesGuard)
  @Roles(Role.DIRECTOR, Role.SUPER_ADMIN)
  submitDirectorRating(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(DirectorRatingSchema))
    body: z.infer<typeof DirectorRatingSchema>,
  ) {
    return this.kra.submitDirectorRating(req.user, body);
  }

  // Insights ---------------------------------------------------------

  @Get("insights/top")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD)
  top() {
    return this.insights.topPerformers();
  }

  @Get("insights/attention")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR, Role.HR, Role.HOD)
  attention() {
    return this.insights.needsAttention();
  }

  @Get("insights/hods")
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.DIRECTOR)
  hodBoard() {
    return this.insights.hodBoard();
  }
}
