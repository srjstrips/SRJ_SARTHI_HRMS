import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { StorageService } from "./storage.service";
import { JwtAuthGuard, type AuthedRequest } from "../auth/jwt.guard";
import { ZodValidationPipe } from "../common/zod.pipe";

const PresignPutSchema = z.object({
  module: z.enum(["sop", "kaizen", "chat", "profile"]),
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(1).max(200),
  size: z.number().int().positive(),
});

const PresignGetSchema = z.object({
  key: z.string().min(1).max(500),
  downloadName: z.string().max(255).optional(),
});

@Controller("storage")
@UseGuards(JwtAuthGuard)
export class StorageController {
  constructor(private storage: StorageService) {}

  @Post("presign-put")
  presignPut(
    @Req() req: AuthedRequest,
    @Body(new ZodValidationPipe(PresignPutSchema))
    body: z.infer<typeof PresignPutSchema>,
  ) {
    return this.storage.presignPut({
      module: body.module,
      userId: req.user.sub,
      fileName: body.fileName,
      contentType: body.contentType,
      size: body.size,
    });
  }

  @Post("presign-get")
  presignGet(
    @Body(new ZodValidationPipe(PresignGetSchema))
    body: z.infer<typeof PresignGetSchema>,
  ) {
    return this.storage.presignGet(body.key, body.downloadName);
  }
}
