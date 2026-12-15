import { useEffect, useState } from "react";
import { FlatList, StyleSheet, RefreshControl } from "react-native";
import { Text, Card } from "react-native-paper";
import { api } from "../../api/client";

interface Notice {
  id: number; title: string; content: string; createdAt: string;
  author: { name: string };
  _count: { likes: number; comments: number };
}

export default function NoticesScreen({ navigation }: any) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try { const d = await api<{ items: Notice[] }>("/notices"); setNotices(d.items ?? []); }
    catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, []);

  return (
    <FlatList
      data={notices}
      keyExtractor={(i) => String(i.id)}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Text style={styles.empty}>No notices</Text>}
      renderItem={({ item }) => (
        <Card style={styles.card} onPress={() => navigation.navigate("NoticeDetail", { id: item.id })}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: "600" }}>{item.title}</Text>
            <Text variant="bodySmall" style={{ color: "#555", marginTop: 4 }} numberOfLines={2}>{item.content}</Text>
            <Text variant="bodySmall" style={styles.meta}>
              {item.author?.name} · {new Date(item.createdAt).toLocaleDateString()} · ❤️ {item._count.likes} · 💬 {item._count.comments}
            </Text>
          </Card.Content>
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 12 },
  card: { marginBottom: 10 },
  empty: { textAlign: "center", marginTop: 40, color: "#888" },
  meta: { color: "#aaa", marginTop: 6, fontSize: 12 },
});
