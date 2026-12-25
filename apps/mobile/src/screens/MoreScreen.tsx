import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";
import { C } from "../theme";

type Tile = { label: string; icon: any; screen: string; roles?: string[] };
const MANAGERS = ["super_admin", "director", "hr", "hod"];
const TILES: Tile[] = [
  { label: "Explore", icon: "megaphone-outline", screen: "Notices" },
  { label: "Chat", icon: "chatbubble-ellipses-outline", screen: "Chat" },
  { label: "My Files", icon: "folder-open-outline", screen: "Files" },
  { label: "SOPs", icon: "document-text-outline", screen: "SOPs" },
  { label: "Checklists", icon: "checkbox-outline", screen: "Checklist" },
  { label: "Kaizen ideas", icon: "bulb-outline", screen: "Kaizen" },
  { label: "My KRA", icon: "stats-chart-outline", screen: "KRA" },
  { label: "Complaints", icon: "alert-circle-outline", screen: "Complaints" },
  { label: "Training", icon: "school-outline", screen: "Training" },
  { label: "Projects", icon: "briefcase-outline", screen: "Projects" },
  { label: "Employees", icon: "people-outline", screen: "Employees", roles: MANAGERS },
  // Super admin + approvers assigned by Super admin (checked below)
  { label: "Pending signups", icon: "person-add-outline", screen: "PendingSignups" },
  { label: "Reports", icon: "bar-chart-outline", screen: "Reports", roles: MANAGERS },
  { label: "Signup approvers", icon: "shield-checkmark-outline", screen: "SignupApprovers", roles: ["super_admin"] },
  { label: "Leave approvers", icon: "calendar-number-outline", screen: "LeaveApprovers", roles: ["super_admin"] },
  { label: "Chat admin", icon: "chatbubbles-outline", screen: "ChatAdmin", roles: ["super_admin", "director", "hr"] },
  { label: "My profile", icon: "person-outline", screen: "Profile" },
];

export default function MoreScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  const role = user?.role ?? "";
  const [canApprove, setCanApprove] = useState(role === "super_admin");
  useEffect(() => {
    api<{ canApprove: boolean }>("/signup/my-scope").then((r) => setCanApprove(!!r?.canApprove)).catch(() => undefined);
  }, []);
  const tiles = TILES.filter((t) => (!t.roles || t.roles.includes(role)) && (t.screen !== "PendingSignups" || canApprove));
  return (
    <ScrollView style={s.page} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <Text style={s.title}>More</Text>
      <View style={s.profile}>
        <View style={s.avatar}><Text style={s.avatarTxt}>{(user?.name ?? "?").trim().charAt(0).toUpperCase()}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{user?.name}</Text>
          <Text style={s.role}>{role.replace("_", " ")}</Text>
        </View>
      </View>
      <View style={s.grid}>
        {tiles.map((t) => (
          <TouchableOpacity key={t.screen} style={s.tile} onPress={() => navigation.navigate(t.screen)} accessibilityRole="button" accessibilityLabel={t.label}>
            <Ionicons name={t.icon} size={30} color={C.primaryDark} />
            <Text style={s.tileTxt}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {/* TODO(frontend): A−/A/A+ text size control. Phone text already follows the system font size. */}
      <TouchableOpacity style={s.logout} onPress={() => signOut()} accessibilityRole="button" accessibilityLabel="Log out">
        <Ionicons name="log-out-outline" size={26} color={C.dangerText} />
        <Text style={s.logoutTxt}>Log out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  title: { fontSize: 22, fontWeight: "700", color: C.ink, marginBottom: 12 },
  profile: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 16, marginBottom: 16 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  avatarTxt: { color: "#fff", fontSize: 22, fontWeight: "700" },
  name: { fontSize: 18, fontWeight: "700", color: C.ink },
  role: { fontSize: 15, color: C.muted, textTransform: "capitalize" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { width: "47.8%", minHeight: 104, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 14, justifyContent: "space-between" },
  tileTxt: { fontSize: 15, fontWeight: "700", color: C.ink, marginTop: 8 },
  logout: { marginTop: 20, minHeight: 44, borderRadius: 12, borderWidth: 2, borderColor: C.dangerBorder, backgroundColor: "#fff", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  logoutTxt: { fontSize: 16, fontWeight: "700", color: C.dangerText },
});
