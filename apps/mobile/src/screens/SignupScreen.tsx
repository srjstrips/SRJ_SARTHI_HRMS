import { useState } from "react";
import {
  View, StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, TextInput, TouchableOpacity, Text, Dimensions,
} from "react-native";
import { api } from "../api/client";

const { width, height } = Dimensions.get("window");
const BASE = 375;
const scale = (n: number) => Math.round((width / BASE) * n);
const vs = (n: number) => Math.round((height / 812) * n);
const ms = (n: number, f = 0.5) => n + (scale(n) - n) * f;

const isSmall = width < 360;
const isTablet = width >= 600;
const CARD_W = isTablet ? Math.min(width * 0.6, 480) : width - scale(32);
const CARD_PH = isTablet ? scale(40) : scale(24);
const CARD_PV = isTablet ? vs(36) : vs(28);
const BLOB = width * (isTablet ? 0.55 : 0.82);

type Step = "phone" | "details";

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

function PhoneIcon() {
  return (
    <View style={{ width: scale(20), height: scale(20), alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: scale(12), height: scale(18), borderRadius: scale(3), borderWidth: 1.5, borderColor: "#9CA3AF", alignItems: "center", justifyContent: "flex-end", paddingBottom: scale(2) }}>
        <View style={{ width: scale(4), height: 1.5, backgroundColor: "#9CA3AF", borderRadius: 1 }} />
      </View>
    </View>
  );
}

function UserIcon() {
  return (
    <View style={{ width: scale(20), height: scale(20), alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: scale(10), height: scale(10), borderRadius: scale(5), borderWidth: 1.5, borderColor: "#9CA3AF" }} />
      <View style={{ width: scale(16), height: scale(7), borderTopLeftRadius: scale(8), borderTopRightRadius: scale(8), borderWidth: 1.5, borderColor: "#9CA3AF", borderBottomWidth: 0, marginTop: scale(2) }} />
    </View>
  );
}

function LockIcon() {
  return (
    <View style={{ width: scale(20), height: scale(20), alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: scale(10), height: scale(7), borderTopLeftRadius: scale(5), borderTopRightRadius: scale(5), borderWidth: 1.5, borderColor: "#9CA3AF", borderBottomWidth: 0, marginBottom: -1 }} />
      <View style={{ width: scale(14), height: scale(9), borderRadius: scale(3), borderWidth: 1.5, borderColor: "#9CA3AF" }} />
    </View>
  );
}

function TagIcon() {
  return (
    <View style={{ width: scale(20), height: scale(20), alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: scale(14), height: scale(14), borderRadius: scale(3), borderWidth: 1.5, borderColor: "#9CA3AF", alignItems: "flex-end", justifyContent: "flex-start", padding: scale(2) }}>
        <View style={{ width: scale(4), height: scale(4), borderRadius: scale(2), backgroundColor: "#9CA3AF" }} />
      </View>
    </View>
  );
}

export default function SignupScreen({ navigation }: any) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [form, setForm] = useState({
    firstName: "", lastName: "", username: "", password: "",
    gender: "male" as "male" | "female" | "other",
    designation: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function sendOtp() {
    if (!phone.trim()) { setErr("Phone number required"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/signup/otp/send", { method: "POST", body: JSON.stringify({ phone }) });
      setOtpSent(true);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function submitSignup() {
    const { firstName, lastName, username, password } = form;
    if (!firstName || !lastName || !username || !password) { setErr("All fields required"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/signup", { method: "POST", body: JSON.stringify({ ...form, phone, otp }) });
      setSuccess(true);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  if (success) {
    return (
      <View style={{ flex: 1, backgroundColor: "#F5EEE8", justifyContent: "center", alignItems: "center", padding: scale(32) }}>
        <View style={styles.logoBox}>
          <Text style={styles.logoText}>SRJ</Text>
        </View>
        <Text style={{ fontSize: ms(22), fontWeight: "700", color: "#111111", textAlign: "center", marginTop: vs(16), marginBottom: vs(10) }}>Request Submitted!</Text>
        <Text style={{ fontSize: ms(14), color: "#6B7280", textAlign: "center", marginBottom: vs(28) }}>
          Your account request is pending HR approval. You'll be notified once approved.
        </Text>
        <TouchableOpacity style={styles.btnPrimary} onPress={() => navigation.replace("Login")}>
          <Text style={styles.btnPrimaryText}>Back to Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}>
      {/* Background */}
      <View style={StyleSheet.absoluteFill}>
        <View style={styles.bgBase} />
        <View style={styles.blob1} />
        <View style={styles.blob2} />
        <View style={styles.blob3} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Glass card */}
        <View style={styles.glass}>
          {/* SRJ Logo */}
          <View style={styles.logoBox}>
            <Text style={styles.logoText}>SRJ</Text>
          </View>

          <View style={styles.titleRow}>
            <Text style={styles.titleBlack}>Sarthi </Text>
            <Text style={styles.titleOrange}>HRMS</Text>
          </View>
          <View style={styles.subtitleRow}>
            <View style={styles.divLine} />
            <Text style={styles.subtitle}>SRJ Steel Group</Text>
            <View style={styles.divLine} />
          </View>

          {step === "phone" ? (
            <>
              <Text style={styles.heading}>Create Account</Text>
              <Text style={styles.headingSub}>Let's get you started with Sarthi HRMS</Text>

              <View style={styles.fields}>
                <InputField icon={<PhoneIcon />} placeholder="Mobile Number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                {otpSent && (
                  <InputField icon={<PhoneIcon />} placeholder="6-digit OTP" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6} />
                )}
              </View>

              {err && <Text style={styles.err}>{err}</Text>}

              {!otpSent ? (
                <TouchableOpacity style={[styles.btnPrimary, busy && { opacity: 0.75 }]} onPress={sendOtp} disabled={busy}>
                  <Text style={styles.btnPrimaryText}>{busy ? "Sending…" : "Send OTP  →"}</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity
                    style={[styles.btnPrimary, otp.length !== 6 && { opacity: 0.5 }]}
                    onPress={() => setStep("details")} disabled={otp.length !== 6}>
                    <Text style={styles.btnPrimaryText}>Verify & Continue  →</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={sendOtp} style={{ marginTop: vs(12) }}>
                    <Text style={styles.linkText}>Resend OTP</Text>
                  </TouchableOpacity>
                </>
              )}

              <View style={styles.signinRow}>
                <View style={styles.divLine} />
                <Text style={styles.signupMuted}>  Already have an account?  </Text>
                <View style={styles.divLine} />
              </View>
              <TouchableOpacity onPress={() => navigation.navigate("Login")} style={{ paddingVertical: scale(4) }}>
                <Text style={styles.signupLink}>Sign In</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.heading}>Your Details</Text>
              <Text style={styles.headingSub}>Fill in your information to complete signup</Text>

              <View style={styles.fields}>
                <View style={{ flexDirection: "row", gap: scale(10) }}>
                  <View style={{ flex: 1 }}>
                    <InputField placeholder="First Name" value={form.firstName} onChangeText={(v: string) => setForm(f => ({ ...f, firstName: v }))} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <InputField placeholder="Last Name" value={form.lastName} onChangeText={(v: string) => setForm(f => ({ ...f, lastName: v }))} />
                  </View>
                </View>
                <InputField icon={<UserIcon />} placeholder="Username" value={form.username} onChangeText={(v: string) => setForm(f => ({ ...f, username: v }))} />
                <InputField icon={<LockIcon />} placeholder="Password" value={form.password} onChangeText={(v: string) => setForm(f => ({ ...f, password: v }))} secureTextEntry />
                <InputField icon={<TagIcon />} placeholder="Designation (optional)" value={form.designation} onChangeText={(v: string) => setForm(f => ({ ...f, designation: v }))} />
              </View>

              <Text style={styles.genderLabel}>Gender</Text>
              <View style={styles.genderRow}>
                {(["male", "female", "other"] as const).map((g) => (
                  <TouchableOpacity key={g} style={[styles.genderBtn, form.gender === g && styles.genderActive]}
                    onPress={() => setForm(f => ({ ...f, gender: g }))}>
                    <Text style={[styles.genderText, form.gender === g && { color: "#fff" }]}>
                      {g.charAt(0).toUpperCase() + g.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {err && <Text style={styles.err}>{err}</Text>}

              <TouchableOpacity style={[styles.btnPrimary, busy && { opacity: 0.75 }]} onPress={submitSignup} disabled={busy}>
                <Text style={styles.btnPrimaryText}>{busy ? "Submitting…" : "Create Account  →"}</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setStep("phone")} style={{ marginTop: vs(14) }}>
                <Text style={styles.linkText}>← Back</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bgBase: { ...StyleSheet.absoluteFillObject, backgroundColor: "#F5EEE8" },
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
    paddingTop: vs(48),
    paddingBottom: vs(40),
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
    width: scale(60), height: scale(60), borderRadius: scale(16),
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
    alignSelf: "center", textAlign: "center",
    lineHeight: ms(isSmall ? 24 : 28),
    marginBottom: vs(4),
  },
  headingSub: {
    fontSize: ms(13), color: "#7A7068",
    textAlign: "center", marginBottom: vs(18),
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
  genderLabel: {
    alignSelf: "flex-start", fontSize: ms(13),
    color: "#4B5563", marginTop: vs(14), marginBottom: vs(8),
  },
  genderRow: { flexDirection: "row", width: "100%", gap: scale(8) },
  genderBtn: {
    flex: 1, paddingVertical: vs(10),
    borderRadius: scale(10),
    borderWidth: 1.5, borderColor: "rgba(234,88,12,0.3)",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  genderActive: { backgroundColor: "#EA580C", borderColor: "#EA580C" },
  genderText: { fontSize: ms(13), color: "#374151", fontWeight: "500" },
  err: { color: "#DC2626", marginTop: vs(6), fontSize: ms(12), alignSelf: "flex-start" },
  btnPrimary: {
    marginTop: vs(18), width: "100%",
    height: vs(isSmall ? 48 : 52),
    borderRadius: scale(26),
    backgroundColor: "#EA580C",
    alignItems: "center", justifyContent: "center",
    shadowColor: "#EA580C", shadowOpacity: 0.5, shadowRadius: scale(12), shadowOffset: { width: 0, height: scale(5) },
    elevation: 7,
  },
  btnPrimaryText: { color: "#fff", fontSize: ms(16), fontWeight: "700" },
  linkText: { color: "#EA580C", fontWeight: "600", fontSize: ms(14) },
  signinRow: {
    flexDirection: "row", alignItems: "center",
    width: "100%", marginTop: vs(20), marginBottom: vs(10),
  },
  signupMuted: { fontSize: ms(11), color: "#9CA3AF", textAlign: "center", paddingHorizontal: scale(6) },
  signupLink: { fontSize: ms(16), color: "#EA580C", fontWeight: "700" },
});
