import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, TextInput } from "react-native-paper";
import Button from "../../components/Button";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";

interface Notice {
  id: number; title: string; content: string; createdAt: string;
  user: { id: number; name: string };
  likes: { userId: number }[];
  comments: { id: number; content: string; userId?: number; user: { name: string }; createdAt: string }[];
}

export default function NoticeDetailScreen({ route, navigation }: any) {
  const { id } = route.params;
  const { user: me } = useAuth();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [meId, setMeId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [comment, setComment] = useState("");
  const [postBusy, setPostBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try { setNotice(await api<Notice>(`/notices/${id}`)); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => {
    load();
    api<{ id: number }>("/users/me").then((u) => setMeId(u.id)).catch(() => {});
  }, [id]);

  async function toggleLike() {
    try {
      await api(`/notices/${id}/like`, { method: "POST" });
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  async function removeNotice() {
    try { await api(`/notices/${id}`, { method: "DELETE" }); navigation.goBack(); }
    catch (e) { setErr((e as Error).message); }
  }

  async function removeComment(commentId: number) {
    try { await api(`/notices/comments/${commentId}`, { method: "DELETE" }); await load(); }
    catch (e) { setErr((e as Error).message); }
  }

  async function postComment() {
    if (!comment.trim()) return;
    setPostBusy(true);
    try {
      await api(`/notices/${id}/comments`, { method: "POST", body: JSON.stringify({ content: comment }) });
      setComment("");
      await load();
    } catch (e) { setErr((e as Error).message); } finally { setPostBusy(false); }
  }

  if (!notice) {
    return <Text style={{ textAlign: "center", marginTop: 40, color: err ? "#B91C1C" : undefined }}>{err ?? "Loading…"}</Text>;
  }

  const isAdmin = me?.role === "super_admin" || me?.role === "hr";
  const canDelete = isAdmin || notice.user?.id === me?.id;
  const likedByMe = meId != null && notice.likes.some((l) => l.userId === meId);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#FBF8F3" }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      {err ? <Text style={styles.err}>{err}</Text> : null}
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium" style={{ fontWeight: "700" }}>{notice.title}</Text>
          <Text variant="bodySmall" style={{ color: "#888", marginTop: 4 }}>
            {notice.user?.name} · {new Date(notice.createdAt).toLocaleDateString()}
          </Text>
          <Text variant="bodyMedium" style={{ marginTop: 12, color: "#444" }}>{notice.content}</Text>
        </Card.Content>
        <Card.Actions>
          <Button
            icon={likedByMe ? "heart" : "heart-outline"}
            onPress={toggleLike}
            compact
            textColor={likedByMe ? "#B91C1C" : undefined}
          >
            {notice.likes.length}
          </Button>
          <Button icon="comment-outline" compact>{notice.comments.length}</Button>
          {canDelete && <Button icon="delete-outline" compact textColor="#B91C1C" onPress={removeNotice}>Delete</Button>}
        </Card.Actions>
      </Card>

      <Text variant="titleSmall" style={styles.sectionTitle}>Comments</Text>
      <Card style={styles.card}>
        <Card.Content>
          {notice.comments.length === 0 && (
            <Text variant="bodySmall" style={{ color: "#aaa" }}>No comments yet</Text>
          )}
          {notice.comments.map((c) => (
            <View key={c.id} style={styles.commentRow}>
              <Text variant="labelMedium" style={{ fontWeight: "700" }}>{c.user?.name}</Text>
              <Text variant="bodySmall" style={{ color: "#555", marginTop: 2 }}>{c.content}</Text>
              {(isAdmin || c.userId === me?.id) && (
                <Text style={{ color: "#B91C1C", fontSize: 17, marginTop: 2 }} onPress={() => removeComment(c.id)}>Delete comment</Text>
              )}
              <Text variant="bodySmall" style={{ color: "#bbb", fontSize: 17, marginTop: 2 }}>
                {new Date(c.createdAt).toLocaleDateString()}
              </Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <TextInput value={comment} onChangeText={setComment} placeholder="Write a comment…"
              style={{ flex: 1, height: 48 }} />
            <Button mode="contained-tonal" onPress={postComment} loading={postBusy} compact style={{ alignSelf: "center" }}>Post</Button>
          </View>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { margin: 12, marginBottom: 0 },
  sectionTitle: { marginLeft: 12, marginTop: 16, marginBottom: 4, fontWeight: "700", color: "#555" },
  commentRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#f0f0f0" },
  err: { color: "#B91C1C", textAlign: "center", marginTop: 12, marginHorizontal: 12 },
});
