import { useEffect, useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from "react-native";
import { api } from "../../api/client";
import { k, GRADE_COLOR, clampRating } from "./kraStyles";

type Point = { id: number; pointText: string; weight: string | number; matrix?: string | null; target?: string | null };
type HodRating = { kraPointId: number; selfRating: string | null; directorRating: string | null };
type Score = { selfScore: number | null; directorScore: number | null; finalScore: number | null; grade: string | null };

function Row({ point, rating, onSave }: { point: Point; rating?: HodRating; onSave: (score: number) => Promise<void> }) {
  const [score, setScore] = useState(String(Number(rating?.selfRating ?? 0)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { setScore(String(Number(rating?.selfRating ?? 0))); }, [rating?.selfRating]);

  async function save() {
    const n = clampRating(score);
    if (n === null) { setErr("Rating must be between 0 and 100"); return; }
    setBusy(true); setErr(null);
    try { await onSave(n); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <View style={k.card}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={k.title}>{point.pointText}</Text>
          {(point.matrix || point.target) ? (
            <Text style={k.sub}>
              {point.matrix ? `Measure: ${point.matrix}` : ""}{point.matrix && point.target ? " · " : ""}{point.target ? `Target: ${point.target}` : ""}
            </Text>
          ) : null}
          <Text style={k.sub}>Weight {Number(point.weight)}</Text>
        </View>
        {rating?.directorRating != null && (
          <View style={k.badge}><Text style={k.badgeText}>Director: {Number(rating.directorRating)}/100</Text></View>
        )}
      </View>
      <View style={k.actionRow}>
        <View>
          <Text style={k.label}>Self rating (0–100)</Text>
          <TextInput style={[k.input, k.numInput]} value={score} onChangeText={setScore} keyboardType="number-pad" maxLength={3} />
        </View>
        <TouchableOpacity style={[k.btn, busy && { opacity: 0.6 }]} onPress={save} disabled={busy}>
          <Text style={k.btnText}>{busy ? "Saving…" : "Save"}</Text>
        </TouchableOpacity>
      </View>
      {err ? <Text style={k.err}>{err}</Text> : null}
    </View>
  );
}

export default function HodSelf({ month }: { month: string }) {
  const [points, setPoints] = useState<Point[] | null>(null);
  const [ratings, setRatings] = useState<Record<number, HodRating>>({});
  const [score, setScore] = useState<Score | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try {
      const [pts, rows, sc] = await Promise.all([
        api<Point[]>("/kra/points"),
        api<HodRating[]>(`/kra/hod-self?month=${month}`).catch(() => [] as HodRating[]),
        api<Score>(`/kra/hod-self/score?month=${month}`).catch(() => null),
      ]);
      setPoints(pts ?? []);
      const map: Record<number, HodRating> = {};
      rows.forEach((r) => (map[r.kraPointId] = r));
      setRatings(map);
      setScore(sc);
      setErr(null);
    } catch (e) { setErr((e as Error).message); setPoints([]); }
  }
  useEffect(() => { setPoints(null); load(); }, [month]);

  async function save(pointId: number, selfRating: number) {
    await api("/kra/hod-self", {
      method: "POST",
      body: JSON.stringify({ kraPointId: pointId, ratingMonth: month, selfRating }),
    });
    await load();
  }

  if (points === null) return <View style={{ padding: 40 }}><ActivityIndicator color="#FF8703" size="large" /></View>;

  return (
    <ScrollView contentContainerStyle={k.scroll}>
      {err ? <Text style={k.err}>{err}</Text> : null}
      {score && score.selfScore !== null && (
        <View style={k.summary}>
          <View style={k.scoreItem}><Text style={[k.scoreNum, { color: "#374151" }]}>{score.selfScore}%</Text><Text style={k.scoreLabel}>Self</Text></View>
          {score.directorScore !== null && (
            <View style={k.scoreItem}><Text style={[k.scoreNum, { color: "#FF8703" }]}>{score.directorScore}%</Text><Text style={k.scoreLabel}>Director</Text></View>
          )}
          {score.finalScore !== null && (
            <View style={k.scoreItem}><Text style={[k.scoreNum, { color: "#16a34a" }]}>{score.finalScore}%</Text><Text style={k.scoreLabel}>Final (30/70)</Text></View>
          )}
          {score.grade ? (
            <View style={[k.grade, { borderColor: GRADE_COLOR[score.grade] ?? "#6B7280" }]}>
              <Text style={[k.gradeText, { color: GRADE_COLOR[score.grade] ?? "#6B7280" }]}>{score.grade}</Text>
            </View>
          ) : null}
        </View>
      )}
      {points.length === 0 && !err ? <Text style={k.empty}>No KRA points assigned</Text> : null}
      {points.map((p) => (
        <Row key={p.id} point={p} rating={ratings[p.id]} onSave={(s) => save(p.id, s)} />
      ))}
    </ScrollView>
  );
}
