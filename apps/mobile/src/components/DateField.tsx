import { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import Sheet from "./Sheet";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

function parse(v: string): { y: number; m: number; d: number } | null {
  const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return x ? { y: +x[1], m: +x[2] - 1, d: +x[3] } : null;
}

function pretty(v: string) {
  const p = parse(v);
  return p ? `${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}` : "";
}

/** Tap-to-pick date. value/onChange use "YYYY-MM-DD" (or "" when empty). */
export default function DateField({
  value, onChange, placeholder = "Tarikh chunein", clearable, minDate,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  clearable?: boolean;
  minDate?: string;
}) {
  const now = new Date();
  const start = parse(value) ?? { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
  const [open, setOpen] = useState(false);
  const [vy, setVy] = useState(start.y);
  const [vm, setVm] = useState(start.m);

  function show() {
    const p = parse(value) ?? { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
    setVy(p.y); setVm(p.m); setOpen(true);
  }
  function shift(delta: number) {
    const t = new Date(vy, vm + delta, 1);
    setVy(t.getFullYear()); setVm(t.getMonth());
  }
  const first = new Date(vy, vm, 1).getDay();
  const count = new Date(vy, vm + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  const today = iso(now.getFullYear(), now.getMonth(), now.getDate());

  function pick(v: string) { onChange(v); setOpen(false); }

  return (
    <>
      <TouchableOpacity style={s.field} onPress={show} accessibilityRole="button" accessibilityLabel={value ? `Date ${pretty(value)}, change` : placeholder}>
        <Text style={[s.fieldText, !value && { color: "#78716C" }]}>{value ? pretty(value) : placeholder}</Text>
        <Text style={s.icon}>📅</Text>
      </TouchableOpacity>
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <View style={s.body}>
          <View style={s.nav}>
            <TouchableOpacity style={s.navBtn} onPress={() => shift(-1)} accessibilityLabel="Previous month"><Text style={s.navTxt}>‹</Text></TouchableOpacity>
            <Text style={s.month}>{MONTHS[vm]} {vy}</Text>
            <TouchableOpacity style={s.navBtn} onPress={() => shift(1)} accessibilityLabel="Next month"><Text style={s.navTxt}>›</Text></TouchableOpacity>
          </View>
          <View style={s.row}>{DAYS.map((d) => <Text key={d} style={s.dow}>{d}</Text>)}</View>
          <View style={s.grid}>
            {cells.map((d, i) => {
              if (d == null) return <View key={i} style={s.cell} />;
              const v = iso(vy, vm, d);
              const sel = v === value;
              const disabled = !!minDate && v < minDate;
              return (
                <TouchableOpacity key={i} style={s.cell} disabled={disabled} onPress={() => pick(v)} accessibilityLabel={pretty(v)}>
                  <View style={[s.day, sel && s.daySel, !sel && v === today && s.dayToday]}>
                    <Text style={[s.dayTxt, sel && { color: "#fff", fontWeight: "700" }, disabled && { color: "#CBD5E1" }]}>{d}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={s.actions}>
            <TouchableOpacity style={s.act} onPress={() => pick(today)}><Text style={s.actTxt}>Aaj</Text></TouchableOpacity>
            {clearable && !!value && <TouchableOpacity style={s.act} onPress={() => pick("")}><Text style={[s.actTxt, { color: "#B91C1C" }]}>Hatayein</Text></TouchableOpacity>}
            <TouchableOpacity style={s.act} onPress={() => setOpen(false)}><Text style={s.actTxt}>Band karein</Text></TouchableOpacity>
          </View>
        </View>
      </Sheet>
    </>
  );
}

const s = StyleSheet.create({
  field: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: "#E7E1D8", borderRadius: 12, paddingHorizontal: 14, backgroundColor: "#fff" },
  fieldText: { fontSize: 17, color: "#0F172A" },
  icon: { fontSize: 19 },
  body: { padding: 16, paddingBottom: 24 },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  navBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
  navTxt: { fontSize: 28, color: "#0F172A", lineHeight: 32 },
  month: { fontSize: 19, fontWeight: "700", color: "#0F172A" },
  row: { flexDirection: "row" },
  dow: { width: "14.285%", textAlign: "center", fontSize: 17, color: "#57534E", paddingVertical: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "14.285%", height: 48, alignItems: "center", justifyContent: "center" },
  day: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  daySel: { backgroundColor: "#C2410C" },
  dayToday: { borderWidth: 1.5, borderColor: "#C2410C" },
  dayTxt: { fontSize: 17, color: "#0F172A" },
  actions: { flexDirection: "row", justifyContent: "space-around", marginTop: 12 },
  act: { minHeight: 48, paddingHorizontal: 16, justifyContent: "center" },
  actTxt: { fontSize: 17, fontWeight: "700", color: "#C2410C" },
});
