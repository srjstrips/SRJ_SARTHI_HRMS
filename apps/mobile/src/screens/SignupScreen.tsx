import { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api/client";
import {
  A, AuthDivider, AuthError, AuthHeading, AuthInput, AuthScreen, FieldLabel, LinkText,
  PickerBox, PrimaryButton, SoftButton,
} from "../components/AuthUI";

type Step = "details" | "verify";
type Option = { id: number; name: string };

type Form = {
  firstName: string; lastName: string;
  gender: "male" | "female" | "other";
  phone: string;
  companyId: number; departmentId: number;
  designation: string; hodName: string;
  username: string; password: string; confirmPassword: string;
};

const emptyForm: Form = {
  firstName: "", lastName: "", gender: "male", phone: "",
  companyId: 0, departmentId: 0, designation: "", hodName: "",
  username: "", password: "", confirmPassword: "",
};

function Req({ children }: { children: string }) {
  return <>{children} <Text style={{ color: A.brand }}>*</Text></>;
}

function PickerField({ label, placeholder, value, options, onSelect, disabled }: {
  label: string; placeholder: string; value: number; options: Option[]; onSelect: (id: number) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);
  return (
    <>
      <PickerBox text={selected?.name} placeholder={placeholder} onPress={() => setOpen(true)} disabled={disabled} />
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={s.modalOverlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={s.modalSheet}>
            <Text style={s.modalTitle}>{label}</Text>
            <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
              {options.length === 0 && <Text style={s.modalEmpty}>No options available</Text>}
              {options.map((o) => (
                <TouchableOpacity key={o.id} style={[s.modalOption, o.id === value && s.modalOptionActive]}
                  onPress={() => { onSelect(o.id); setOpen(false); }}>
                  <Text style={[s.modalOptionText, o.id === value && { color: A.brand, fontWeight: "700" }]}>{o.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

function Section({ children }: { children: string }) {
  return <Text style={s.section}>{children}</Text>;
}

export default function SignupScreen({ navigation }: any) {
  const [step, setStep] = useState<Step>("details");
  const [form, setForm] = useState<Form>(emptyForm);
  const [companies, setCompanies] = useState<Option[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [otp, setOtp] = useState("");
  const [resend, setResend] = useState(30);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  function update<K extends keyof Form>(k: K, v: Form[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  useEffect(() => {
    api<Option[]>("/masters/companies").then(setCompanies).catch(() => {});
  }, []);

  useEffect(() => {
    if (!form.companyId) { setDepartments([]); return; }
    api<Option[]>(`/masters/departments?companyId=${form.companyId}`).then(setDepartments).catch(() => setDepartments([]));
  }, [form.companyId]);

  useEffect(() => {
    if (!form.departmentId) { update("hodName", ""); return; }
    api<any>(`/masters/sub-departments/${form.departmentId}/hod`)
      .then((d) => {
        const name = Array.isArray(d) ? d[0]?.name : d?.hod_name;
        update("hodName", name ?? "");
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.departmentId]);

  useEffect(() => {
    if (step !== "verify") return;
    setResend(30);
    const id = setInterval(() => setResend((r) => (r > 0 ? r - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [step]);

  function validate(): string | null {
    if (!form.firstName.trim()) return "First name is required";
    if (!form.lastName.trim()) return "Last name is required";
    if (!/^\d{10}$/.test(form.phone)) return "Enter a valid 10-digit mobile number";
    if (!form.companyId) return "Select a company";
    if (!form.departmentId) return "Select a department";
    if (!form.designation.trim()) return "Designation is required";
    if (!form.username.trim() || form.username.length < 3) return "Username must be at least 3 characters";
    if (form.password.length < 6) return "Password must be at least 6 characters";
    if (form.confirmPassword !== form.password) return "Passwords do not match";
    return null;
  }

  async function submitDetails() {
    const v = validate();
    if (v) { setErr(v); return; }
    setErr(null); setBusy(true);
    try {
      await api("/signup/otp/send", { method: "POST", body: JSON.stringify({ phone: form.phone }) });
    } catch { /* ignore, resend is available on the verify screen */ }
    setBusy(false);
    setStep("verify");
  }

  async function resendOtp() {
    setBusy(true);
    try {
      await api("/signup/otp/send", { method: "POST", body: JSON.stringify({ phone: form.phone }) });
      setResend(30);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function submitSignup() {
    if (!/^\d{6}$/.test(otp)) { setErr("Enter the 6-digit code"); return; }
    setErr(null); setBusy(true);
    try {
      await api("/signup", {
        method: "POST",
        body: JSON.stringify({
          firstName: form.firstName, lastName: form.lastName, phone: form.phone,
          companyId: form.companyId, departmentId: form.departmentId,
          designation: form.designation, gender: form.gender,
          username: form.username, password: form.password, confirmPassword: form.confirmPassword,
          otp,
        }),
      });
      setSuccess(true);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const masked = form.phone.length === 10 ? `+91 ${form.phone.slice(0, 2)}●●●●● ${form.phone.slice(-3)}` : form.phone;

  return (
    <AuthScreen
      title="Join the SARTHI team"
      text="Fill in your details, verify your WhatsApp number and wait for HR approval."
    >
      {success ? (
        <View style={{ alignItems: "center" }}>
          <View style={[s.badge, { backgroundColor: "#DCFCE7" }]}><Ionicons name="checkmark" size={40} color="#15803D" /></View>
          <Text style={s.doneTitle}>Account created!</Text>
          <Text style={s.doneText}>
            Your account is pending HR approval. You'll get a WhatsApp message once approved. This usually takes a few hours.
          </Text>
          <View style={{ alignSelf: "stretch", marginTop: 24 }}>
            <PrimaryButton title="Back to log in" onPress={() => navigation.replace("Login")} />
          </View>
        </View>
      ) : step === "details" ? (
        <>
          <AuthHeading title="Create account" subtitle={<>Fill in the fields below. Required fields are marked <Text style={{ color: A.brand }}>*</Text></>} />
          <AuthError>{err}</AuthError>

          <Section>Personal</Section>
          <View style={s.group}>
            <View>
              <FieldLabel><Req>First name</Req></FieldLabel>
              <AuthInput placeholder="First name" value={form.firstName} onChangeText={(v) => update("firstName", v)} autoCapitalize="words" />
            </View>
            <View>
              <FieldLabel><Req>Last name</Req></FieldLabel>
              <AuthInput placeholder="Last name" value={form.lastName} onChangeText={(v) => update("lastName", v)} autoCapitalize="words" />
            </View>
            <View>
              <FieldLabel><Req>Gender</Req></FieldLabel>
              <View style={s.genderRow}>
                {(["male", "female", "other"] as const).map((g) => {
                  const on = form.gender === g;
                  return (
                    <TouchableOpacity key={g} style={[s.genderBtn, on && s.genderOn]} onPress={() => update("gender", g)}
                      accessibilityRole="radio" accessibilityState={{ selected: on }}>
                      <Text style={[s.genderText, on && { color: "#fff" }]}>{g.charAt(0).toUpperCase() + g.slice(1)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            <View>
              <FieldLabel><Req>Mobile number</Req></FieldLabel>
              <AuthInput prefix="+91" placeholder="98765 43210" value={form.phone}
                onChangeText={(v) => update("phone", v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" maxLength={10} />
            </View>
          </View>

          <Section>Work</Section>
          <View style={s.group}>
            <View>
              <FieldLabel><Req>Company</Req></FieldLabel>
              <PickerField label="Select company" placeholder="Select company" value={form.companyId} options={companies}
                onSelect={(id) => { update("companyId", id); update("departmentId", 0); }} />
            </View>
            <View>
              <FieldLabel><Req>Department</Req></FieldLabel>
              <PickerField label="Select department" placeholder={form.companyId ? "Select department" : "Select company first"}
                value={form.departmentId} options={departments} disabled={!form.companyId} onSelect={(id) => update("departmentId", id)} />
            </View>
            <View>
              <FieldLabel><Req>Designation</Req></FieldLabel>
              <AuthInput icon="briefcase-outline" placeholder="Your job title" value={form.designation} onChangeText={(v) => update("designation", v)} autoCapitalize="words" />
            </View>
            {!!form.hodName && (
              <View>
                <FieldLabel>Your HOD</FieldLabel>
                <AuthInput icon="business-outline" value={form.hodName} editable={false} />
              </View>
            )}
          </View>

          <Section>Account</Section>
          <View style={s.group}>
            <View>
              <FieldLabel><Req>Username</Req></FieldLabel>
              <AuthInput icon="person-outline" placeholder="Choose a username" value={form.username} onChangeText={(v) => update("username", v)} />
            </View>
            <View>
              <FieldLabel><Req>Password</Req></FieldLabel>
              <AuthInput icon="lock-closed-outline" placeholder="At least 6 characters" value={form.password} onChangeText={(v) => update("password", v)} secure />
            </View>
            <View>
              <FieldLabel><Req>Confirm password</Req></FieldLabel>
              <AuthInput icon="lock-closed-outline" placeholder="Re-enter password" value={form.confirmPassword} onChangeText={(v) => update("confirmPassword", v)} secure />
            </View>
          </View>

          <View style={{ marginTop: 26 }}>
            <PrimaryButton title="Continue" onPress={submitDetails} busy={busy} busyText="Sending OTP…" />
          </View>

          <AuthDivider>Already have an account?</AuthDivider>
          <SoftButton title="Log in" onPress={() => navigation.navigate("Login")} />
        </>
      ) : (
        <>
          <View style={{ alignItems: "center", marginBottom: 20 }}>
            <View style={s.badge}><Ionicons name="logo-whatsapp" size={40} color={A.brand} /></View>
            <Text style={s.doneTitle}>Verify your WhatsApp</Text>
            <Text style={s.doneText}>We sent a 6-digit code to {masked}</Text>
            <LinkText onPress={() => { setStep("details"); setOtp(""); setErr(null); }}>Change number</LinkText>
          </View>
          <AuthError>{err}</AuthError>
          <FieldLabel>6-digit code</FieldLabel>
          <AuthInput icon="keypad-outline" placeholder="••••••" value={otp}
            onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" maxLength={6}
            textContentType="oneTimeCode" autoComplete="sms-otp" />
          <View style={{ alignItems: "center", marginVertical: 18 }}>
            {resend > 0 ? (
              <Text style={{ fontSize: 15, color: A.muted }}>Resend OTP in 0:{resend.toString().padStart(2, "0")}</Text>
            ) : (
              <TouchableOpacity onPress={resendOtp} disabled={busy} hitSlop={8}>
                <Text style={{ fontSize: 15, color: A.brand, fontWeight: "700" }}>Didn't get it? Resend OTP</Text>
              </TouchableOpacity>
            )}
          </View>
          <PrimaryButton title="Create account" onPress={submitSignup} busy={busy} busyText="Creating account…" disabled={otp.length !== 6} />
          <TouchableOpacity onPress={() => { setStep("details"); setOtp(""); setErr(null); }} style={{ alignSelf: "center", padding: 14, marginTop: 6 }}>
            <Text style={{ fontSize: 16, color: A.ink2, fontWeight: "700" }}>← Back</Text>
          </TouchableOpacity>
        </>
      )}
    </AuthScreen>
  );
}

const s = StyleSheet.create({
  section: { fontSize: 13, fontWeight: "700", letterSpacing: 1.5, color: A.faint, textTransform: "uppercase", marginTop: 22, marginBottom: 14 },
  group: { gap: 18 },
  genderRow: { flexDirection: "row", gap: 8 },
  genderBtn: { flex: 1, minHeight: 50, borderRadius: 14, borderWidth: 1.5, borderColor: A.border, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  genderOn: { backgroundColor: A.brand, borderColor: A.brand },
  genderText: { fontSize: 15, fontWeight: "700", color: A.ink2 },
  badge: { width: 84, height: 84, borderRadius: 42, backgroundColor: "#FFF1E6", alignItems: "center", justifyContent: "center" },
  doneTitle: { fontSize: 26, fontWeight: "700", color: A.ink, marginTop: 16, textAlign: "center" },
  doneText: { fontSize: 16, color: A.ink2, textAlign: "center", marginTop: 8, marginBottom: 6, lineHeight: 23 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(26,20,15,0.45)", alignItems: "center", justifyContent: "center", padding: 24 },
  modalSheet: { width: "100%", maxWidth: 420, backgroundColor: "#fff", borderRadius: 18, paddingVertical: 12, paddingHorizontal: 6, elevation: 12 },
  modalTitle: { fontSize: 16, fontWeight: "700", color: A.ink, paddingHorizontal: 14, paddingBottom: 8 },
  modalEmpty: { padding: 16, color: A.muted, fontSize: 15 },
  modalOption: { minHeight: 48, justifyContent: "center", paddingHorizontal: 14, borderRadius: 10 },
  modalOptionActive: { backgroundColor: "#FFF1E6" },
  modalOptionText: { fontSize: 16, color: A.ink },
});
