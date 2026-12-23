import { StyleSheet } from "react-native";

export const GRADE_COLOR: Record<string, string> = {
  "Excellent": "#15803D", "Good": "#2563eb", "Average": "#92400E", "Needs Improvement": "#B91C1C",
};

export const k = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: "#F5F5F4",
  },
  title: { fontSize: 15, fontWeight: "700", color: "#1C1917", lineHeight: 20 },
  sub: { fontSize: 15, color: "#57534E", marginTop: 3 },
  note: { backgroundColor: "#FBF8F3", borderRadius: 10, padding: 10, marginTop: 8, fontSize: 15, color: "#44403C" },
  label: { fontSize: 15, color: "#57534E", marginBottom: 6, marginTop: 10, fontWeight: "700" },
  input: {
    backgroundColor: "#FBF8F3", borderRadius: 10, borderWidth: 1, borderColor: "#E7E1D8",
    padding: 10, fontSize: 15, color: "#1C1917",
  },
  numInput: { width: 80 },
  actionRow: { flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 4 },
  btn: { backgroundColor: "#C2410C", borderRadius: 20, paddingHorizontal: 20, paddingVertical: 10 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  btnGhost: { borderWidth: 1, borderColor: "#E7E1D8", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  btnGhostText: { color: "#44403C", fontSize: 15, fontWeight: "700" },
  summary: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 16,
    backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 14,
    borderWidth: 1, borderColor: "#F5F5F4",
  },
  scoreItem: { alignItems: "center", minWidth: 70 },
  scoreNum: { fontSize: 18, fontWeight: "700" },
  scoreLabel: { fontSize: 15, color: "#57534E", marginTop: 2 },
  grade: { borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 },
  gradeText: { fontSize: 15, fontWeight: "700" },
  badge: { backgroundColor: "#DCFCE7", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 15, color: "#15803D", fontWeight: "700" },
  err: { color: "#B91C1C", fontSize: 15, marginTop: 8 },
  empty: { textAlign: "center", color: "#57534E", padding: 40, fontSize: 15 },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#1C1917", marginBottom: 8, marginTop: 4 },
  listRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F5F5F4",
  },
  listName: { fontSize: 15, color: "#1C1917", flex: 1, paddingRight: 8 },
});

export function clampRating(text: string): number | null {
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return n;
}
