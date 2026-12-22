import { z } from "zod";

export const CreateRoomSchema = z.object({
  name: z.string().max(120).optional(),
  memberIds: z.array(z.number().int().positive()).min(1).max(100),
});

export const SendMessageSchema = z.object({
  roomId: z.number().int().positive(),
  message: z.string().max(4000).optional(),
  attachmentKey: z.string().max(500).optional(),
  attachmentName: z.string().max(255).optional(),
  attachmentType: z.string().max(200).optional(),
}).refine((d) => (d.message ?? "").trim().length > 0 || d.attachmentKey, {
  message: "Message or attachment required",
});

/** Socket events (shared contract between server + clients). */
export const SocketEvents = {
  // Rooms
  JOIN_ROOM: "chat:join",
  LEAVE_ROOM: "chat:leave",
  // Messages
  MESSAGE: "chat:message",
  MESSAGE_NEW: "chat:message:new",
  MESSAGE_UPDATED: "chat:message:updated", // edit, delete-for-everyone, reaction, pin
  ROOM_UPDATED: "chat:room:updated", // group members / name / admins changed
  TYPING: "chat:typing",
  READ: "chat:read",
  // Presence
  PRESENCE: "presence",
  // Calls (WebRTC signaling)
  CALL_INVITE: "call:invite",
  CALL_ACCEPT: "call:accept",
  CALL_REJECT: "call:reject",
  CALL_END: "call:end",
  CALL_SDP: "call:sdp",
  CALL_ICE: "call:ice",
} as const;
