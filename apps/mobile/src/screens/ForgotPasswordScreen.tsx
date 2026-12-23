import { useState } from "react";
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { Text, TextInput } from "react-native-paper";
import Button from "../components/Button";
import { api } from "../api/client";

type Stage = "phone" | "otp" | "password" | "done";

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

  async function resetPassword() {
    if (newPwd !== confirmPwd) { setErr("Passwords do not match"); return; }
    if (newPwd.length < 6) { setErr("Min 6 characters"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/auth/forgot-password/reset", { method: "POST", body: JSON.stringify({ phone, otp, newPassword: newPwd }) });
      setStage("done");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text variant="headlineMedium" style={styles.title}>Reset Password</Text>

        {stage === "phone" && (
          <>
            <Text variant="bodyMedium" style={styles.sub}>Enter your registered WhatsApp number</Text>
            <TextInput label="Mobile Number" value={phone} onChangeText={setPhone}
              keyboardType="phone-pad" maxLength={10} mode="outlined" style={styles.input} />
            {err && <Text style={styles.err}>{err}</Text>}
            <Button mode="contained" onPress={sendOtp} loading={busy} disabled={busy || phone.length !== 10} style={styles.btn}>
              Send OTP
            </Button>
            <Button mode="text" onPress={() => navigation.goBack()} style={{ marginTop: 8 }}>Back to Login</Button>
          </>
        )}

        {stage === "otp" && (
          <>
            <Text variant="bodyMedium" style={styles.sub}>OTP sent to +91 {phone.slice(0, 2)}●●●●● {phone.slice(-3)}</Text>
            <TextInput label="6-digit OTP" value={otp} onChangeText={setOtp}
              keyboardType="number-pad" maxLength={6} mode="outlined" style={styles.input} />
            {err && <Text style={styles.err}>{err}</Text>}
            <Button mode="contained" onPress={() => { if (otp.length === 6) { setErr(null); setStage("password"); } else setErr("Enter 6-digit OTP"); }}
              disabled={busy} style={styles.btn}>Verify OTP</Button>
            <Button mode="text" onPress={() => { setStage("phone"); setOtp(""); setErr(null); }} style={{ marginTop: 8 }}>Change Number</Button>
          </>
        )}

        {stage === "password" && (
          <>
            <Text variant="bodyMedium" style={styles.sub}>Set your new password</Text>
            <TextInput label="New Password" value={newPwd} onChangeText={setNewPwd} secureTextEntry mode="outlined" style={styles.input} />
            <TextInput label="Confirm Password" value={confirmPwd} onChangeText={setConfirmPwd} secureTextEntry mode="outlined" style={styles.input} />
            {err && <Text style={styles.err}>{err}</Text>}
            <Button mode="contained" onPress={resetPassword} loading={busy} disabled={busy || !newPwd || newPwd !== confirmPwd} style={styles.btn}>
              Reset Password
            </Button>
          </>
        )}

        {stage === "done" && (
          <>
            <Text variant="headlineMedium" style={{ textAlign: "center", color: "#15803D", marginVertical: 24 }}>✓</Text>
            <Text variant="bodyLarge" style={styles.sub}>Password reset successfully!</Text>
            <Button mode="contained" onPress={() => navigation.navigate("Login")} style={styles.btn}>Sign In</Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: "center" },
  title: { textAlign: "center", fontWeight: "700", marginBottom: 8 },
  sub: { textAlign: "center", color: "#666", marginBottom: 16 },
  input: { marginTop: 12 },
  btn: { marginTop: 20 },
  err: { color: "red", marginTop: 8, fontSize: 15 },
});
