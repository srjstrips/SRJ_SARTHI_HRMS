import { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from "react-native";
import { useAuth } from "../../auth/AuthContext";
import MonthBar, { currentMonth } from "../../components/MonthBar";
import TeamRatings from "./TeamRatings";
import HodSelf from "./HodSelf";
import DirectorRatings from "./DirectorRatings";
import Insights from "./Insights";

type TabKey = "team" | "hodSelf" | "director" | "insights";

export default function KraHub() {
  const { user } = useAuth();
  const role = user?.role ?? "";
  const tabs: { key: TabKey; label: string }[] = [];
  if (role === "hod" || role === "super_admin") tabs.push({ key: "team", label: "Team ratings" });
  if (role === "hod" || role === "super_admin") tabs.push({ key: "hodSelf", label: "My HOD KRA" });
  if (role === "director" || role === "super_admin") tabs.push({ key: "director", label: "Rate HODs" });
  if (["super_admin", "director", "hr", "hod"].includes(role)) tabs.push({ key: "insights", label: "Insights" });

  const [tab, setTab] = useState<TabKey | null>(null);
  const [month, setMonth] = useState(currentMonth());
  const active = tab ?? tabs[0]?.key;

  if (!active) {
    return <View style={s.center}><Text style={s.muted}>No KRA tools available for your role.</Text></View>;
  }

  return (
    <View style={s.container}>
      <View style={s.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12 }}>
          {tabs.map((t) => (
            <TouchableOpacity key={t.key} onPress={() => setTab(t.key)} style={[s.tab, active === t.key && s.tabActive]}>
              <Text style={[s.tabText, active === t.key && s.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      {active !== "insights" && <MonthBar month={month} onChange={setMonth} />}
      <View style={{ flex: 1 }}>
        {active === "team" && <TeamRatings month={month} />}
        {active === "hodSelf" && <HodSelf month={month} />}
        {active === "director" && <DirectorRatings month={month} />}
        {active === "insights" && <Insights />}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  muted: { color: "#6B7280", fontSize: 14 },
  tabBar: { backgroundColor: "#fff", paddingVertical: 8 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8, backgroundColor: "#F3F4F6" },
  tabActive: { backgroundColor: "#FF8703" },
  tabText: { fontSize: 13, fontWeight: "600", color: "#374151" },
  tabTextActive: { color: "#fff" },
});
