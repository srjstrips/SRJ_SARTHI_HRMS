import { useEffect, useState } from "react";
import {
  View, StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, TextInput, TouchableOpacity, Text, Dimensions,
} from "react-native";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";
import { rememberedUsername } from "../auth/storage";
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

type AuthResp = { accessToken: string; refreshToken: string; user: { id: number; name: string; username: string; role: Role } };
type Tab = "password" | "otp";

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
      {icon && <View style={{ marginRight: scale(10) }}>{icon}</View>}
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
        {checked && <Text style={{ color: "#fff", fontSize: ms(12), fontWeight: "600" }}>✓</Text>}
      </View>
      <Text style={styles.checkboxLabel}>Remember me</Text>
    </TouchableOpacity>
  );
}

function TabSwitcher({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <View style={styles.tabRow}>
      <TouchableOpacity
        style={[styles.tabBtn, tab === "password" && styles.tabBtnActive]}
        onPress={() => onChange("password")}
      >
        <Text style={[styles.tabText, tab === "password" && styles.tabTextActive]}>Password</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.tabBtn, tab === "otp" && styles.tabBtnActive]}
        onPress={() => onChange("otp")}
      >
        <Text style={[styles.tabText, tab === "otp" && styles.tabTextActive]}>WhatsApp OTP</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function LoginScreen({ navigation }: any) {
  const { signIn } = useAuth();
  const [tab, setTab] = useState<Tab>("password");

  // password tab state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);

  // Prefill the saved username (and tick the box) if the user chose "Remember me" last time.
  useEffect(() => {
    rememberedUsername.get().then((u) => { if (u) { setUsername(u); setRemember(true); } }).catch(() => {});
  }, []);

  // otp tab state
  const [otpStage, setOtpStage] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [resend, setResend] = useState(30);

  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (otpStage !== "code") return;
    setResend(30);
    const id = setInterval(() => setResend(r => (r > 0 ? r - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [otpStage]);

  function switchTab(t: Tab) {
    setTab(t);
    setErr(null);
    setOtpStage("phone");
    setOtp("");
  }

  async function submitCredentials() {
    if (!username.trim() || !password) { setErr("Username and password required"); return; }
    setErr(null); setBusy(true);
    try {
      const data = await api<AuthResp>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      if (remember) await rememberedUsername.set(username.trim()); else await rememberedUsername.clear();
      await signIn(data.accessToken, data.refreshToken, data.user, remember);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function sendOtp() {
    if (!/^\d{10}$/.test(phone)) { setErr("Enter a valid 10-digit mobile number"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/auth/otp/send", { method: "POST", body: JSON.stringify({ phone }) });
      setOtpStage("code");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function resendOtp() {
    setBusy(true);
    try {
      await api("/auth/otp/send", { method: "POST", body: JSON.stringify({ phone }) });
      setResend(30);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function verifyOtp() {
    if (otp.length !== 6) { setErr("Enter the 6-digit code"); return; }
    setErr(null); setBusy(true);
    try {
      const data = await api<AuthResp>("/auth/otp/verify", {
        method: "POST", body: JSON.stringify({ phone, otp }),
      });
      await signIn(data.accessToken, data.refreshToken, data.user);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const masked = phone.length === 10 ? `+91 ${phone.slice(0, 2)}●●●●● ${phone.slice(-3)}` : phone;

  return (
    <View style={styles.screenRoot}>
      {/* Background: sits outside KeyboardAvoidingView so it always fills the screen */}
      <View style={StyleSheet.absoluteFill}>
        <View style={styles.bgBase} />
        <View style={styles.blob1} />
        <View style={styles.blob2} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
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

          <Text style={styles.heading}>Welcome back</Text>
          <Text style={styles.headingSub}>Sign in to access your HRMS dashboard</Text>

          <TabSwitcher tab={tab} onChange={switchTab} />

          {tab === "password" ? (
            <>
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
            </>
          ) : otpStage === "phone" ? (
            <>
              <View style={styles.fields}>
                <InputField icon={<PhoneSvg />} placeholder="WhatsApp Number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={10} />
              </View>
              <Text style={styles.hintText}>We'll send a 6-digit OTP on WhatsApp</Text>

              {err && <Text style={styles.err}>{err}</Text>}

              <TouchableOpacity style={[styles.btnPrimary, (busy || phone.length !== 10) && { opacity: 0.5 }]} onPress={sendOtp} disabled={busy || phone.length !== 10}>
                <Text style={styles.btnPrimaryText}>{busy ? "Sending…" : "Send OTP  →"}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={styles.otpSentRow}>
                <Text style={styles.hintText}>OTP sent to {masked}</Text>
                <TouchableOpacity onPress={() => { setOtpStage("phone"); setOtp(""); }}>
                  <Text style={styles.forgotText}>Change number</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.fields}>
                <InputField icon={<PhoneSvg />} placeholder="6-digit OTP" value={otp} onChangeText={setOtp}
                  keyboardType="number-pad" maxLength={6} />
              </View>

              <View style={{ marginTop: vs(10) }}>
                {resend > 0 ? (
                  <Text style={styles.signupMuted}>Resend OTP in {resend}s</Text>
                ) : (
                  <TouchableOpacity onPress={resendOtp} disabled={busy}>
                    <Text style={styles.linkText}>Resend OTP</Text>
                  </TouchableOpacity>
                )}
              </View>

              {err && <Text style={styles.err}>{err}</Text>}

              <TouchableOpacity style={[styles.btnPrimary, (busy || otp.length !== 6) && { opacity: 0.5 }]}
                onPress={verifyOtp} disabled={busy || otp.length !== 6}>
                <Text style={styles.btnPrimaryText}>{busy ? "Verifying…" : "Verify & Sign In  →"}</Text>
              </TouchableOpacity>
            </>
          )}

          <View style={styles.signupRow}>
            <View style={styles.divLine} />
            <Text style={styles.signupMuted}>  Don't have an account?  </Text>
            <View style={styles.divLine} />
          </View>
          <TouchableOpacity onPress={() => navigation.navigate("Signup")} style={{ paddingVertical: scale(4) }}>
            <Text style={styles.signupLink}>Sign up</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const BLOB = width * (isTablet ? 0.45 : 0.6);

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    ...(Platform.OS === "web" ? { position: "fixed", top: 0, left: 0, right: 0, bottom: 0 } as any : {}),
  },
  bgBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#F5EEE8",
  },
  blob1: {
    position: "absolute", top: -BLOB * 0.45, right: -BLOB * 0.35,
    width: BLOB, height: BLOB, borderRadius: BLOB / 2,
    backgroundColor: "#F4874B", opacity: 0.22,
  },
  blob2: {
    position: "absolute", bottom: -BLOB * 0.5, left: -BLOB * 0.4,
    width: BLOB * 0.9, height: BLOB * 0.9, borderRadius: BLOB * 0.45,
    backgroundColor: "#F4A26B", opacity: 0.16,
  },
  scroll: {
    flexGrow: 1,
    alignItems: "center",
    paddingTop: vs(20),
    paddingBottom: vs(40),
    paddingHorizontal: scale(16),
  },
  glass: {
    width: CARD_W,
    paddingHorizontal: CARD_PH,
    paddingTop: CARD_PV,
    paddingBottom: CARD_PV,
    alignItems: "center",
  },
  logoBox: {
    width: scale(60), height: scale(60),
    borderRadius: scale(16),
    backgroundColor: "#FF8703",
    alignItems: "center", justifyContent: "center",
    marginBottom: vs(12),
    shadowColor: "#FF8703", shadowOpacity: 0.45, shadowRadius: scale(10), shadowOffset: { width: 0, height: scale(4) },
    elevation: 8,
  },
  logoText: { color: "#fff", fontSize: ms(20), fontWeight: "600", letterSpacing: 1 },
  titleRow: { flexDirection: "row", alignItems: "baseline", marginBottom: vs(5) },
  titleBlack: { fontSize: ms(24), fontWeight: "600", color: "#1A1A1A" },
  titleOrange: { fontSize: ms(24), fontWeight: "600", color: "#FF8703" },
  subtitleRow: {
    flexDirection: "row", alignItems: "center",
    gap: scale(8), marginBottom: vs(20), width: "100%",
  },
  divLine: { flex: 1, height: 1, backgroundColor: "rgba(0,0,0,0.1)" },
  subtitle: { fontSize: ms(12), color: "#6B7280", fontWeight: "500", letterSpacing: 0.3 },
  heading: {
    fontSize: ms(isSmall ? 22 : 25),
    fontWeight: "600", color: "#111827",
    letterSpacing: -0.3,
    alignSelf: "flex-start", lineHeight: ms(isSmall ? 28 : 31),
  },
  headingSub: {
    fontSize: ms(13), color: "#6B7280",
    alignSelf: "flex-start", marginTop: vs(4), marginBottom: vs(18),
  },
  tabRow: {
    flexDirection: "row", width: "100%",
    backgroundColor: "rgba(0,0,0,0.05)",
    borderRadius: scale(14),
    padding: scale(4),
    marginBottom: vs(16),
  },
  tabBtn: {
    flex: 1, paddingVertical: vs(9),
    borderRadius: scale(11),
    alignItems: "center",
  },
  tabBtnActive: {
    backgroundColor: "#fff",
    shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  tabText: { fontSize: ms(13), fontWeight: "600", color: "#6B7280" },
  tabTextActive: { color: "#1A1A1A" },
  fields: { width: "100%", gap: vs(12) },
  inputWrap: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: scale(14),
    borderWidth: 1.5, borderColor: "rgba(0,0,0,0.06)",
    paddingHorizontal: scale(14),
    paddingVertical: vs(isSmall ? 12 : 14),
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: scale(6), shadowOffset: { width: 0, height: 2 },
  },
  inputText: {
    flex: 1, fontSize: ms(15), color: "#1A1A1A", padding: 0,
    ...(Platform.OS === "web" ? { outlineStyle: "none", borderWidth: 0, backgroundColor: "transparent" } as any : {}),
  },
  hintText: { fontSize: ms(12), color: "#6B7280", marginTop: vs(8), alignSelf: "flex-start" },
  otpSentRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    width: "100%", marginBottom: vs(10),
  },
  optionsRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    width: "100%", marginTop: vs(14), marginBottom: vs(2),
  },
  checkboxRow: { flexDirection: "row", alignItems: "center", gap: scale(7) },
  checkbox: {
    width: scale(18), height: scale(18), borderRadius: scale(5),
    borderWidth: 1.5, borderColor: "#FF8703",
    alignItems: "center", justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: "#FF8703" },
  checkboxLabel: { fontSize: ms(13), color: "#4B5563" },
  forgotText: { fontSize: ms(13), color: "#FF8703", fontWeight: "600" },
  linkText: { fontSize: ms(13), color: "#FF8703", fontWeight: "600" },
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
  btnPrimaryText: { color: "#fff", fontSize: ms(16), fontWeight: "600" },
  signupRow: {
    flexDirection: "row", alignItems: "center",
    width: "100%", marginTop: vs(20), marginBottom: vs(10),
  },
  signupMuted: { fontSize: ms(12), color: "#9CA3AF", textAlign: "center", paddingHorizontal: scale(6) },
  signupLink: { fontSize: ms(16), color: "#FF8703", fontWeight: "600" },
});
