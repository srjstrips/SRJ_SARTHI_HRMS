import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Button, TextInput, IconButton } from "react-native-paper";
import { api } from "../../api/client";

interface Notice {
  id: number; title: string; content: string; createdAt: string;
  author: { name: string };
  _count: { likes: number; comments: number };
  likedByMe: boolean;
  comments: { id: number; content: string; author: { name: string }; createdAt: string }[];
}

export default function NoticeDetailScreen({ route }: any) {
  const { id } = route.params;
  const [notice, setNotice] = useState<Notice | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [comment, setComment] = useState("");
  const [postBusy, setPostBusy] = useState(false);

  async function load() {
    try { setNotice(await api<Notice>(`/notices/${id}`)); } catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, [id]);

  async function toggleLike() {
    try {
      await api(`/notices/${id}/like`, { method: "POST" });
      setNotice((n) => n ? {
        ...n, likedByMe: !n.likedByMe,
        _count: { ...n._count, likes: n._count.likes + (n.likedByMe ? -1 : 1) },
      } : n);
    } catch { /* ignore */ }
  }

  async function postComment() {
    if (!comment.trim()) return;
    setPostBusy(true);
    try {
      await api(`/notices/${id}/comments`, { method: "POST", body: JSON.stringify({ content: comment }) });
      setComment("");
      await load();
    } catch { /* ignore */ } finally { setPostBusy(false); }
  }

  if (!notice) return <Text style={{ textAlign: "center", marginTop: 40 }}>Loading…</Text>;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#FAF7F2" }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={{ fontWeight: "bold" }}>{notice.title}</Text>
          <Text variant="bodySmall" style={{ color: "#888", marginTop: 4 }}>
            {notice.author?.name} · {new Date(notice.createdAt).toLocaleDateString()}
          </Text>
          <Text variant="bodyMedium" style={{ marginTop: 12, color: "#444" }}>{notice.content}</Text>
        </Card.Content>
        <Card.Actions>
          <Button
            icon={notice.likedByMe ? "heart" : "heart-outline"}
            onPress={toggleLike}
            compact
            textColor={notice.likedByMe ? "#ef4444" : undefined}
          >
            {notice._count.likes}
          </Button>
          <Button icon="comment-outline" compact>{notice._count.comments}</Button>
        </Card.Actions>
      </Card>

      <Text variant="titleSmall" style={styles.sectionTitle}>Comments</Text>
      <Card style={styles.card}>
        <Card.Content>
          {notice.comments?.length === 0 && (
            <Text variant="bodySmall" style={{ color: "#aaa" }}>No comments yet</Text>
          )}
          {notice.comments?.map((c) => (
            <View key={c.id} style={styles.commentRow}>
              <Text variant="labelMedium" style={{ fontWeight: "600" }}>{c.author?.name}</Text>
              <Text variant="bodySmall" style={{ color: "#555", marginTop: 2 }}>{c.content}</Text>
              <Text variant="bodySmall" style={{ color: "#bbb", fontSize: 11, marginTop: 2 }}>
                {new Date(c.createdAt).toLocaleDateString()}
              </Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <TextInput value={comment} onChangeText={setComment} placeholder="Write a comment…"
              style={{ flex: 1, height: 40 }} dense />
            <Button mode="contained-tonal" onPress={postComment} loading={postBusy} compact style={{ alignSelf: "center" }}>Post</Button>
          </View>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { margin: 12, marginBottom: 0 },
  sectionTitle: { marginLeft: 12, marginTop: 16, marginBottom: 4, fontWeight: "600", color: "#555" },
  commentRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#f0f0f0" },
});
