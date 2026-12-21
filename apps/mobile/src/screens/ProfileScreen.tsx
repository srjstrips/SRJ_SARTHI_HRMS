import { useEffect, useState } from "react";
import {
  ScrollView, StyleSheet, View, Text, TouchableOpacity, TextInput, Alert, Platform, ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

const BRAND = "#FF8703";
const BRAND_LIGHT = "#FFF4E6";
const INK = "#0F1419";
const TEXT_SECONDARY = "#334155";
const TEXT_MUTED = "#64748B";
const BORDER = "#E2E8F0";

interface Profile {
  id: number; name: string; username: string; email: string | null; role: string;
  designation: string | null; department?: { name: string } | null;
  profile?: { contactNumber: string | null; employeeId: string | null; doj: string | null } | null;
}

function PwdField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry
        placeholderTextColor="#94A3B8"
        style={[s.input, Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null]}
      />
    </View>
  );
}

export default function ProfileScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"info" | "password">("info");
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    api<Profile>("/users/me").then(setProfile).catch(() => {}).finally(() => setLoading(false));
  }, []);

  async function changePassword() {
    if (!currentPwd || !newPwd) { setMsg({ text: "Fill all fields", ok: false }); return; }
    if (newPwd !== confirmPwd) { setMsg({ text: "Passwords do not match", ok: false }); return; }
    if (newPwd.length < 6) { setMsg({ text: "Min 6 characters", ok: false }); return; }
    setBusy(true); setMsg(null);
    try {
      await api("/users/me/change-password", { method: "POST", body: JSON.stringify({ currentPassword: currentPwd, newPassword: newPwd }) });
      setMsg({ text: "Password changed successfully!", ok: true });
      setCurrentPwd(""); setNewPwd(""); setConfirmPwd("");
    } catch (e) { setMsg({ text: (e as Error).message, ok: false }); } finally { setBusy(false); }
  }

  function handleLogout() {
    if (Platform.OS === "web") { signOut(); return; }
    Alert.alert("Logout", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      { text: "Logout", style: "destructive", onPress: signOut },
    ]);
  }

  const name = profile?.name ?? user?.name ?? "User";
  const role = (profile?.role ?? user?.role ?? "").replace(/_/g, " ");
  const initials = name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  const rows: [string, string, string | null | undefined][] = [
    ["id-card-outline", "Employee ID", profile?.profile?.employeeId],
    ["business-outline", "Department", profile?.department?.name],
    ["briefcase-outline", "Designation", profile?.designation],
    ["call-outline", "Phone", profile?.profile?.contactNumber],
    ["mail-outline", "Email", profile?.email],
    ["calendar-outline", "Date of Joining", profile?.profile?.doj ? new Date(profile.profile.doj).toLocaleDateString("en-IN") : null],
    ["person-outline", "Username", profile?.username ?? user?.username],
  ];
  const shown = rows.filter((r) => r[2]);

  return (
    <ScrollView style={s.container} contentContainerStyle={{ paddingBottom: 90 }}>
      <View style={s.hero}>
        <View style={s.avatar}><Text style={s.avatarText}>{initials}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.name} numberOfLines={1}>{name}</Text>
          <View style={s.rolePill}><Text style={s.roleText}>{role}</Text></View>
          {!!profile?.designation && <Text style={s.desg}>{profile.designation}</Text>}
        </View>
      </View>

      <View style={s.tabs}>
        {(["info", "password"] as const).map((k) => (
          <TouchableOpacity key={k} style={[s.tab, tab === k && s.tabActive]} onPress={() => setTab(k)}>
            <Text style={[s.tabText, tab === k && s.tabTextActive]}>{k === "info" ? "Info" : "Change Password"}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "info" && (
        <View style={s.card}>
          {loading ? <ActivityIndicator color={BRAND} style={{ marginVertical: 20 }} /> : shown.map(([icon, label, value], i) => (
            <View key={label} style={[s.row, i > 0 && s.rowBorder]}>
              <View style={s.rowIcon}><Ionicons name={icon as any} size={18} color={BRAND} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.rowLabel}>{label}</Text>
                <Text style={s.rowValue}>{value}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {tab === "password" && (
        <View style={s.card}>
          <PwdField label="Current Password" value={currentPwd} onChange={setCurrentPwd} />
          <PwdField label="New Password" value={newPwd} onChange={setNewPwd} />
          <PwdField label="Confirm New Password" value={confirmPwd} onChange={setConfirmPwd} />
          {msg && <Text style={{ color: msg.ok ? "#16A34A" : "#DC2626", fontSize: 13, marginBottom: 10 }}>{msg.text}</Text>}
          <TouchableOpacity style={[s.primaryBtn, busy && { opacity: 0.6 }]} onPress={changePassword} disabled={busy}>
            <Text style={s.primaryBtnText}>{busy ? "Updating..." : "Update Password"}</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={s.card}>
        <Text style={s.cardHeading}>Attendance & Leave</Text>
        {([
          ["time-outline", "Attendance", "Check in / out and view your history", "Attendance"],
          ["calendar-outline", "Leave", "Apply for leave and track requests", "Leaves"],
        ] as [string, string, string, string][]).map(([icon, title, sub, screen], i) => (
          <TouchableOpacity key={screen} style={[s.row, i > 0 && s.rowBorder]} onPress={() => navigation.navigate(screen)} activeOpacity={0.7}>
            <View style={s.rowIcon}><Ionicons name={icon as any} size={18} color={BRAND} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.rowValue}>{title}</Text>
              <Text style={s.rowLabel}>{sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={s.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
        <Ionicons name="log-out-outline" size={20} color="#DC2626" />
        <Text style={s.logoutText}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAF7F2" },
  hero: { flexDirection: "row", alignItems: "center", gap: 16, margin: 16, padding: 18, borderRadius: 18, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: BORDER },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: BRAND, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontSize: 24, fontWeight: "800" },
  name: { color: INK, fontSize: 20, fontWeight: "800" },
  rolePill: { alignSelf: "flex-start", marginTop: 6, backgroundColor: BRAND_LIGHT, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3 },
  roleText: { color: BRAND, fontSize: 11.5, fontWeight: "700", textTransform: "capitalize" },
  desg: { color: TEXT_SECONDARY, fontSize: 12.5, marginTop: 6 },
  tabs: { flexDirection: "row", marginHorizontal: 16, marginBottom: 14, backgroundColor: "#EEF2F6", borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: "center" },
  tabActive: { backgroundColor: "#fff", shadowColor: "#0F1419", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  tabText: { fontSize: 13.5, fontWeight: "600", color: TEXT_MUTED },
  tabTextActive: { color: BRAND, fontWeight: "800" },
  card: { marginHorizontal: 16, marginBottom: 14, backgroundColor: "#fff", borderRadius: 14, padding: 16, borderWidth: 1.5, borderColor: BORDER },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
  rowBorder: { borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: BRAND_LIGHT, alignItems: "center", justifyContent: "center" },
  rowLabel: { fontSize: 11.5, color: TEXT_MUTED },
  rowValue: { fontSize: 14.5, fontWeight: "600", color: INK, marginTop: 1 },
  cardHeading: { fontSize: 14.5, fontWeight: "800", color: INK, marginBottom: 4 },
  fieldLabel: { fontSize: 12.5, fontWeight: "600", color: TEXT_SECONDARY, marginBottom: 6 },
  input: { borderWidth: 1.5, borderColor: BORDER, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14.5, color: INK, backgroundColor: "#FAF7F2" },
  primaryBtn: { backgroundColor: BRAND, borderRadius: 12, paddingVertical: 13, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontSize: 14.5, fontWeight: "700" },
  logoutBtn: { marginHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 12, borderWidth: 1.5, borderColor: "#FECACA", backgroundColor: "#FEF2F2" },
  logoutText: { color: "#DC2626", fontSize: 15, fontWeight: "700" },
});
