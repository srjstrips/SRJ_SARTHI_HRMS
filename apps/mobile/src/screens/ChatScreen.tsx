import { useEffect, useRef, useState } from "react";
import {
  View, Text, FlatList, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Dimensions, KeyboardAvoidingView, Platform,
} from "react-native";
import { api } from "../api/client";

const { width } = Dimensions.get("window");
const sc = (n: number) => Math.round((width / 375) * n);

type Room = {
  id: number; name: string | null; isGroup: boolean;
  members: { id: number; name: string }[];
  lastMessage: { id: number; message: string | null; createdAt: string } | null;
};
type Message = {
  id: number; roomId: number; message: string | null;
  createdAt: string; deleted: boolean;
  sender: { id: number; name: string };
};

export default function ChatScreen() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [active, setActive] = useState<Room | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<{ id: number; name: string } | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [meData, roomsData] = await Promise.all([
          api<{ id: number; name: string }>("/users/me"),
          api<Room[]>("/chat/rooms"),
        ]);
        setMe(meData);
        setRooms(roomsData);
      } catch { } finally { setLoading(false); }
    })();
  }, []);

  async function openRoom(r: Room) {
    setActive(r); setMessages([]);
    try {
      const hist = await api<Message[]>(`/chat/rooms/${r.id}/messages`);
      setMessages(hist);
    } catch { }
  }

  async function send() {
    if (!active || !draft.trim()) return;
    setSending(true);
    try {
      await api(`/chat/rooms/${active.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: draft }),
      });
      setDraft("");
      const hist = await api<Message[]>(`/chat/rooms/${active.id}/messages`);
      setMessages(hist);
    } catch { } finally { setSending(false); }
  }

  function roomLabel(r: Room): string {
    if (r.name) return r.name;
    const other = r.members.find((m) => m.id !== me?.id);
    return other?.name ?? "Chat";
  }

  if (active) {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 60}>
        <View style={styles.container}>
          {/* Chat header */}
          <View style={styles.chatHeader}>
            <TouchableOpacity onPress={() => setActive(null)} style={styles.backBtn}>
              <Text style={styles.backBtnText}>‹</Text>
            </TouchableOpacity>
            <View style={styles.chatHeaderInfo}>
              <View style={styles.chatAvatar}>
                <Text style={styles.chatAvatarText}>{roomLabel(active).charAt(0).toUpperCase()}</Text>
              </View>
              <Text style={styles.chatHeaderName}>{roomLabel(active)}</Text>
            </View>
          </View>

          {/* Messages */}
          <FlatList
            data={messages}
            keyExtractor={(m) => String(m.id)}
            inverted
            contentContainerStyle={{ padding: sc(12) }}
            renderItem={({ item: m }) => {
              const isMine = m.sender.id === me?.id;
              return (
                <View style={[styles.msgRow, isMine && styles.msgRowMine]}>
                  {!isMine && <Text style={styles.msgSender}>{m.sender.name}</Text>}
                  <View style={[styles.msgBubble, isMine ? styles.msgBubbleMine : styles.msgBubbleOther]}>
                    <Text style={[styles.msgText, isMine && { color: "#fff" }]}>
                      {m.deleted ? <Text style={{ fontStyle: "italic", opacity: 0.6 }}>Message deleted</Text> : m.message}
                    </Text>
                    <Text style={[styles.msgTime, isMine && { color: "rgba(255,255,255,0.7)" }]}>
                      {new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </Text>
                  </View>
                </View>
              );
            }}
          />

          {/* Input */}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.msgInput}
              value={draft}
              onChangeText={setDraft}
              placeholder="Type a message…"
              placeholderTextColor="#9CA3AF"
              multiline
            />
            <TouchableOpacity style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.5 }]} onPress={send} disabled={!draft.trim() || sending}>
              <Text style={styles.sendBtnText}>➤</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#EA580C" size="large" /></View>
      ) : rooms.length === 0 ? (
        <View style={styles.center}><Text style={styles.emptyText}>No conversations yet</Text></View>
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(r) => String(r.id)}
          contentContainerStyle={{ padding: sc(12) }}
          renderItem={({ item: r }) => (
            <TouchableOpacity style={styles.roomCard} onPress={() => openRoom(r)}>
              <View style={styles.roomAvatar}>
                <Text style={styles.roomAvatarText}>{roomLabel(r).charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.roomName}>{roomLabel(r)}</Text>
                {r.lastMessage?.message && (
                  <Text style={styles.roomPreview} numberOfLines={1}>{r.lastMessage.message}</Text>
                )}
              </View>
              {r.lastMessage?.createdAt && (
                <Text style={styles.roomTime}>
                  {new Date(r.lastMessage.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </Text>
              )}
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: sc(14), color: "#6B7280" },
  chatHeader: {
    flexDirection: "row", alignItems: "center", backgroundColor: "#fff",
    paddingHorizontal: sc(12), paddingVertical: sc(10),
    borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  backBtn: { padding: sc(8), marginRight: sc(4) },
  backBtnText: { fontSize: sc(24), color: "#EA580C", fontWeight: "600" },
  chatHeaderInfo: { flexDirection: "row", alignItems: "center", gap: sc(10) },
  chatAvatar: {
    width: sc(36), height: sc(36), borderRadius: sc(18),
    backgroundColor: "#EA580C", alignItems: "center", justifyContent: "center",
  },
  chatAvatarText: { color: "#fff", fontWeight: "700", fontSize: sc(15) },
  chatHeaderName: { fontSize: sc(16), fontWeight: "600", color: "#111827" },
  msgRow: { marginBottom: sc(10), alignItems: "flex-start" },
  msgRowMine: { alignItems: "flex-end" },
  msgSender: { fontSize: sc(11), color: "#6B7280", marginBottom: sc(2), marginLeft: sc(4) },
  msgBubble: { maxWidth: width * 0.72, borderRadius: sc(16), padding: sc(10) },
  msgBubbleMine: { backgroundColor: "#EA580C", borderBottomRightRadius: sc(4) },
  msgBubbleOther: { backgroundColor: "#fff", borderBottomLeftRadius: sc(4), borderWidth: 1, borderColor: "#F3F4F6" },
  msgText: { fontSize: sc(14), color: "#111827", lineHeight: sc(20) },
  msgTime: { fontSize: sc(10), color: "#6B7280", marginTop: sc(2), textAlign: "right" },
  inputRow: {
    flexDirection: "row", alignItems: "flex-end", gap: sc(8),
    backgroundColor: "#fff", padding: sc(10), borderTopWidth: 1, borderTopColor: "#F3F4F6",
  },
  msgInput: {
    flex: 1, backgroundColor: "#F3F4F6", borderRadius: sc(20),
    paddingHorizontal: sc(14), paddingVertical: sc(10),
    fontSize: sc(14), color: "#111827", maxHeight: sc(100),
  },
  sendBtn: {
    width: sc(42), height: sc(42), borderRadius: sc(21),
    backgroundColor: "#EA580C", alignItems: "center", justifyContent: "center",
  },
  sendBtnText: { color: "#fff", fontSize: sc(16) },
  roomCard: {
    flexDirection: "row", alignItems: "center", gap: sc(12),
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(14),
    marginBottom: sc(8), borderWidth: 1, borderColor: "#F3F4F6",
  },
  roomAvatar: {
    width: sc(44), height: sc(44), borderRadius: sc(22),
    backgroundColor: "#EA580C", alignItems: "center", justifyContent: "center",
  },
  roomAvatarText: { color: "#fff", fontWeight: "700", fontSize: sc(18) },
  roomName: { fontSize: sc(15), fontWeight: "600", color: "#111827" },
  roomPreview: { fontSize: sc(13), color: "#6B7280", marginTop: 2 },
  roomTime: { fontSize: sc(11), color: "#9CA3AF" },
});
