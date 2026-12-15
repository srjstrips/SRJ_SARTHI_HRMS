import { Injectable, OnModuleInit, BadRequestException } from "@nestjs/common";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomBytes } from "crypto";

const GENERAL_MIME = /^(image\/(png|jpe?g|gif|webp)|application\/pdf)$/;
const GENERAL_MAX = 20 * 1024 * 1024; // 20 MB — matches BRD limit

const MODULE_LIMITS: Record<string, { maxBytes: number; mime: RegExp }> = {
  sop: {
    maxBytes: 10 * 1024 * 1024,
    mime: /^(application\/pdf|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/msword|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.ms-excel)$/,
  },
  kaizen: {
    maxBytes: GENERAL_MAX,
    mime: /^(image\/(png|jpe?g|webp)|application\/pdf|application\/vnd\..+|application\/msword)$/,
  },
  chat: {
    maxBytes: 50 * 1024 * 1024,
    mime: /.+/,
  },
  profile: {
    maxBytes: 5 * 1024 * 1024,
    mime: /^image\/(png|jpe?g|webp)$/,
  },
  task: {
    maxBytes: GENERAL_MAX,
    mime: GENERAL_MIME,
  },
  notice: {
    maxBytes: GENERAL_MAX,
    mime: GENERAL_MIME,
  },
  checklist: {
    maxBytes: GENERAL_MAX,
    mime: GENERAL_MIME,
  },
  training: {
    maxBytes: GENERAL_MAX,
    mime: /^application\/vnd\.(openxmlformats-officedocument\.spreadsheetml\.sheet|ms-excel)$/,
  },
};

@Injectable()
export class StorageService implements OnModuleInit {
  private client: S3Client;
  private bucket = process.env.S3_BUCKET ?? "sarthi-uploads";

  constructor() {
    this.client = new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION ?? "us-east-1",
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY ?? "minioadmin",
        secretAccessKey: process.env.S3_SECRET_KEY ?? "minioadmin",
      },
    });
  }

  async onModuleInit() {
    if (!process.env.S3_ENDPOINT) return;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      } catch {
        // MinIO not available in dev — storage endpoints will fail gracefully
      }
    }
  }

  getLimits(module: string) {
    const l = MODULE_LIMITS[module];
    if (!l) throw new BadRequestException("Unknown upload module");
    return l;
  }

  buildKey(module: string, userId: number, fileName: string): string {
    const safe = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
    const rand = randomBytes(8).toString("hex");
    const date = new Date().toISOString().slice(0, 10);
    return `${module}/${date}/u${userId}/${rand}_${safe}`;
  }

  async presignPut(params: {
    module: string;
    userId: number;
    fileName: string;
    contentType: string;
    size: number;
  }) {
    const limits = this.getLimits(params.module);
    if (params.size > limits.maxBytes)
      throw new BadRequestException(
        `File too large. Max ${Math.round(limits.maxBytes / 1024 / 1024)}MB`,
      );
    if (!limits.mime.test(params.contentType))
      throw new BadRequestException(`Content type not allowed: ${params.contentType}`);

    const key = this.buildKey(params.module, params.userId, params.fileName);
    const url = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: params.contentType,
        ContentLength: params.size,
      }),
      { expiresIn: 300 },
    );
    return { uploadUrl: url, key, expiresIn: 300 };
  }

  async presignGet(key: string, downloadName?: string) {
    const url = await getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: downloadName
          ? `attachment; filename="${downloadName}"`
          : undefined,
      }),
      { expiresIn: 300 },
    );
    return { url, expiresIn: 300 };
  }

  async delete(key: string) {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
