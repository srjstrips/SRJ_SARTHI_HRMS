-- AlterTable
ALTER TABLE "ChatRoomMember" ADD COLUMN     "isAdmin" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ChatMessage" ADD COLUMN     "isSystem" BOOLEAN NOT NULL DEFAULT false;


-- Existing groups: the creator becomes admin.
UPDATE "ChatRoomMember" m SET "isAdmin" = true
FROM "ChatRoom" r
WHERE r."id" = m."roomId" AND r."isGroup" = true AND r."createdById" = m."userId";
