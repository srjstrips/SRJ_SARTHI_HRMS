import { useEffect, useState } from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from "react-native";
import { api } from "../../api/client";
import { k, GRADE_COLOR, clampRating } from "./kraStyles";

type KraPoint = { id: number; pointText: string; weight: string | number; target?: string | null };
type HodRating = { kraPointId: number; selfRating: string | null; directorRating: string | null };
type HodEntry = {
  hod: { id: number; name: string; department: { name: string } | null };
  ratings: HodRating[];
  score: { selfScore: number | null; directorScore: number | null; finalScore: number | null; grade: string | null };
};

function HodCard({ entry, points, month, onSaved }: { entry: HodEntry; points: KraPoint[]; month: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function toggle() {
    if (!open) {
      const initial: Record<number, string> = {};
      entry.ratings.forEach((r) => {
        if (r.directorRating != null) initial[r.kraPointId] = String(Number(r.directorRating));
        else if (r.selfRating != null) initial[r.kraPointId] = String(Number(r.selfRating));
      });
      setDraft(initial);
    }
    setOpen(!open);
  }

  async function save() {
    const items: { kraPointId: number; directorRating: number }[] = [];
    for (const [id, text] of Object.entries(draft)) {
      const n = clampRating(text);
      if (n === null) { setErr("Every rating must be between 0 and 100"); return; }
      items.push({ kraPointId: Number(id), directorRating: n });
    }
    if (items.length === 0) { setErr("Enter at least one rating"); return; }
    setBusy(true); setErr(null);
    try {
      await Promise.all(items.map((it) =>
        api("/kra/director-hod-rating", {
          method: "POST",
          body: JSON.stringify({ hodUserId: entry.hod.id, kraPointId: it.kraPointId, ratingMonth: month, directorRating: it.directorRating }),
        })));
      setOpen(false);
      onSaved();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const sc = entry.score;
  return (
    <View style={k.card}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Text style={k.title}>{entry.hod.name}</Text>
          <Text style={k.sub}>{entry.hod.department?.name ?? "—"}</Text>
        </View>
        {sc.grade ? (
          <View style={[k.grade, { borderColor: GRADE_COLOR[sc.grade] ?? "#6B7280" }]}>
            <Text style={[k.gradeText, { color: GRADE_COLOR[sc.grade] ?? "#6B7280" }]}>{sc.grade}</Text>
          </View>
        ) : <Text style={k.sub}>Not rated</Text>}
      </View>
      <Text style={[k.sub, { marginTop: 8 }]}>
        Self {sc.selfScore ?? "—"} · Director {sc.directorScore ?? "—"} · Final {sc.finalScore ?? "—"}
      </Text>

      <TouchableOpacity style={[k.btnGhost, { alignSelf: "flex-start", marginTop: 10 }]} onPress={toggle}>
        <Text style={k.btnGhostText}>{open ? "Close" : "Rate"}</Text>
      </TouchableOpacity>

      {open && (
        <View style={{ marginTop: 6 }}>
          {points.length === 0 && <Text style={k.sub}>No KRA points configured.</Text>}
          {points.map((pt) => {
            const existing = entry.ratings.find((r) => r.kraPointId === pt.id);
            return (
              <View key={pt.id} style={{ marginTop: 10 }}>
                <Text style={k.title}>{pt.pointText}</Text>
                <Text style={k.sub}>
                  Weight {Number(pt.weight)}{pt.target ? ` · Target: ${pt.target}` : ""}{existing?.selfRating != null ? ` · Self: ${Number(existing.selfRating)}` : ""}
                </Text>
                <TextInput
                  style={[k.input, k.numInput, { marginTop: 6 }]}
                  value={draft[pt.id] ?? ""}
                  onChangeText={(t) => setDraft((d) => ({ ...d, [pt.id]: t }))}
                  keyboardType="number-pad" maxLength={3} placeholder="0-100" placeholderTextColor="#9CA3AF"
                />
              </View>
            );
          })}
          {err ? <Text style={k.err}>{err}</Text> : null}
          <TouchableOpacity style={[k.btn, { alignSelf: "flex-start", marginTop: 14 }, (busy || points.length === 0) && { opacity: 0.6 }]} onPress={save} disabled={busy || points.length === 0}>
            <Text style={k.btnText}>{busy ? "Saving…" : "Save ratings"}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

export default function DirectorRatings({ month }: { month: string }) {
  const [hods, setHods] = useState<HodEntry[] | null>(null);
  const [points, setPoints] = useState<KraPoint[]>([]);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try {
      const [data, pts] = await Promise.all([
        api<HodEntry[]>(`/kra/director-hod-view?month=${month}`),
        api<KraPoint[]>("/kra/points"),
      ]);
      setHods(data ?? []); setPoints(pts ?? []); setErr(null);
    } catch (e) { setErr((e as Error).message); setHods([]); }
  }
  useEffect(() => { setHods(null); load(); }, [month]);

  if (hods === null) return <View style={{ padding: 40 }}><ActivityIndicator color="#FF8703" size="large" /></View>;

  return (
    <ScrollView contentContainerStyle={k.scroll} keyboardShouldPersistTaps="handled">
      {err ? <Text style={k.err}>{err}</Text> : null}
      {hods.length === 0 && !err ? <Text style={k.empty}>No HODs found</Text> : null}
      {hods.map((e) => <HodCard key={e.hod.id} entry={e} points={points} month={month} onSaved={load} />)}
    </ScrollView>
  );
}
