-- CreateEnum
CREATE TYPE "PostType" AS ENUM ('text', 'photo', 'video', 'reel');

-- CreateEnum
CREATE TYPE "PostStatus" AS ENUM ('draft', 'published');

-- CreateEnum
CREATE TYPE "PostVisibility" AS ENUM ('all', 'my_department', 'custom');

-- AlterTable
ALTER TABLE "Notice" ADD COLUMN     "isOfficial" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isPinned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "status" "PostStatus" NOT NULL DEFAULT 'published',
ADD COLUMN     "targetDeptIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "targetRoles" "Role"[] DEFAULT ARRAY[]::"Role"[],
ADD COLUMN     "type" "PostType" NOT NULL DEFAULT 'text',
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "visibility" "PostVisibility" NOT NULL DEFAULT 'all',
ALTER COLUMN "title" DROP NOT NULL,
ALTER COLUMN "content" SET DEFAULT '';

-- AlterTable
ALTER TABLE "NoticeComment" ADD COLUMN     "parentId" INTEGER;

-- AlterTable
ALTER TABLE "NoticeAttachment" ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "NoticeCommentLike" (
    "commentId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoticeCommentLike_pkey" PRIMARY KEY ("commentId","userId")
);

-- CreateTable
CREATE TABLE "NoticeView" (
    "noticeId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoticeView_pkey" PRIMARY KEY ("noticeId","userId")
);

-- CreateIndex
CREATE INDEX "Notice_status_publishedAt_idx" ON "Notice"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "Notice_userId_idx" ON "Notice"("userId");

-- CreateIndex
CREATE INDEX "NoticeComment_parentId_idx" ON "NoticeComment"("parentId");

-- AddForeignKey
ALTER TABLE "NoticeComment" ADD CONSTRAINT "NoticeComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "NoticeComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoticeCommentLike" ADD CONSTRAINT "NoticeCommentLike_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "NoticeComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoticeCommentLike" ADD CONSTRAINT "NoticeCommentLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoticeView" ADD CONSTRAINT "NoticeView_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "Notice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoticeView" ADD CONSTRAINT "NoticeView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing notices: they were live, so publish them at their creation time
UPDATE "Notice" SET "publishedAt" = "createdAt" WHERE "publishedAt" IS NULL;
-- Move old single department / role targets into the new visibility fields
UPDATE "Notice" SET "visibility" = 'custom', "targetDeptIds" = ARRAY["targetDeptId"] WHERE "targetDeptId" IS NOT NULL;
UPDATE "Notice" SET "visibility" = 'custom', "targetRoles" = ARRAY["targetRole"] WHERE "targetRole" IS NOT NULL;
