import { useEffect, useState } from "react";
import {
  ScrollView, StyleSheet, View, Text, TouchableOpacity, TextInput, Alert, Platform, ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

const BRAND = "#C2410C";
const BRAND_LIGHT = "#FFF1E6";
const INK = "#1C1917";
const TEXT_SECONDARY = "#44403C";
const TEXT_MUTED = "#57534E";
const BORDER = "#E7E1D8";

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
        placeholderTextColor="#78716C"
        style={[s.input, Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null]}
      />
    </View>
  );
}

/** WhatsApp OTP to the user's own registered number, with a 30s resend wait. */
function useMyOtp() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  async function send(): Promise<string | null> {
    setSending(true);
    try {
      const r = await api<{ phone: string }>("/auth/me/otp/send", { method: "POST" });
      setSentTo(r.phone); setWait(30);
      return null;
    } catch (e) { return (e as Error).message; } finally { setSending(false); }
  }
  return { sentTo, wait, sending, send, reset: () => { setSentTo(null); setWait(0); } };
}
type MyOtp = ReturnType<typeof useMyOtp>;

function OtpBox({ otp, value, onChange, onError }: { otp: MyOtp; value: string; onChange: (v: string) => void; onError: (m: string) => void }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.hint}>
        OTP sent on WhatsApp to {otp.sentTo}.{" "}
        {otp.wait > 0 ? <Text>Resend in {otp.wait}s</Text> : (
          <Text style={s.link} onPress={async () => { const e = await otp.send(); if (e) onError(e); }}>Resend OTP</Text>
        )}
      </Text>
      <Text style={s.fieldLabel}>WhatsApp OTP</Text>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(v.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        maxLength={6}
        placeholder="6-digit OTP"
        placeholderTextColor="#78716C"
        style={[s.input, value ? { letterSpacing: 4 } : null, Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null]}
      />
    </View>
  );
}

export default function ProfileScreen({ navigation }: any) {
  const { user, signOut, updateUser } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"info" | "password" | "username">("info");
  const [pwdMode, setPwdMode] = useState<"current" | "otp">("current");
  const pwdOtp = useMyOtp();
  const userOtp = useMyOtp();
  const [otpCode, setOtpCode] = useState("");
  const [newUsername, setNewUsername] = useState("");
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

  async function sendPwdOtp() {
    setMsg(null);
    const e = await pwdOtp.send();
    if (e) setMsg({ text: e, ok: false });
  }

  async function resetWithOtp() {
    if (otpCode.length !== 6) { setMsg({ text: "Enter the 6-digit OTP", ok: false }); return; }
    if (newPwd.length < 6) { setMsg({ text: "Min 6 characters", ok: false }); return; }
    if (newPwd !== confirmPwd) { setMsg({ text: "Passwords do not match", ok: false }); return; }
    setBusy(true); setMsg(null);
    try {
      await api("/auth/me/reset-password", { method: "POST", body: JSON.stringify({ otp: otpCode, newPassword: newPwd }) });
      setMsg({ text: "Password reset successfully!", ok: true });
      setOtpCode(""); setNewPwd(""); setConfirmPwd(""); pwdOtp.reset();
    } catch (e) { setMsg({ text: (e as Error).message, ok: false }); } finally { setBusy(false); }
  }

  const currentUsername = profile?.username ?? user?.username ?? "";
  function checkUsername(): string | null {
    const v = newUsername.trim();
    if (v.length < 3) return "Username must be at least 3 characters";
    if (!/^[a-zA-Z0-9_.]+$/.test(v)) return "Use only letters, numbers, _ and .";
    if (v === currentUsername) return "This is already your username";
    return null;
  }

  async function sendUserOtp() {
    const bad = checkUsername();
    if (bad) { setMsg({ text: bad, ok: false }); return; }
    setMsg(null);
    const e = await userOtp.send();
    if (e) setMsg({ text: e, ok: false });
  }

  async function changeUsername() {
    const bad = checkUsername();
    if (bad) { setMsg({ text: bad, ok: false }); return; }
    if (otpCode.length !== 6) { setMsg({ text: "Enter the 6-digit OTP", ok: false }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ username: string }>("/auth/me/change-username", {
        method: "POST", body: JSON.stringify({ otp: otpCode, newUsername: newUsername.trim() }),
      });
      setProfile((p) => (p ? { ...p, username: r.username } : p));
      await updateUser({ username: r.username });
      setMsg({ text: `Username changed. Log in with "${r.username}" from now on.`, ok: true });
      setNewUsername(""); setOtpCode(""); userOtp.reset();
    } catch (e) { setMsg({ text: (e as Error).message, ok: false }); } finally { setBusy(false); }
  }

  function switchTab(k: "info" | "password" | "username") {
    setTab(k); setMsg(null); setOtpCode("");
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
        {(["info", "password", "username"] as const).map((k) => (
          <TouchableOpacity key={k} style={[s.tab, tab === k && s.tabActive]} onPress={() => switchTab(k)}>
            <Text style={[s.tabText, tab === k && s.tabTextActive]}>{k === "info" ? "Info" : k === "password" ? "Password" : "Username"}</Text>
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

      {tab === "password" && pwdMode === "current" && (
        <View style={s.card}>
          <PwdField label="Current Password" value={currentPwd} onChange={setCurrentPwd} />
          <PwdField label="New Password" value={newPwd} onChange={setNewPwd} />
          <PwdField label="Confirm New Password" value={confirmPwd} onChange={setConfirmPwd} />
          {msg && <Text style={[s.msg, { color: msg.ok ? "#16A34A" : "#B91C1C" }]}>{msg.text}</Text>}
          <TouchableOpacity style={[s.primaryBtn, busy && { opacity: 0.6 }]} onPress={changePassword} disabled={busy}>
            <Text style={s.primaryBtnText}>{busy ? "Updating..." : "Update Password"}</Text>
          </TouchableOpacity>
          <Text style={[s.link, { textAlign: "center", marginTop: 14 }]} onPress={() => { setPwdMode("otp"); setMsg(null); }}>
            Forgot current password? Reset with WhatsApp OTP
          </Text>
        </View>
      )}

      {tab === "password" && pwdMode === "otp" && (
        <View style={s.card}>
          <Text style={s.cardHeading}>Reset password</Text>
          <Text style={[s.hint, { marginBottom: 12 }]}>We will send an OTP to your registered WhatsApp number.</Text>
          {!pwdOtp.sentTo ? (
            <>
              {msg && <Text style={[s.msg, { color: msg.ok ? "#16A34A" : "#B91C1C" }]}>{msg.text}</Text>}
              <TouchableOpacity style={[s.primaryBtn, pwdOtp.sending && { opacity: 0.6 }]} onPress={sendPwdOtp} disabled={pwdOtp.sending}>
                <Text style={s.primaryBtnText}>{pwdOtp.sending ? "Sending..." : "Send OTP on WhatsApp"}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <OtpBox otp={pwdOtp} value={otpCode} onChange={setOtpCode} onError={(m) => setMsg({ text: m, ok: false })} />
              <PwdField label="New Password" value={newPwd} onChange={setNewPwd} />
              <PwdField label="Confirm New Password" value={confirmPwd} onChange={setConfirmPwd} />
              {msg && <Text style={[s.msg, { color: msg.ok ? "#16A34A" : "#B91C1C" }]}>{msg.text}</Text>}
              <TouchableOpacity style={[s.primaryBtn, busy && { opacity: 0.6 }]} onPress={resetWithOtp} disabled={busy}>
                <Text style={s.primaryBtnText}>{busy ? "Saving..." : "Reset Password"}</Text>
              </TouchableOpacity>
            </>
          )}
          <Text style={[s.link, { textAlign: "center", marginTop: 14 }]}
            onPress={() => { setPwdMode("current"); pwdOtp.reset(); setOtpCode(""); setMsg(null); }}>
            Use current password instead
          </Text>
        </View>
      )}

      {tab === "username" && (
        <View style={s.card}>
          <Text style={s.hint}>Your username</Text>
          <Text style={[s.rowValue, { fontSize: 17, marginBottom: 14 }]}>{currentUsername || "…"}</Text>
          <Text style={s.fieldLabel}>New Username</Text>
          <TextInput
            value={newUsername}
            onChangeText={setNewUsername}
            editable={!userOtp.sentTo}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="letters, numbers, _ or ."
            placeholderTextColor="#78716C"
            style={[s.input, { marginBottom: 12 }, !!userOtp.sentTo && { opacity: 0.6 }, Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null]}
          />
          {!userOtp.sentTo ? (
            <>
              {msg && <Text style={[s.msg, { color: msg.ok ? "#16A34A" : "#B91C1C" }]}>{msg.text}</Text>}
              <TouchableOpacity style={[s.primaryBtn, userOtp.sending && { opacity: 0.6 }]} onPress={sendUserOtp} disabled={userOtp.sending}>
                <Text style={s.primaryBtnText}>{userOtp.sending ? "Sending..." : "Send OTP on WhatsApp"}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <OtpBox otp={userOtp} value={otpCode} onChange={setOtpCode} onError={(m) => setMsg({ text: m, ok: false })} />
              {msg && <Text style={[s.msg, { color: msg.ok ? "#16A34A" : "#B91C1C" }]}>{msg.text}</Text>}
              <TouchableOpacity style={[s.primaryBtn, busy && { opacity: 0.6 }]} onPress={changeUsername} disabled={busy}>
                <Text style={s.primaryBtnText}>{busy ? "Saving..." : "Change Username"}</Text>
              </TouchableOpacity>
              <Text style={[s.link, { textAlign: "center", marginTop: 14 }]}
                onPress={() => { userOtp.reset(); setOtpCode(""); setMsg(null); }}>Cancel</Text>
            </>
          )}
        </View>
      )}

      <View style={s.card}>
        <Text style={s.cardHeading}>Leave</Text>
        {([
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
        <Ionicons name="log-out-outline" size={20} color="#B91C1C" />
        <Text style={s.logoutText}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FBF8F3" },
  hero: { flexDirection: "row", alignItems: "center", gap: 16, margin: 16, padding: 18, borderRadius: 18, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: BORDER },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: BRAND, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontSize: 22, fontWeight: "700" },
  name: { color: INK, fontSize: 18, fontWeight: "700" },
  rolePill: { alignSelf: "flex-start", marginTop: 6, backgroundColor: BRAND_LIGHT, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3 },
  roleText: { color: BRAND, fontSize: 15, fontWeight: "700", textTransform: "capitalize" },
  desg: { color: TEXT_SECONDARY, fontSize: 15, marginTop: 6 },
  tabs: { flexDirection: "row", marginHorizontal: 16, marginBottom: 14, backgroundColor: "#EEF2F6", borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: "center" },
  tabActive: { backgroundColor: "#fff", shadowColor: "#1C1917", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  tabText: { fontSize: 15, fontWeight: "700", color: TEXT_MUTED },
  tabTextActive: { color: BRAND, fontWeight: "700" },
  card: { marginHorizontal: 16, marginBottom: 14, backgroundColor: "#fff", borderRadius: 14, padding: 16, borderWidth: 1.5, borderColor: BORDER },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
  rowBorder: { borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: BRAND_LIGHT, alignItems: "center", justifyContent: "center" },
  rowLabel: { fontSize: 15, color: TEXT_MUTED },
  rowValue: { fontSize: 15, fontWeight: "700", color: INK, marginTop: 1 },
  cardHeading: { fontSize: 15, fontWeight: "700", color: INK, marginBottom: 4 },
  fieldLabel: { fontSize: 15, fontWeight: "700", color: TEXT_SECONDARY, marginBottom: 6 },
  input: { borderWidth: 1.5, borderColor: BORDER, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: INK, backgroundColor: "#FBF8F3" },
  primaryBtn: { backgroundColor: BRAND, borderRadius: 12, paddingVertical: 13, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  logoutBtn: { marginHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 12, borderWidth: 1.5, borderColor: "#FECACA", backgroundColor: "#FEF2F2" },
  hint: { fontSize: 15, color: TEXT_MUTED, marginBottom: 6 },
  link: { fontSize: 15, fontWeight: "700", color: BRAND, textDecorationLine: "underline" },
  msg: { fontSize: 15, marginBottom: 10 },
  logoutText: { color: "#B91C1C", fontSize: 15, fontWeight: "700" },
});
