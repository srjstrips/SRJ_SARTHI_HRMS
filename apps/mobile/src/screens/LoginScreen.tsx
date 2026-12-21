import { useState } from "react";
import {
  View, StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, TextInput, TouchableOpacity, Text, Dimensions, PixelRatio,
} from "react-native";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";
import type { Role } from "@sarthi/shared";

const { width, height } = Dimensions.get("window");

// Responsive scale helpers
const BASE = 375; // design base width
const scale = (size: number) => Math.round((width / BASE) * size);
const vs = (size: number) => Math.round((height / 812) * size); // vertical scale (base 812)
const ms = (size: number, factor = 0.5) => size + (scale(size) - size) * factor; // moderate scale

const isSmall = width < 360;
const isTablet = width >= 600;

const CARD_W = isTablet ? Math.min(width * 0.6, 480) : width - scale(32);
const CARD_PH = isTablet ? scale(40) : scale(24);
const CARD_PV = isTablet ? vs(36) : vs(28);

type StepOneResp =
  | { otpRequired: true; phone: string }
  | { accessToken: string; refreshToken: string; user: { id: number; name: string; username: string; role: Role } };

function UserSvg() {
  const s = scale(20);
  return (
    <View style={{ width: s, height: s, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: scale(10), height: scale(10), borderRadius: scale(5), borderWidth: 1.5, borderColor: "#9CA3AF" }} />
      <View style={{ width: scale(16), height: scale(7), borderTopLeftRadius: scale(8), borderTopRightRadius: scale(8), borderWidth: 1.5, borderColor: "#9CA3AF", borderBottomWidth: 0, marginTop: scale(2) }} />
    </View>
  );
}

function LockSvg() {
  const s = scale(20);
  return (
    <View style={{ width: s, height: s, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: scale(10), height: scale(7), borderTopLeftRadius: scale(5), borderTopRightRadius: scale(5), borderWidth: 1.5, borderColor: "#9CA3AF", borderBottomWidth: 0, marginBottom: -1 }} />
      <View style={{ width: scale(14), height: scale(9), borderRadius: scale(3), borderWidth: 1.5, borderColor: "#9CA3AF" }} />
    </View>
  );
}

function PhoneSvg() {
  const s = scale(20);
  return (
    <View style={{ width: s, height: s, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: scale(12), height: scale(18), borderRadius: scale(3), borderWidth: 1.5, borderColor: "#9CA3AF", alignItems: "center", justifyContent: "flex-end", paddingBottom: scale(2) }}>
        <View style={{ width: scale(4), height: 1.5, backgroundColor: "#9CA3AF", borderRadius: 1 }} />
      </View>
    </View>
  );
}

function InputField({ icon, placeholder, value, onChangeText, secureTextEntry, keyboardType, maxLength }: any) {
  const [hide, setHide] = useState(!!secureTextEntry);
  return (
    <View style={styles.inputWrap}>
      <View style={{ marginRight: scale(10) }}>{icon}</View>
      <TextInput
        style={styles.inputText}
        placeholder={placeholder}
        placeholderTextColor="#B0A8A0"
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secureTextEntry ? hide : false}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={keyboardType ?? "default"}
        maxLength={maxLength}
      />
      {secureTextEntry && (
        <TouchableOpacity onPress={() => setHide(h => !h)} style={{ padding: scale(4) }}>
          <Text style={{ fontSize: ms(12), color: "#9CA3AF", fontWeight: "600" }}>{hide ? "Show" : "Hide"}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function Checkbox({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.checkboxRow}>
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Text style={{ color: "#fff", fontSize: ms(10), fontWeight: "700" }}>✓</Text>}
      </View>
      <Text style={styles.checkboxLabel}>Remember me</Text>
    </TouchableOpacity>
  );
}

export default function LoginScreen({ navigation }: any) {
  const { signIn } = useAuth();
  const [stage, setStage] = useState<"credentials" | "otp">("credentials");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
  const [remember, setRemember] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitCredentials() {
    if (!username.trim() || !password) { setErr("Username and password required"); return; }
    setErr(null); setBusy(true);
    try {
      const data = await api<StepOneResp>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      if ("otpRequired" in data) {
        setMaskedPhone(data.phone ?? "");
        setStage("otp");
      } else {
        await signIn(data.accessToken, data.refreshToken, data.user);
        navigation.replace("Main");
      }
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function requestOtp() {
    if (!username.trim()) { setErr("Enter username first"); return; }
    setErr(null); setBusy(true);
    try {
      const data = await api<StepOneResp>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password: "__otp_request__" }),
      });
      if ("otpRequired" in data) {
        setMaskedPhone(data.phone ?? "");
        setStage("otp");
      } else {
        setErr("OTP not available. Use password login.");
      }
    } catch {
      setStage("otp");
    } finally { setBusy(false); }
  }

  async function verifyOtp() {
    if (otp.length !== 6) { setErr("Enter 6-digit OTP"); return; }
    setErr(null); setBusy(true);
    try {
      const data = await api<{ accessToken: string; refreshToken: string; user: { id: number; name: string; username: string; role: Role } }>(
        "/auth/login/verify-otp",
        { method: "POST", body: JSON.stringify({ username, otp }) }
      );
      await signIn(data.accessToken, data.refreshToken, data.user);
      navigation.replace("Main");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
    >
      {/* Background */}
      <View style={StyleSheet.absoluteFill}>
        <View style={styles.bgBase} />
        <View style={styles.blob1} />
        <View style={styles.blob2} />
        <View style={styles.blob3} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.glass}>
          {/* SRJ Logo */}
          <View style={styles.logoBox}>
            <Text style={styles.logoText}>SRJ</Text>
          </View>

          {/* Title */}
          <View style={styles.titleRow}>
            <Text style={styles.titleBlack}>Sarthi </Text>
            <Text style={styles.titleOrange}>HRMS</Text>
          </View>
          <View style={styles.subtitleRow}>
            <View style={styles.divLine} />
            <Text style={styles.subtitle}>SRJ Steel Group</Text>
            <View style={styles.divLine} />
          </View>

          {stage === "credentials" ? (
            <>
              <Text style={styles.heading}>Log into{"\n"}your account</Text>
              <Text style={styles.headingSub}>Access your HRMS dashboard</Text>

              <View style={styles.fields}>
                <InputField icon={<UserSvg />} placeholder="Username" value={username} onChangeText={setUsername} />
                <InputField icon={<LockSvg />} placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry />
              </View>

              <View style={styles.optionsRow}>
                <Checkbox checked={remember} onPress={() => setRemember(r => !r)} />
                <TouchableOpacity onPress={() => navigation.navigate("ForgotPassword")}>
                  <Text style={styles.forgotText}>Forgot password?</Text>
                </TouchableOpacity>
              </View>

              {err && <Text style={styles.err}>{err}</Text>}

              <TouchableOpacity style={[styles.btnPrimary, busy && { opacity: 0.75 }]} onPress={submitCredentials} disabled={busy}>
                <Text style={styles.btnPrimaryText}>{busy ? "Please wait…" : "Log in  →"}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.btnSecondary} onPress={requestOtp} disabled={busy}>
                <PhoneSvg />
                <Text style={styles.btnSecondaryText}>  Log in with OTP</Text>
              </TouchableOpacity>

              <View style={styles.signupRow}>
                <View style={styles.divLine} />
                <Text style={styles.signupMuted}>  Don't have an account?  </Text>
                <View style={styles.divLine} />
              </View>
              <TouchableOpacity onPress={() => navigation.navigate("Signup")} style={{ paddingVertical: scale(4) }}>
                <Text style={styles.signupLink}>Sign up</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.heading}>Verify OTP</Text>
              <Text style={styles.headingSub}>{maskedPhone ? `Sent to ${maskedPhone}` : "Enter the 6-digit OTP"}</Text>

              <View style={styles.fields}>
                <InputField icon={<PhoneSvg />} placeholder="6-digit OTP" value={otp} onChangeText={setOtp}
                  keyboardType="number-pad" maxLength={6} />
              </View>

              {err && <Text style={styles.err}>{err}</Text>}

              <TouchableOpacity style={[styles.btnPrimary, (busy || otp.length !== 6) && { opacity: 0.5 }]}
                onPress={verifyOtp} disabled={busy || otp.length !== 6}>
                <Text style={styles.btnPrimaryText}>{busy ? "Verifying…" : "Verify & Sign In  →"}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.btnSecondary} onPress={() => { setStage("credentials"); setOtp(""); setErr(null); }}>
                <Text style={styles.btnSecondaryText}>← Back to Login</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const BLOB = width * (isTablet ? 0.55 : 0.82);

const styles = StyleSheet.create({
  bgBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#F5EEE8",
  },
  blob1: {
    position: "absolute", top: -BLOB * 0.4, right: -BLOB * 0.3,
    width: BLOB, height: BLOB, borderRadius: BLOB / 2,
    backgroundColor: "#F4874B", opacity: 0.65,
  },
  blob2: {
    position: "absolute", top: vs(60), right: -BLOB * 0.4,
    width: BLOB * 0.9, height: BLOB * 0.9, borderRadius: BLOB * 0.45,
    backgroundColor: "#F4A26B", opacity: 0.45,
  },
  blob3: {
    position: "absolute", bottom: -BLOB * 0.4, left: -BLOB * 0.3,
    width: BLOB * 0.95, height: BLOB * 0.95, borderRadius: BLOB * 0.475,
    backgroundColor: "#F4874B", opacity: 0.38,
  },
  scroll: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: vs(40),
    paddingHorizontal: scale(16),
  },
  glass: {
    width: CARD_W,
    backgroundColor: "rgba(255,255,255,0.62)",
    borderRadius: scale(28),
    paddingHorizontal: CARD_PH,
    paddingTop: CARD_PV,
    paddingBottom: CARD_PV,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.88)",
    shadowColor: "#C2651A",
    shadowOpacity: 0.14,
    shadowRadius: scale(32),
    shadowOffset: { width: 0, height: scale(8) },
    elevation: 10,
  },
  logoBox: {
    width: scale(60), height: scale(60),
    borderRadius: scale(16),
    backgroundColor: "#EA580C",
    alignItems: "center", justifyContent: "center",
    marginBottom: vs(12),
    shadowColor: "#EA580C", shadowOpacity: 0.45, shadowRadius: scale(10), shadowOffset: { width: 0, height: scale(4) },
    elevation: 8,
  },
  logoText: { color: "#fff", fontSize: ms(20), fontWeight: "800", letterSpacing: 1 },
  titleRow: { flexDirection: "row", alignItems: "baseline", marginBottom: vs(5) },
  titleBlack: { fontSize: ms(24), fontWeight: "800", color: "#1A1A1A" },
  titleOrange: { fontSize: ms(24), fontWeight: "800", color: "#EA580C" },
  subtitleRow: {
    flexDirection: "row", alignItems: "center",
    gap: scale(8), marginBottom: vs(20), width: "100%",
  },
  divLine: { flex: 1, height: 1, backgroundColor: "rgba(0,0,0,0.1)" },
  subtitle: { fontSize: ms(11), color: "#6B7280", fontWeight: "500", letterSpacing: 0.3 },
  heading: {
    fontSize: ms(isSmall ? 17 : 20),
    fontWeight: "400", color: "#1A1A1A",
    alignSelf: "flex-start", lineHeight: ms(isSmall ? 24 : 28),
  },
  headingSub: {
    fontSize: ms(13), color: "#7A7068",
    alignSelf: "flex-start", marginTop: vs(5), marginBottom: vs(18),
  },
  fields: { width: "100%", gap: vs(12) },
  inputWrap: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.75)",
    borderRadius: scale(14),
    borderWidth: 1.5, borderColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: scale(14),
    paddingVertical: vs(isSmall ? 12 : 14),
    shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: scale(6), shadowOffset: { width: 0, height: 2 },
  },
  inputText: { flex: 1, fontSize: ms(15), color: "#1A1A1A", padding: 0 },
  optionsRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    width: "100%", marginTop: vs(14), marginBottom: vs(2),
  },
  checkboxRow: { flexDirection: "row", alignItems: "center", gap: scale(7) },
  checkbox: {
    width: scale(18), height: scale(18), borderRadius: scale(5),
    borderWidth: 1.5, borderColor: "#EA580C",
    alignItems: "center", justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: "#EA580C" },
  checkboxLabel: { fontSize: ms(13), color: "#4B5563" },
  forgotText: { fontSize: ms(13), color: "#EA580C", fontWeight: "600" },
  err: { color: "#DC2626", marginTop: vs(6), fontSize: ms(12), alignSelf: "flex-start" },
  btnPrimary: {
    marginTop: vs(18), width: "100%",
    height: vs(isSmall ? 48 : 52),
    borderRadius: scale(26),
    backgroundColor: "#C2501A",
    alignItems: "center", justifyContent: "center",
    shadowColor: "#C2501A", shadowOpacity: 0.5, shadowRadius: scale(12), shadowOffset: { width: 0, height: scale(5) },
    elevation: 7,
  },
  btnPrimaryText: { color: "#fff", fontSize: ms(16), fontWeight: "700" },
  btnSecondary: {
    marginTop: vs(10), width: "100%",
    height: vs(isSmall ? 46 : 50),
    borderRadius: scale(26),
    backgroundColor: "rgba(255,255,255,0.72)",
    borderWidth: 1.5, borderColor: "rgba(255,255,255,0.95)",
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: scale(8), shadowOffset: { width: 0, height: 2 },
  },
  btnSecondaryText: { fontSize: ms(15), color: "#1A1A1A", fontWeight: "600" },
  signupRow: {
    flexDirection: "row", alignItems: "center",
    width: "100%", marginTop: vs(20), marginBottom: vs(10),
  },
  signupMuted: { fontSize: ms(11), color: "#9CA3AF", textAlign: "center", paddingHorizontal: scale(6) },
  signupLink: { fontSize: ms(16), color: "#EA580C", fontWeight: "700" },
});
