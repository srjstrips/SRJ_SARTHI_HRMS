import { Injectable, UnauthorizedException } from "@nestjs/common";
import { createHmac } from "crypto";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class TrainingService {
  constructor(private prisma: PrismaService) {}

  // Google Forms webhook ingestion (HMAC-secured)
  async ingestWebhook(payload: any, signature: string) {
    const secret = process.env.TRAINING_WEBHOOK_SECRET ?? "";
    if (secret) {
      const expected = createHmac("sha256", secret)
        .update(JSON.stringify(payload))
        .digest("hex");
      if (signature !== `sha256=${expected}`) {
        throw new UnauthorizedException("Invalid webhook signature");
      }
    }

    return this.prisma.trainingFeedback.create({
      data: {
        trainingName: payload.trainingName ?? payload["Training Name"] ?? "Unknown",
        trainerName: payload.trainerName ?? payload["Trainer Name"],
        date: payload.date ? new Date(payload.date) : null,
        department: payload.department ?? payload["Department"],
        submittedBy: payload.submittedBy ?? payload["Name"],
        email: payload.email ?? payload["Email"],
        rating: payload.rating ? Number(payload.rating) : null,
        comments: payload.comments ?? payload["Comments"],
        rawPayload: payload,
        source: "webhook",
      },
    });
  }

  // Bulk import from parsed Excel rows
  async importFromExcel(rows: Array<Record<string, any>>) {
    const data = rows.map((row) => ({
      trainingName: String(row["Training Name"] ?? row.trainingName ?? ""),
      trainerName: row["Trainer Name"] ?? row.trainerName ?? null,
      date: row["Date"] ? new Date(row["Date"]) : null,
      department: row["Department"] ?? row.department ?? null,
      submittedBy: row["Name"] ?? row.submittedBy ?? null,
      email: row["Email"] ?? row.email ?? null,
      rating: row["Rating"] ? Number(row["Rating"]) : null,
      comments: row["Comments"] ?? row.comments ?? null,
      rawPayload: row,
      source: "excel" as const,
    }));

    return this.prisma.trainingFeedback.createMany({ data, skipDuplicates: false });
  }

  async list(filters: { department?: string; from?: Date; to?: Date }) {
    return this.prisma.trainingFeedback.findMany({
      where: {
        ...(filters.department ? { department: filters.department } : {}),
        ...(filters.from || filters.to
          ? {
              createdAt: {
                ...(filters.from ? { gte: filters.from } : {}),
                ...(filters.to ? { lte: filters.to } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }
}
