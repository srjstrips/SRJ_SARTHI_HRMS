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

  // HOD Self KRA (Level 3) -----------------------------------------------

  @Get("hod-self")
  @UseGuards(RolesGuard)
  @Roles(Role.HOD, "sub_hod" as any, Role.SUPER_ADMIN)
  hodSelfRatings(@Req() req: AuthedRequest, @Query("month") month?: string) {
    return this.kra.hodSelfRatings(req.user.sub, month ?? currentMonth());
  }

  @Post("hod-self")
  @UseGuards(RolesGuard)
  @Roles(Role.HOD, "sub_hod" as any, Role.SUPER_ADMIN)
  submitHodSelf(
    @Req() req: AuthedRequest,
    @Body() body: { kraPointId: number; ratingMonth: string; selfRating: number },
  ) {
    return this.kra.submitHodSelfRating(req.user.sub, req.user.role, body);
  }

  @Get("hod-self/score")
  @UseGuards(RolesGuard)
  @Roles(Role.HOD, "sub_hod" as any, Role.SUPER_ADMIN, Role.DIRECTOR)
  hodCompositeScore(@Req() req: AuthedRequest, @Query("month") month?: string, @Query("hodId") hodId?: string) {
    const id = hodId ? Number(hodId) : req.user.sub;
    return this.kra.hodCompositeScore(id, month ?? currentMonth());
  }

  // Director rates HOD KRA points (Level 4) ------------------------------

  @Post("director-hod-rating")
  @UseGuards(RolesGuard)
  @Roles(Role.DIRECTOR, Role.SUPER_ADMIN)
  submitDirectorHodRating(
    @Req() req: AuthedRequest,
    @Body() body: { hodUserId: number; kraPointId: number; ratingMonth: string; directorRating: number },
  ) {
    return this.kra.submitDirectorHodRating(req.user.role, body);
  }

  @Get("director-hod-view")
  @UseGuards(RolesGuard)
  @Roles(Role.DIRECTOR, Role.SUPER_ADMIN)
  allHodRatings(@Query("month") month?: string) {
    return this.kra.allHodRatingsForDirector(month ?? currentMonth());
  }

  // Composite score for employee ------------------------------------------

  @Get("score")
  myScore(@Req() req: AuthedRequest, @Query("month") month?: string) {
    return this.kra.compositeScore(req.user.sub, month ?? currentMonth());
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
