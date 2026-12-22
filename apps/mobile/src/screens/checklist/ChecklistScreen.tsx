import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl } from "react-native";
import { Text, Card, Checkbox, Chip, Button } from "react-native-paper";
import { useAuth } from "../../auth/AuthContext";
import { api } from "../../api/client";

interface Item { id: number; position: number; text: string }
interface Template { id: number; title: string; frequency: string; items: Item[] }
interface Run {
  id: number; periodKey: string; completedCount: number; totalCount: number;
  completions: { itemId: number; checked: boolean; note: string | null }[];
}

interface TeamRow { id: number; userId: number; completedCount: number; totalCount: number; user: { id: number; name: string } }

export default function ChecklistScreen({ navigation }: any) {
  const { user } = useAuth();
  const canManage = ["super_admin", "director", "hr", "hod"].includes(user?.role ?? "");
  const [team, setTeam] = useState<TeamRow[] | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selected, setSelected] = useState<Template | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function loadRun(t: Template) {
    try {
      const d = await api<{ template: Template; run: Run }>(`/checklists/${t.id}/run`);
      setSelected(d.template); setRun(d.run); setErr(null);
    } catch (e) { setErr((e as Error).message); }
  }

  async function load() {
    try {
      const list = (await api<Template[]>("/checklists")) ?? [];
      setTemplates(list);
      const current = list.find((t) => t.id === selected?.id) ?? list[0] ?? null;
      if (current) await loadRun(current);
      else { setSelected(null); setRun(null); }
      setErr(null);
    } catch (e) { setErr((e as Error).message); }
    finally { setLoaded(true); }
  }

  async function showTeam() {
    if (!selected) return;
    try { setTeam((await api<TeamRow[]>(`/checklists/${selected.id}/team`)) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }

  async function archive() {
    if (!selected) return;
    try { await api(`/checklists/${selected.id}/archive`, { method: "PATCH" }); setTeam(null); setSelected(null); await load(); }
    catch (e) { setErr((e as Error).message); }
  }

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => {
    load();
    return navigation.addListener("focus", load);
  }, []);

  async function tick(itemId: number, checked: boolean) {
    if (!selected) return;
    try {
      setRun(await api<Run>(`/checklists/${selected.id}/tick`, {
        method: "POST", body: JSON.stringify({ itemId, checked }),
      }));
      setErr(null);
    } catch (e) { setErr((e as Error).message); }
  }

  const isChecked = (itemId: number) =>
    run?.completions.some((c) => c.itemId === itemId && c.checked) ?? false;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FAF7F2" }}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {err ? <Text style={styles.err}>{err}</Text> : null}

      {canManage && (
        <Button mode="contained-tonal" icon="plus" style={{ marginBottom: 12 }} onPress={() => navigation.navigate("ChecklistNew")}>New checklist</Button>
      )}

      {loaded && templates.length === 0 && !err ? (
        <Text style={styles.empty}>No checklists assigned</Text>
      ) : null}

      {templates.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {templates.map((t) => (
            <Chip
              key={t.id}
              selected={selected?.id === t.id}
              onPress={() => { setTeam(null); loadRun(t); }}
              style={{ marginRight: 8 }}
            >
              {t.title}
            </Chip>
          ))}
        </ScrollView>
      )}

      {selected && run ? (
        <Card style={styles.card}>
          <Card.Title
            title={selected.title}
            subtitle={`${run.completedCount}/${run.totalCount} completed · ${selected.frequency} · ${run.periodKey}`}
          />
          <Card.Content>
            {selected.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <Checkbox
                  status={isChecked(item.id) ? "checked" : "unchecked"}
                  onPress={() => tick(item.id, !isChecked(item.id))}
                />
                <Text
                  variant="bodyMedium"
                  style={{
                    flex: 1, paddingTop: 8,
                    textDecorationLine: isChecked(item.id) ? "line-through" : "none",
                    color: isChecked(item.id) ? "#aaa" : "#333",
                  }}
                >
                  {item.text}
                </Text>
              </View>
            ))}
          </Card.Content>
        </Card>
      ) : null}

      {canManage && selected && (
        <View style={{ marginTop: 12 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button mode="outlined" onPress={showTeam}>Team progress</Button>
            <Button mode="outlined" textColor="#DC2626" onPress={archive}>Archive</Button>
          </View>
          {team && (
            <Card style={[styles.card, { marginTop: 12 }]}>
              <Card.Title title="Team progress" subtitle={`${selected.title} · current ${selected.frequency} period`} />
              <Card.Content>
                {team.length === 0 && <Text style={{ color: "#888" }}>Nobody has started yet</Text>}
                {team.map((r) => (
                  <View key={r.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}>
                    <Text>{r.user.name}</Text>
                    <Text style={{ fontWeight: "700" }}>{r.completedCount}/{r.totalCount}</Text>
                  </View>
                ))}
              </Card.Content>
            </Card>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12 },
  card: { marginBottom: 12 },
  empty: { textAlign: "center", marginTop: 40, color: "#888" },
  err: { color: "#DC2626", marginBottom: 12, textAlign: "center" },
  itemRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 2 },
});
