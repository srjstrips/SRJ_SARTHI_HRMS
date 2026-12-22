/** Which users currently have a live socket (shared by the gateway and the service). */
const sockets = new Map<number, Set<string>>();

export const presence = {
  add(userId: number, socketId: string) {
    const set = sockets.get(userId) ?? new Set<string>();
    set.add(socketId);
    sockets.set(userId, set);
  },
  /** Returns true when this was the user's last socket (they just went offline). */
  remove(userId: number, socketId: string): boolean {
    const set = sockets.get(userId);
    if (!set) return false;
    set.delete(socketId);
    if (set.size === 0) {
      sockets.delete(userId);
      return true;
    }
    return false;
  },
  has(userId: number) {
    return sockets.has(userId);
  },
};

/** REST-only clients (the mobile app) count as online for a little while after their last request. */
export const ONLINE_WINDOW_MS = 70_000;
export function isOnline(userId: number, lastSeenAt?: Date | null): boolean {
  return presence.has(userId) || (!!lastSeenAt && Date.now() - lastSeenAt.getTime() < ONLINE_WINDOW_MS);
}
