import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Dimensions,
} from "react-native";
import { api } from "../api/client";

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

type Point = { id: number; pointText: string; weight: string | number };
type Rating = {
  kraPointId: number; achievement: string | null;
  selfRating: string | null; hodRating: string | null; hodRemark: string | null;
};
type Score = { selfScore: number | null; hodScore: number | null; finalScore: number | null; grade: string | null };

const GRADE_COLOR: Record<string, string> = {
  "Excellent": "#15803D", "Good": "#2563eb", "Average": "#92400E", "Needs Improvement": "#B91C1C",
};

function ScoreCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.scoreItem}>
      <Text style={[styles.scoreNum, { color }]}>{value}%</Text>
      <Text style={styles.scoreLabel}>{label}</Text>
    </View>
  );
}

function KraRow({ point, rating, onSave }: {
  point: Point; rating?: Rating; onSave: (ach: string, score: number) => Promise<void>;
}) {
  const [ach, setAch] = useState(rating?.achievement ?? "");
  const [score, setScore] = useState(String(rating?.selfRating ?? "0"));
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    await onSave(ach, Number(score)).catch(() => {});
    setSaving(false);
  }

  return (
    <View style={styles.card}>
      <View style={styles.rowHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pointText}>{point.pointText}</Text>
          <Text style={styles.weight}>Weight: {Number(point.weight)}</Text>
        </View>
        {rating?.hodRating != null && (
          <View style={styles.hodBadge}>
            <Text style={styles.hodBadgeText}>HOD: {Number(rating.hodRating)}/100</Text>
          </View>
        )}
      </View>

      <Text style={styles.fieldLabel}>Achievement details</Text>
      <TextInput
        style={styles.textarea}
        value={ach}
        onChangeText={setAch}
        placeholder="Describe your achievement…"
        placeholderTextColor="#57534E"
        multiline
        numberOfLines={3}
        textAlignVertical="top"
      />

      <View style={styles.ratingRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>Self rating (0–100)</Text>
          <TextInput
            style={styles.ratingInput}
            value={score}
            onChangeText={setScore}
            keyboardType="number-pad"
            maxLength={3}
          />
        </View>
        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving}
        >
          <Text style={styles.saveBtnText}>{saving ? "Saving…" : "Save"}</Text>
        </TouchableOpacity>
      </View>

      {rating?.hodRemark ? (
        <View style={styles.remarkBox}>
          <Text style={styles.remarkText}>HOD remark: {rating.hodRemark}</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function KraScreen() {
  const [month, setMonth] = useState(currentMonth());
  const [points, setPoints] = useState<Point[]>([]);
  const [ratings, setRatings] = useState<Record<number, Rating>>({});
  const [score, setScore] = useState<Score | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true); setErr(null);
    try {
      const [pts, rows, sc] = await Promise.all([
        api<Point[]>("/kra/points"),
        api<Rating[]>(`/kra/self?month=${month}`),
        api<Score>(`/kra/score?month=${month}`).catch(() => null),
      ]);
      setPoints(pts);
      const map: Record<number, Rating> = {};
      rows.forEach((r) => (map[r.kraPointId] = r));
      setRatings(map);
      setScore(sc);
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [month]);

  async function save(pointId: number, achievement: string, selfRating: number) {
    await api("/kra/self", {
      method: "POST",
      body: JSON.stringify({ kraPointId: pointId, ratingMonth: month, achievement, selfRating }),
    });
    await load();
  }

  // Month navigation
  function changeMonth(dir: -1 | 1) {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + dir, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }

  return (
    <View style={styles.container}>
      {/* Month picker */}
      <View style={styles.monthRow}>
        <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.monthArrow}>
          <Text style={styles.monthArrowText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.monthLabel}>{new Date(month + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</Text>
        <TouchableOpacity onPress={() => changeMonth(1)} style={styles.monthArrow}>
          <Text style={styles.monthArrowText}>›</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#C2410C" size="large" /></View>
      ) : err ? (
        <View style={styles.center}>
          <Text style={styles.errText}>{err}</Text>
          <TouchableOpacity onPress={load} style={styles.retryBtn}><Text style={styles.retryText}>Retry</Text></TouchableOpacity>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }}>
          {/* Score summary */}
          {score && (score.selfScore != null || score.finalScore != null) && (
            <View style={styles.scoreSummary}>
              {score.selfScore != null && <ScoreCard label="Self Score" value={score.selfScore} color="#44403C" />}
              {score.hodScore != null && <ScoreCard label="HOD Score" value={score.hodScore} color="#C2410C" />}
              {score.finalScore != null && <ScoreCard label="Final (30/70)" value={score.finalScore} color="#15803D" />}
              {score.grade && (
                <View style={[styles.gradeBadge, { borderColor: GRADE_COLOR[score.grade] ?? "#57534E" }]}>
                  <Text style={[styles.gradeText, { color: GRADE_COLOR[score.grade] ?? "#57534E" }]}>{score.grade}</Text>
                </View>
              )}
            </View>
          )}

          {points.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>No KRA points assigned to your role</Text>
            </View>
          ) : (
            points.map((p) => (
              <KraRow
                key={p.id}
                point={p}
                rating={ratings[p.id]}
                onSave={(a, s) => save(p.id, a, s)}
              />
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  monthRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#fff", paddingHorizontal: sc(20), paddingVertical: sc(12),
    borderBottomWidth: 1, borderBottomColor: "#F5F5F4",
  },
  monthArrow: { padding: sc(8) },
  monthArrowText: { fontSize: sc(20), color: "#C2410C", fontWeight: "700" },
  monthLabel: { fontSize: sc(15), fontWeight: "700", color: "#1C1917" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: sc(24) },
  errText: { color: "#B91C1C", fontSize: sc(14), textAlign: "center", marginBottom: sc(12) },
  retryBtn: { backgroundColor: "#C2410C", paddingHorizontal: sc(20), paddingVertical: sc(10), borderRadius: sc(20) },
  retryText: { color: "#fff", fontWeight: "700" },
  scoreSummary: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: sc(16),
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(16),
    marginBottom: sc(14), borderWidth: 1, borderColor: "#F5F5F4",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(8), elevation: 2,
  },
  scoreItem: { alignItems: "center", minWidth: sc(70) },
  scoreNum: { fontSize: sc(20), fontWeight: "700" },
  scoreLabel: { fontSize: sc(12), color: "#57534E", marginTop: 2 },
  gradeBadge: {
    borderWidth: 1.5, borderRadius: sc(20),
    paddingHorizontal: sc(12), paddingVertical: sc(4),
  },
  gradeText: { fontSize: sc(13), fontWeight: "700" },
  card: {
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(16),
    marginBottom: sc(12), borderWidth: 1, borderColor: "#F5F5F4",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(8), elevation: 2,
  },
  rowHeader: { flexDirection: "row", alignItems: "flex-start", marginBottom: sc(12) },
  pointText: { fontSize: sc(14), fontWeight: "700", color: "#1C1917", lineHeight: sc(20) },
  weight: { fontSize: sc(12), color: "#57534E", marginTop: 2 },
  hodBadge: { backgroundColor: "#DCFCE7", borderRadius: sc(12), paddingHorizontal: sc(10), paddingVertical: sc(4) },
  hodBadgeText: { fontSize: sc(12), color: "#15803D", fontWeight: "700" },
  fieldLabel: { fontSize: sc(12), color: "#57534E", marginBottom: sc(6), fontWeight: "700" },
  textarea: {
    backgroundColor: "#FBF8F3", borderRadius: sc(10), borderWidth: 1, borderColor: "#E7E1D8",
    padding: sc(10), fontSize: sc(14), color: "#1C1917", minHeight: sc(72), marginBottom: sc(12),
  },
  ratingRow: { flexDirection: "row", alignItems: "flex-end", gap: sc(12) },
  ratingInput: {
    backgroundColor: "#FBF8F3", borderRadius: sc(10), borderWidth: 1, borderColor: "#E7E1D8",
    padding: sc(10), fontSize: sc(14), color: "#1C1917", width: sc(80),
  },
  saveBtn: {
    backgroundColor: "#C2410C", borderRadius: sc(20),
    paddingHorizontal: sc(20), paddingVertical: sc(10), marginBottom: sc(2),
  },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: sc(14) },
  remarkBox: { backgroundColor: "#FFF7ED", borderRadius: sc(10), padding: sc(10), marginTop: sc(10) },
  remarkText: { fontSize: sc(13), color: "#92400E" },
  empty: { alignItems: "center", padding: sc(40) },
  emptyText: { fontSize: sc(14), color: "#57534E", textAlign: "center" },
});
