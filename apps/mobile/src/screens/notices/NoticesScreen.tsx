import { useEffect, useState } from "react";
import { FlatList, StyleSheet, RefreshControl } from "react-native";
import { Text, Card, FAB } from "react-native-paper";
import { View } from "react-native";
import { useAuth } from "../../auth/AuthContext";
import { api } from "../../api/client";

interface Notice {
  id: number; title: string; content: string; createdAt: string;
  user: { name: string };
  _count: { likes: number; comments: number };
}

export default function NoticesScreen({ navigation }: any) {
  const { user } = useAuth();
  const canPost = ["super_admin", "director", "hr", "hod"].includes(user?.role ?? "");
  const [notices, setNotices] = useState<Notice[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try { const d = await api<Notice[]>("/notices"); setNotices(d ?? []); }
    catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => {
    load();
    return navigation.addListener("focus", load);
  }, []);

  return (
    <View style={{ flex: 1 }}>
    <FlatList
      data={notices}
      keyExtractor={(i) => String(i.id)}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Text style={styles.empty}>No notices</Text>}
      renderItem={({ item }) => (
        <Card style={styles.card} onPress={() => navigation.navigate("NoticeDetail", { id: item.id })}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: "700" }}>{item.title}</Text>
            <Text variant="bodySmall" style={{ color: "#555", marginTop: 4 }} numberOfLines={2}>{item.content}</Text>
            <Text variant="bodySmall" style={styles.meta}>
              {item.user?.name} · {new Date(item.createdAt).toLocaleDateString()} · ❤️ {item._count.likes} · 💬 {item._count.comments}
            </Text>
          </Card.Content>
        </Card>
      )}
    />
    {canPost && <FAB icon="plus" label="New" style={styles.fab} onPress={() => navigation.navigate("NoticeNew")} />}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, paddingBottom: 90 },
  fab: { position: "absolute", right: 16, bottom: 24 },
  card: { marginBottom: 10 },
  empty: { textAlign: "center", marginTop: 40, color: "#888" },
  meta: { color: "#aaa", marginTop: 6, fontSize: 15 },
});
