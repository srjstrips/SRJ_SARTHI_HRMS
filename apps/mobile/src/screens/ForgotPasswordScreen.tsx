import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api/client";
import {
  A, AuthDivider, AuthError, AuthHeading, AuthInput, AuthScreen, FieldLabel, LinkText,
  PrimaryButton, SoftButton,
} from "../components/AuthUI";

type Stage = "phone" | "otp" | "password" | "done";

const SUBTITLE: Record<Stage, string> = {
  phone: "Enter your registered WhatsApp number.",
  otp: "Enter the OTP sent to your WhatsApp.",
  password: "Set your new password.",
  done: "",
};

export default function ForgotPasswordScreen({ navigation }: any) {
  const [stage, setStage] = useState<Stage>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function sendOtp() {
    if (!/^\d{10}$/.test(phone)) { setErr("Enter valid 10-digit number"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/auth/forgot-password/send", { method: "POST", body: JSON.stringify({ phone }) });
      setStage("otp");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  function verifyOtp() {
    if (otp.length === 6) { setErr(null); setStage("password"); } else setErr("Enter 6-digit OTP");
  }

  async function resetPassword() {
    if (newPwd !== confirmPwd) { setErr("Passwords do not match"); return; }
    if (newPwd.length < 6) { setErr("Min 6 characters"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/auth/forgot-password/reset", { method: "POST", body: JSON.stringify({ phone, otp, newPassword: newPwd }) });
      setStage("done");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const masked = `+91 ${phone.slice(0, 2)}●●●●● ${phone.slice(-3)}`;

  return (
    <AuthScreen title="Get back into your account" text="Verify your WhatsApp number and set a new password.">
      {stage === "done" ? (
        <View style={{ alignItems: "center" }}>
          <View style={s.badge}><Ionicons name="checkmark" size={40} color="#15803D" /></View>
          <Text style={s.doneTitle}>Password reset!</Text>
          <Text style={s.doneText}>You can now log in with your new password.</Text>
          <View style={{ alignSelf: "stretch", marginTop: 24 }}>
            <PrimaryButton title="Log in" onPress={() => navigation.navigate("Login")} />
          </View>
        </View>
      ) : (
        <>
          <AuthHeading title="Reset password" subtitle={SUBTITLE[stage]} />
          <AuthError>{err}</AuthError>

          {stage === "phone" && (
            <View style={{ gap: 20 }}>
              <View>
                <FieldLabel>WhatsApp number</FieldLabel>
                <AuthInput prefix="+91" placeholder="10-digit mobile number" value={phone}
                  onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" maxLength={10} />
                <Text style={s.hint}>We'll send a 6-digit OTP on WhatsApp</Text>
              </View>
              <PrimaryButton title="Send OTP" onPress={sendOtp} busy={busy} busyText="Sending OTP…" />
            </View>
          )}

          {stage === "otp" && (
            <View style={{ gap: 20 }}>
              <View style={s.sentRow}>
                <Text style={s.sentText}>OTP sent to {masked}</Text>
                <LinkText onPress={() => { setStage("phone"); setOtp(""); setErr(null); }}>Change</LinkText>
              </View>
              <View>
                <FieldLabel>6-digit code</FieldLabel>
                <AuthInput icon="keypad-outline" placeholder="••••••" value={otp}
                  onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6}
                  textContentType="oneTimeCode" autoComplete="sms-otp" />
              </View>
              <PrimaryButton title="Verify OTP" onPress={verifyOtp} disabled={busy} />
            </View>
          )}

          {stage === "password" && (
            <View style={{ gap: 20 }}>
              <View>
                <FieldLabel>New password</FieldLabel>
                <AuthInput icon="lock-closed-outline" placeholder="At least 6 characters" value={newPwd} onChangeText={setNewPwd}
                  secure textContentType="newPassword" autoComplete="password-new" />
              </View>
              <View>
                <FieldLabel>Confirm password</FieldLabel>
                <AuthInput icon="lock-closed-outline" placeholder="Re-enter new password" value={confirmPwd} onChangeText={setConfirmPwd}
                  secure textContentType="newPassword" autoComplete="password-new" />
              </View>
              <PrimaryButton title="Reset password" onPress={resetPassword} busy={busy} busyText="Saving…"
                disabled={!newPwd || newPwd !== confirmPwd} />
            </View>
          )}

          <AuthDivider>Remember your password?</AuthDivider>
          <SoftButton title="Log in" onPress={() => navigation.navigate("Login")} />
        </>
      )}
    </AuthScreen>
  );
}

const s = StyleSheet.create({
  hint: { fontSize: 15, color: A.muted, marginTop: 8 },
  sentRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  sentText: { flex: 1, fontSize: 15, color: A.ink2 },
  badge: { width: 84, height: 84, borderRadius: 42, backgroundColor: "#DCFCE7", alignItems: "center", justifyContent: "center" },
  doneTitle: { fontSize: 22, fontWeight: "700", color: A.ink, marginTop: 16, textAlign: "center" },
  doneText: { fontSize: 15, color: A.ink2, textAlign: "center", marginTop: 8, lineHeight: 23 },
});
