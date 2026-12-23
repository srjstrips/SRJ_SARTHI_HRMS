import { useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator } from "react-native";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { k } from "./kraStyles";

type Scored = {
  user: { id: number; name: string; department?: { name: string } | null } | undefined;
  score: number; month: string; bucket: "excellent" | "good" | "needs_work";
};
type HodRow = {
  user: { id: number; name: string; department?: { name: string } | null };
  selfPercentage: number | null; directorPercentage: number | null;
  month: string | null; trend: "up" | "down" | "flat";
};

const BUCKET_COLOR: Record<string, string> = { excellent: "#15803D", good: "#92400E", needs_work: "#B91C1C" };

function ScoredList({ title, items }: { title: string; items: Scored[] }) {
  return (
    <View style={k.card}>
      <Text style={k.sectionTitle}>{title}</Text>
      {items.length === 0 && <Text style={k.sub}>No data.</Text>}
      {items.map((t, i) => (
        <View key={i} style={k.listRow}>
          <Text style={k.listName}>{t.user?.name ?? `#${i + 1}`}</Text>
          <Text style={{ color: BUCKET_COLOR[t.bucket], fontWeight: "700", fontSize: 16 }}>{t.score}% · {t.month}</Text>
        </View>
      ))}
    </View>
  );
}

export default function Insights() {
  const { user } = useAuth();
  const showHods = user?.role === "super_admin" || user?.role === "director";
  const [top, setTop] = useState<Scored[] | null>(null);
  const [attn, setAttn] = useState<Scored[]>([]);
  const [hods, setHods] = useState<HodRow[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<Scored[]>("/kra/insights/top"), api<Scored[]>("/kra/insights/attention")])
      .then(([t, a]) => { setTop(t ?? []); setAttn(a ?? []); })
      .catch((e) => { setErr((e as Error).message); setTop([]); });
    if (showHods) api<HodRow[]>("/kra/insights/hods").then((h) => setHods(h ?? [])).catch(() => {});
  }, []);

  if (top === null) return <View style={{ padding: 40 }}><ActivityIndicator color="#C2410C" size="large" /></View>;

  return (
    <ScrollView contentContainerStyle={k.scroll}>
      {err ? <Text style={k.err}>{err}</Text> : null}
      <Text style={[k.sub, { marginBottom: 10 }]}>Latest rating per person within the last 6 months</Text>
      <ScoredList title="Top performers" items={top} />
      <ScoredList title="Needs attention" items={attn} />
      {showHods && (
        <View style={k.card}>
          <Text style={k.sectionTitle}>HOD board</Text>
          {hods.length === 0 && <Text style={k.sub}>No data.</Text>}
          {hods.map((h) => (
            <View key={h.user.id} style={k.listRow}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={k.listName}>{h.user.name}</Text>
                <Text style={k.sub}>{h.user.department?.name ?? "—"} · {h.month ?? "—"}</Text>
              </View>
              <Text style={{ fontSize: 15, color: "#44403C" }}>
                {h.selfPercentage ?? "—"} / {h.directorPercentage ?? "pending"} {h.trend === "up" ? "▲" : h.trend === "down" ? "▼" : ""}
              </Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
