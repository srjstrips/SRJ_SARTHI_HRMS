import { useEffect, useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from "react-native";
import { api } from "../../api/client";
import { k, clampRating } from "./kraStyles";

type Pending = {
  id: number; empUserId: number; kraPointId: number; ratingMonth: string;
  achievement: string | null; selfRating: string | null;
  kraPoint: { pointText: string };
  empUser: { id: number; name: string };
};

function PendingRow({ row, onDone }: { row: Pending; onDone: () => void }) {
  const [score, setScore] = useState(String(Number(row.selfRating ?? 0)));
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    const n = clampRating(score);
    if (n === null) { setErr("Rating must be between 0 and 100"); return; }
    setBusy(true); setErr(null);
    try {
      await api("/kra/hod-rating", {
        method: "POST",
        body: JSON.stringify({
          empUserId: row.empUserId, kraPointId: row.kraPointId,
          ratingMonth: row.ratingMonth, hodRating: n, hodRemark: remark,
        }),
      });
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <View style={k.card}>
      <Text style={k.title}>{row.kraPoint.pointText}</Text>
      <Text style={k.sub}>{row.empUser?.name ?? `Employee #${row.empUserId}`} · self {Number(row.selfRating)}/100</Text>
      {row.achievement ? <Text style={k.note}>{row.achievement}</Text> : null}
      <View style={k.actionRow}>
        <View>
          <Text style={k.label}>HOD rating</Text>
          <TextInput style={[k.input, k.numInput]} value={score} onChangeText={setScore} keyboardType="number-pad" maxLength={3} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={k.label}>Remark (optional)</Text>
          <TextInput style={k.input} value={remark} onChangeText={setRemark} placeholder="Remark" placeholderTextColor="#9CA3AF" />
        </View>
      </View>
      {err ? <Text style={k.err}>{err}</Text> : null}
      <TouchableOpacity style={[k.btn, { alignSelf: "flex-start", marginTop: 12 }, busy && { opacity: 0.6 }]} onPress={save} disabled={busy}>
        <Text style={k.btnText}>{busy ? "Saving…" : "Save"}</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function TeamRatings({ month }: { month: string }) {
  const [rows, setRows] = useState<Pending[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try { setRows((await api<Pending[]>(`/kra/team-pending?month=${month}`)) ?? []); setErr(null); }
    catch (e) { setErr((e as Error).message); setRows([]); }
  }
  useEffect(() => { setRows(null); load(); }, [month]);

  if (rows === null) return <View style={{ padding: 40 }}><ActivityIndicator color="#FF8703" size="large" /></View>;

  return (
    <ScrollView contentContainerStyle={k.scroll}>
      {err ? <Text style={k.err}>{err}</Text> : null}
      {rows.length === 0 && !err ? <Text style={k.empty}>Nothing pending for this month</Text> : null}
      {rows.map((r) => <PendingRow key={r.id} row={r} onDone={load} />)}
    </ScrollView>
  );
}
