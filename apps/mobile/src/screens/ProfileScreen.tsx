import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, Alert } from "react-native";
import { Text, Card, Button, TextInput, Divider, Avatar } from "react-native-paper";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

interface Profile {
  id: number; name: string; username: string; email: string | null; role: string;
  designation: string | null; department?: { name: string } | null;
  profile?: { contactNumber: string | null; employeeId: string | null; doj: string | null } | null;
}

export default function ProfileScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<"info" | "password">("info");
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    api<Profile>("/users/me").then(setProfile).catch(() => {});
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

  async function handleLogout() {
    Alert.alert("Logout", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      { text: "Logout", style: "destructive", onPress: signOut },
    ]);
  }

  const initials = (profile?.name ?? user?.name ?? "?").split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Avatar.Text size={64} label={initials} style={{ backgroundColor: "#1d4ed8" }} />
        <Text variant="titleLarge" style={styles.name}>{profile?.name ?? user?.name}</Text>
        <Text variant="bodyMedium" style={styles.role}>{profile?.role?.replace("_", " ").toUpperCase()}</Text>
        {profile?.designation && <Text variant="bodySmall" style={styles.desg}>{profile.designation}</Text>}
      </View>

      {/* Tab switcher */}
      <View style={styles.tabs}>
        <Button mode={tab === "info" ? "contained" : "outlined"} onPress={() => setTab("info")} compact style={styles.tabBtn}>Info</Button>
        <Button mode={tab === "password" ? "contained" : "outlined"} onPress={() => setTab("password")} compact style={styles.tabBtn}>Change Password</Button>
      </View>

      {tab === "info" && profile && (
        <Card style={styles.card}>
          <Card.Content style={{ gap: 12 }}>
            {[
              ["Employee ID", profile.profile?.employeeId],
              ["Department", profile.department?.name],
              ["Designation", profile.designation],
              ["Phone", profile.profile?.contactNumber],
              ["Email", profile.email],
              ["Date of Joining", profile.profile?.doj ? new Date(profile.profile.doj).toLocaleDateString("en-IN") : null],
              ["Username", profile.username],
            ].map(([label, value]) => value ? (
              <View key={label as string}>
                <Text variant="labelSmall" style={{ color: "#888" }}>{label}</Text>
                <Text variant="bodyMedium" style={{ marginTop: 2 }}>{value}</Text>
                <Divider style={{ marginTop: 8 }} />
              </View>
            ) : null)}
          </Card.Content>
        </Card>
      )}

      {tab === "password" && (
        <Card style={styles.card}>
          <Card.Content style={{ gap: 12 }}>
            <TextInput label="Current Password" value={currentPwd} onChangeText={setCurrentPwd} secureTextEntry mode="outlined" dense />
            <TextInput label="New Password" value={newPwd} onChangeText={setNewPwd} secureTextEntry mode="outlined" dense />
            <TextInput label="Confirm New Password" value={confirmPwd} onChangeText={setConfirmPwd} secureTextEntry mode="outlined" dense />
            {msg && <Text style={{ color: msg.ok ? "#10b981" : "#ef4444", fontSize: 13 }}>{msg.text}</Text>}
            <Button mode="contained" onPress={changePassword} loading={busy} disabled={busy}>Update Password</Button>
          </Card.Content>
        </Card>
      )}

      <Card style={[styles.card, { marginTop: 8 }]}>
        <Card.Content>
          <Button mode="outlined" textColor="#ef4444" onPress={handleLogout} icon="logout">Logout</Button>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  header: { backgroundColor: "#1d4ed8", alignItems: "center", paddingVertical: 32, paddingHorizontal: 16 },
  name: { color: "#fff", fontWeight: "bold", marginTop: 12 },
  role: { color: "#bfdbfe", textTransform: "capitalize", marginTop: 2 },
  desg: { color: "#93c5fd", marginTop: 2 },
  tabs: { flexDirection: "row", padding: 12, gap: 8 },
  tabBtn: { flex: 1 },
  card: { margin: 12, marginTop: 0 },
});
