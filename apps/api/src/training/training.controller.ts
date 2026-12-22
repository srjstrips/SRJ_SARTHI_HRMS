import {
  Body, Controller, Get, Headers, Post, Query, Req, UseGuards,
  UploadedFile, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { TrainingService } from "./training.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { Roles, RolesGuard } from "../auth/roles.guard";
import * as XLSX from "xlsx";

@Controller("training")
export class TrainingController {
  constructor(private training: TrainingService) {}

  // Public webhook endpoint — secured by HMAC signature
  @Post("webhook")
  webhook(
    @Body() payload: any,
    @Headers("x-hub-signature-256") signature: string,
  ) {
    return this.training.ingestWebhook(payload, signature ?? "");
  }

  @Post("import")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("super_admin", "hr", "director")
  @UseInterceptors(FileInterceptor("file"))
  async importExcel(@UploadedFile() file: Express.Multer.File) {
    const workbook = XLSX.read(file.buffer, { type: "buffer", cellDates: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows: any[] = XLSX.utils.sheet_to_json(sheet);
    return this.training.importFromExcel(rows);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  list(@Req() req: AuthedRequest, @Query() q: any) {
    if (!["super_admin", "hr", "director"].includes(req.user.role)) {
      return [];
    }
    return this.training.list({
      department: q.department,
      from: q.from ? new Date(q.from) : undefined,
      to: q.to ? new Date(q.to) : undefined,
    });
  }
}
