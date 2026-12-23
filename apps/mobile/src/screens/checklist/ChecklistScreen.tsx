import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, RefreshControl, TouchableOpacity } from "react-native";
import { Text, Card, Checkbox, Chip } from "react-native-paper";
import Button from "../../components/Button";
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

  // TODO(backend): API has no "problem" state or photo. "No, problem" is kept on screen only; "Yes, OK" uses the same tick call as before.
  const [idx, setIdx] = useState(0);
  const [problems, setProblems] = useState<Record<number, boolean>>({});
  useEffect(() => { setIdx(0); setProblems({}); }, [selected?.id]);
  const items = selected?.items ?? [];
  const cur = items[Math.min(idx, Math.max(items.length - 1, 0))];
  const done = run?.completedCount ?? 0;
  const total = run?.totalCount ?? items.length;
  const pct = total ? (done / total) * 100 : 0;

  function answerOk() {
    if (!cur) return;
    setProblems((p) => ({ ...p, [cur.id]: false }));
    if (!isChecked(cur.id)) tick(cur.id, true);
    if (idx < items.length - 1) setIdx(idx + 1);
  }
  function answerProblem() {
    if (!cur) return;
    if (isChecked(cur.id)) tick(cur.id, false);
    setProblems((p) => ({ ...p, [cur.id]: true }));
    if (idx < items.length - 1) setIdx(idx + 1);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FBF8F3" }}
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
              style={{ marginRight: 8, minHeight: 48, justifyContent: "center" }}
              textStyle={{ fontSize: 16 }}
            >
              {t.title}
            </Chip>
          ))}
        </ScrollView>
      )}

      {selected && run && cur ? (
        <View style={{ gap: 14 }}>
          <Text style={styles.listTitle}>{selected.title}</Text>
          <View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={styles.stepTxt}>Point {Math.min(idx, items.length - 1) + 1} of {items.length}</Text>
              <Text style={[styles.stepTxt, { color: "#15803D" }]}>{done} done</Text>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
          </View>
          <View style={styles.question}>
            <Text style={styles.questionTxt}>{cur.text}</Text>
          </View>
          <TouchableOpacity onPress={answerOk} accessibilityRole="button" accessibilityLabel="Yes, OK"
            style={[styles.big, isChecked(cur.id) ? { backgroundColor: "#15803D", borderColor: "#15803D" } : { backgroundColor: "#fff", borderColor: "#15803D" }]}>
            <Text style={[styles.bigTxt, { color: isChecked(cur.id) ? "#fff" : "#166534" }]}>✓  Yes, OK</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={answerProblem} accessibilityRole="button" accessibilityLabel="No, problem"
            style={[styles.big, problems[cur.id] ? { backgroundColor: "#B91C1C", borderColor: "#B91C1C" } : { backgroundColor: "#fff", borderColor: "#B91C1C" }]}>
            <Text style={[styles.bigTxt, { color: problems[cur.id] ? "#fff" : "#991B1B" }]}>No, problem</Text>
          </TouchableOpacity>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Button mode="outlined" style={{ flex: 1 }} disabled={idx === 0} onPress={() => setIdx(idx - 1)}>‹ Previous</Button>
            <Button mode="outlined" style={{ flex: 1 }} disabled={idx >= items.length - 1} onPress={() => setIdx(idx + 1)}>Next ›</Button>
          </View>
          {/* TODO(backend): "Add photo" needs an upload field on checklist items. */}
          <Text style={styles.saved}>Saved automatically</Text>
        </View>
      ) : null}

      {canManage && selected && (
        <View style={{ marginTop: 12 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button mode="outlined" onPress={showTeam}>Team progress</Button>
            <Button mode="outlined" textColor="#B91C1C" onPress={archive}>Archive</Button>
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
  err: { color: "#B91C1C", marginBottom: 12, textAlign: "center" },
  listTitle: { fontSize: 22, fontWeight: "700", color: "#1C1917" },
  stepTxt: { fontSize: 17, fontWeight: "700", color: "#1C1917" },
  track: { height: 12, borderRadius: 6, backgroundColor: "#E7E1D8", marginTop: 8, overflow: "hidden" },
  fill: { height: 12, backgroundColor: "#C2410C" },
  question: { backgroundColor: "#FFF1E6", borderRadius: 16, padding: 20, borderWidth: 1, borderColor: "#FED7AA" },
  questionTxt: { fontSize: 22, fontWeight: "700", color: "#1C1917", lineHeight: 30 },
  big: { minHeight: 96, borderRadius: 16, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  bigTxt: { fontSize: 24, fontWeight: "700" },
  saved: { textAlign: "center", fontSize: 16, color: "#57534E" },
  itemRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 2 },
});
