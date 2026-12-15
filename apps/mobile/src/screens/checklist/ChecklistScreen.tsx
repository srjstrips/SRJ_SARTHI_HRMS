import { useEffect, useState } from "react";
import { FlatList, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Checkbox, Button } from "react-native-paper";
import { api } from "../../api/client";

interface ChecklistItem {
  id: number; title: string; description: string; isCompleted: boolean;
  dueDate: string | null; order: number;
}

interface Checklist {
  id: number; name: string; date: string;
  items: ChecklistItem[];
}

export default function ChecklistScreen({ navigation }: any) {
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try { const d = await api<{ items: Checklist[] }>("/checklist"); setChecklists(d.items ?? []); }
    catch { /* ignore */ }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, []);

  async function completeItem(checklistId: number, itemId: number) {
    try {
      await api(`/checklist/${checklistId}/items/${itemId}/complete`, { method: "POST" });
      setChecklists((prev) =>
        prev.map((c) =>
          c.id === checklistId
            ? { ...c, items: c.items.map((i) => (i.id === itemId ? { ...i, isCompleted: true } : i)) }
            : c
        )
      );
    } catch { /* ignore */ }
  }

  return (
    <FlatList
      data={checklists}
      keyExtractor={(i) => String(i.id)}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Text style={styles.empty}>No checklists assigned</Text>}
      renderItem={({ item: checklist }) => {
        const doneCount = checklist.items.filter((i) => i.isCompleted).length;
        return (
          <Card style={styles.card}>
            <Card.Title
              title={checklist.name}
              subtitle={`${doneCount}/${checklist.items.length} completed · ${new Date(checklist.date).toLocaleDateString()}`}
            />
            <Card.Content>
              {checklist.items.map((item) => (
                <View key={item.id} style={styles.itemRow}>
                  <Checkbox
                    status={item.isCompleted ? "checked" : "unchecked"}
                    onPress={() => !item.isCompleted && completeItem(checklist.id, item.id)}
                  />
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyMedium"
                      style={{ textDecorationLine: item.isCompleted ? "line-through" : "none", color: item.isCompleted ? "#aaa" : "#333" }}>
                      {item.title}
                    </Text>
                    {item.description ? (
                      <Text variant="bodySmall" style={{ color: "#888" }}>{item.description}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </Card.Content>
          </Card>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 12 },
  card: { marginBottom: 12 },
  empty: { textAlign: "center", marginTop: 40, color: "#888" },
  itemRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 4 },
});
