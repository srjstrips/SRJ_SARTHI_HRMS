import { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";
import { rememberedUsername } from "../auth/storage";
import type { Role } from "@sarthi/shared";
import {
  A, AuthDivider, AuthError, AuthHeading, AuthInput, AuthScreen, AuthTabs, FieldLabel,
  KeepCheckbox, LinkText, PrimaryButton, SoftButton,
} from "../components/AuthUI";

type AuthResp = { accessToken: string; refreshToken: string; user: { id: number; name: string; username: string; role: Role } };
type Tab = "password" | "otp";

export default function LoginScreen({ navigation }: any) {
  const { signIn } = useAuth();
  const [tab, setTab] = useState<Tab>("password");

  // password tab state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);

  // Prefill the saved username (and tick the box) if the user chose to stay logged in last time.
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
    const id = setInterval(() => setResend((r) => (r > 0 ? r - 1 : 0)), 1000);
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
    <AuthScreen
      title="Together we build a better tomorrow"
      text="See your tasks, apply for leave and talk to your team – all in one place."
    >
      <AuthHeading title="Log in" subtitle="Use your employee ID or username." />

      <AuthTabs
        value={tab}
        onChange={switchTab}
        options={[
          { value: "password", label: "Password", icon: "lock-closed-outline" },
          { value: "otp", label: "WhatsApp OTP", icon: "chatbubble-outline" },
        ]}
      />

      <View style={{ height: 24 }} />
      <AuthError>{err}</AuthError>

      {tab === "password" ? (
        <View style={{ gap: 20 }}>
          <View>
            <FieldLabel right={<LinkText onPress={() => navigation.navigate("ForgotUsername")}>Forgot username?</LinkText>}>Employee ID or username</FieldLabel>
            <AuthInput icon="person-outline" placeholder="e.g. SRJ-1042" value={username} onChangeText={setUsername}
              autoComplete="username" textContentType="username" returnKeyType="next" />
          </View>
          <View>
            <FieldLabel right={<LinkText onPress={() => navigation.navigate("ForgotPassword")}>Forgot password?</LinkText>}>Password</FieldLabel>
            <AuthInput icon="lock-closed-outline" placeholder="Enter your password" value={password} onChangeText={setPassword}
              secure autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={submitCredentials} />
          </View>
          <KeepCheckbox checked={remember} onPress={() => setRemember((r) => !r)} label="Keep me logged in on this computer" />
          <PrimaryButton title="Log in" onPress={submitCredentials} busy={busy} busyText="Logging in…" />
        </View>
      ) : otpStage === "phone" ? (
        <View style={{ gap: 20 }}>
          <View>
            <FieldLabel>WhatsApp number</FieldLabel>
            <AuthInput prefix="+91" placeholder="10-digit mobile number" value={phone}
              onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" maxLength={10} />
            <Text style={{ fontSize: 15, color: A.muted, marginTop: 8 }}>We'll send a 6-digit OTP on WhatsApp</Text>
          </View>
          <PrimaryButton title="Send OTP" onPress={sendOtp} busy={busy} busyText="Sending OTP…" />
        </View>
      ) : (
        <View style={{ gap: 20 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <Text style={{ flex: 1, fontSize: 15, color: A.ink2 }}>OTP sent to {masked}</Text>
            <LinkText onPress={() => { setOtpStage("phone"); setOtp(""); }}>Change</LinkText>
          </View>
          <View>
            <FieldLabel>6-digit code</FieldLabel>
            <AuthInput icon="keypad-outline" placeholder="••••••" value={otp}
              onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6}
              textContentType="oneTimeCode" autoComplete="sms-otp" />
          </View>
          <View style={{ alignItems: "center" }}>
            {resend > 0 ? (
              <Text style={{ fontSize: 15, color: A.muted }}>Resend OTP in {resend}s</Text>
            ) : (
              <TouchableOpacity onPress={resendOtp} disabled={busy} hitSlop={8}>
                <Text style={{ fontSize: 15, color: A.brand, fontWeight: "700" }}>Didn't get it? Resend OTP</Text>
              </TouchableOpacity>
            )}
          </View>
          <PrimaryButton title="Verify & log in" onPress={verifyOtp} busy={busy} busyText="Verifying…" disabled={otp.length !== 6} />
        </View>
      )}

      <AuthDivider>New here?</AuthDivider>
      <SoftButton title="New employee? Sign up" onPress={() => navigation.navigate("Signup")} />
    </AuthScreen>
  );
}
