import { useState } from "react";
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { TextInput, Button, Text, Surface } from "react-native-paper";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";
import type { Role } from "@sarthi/shared";

type StepOneResp = { otpRequired: true; phone: string } | { accessToken: string; refreshToken: string; user: { id: number; name: string; username: string; role: Role } };

export default function LoginScreen({ navigation }: any) {
  const { signIn } = useAuth();
  const [stage, setStage] = useState<"credentials" | "otp">("credentials");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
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

  async function verifyOtp() {
    if (otp.length !== 6) { setErr("Enter 6-digit OTP"); return; }
    setErr(null); setBusy(true);
    try {
      const data = await api<{ accessToken: string; refreshToken: string; user: { id: number; name: string; username: string; role: Role } }>("/auth/login/verify-otp", {
        method: "POST",
        body: JSON.stringify({ username, otp }),
      });
      await signIn(data.accessToken, data.refreshToken, data.user);
      navigation.replace("Main");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text variant="headlineMedium" style={styles.title}>Sarthi HRMS</Text>
        <Text variant="bodyMedium" style={styles.subtitle}>SRJ Steel Group</Text>

        {stage === "credentials" ? (
          <>
            <TextInput label="Username" value={username} onChangeText={setUsername}
              autoCapitalize="none" autoCorrect={false} style={styles.input} />
            <TextInput label="Password" value={password} onChangeText={setPassword}
              secureTextEntry style={styles.input} />
            {err && <Text style={styles.err}>{err}</Text>}
            <Button mode="contained" onPress={submitCredentials} loading={busy}
              disabled={busy} style={styles.btn}>Sign In</Button>
            <Button mode="text" onPress={() => navigation.navigate("Signup")} style={{ marginTop: 8 }}>
              Create account
            </Button>
            <Button mode="text" onPress={() => navigation.navigate("ForgotPassword")} compact
              textColor="#6b7280" style={{ marginTop: 4 }}>
              Forgot password?
            </Button>
          </>
        ) : (
          <>
            <Text variant="bodyMedium" style={{ marginBottom: 8, color: "#666" }}>
              OTP sent to {maskedPhone}
            </Text>
            <TextInput label="6-digit OTP" value={otp} onChangeText={setOtp}
              keyboardType="number-pad" maxLength={6} style={styles.input} />
            {err && <Text style={styles.err}>{err}</Text>}
            <Button mode="contained" onPress={verifyOtp} loading={busy}
              disabled={busy || otp.length !== 6} style={styles.btn}>Verify & Sign In</Button>
            <Button mode="text" onPress={() => { setStage("credentials"); setOtp(""); setErr(null); }} style={{ marginTop: 8 }}>
              Back
            </Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: "center" },
  title: { textAlign: "center", fontWeight: "bold" },
  subtitle: { textAlign: "center", color: "#888", marginBottom: 32 },
  input: { marginTop: 12 },
  btn: { marginTop: 20 },
  err: { color: "red", marginTop: 8, fontSize: 13 },
});
