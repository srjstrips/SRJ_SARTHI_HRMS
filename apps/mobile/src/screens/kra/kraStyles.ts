import { StyleSheet } from "react-native";

export const GRADE_COLOR: Record<string, string> = {
  "Excellent": "#16a34a", "Good": "#2563eb", "Average": "#d97706", "Needs Improvement": "#dc2626",
};

export const k = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: "#F3F4F6",
  },
  title: { fontSize: 14, fontWeight: "600", color: "#111827", lineHeight: 20 },
  sub: { fontSize: 12, color: "#6B7280", marginTop: 3 },
  note: { backgroundColor: "#F9FAFB", borderRadius: 10, padding: 10, marginTop: 8, fontSize: 13, color: "#374151" },
  label: { fontSize: 12, color: "#6B7280", marginBottom: 6, marginTop: 10, fontWeight: "500" },
  input: {
    backgroundColor: "#F9FAFB", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB",
    padding: 10, fontSize: 14, color: "#111827",
  },
  numInput: { width: 80 },
  actionRow: { flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 4 },
  btn: { backgroundColor: "#FF8703", borderRadius: 20, paddingHorizontal: 20, paddingVertical: 10 },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  btnGhost: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  btnGhostText: { color: "#374151", fontSize: 13, fontWeight: "600" },
  summary: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 16,
    backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 14,
    borderWidth: 1, borderColor: "#F3F4F6",
  },
  scoreItem: { alignItems: "center", minWidth: 70 },
  scoreNum: { fontSize: 20, fontWeight: "600" },
  scoreLabel: { fontSize: 12, color: "#6B7280", marginTop: 2 },
  grade: { borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 },
  gradeText: { fontSize: 13, fontWeight: "600" },
  badge: { backgroundColor: "#DCFCE7", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, color: "#16a34a", fontWeight: "600" },
  err: { color: "#DC2626", fontSize: 13, marginTop: 8 },
  empty: { textAlign: "center", color: "#6B7280", padding: 40, fontSize: 14 },
  sectionTitle: { fontSize: 15, fontWeight: "600", color: "#111827", marginBottom: 8, marginTop: 4 },
  listRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  listName: { fontSize: 14, color: "#111827", flex: 1, paddingRight: 8 },
});

export function clampRating(text: string): number | null {
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return n;
}
