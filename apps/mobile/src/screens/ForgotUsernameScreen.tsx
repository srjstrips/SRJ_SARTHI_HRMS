import { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api/client";
import {
  A, AuthDivider, AuthError, AuthHeading, AuthInput, AuthScreen, FieldLabel, LinkText,
  PrimaryButton, SoftButton,
} from "../components/AuthUI";

// Mobile twin of web /forgot-username: WhatsApp OTP, then show the username(s) on that number.
type Stage = "phone" | "otp" | "done";
type Account = { username: string; name: string };

const SUBTITLE: Record<Stage, string> = {
  phone: "Enter your registered WhatsApp number.",
  otp: "Enter the OTP sent to your WhatsApp.",
  done: "Here is the username on this number.",
};

export default function ForgotUsernameScreen({ navigation }: any) {
  const [stage, setStage] = useState<Stage>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [resend, setResend] = useState(0);
  const [accounts, setAccounts] = useState<Account[]>([]);

  useEffect(() => {
    if (resend <= 0) return;
    const id = setTimeout(() => setResend((r) => r - 1), 1000);
    return () => clearTimeout(id);
  }, [resend]);

  async function sendOtp() {
    if (!/^\d{10}$/.test(phone)) { setErr("Enter a valid 10-digit mobile number"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/auth/forgot-username/send", { method: "POST", body: JSON.stringify({ phone }) });
      setOtp(""); setStage("otp"); setResend(30);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function verify() {
    if (otp.length !== 6) { setErr("Enter the 6-digit code"); return; }
    setErr(null); setBusy(true);
    try {
      const r = await api<{ usernames: Account[] }>("/auth/forgot-username/verify", { method: "POST", body: JSON.stringify({ phone, otp }) });
      setAccounts(r.usernames ?? []);
      setStage("done");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const masked = `+91 ${phone.slice(0, 2)}●●●●● ${phone.slice(-3)}`;

  return (
    <AuthScreen title="Get back into your account" text="Verify your WhatsApp number to see the username on it.">
      <AuthHeading title="Forgot username" subtitle={SUBTITLE[stage]} />
      <AuthError>{err}</AuthError>

      {stage === "phone" && (
        <View style={{ gap: 20 }}>
          <View>
            <FieldLabel>WhatsApp number</FieldLabel>
            <AuthInput prefix="+91" placeholder="10-digit mobile number" value={phone}
              onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" maxLength={10} />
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
          <View style={{ alignItems: "center" }}>
            {resend > 0 ? (
              <Text style={s.muted}>Resend OTP in {resend}s</Text>
            ) : (
              <TouchableOpacity onPress={sendOtp} disabled={busy} hitSlop={8}>
                <Text style={s.link}>Didn't get it? Resend OTP</Text>
              </TouchableOpacity>
            )}
          </View>
          <PrimaryButton title="Show my username" onPress={verify} busy={busy} busyText="Checking…" disabled={otp.length !== 6} />
        </View>
      )}

      {stage === "done" && (
        <View style={{ gap: 14 }}>
          {accounts.length === 0 ? (
            <Text style={s.muted}>No active account was found on this number. Please contact HR.</Text>
          ) : accounts.map((a) => (
            <View key={a.username} style={s.account}>
              <Ionicons name="person-circle-outline" size={28} color={A.brand} />
              <View style={{ flex: 1 }}>
                <Text style={s.muted}>{a.name}</Text>
                <Text style={s.username} selectable>{a.username}</Text>
              </View>
            </View>
          ))}
          <PrimaryButton title="Go to log in" onPress={() => navigation.navigate("Login")} />
          <TouchableOpacity onPress={() => navigation.navigate("ForgotPassword")} style={{ alignItems: "center", padding: 6 }}>
            <Text style={s.link}>Forgot the password too? Reset password</Text>
          </TouchableOpacity>
        </View>
      )}

      {stage !== "done" && (
        <>
          <AuthDivider>Remember your username?</AuthDivider>
          <SoftButton title="Log in" onPress={() => navigation.navigate("Login")} />
        </>
      )}
    </AuthScreen>
  );
}

const s = StyleSheet.create({
  sentRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  sentText: { flex: 1, fontSize: 15, color: A.ink2 },
  muted: { fontSize: 15, color: A.muted },
  link: { fontSize: 15, color: A.brand, fontWeight: "700" },
  account: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 12, borderWidth: 1.5, borderColor: A.border, backgroundColor: A.page },
  username: { fontSize: 20, fontWeight: "700", color: A.ink, marginTop: 2 },
});
