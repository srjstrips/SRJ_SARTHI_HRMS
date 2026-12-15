import { useState } from "react";
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { TextInput, Button, Text, SegmentedButtons } from "react-native-paper";
import { api } from "../api/client";

type Step = "phone" | "details";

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
    if (!firstName || !lastName || !username || !password) {
      setErr("All fields required"); return;
    }
    setErr(null); setBusy(true);
    try {
      await api("/signup", {
        method: "POST",
        body: JSON.stringify({ ...form, phone, otp }),
      });
      setSuccess(true);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  if (success) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <Text variant="headlineSmall" style={{ textAlign: "center", marginBottom: 12 }}>
          Signup Submitted!
        </Text>
        <Text variant="bodyMedium" style={{ textAlign: "center", color: "#666", marginBottom: 24 }}>
          Your request is pending HR approval. You'll be notified once approved.
        </Text>
        <Button mode="contained" onPress={() => navigation.replace("Login")}>Back to Login</Button>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text variant="headlineMedium" style={styles.title}>Create Account</Text>

        {step === "phone" ? (
          <>
            <TextInput label="Mobile Number" value={phone} onChangeText={setPhone}
              keyboardType="phone-pad" style={styles.input} />
            {otpSent && (
              <TextInput label="6-digit OTP" value={otp} onChangeText={setOtp}
                keyboardType="number-pad" maxLength={6} style={styles.input} />
            )}
            {err && <Text style={styles.err}>{err}</Text>}
            {!otpSent ? (
              <Button mode="contained" onPress={sendOtp} loading={busy} style={styles.btn}>Send OTP</Button>
            ) : (
              <>
                <Button mode="contained" onPress={() => setStep("details")}
                  disabled={otp.length !== 6} style={styles.btn}>Verify & Continue</Button>
                <Button mode="text" onPress={sendOtp} loading={busy} style={{ marginTop: 8 }}>Resend OTP</Button>
              </>
            )}
          </>
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput label="First Name" value={form.firstName}
                onChangeText={(v) => setForm((f) => ({ ...f, firstName: v }))} style={[styles.input, { flex: 1 }]} />
              <TextInput label="Last Name" value={form.lastName}
                onChangeText={(v) => setForm((f) => ({ ...f, lastName: v }))} style={[styles.input, { flex: 1 }]} />
            </View>
            <TextInput label="Username" value={form.username} autoCapitalize="none"
              onChangeText={(v) => setForm((f) => ({ ...f, username: v }))} style={styles.input} />
            <TextInput label="Password" value={form.password} secureTextEntry
              onChangeText={(v) => setForm((f) => ({ ...f, password: v }))} style={styles.input} />
            <TextInput label="Designation (optional)" value={form.designation}
              onChangeText={(v) => setForm((f) => ({ ...f, designation: v }))} style={styles.input} />
            <Text variant="labelMedium" style={{ marginTop: 16, marginBottom: 8 }}>Gender</Text>
            <SegmentedButtons
              value={form.gender}
              onValueChange={(v) => setForm((f) => ({ ...f, gender: v as typeof form.gender }))}
              buttons={[
                { value: "male", label: "Male" },
                { value: "female", label: "Female" },
                { value: "other", label: "Other" },
              ]}
            />
            {err && <Text style={styles.err}>{err}</Text>}
            <Button mode="contained" onPress={submitSignup} loading={busy} style={styles.btn}>Submit</Button>
            <Button mode="text" onPress={() => setStep("phone")} style={{ marginTop: 8 }}>Back</Button>
          </>
        )}

        <Button mode="text" onPress={() => navigation.navigate("Login")} style={{ marginTop: 16 }}>
          Already have an account? Sign In
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, paddingTop: 48 },
  title: { textAlign: "center", fontWeight: "bold", marginBottom: 24 },
  input: { marginTop: 10 },
  btn: { marginTop: 20 },
  err: { color: "red", marginTop: 8, fontSize: 13 },
});
