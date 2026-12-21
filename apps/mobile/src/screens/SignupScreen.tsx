import { useEffect, useState } from "react";
import {
  View, StyleSheet, KeyboardAvoidingView, Platform,
  ScrollView, TextInput, TouchableOpacity, Text, Dimensions, Modal,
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
const BLOB = width * (isTablet ? 0.45 : 0.6);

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

const inputWebReset = Platform.OS === "web"
  ? ({ outlineStyle: "none", borderWidth: 0, backgroundColor: "transparent" } as any)
  : {};

function InputField({ icon, placeholder, value, onChangeText, secureTextEntry, keyboardType, maxLength, editable }: any) {
  const [hide, setHide] = useState(!!secureTextEntry);
  return (
    <View style={[styles.inputWrap, editable === false && { opacity: 0.65 }]}>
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
        editable={editable !== false}
      />
      {secureTextEntry && (
        <TouchableOpacity onPress={() => setHide(h => !h)} style={{ padding: scale(4) }}>
          <Text style={{ fontSize: ms(12), color: "#9CA3AF", fontWeight: "600" }}>{hide ? "Show" : "Hide"}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function PickerField({ placeholder, value, options, onSelect, disabled }: {
  placeholder: string; value: number; options: Option[]; onSelect: (id: number) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find(o => o.id === value);
  return (
    <>
      <TouchableOpacity
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[styles.inputWrap, disabled && { opacity: 0.55 }]}
      >
        <Text
          style={[styles.inputText, !selected && { color: "#B0A8A0" }]}
          numberOfLines={1}
        >
          {selected ? selected.name : placeholder}
        </Text>
        <Text style={{ color: "#9CA3AF", fontSize: ms(12) }}>▾</Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>{placeholder}</Text>
            <ScrollView style={{ maxHeight: vs(320) }} keyboardShouldPersistTaps="handled">
              {options.length === 0 && (
                <Text style={styles.modalEmpty}>No options available</Text>
              )}
              {options.map(o => (
                <TouchableOpacity
                  key={o.id}
                  style={[styles.modalOption, o.id === value && styles.modalOptionActive]}
                  onPress={() => { onSelect(o.id); setOpen(false); }}
                >
                  <Text style={[styles.modalOptionText, o.id === value && { color: "#FF8703", fontWeight: "700" }]}>
                    {o.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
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

function BuildingIcon() {
  return (
    <View style={{ width: scale(20), height: scale(20), alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: scale(14), height: scale(16), borderWidth: 1.5, borderColor: "#9CA3AF", borderRadius: scale(2) }} />
    </View>
  );
}

const emptyForm: Form = {
  firstName: "", lastName: "", gender: "male", phone: "",
  companyId: 0, departmentId: 0, designation: "", hodName: "",
  username: "", password: "", confirmPassword: "",
};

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
    setForm(f => ({ ...f, [k]: v }));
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
    const id = setInterval(() => setResend(r => (r > 0 ? r - 1 : 0)), 1000);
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

  if (success) {
    return (
      <View style={{ flex: 1, backgroundColor: "#F5EEE8", justifyContent: "center", alignItems: "center", padding: scale(32) }}>
        <View style={styles.logoBox}>
          <Text style={styles.logoText}>SRJ</Text>
        </View>
        <Text style={{ fontSize: ms(22), fontWeight: "700", color: "#111111", textAlign: "center", marginTop: vs(16), marginBottom: vs(10) }}>Account created!</Text>
        <Text style={{ fontSize: ms(14), color: "#6B7280", textAlign: "center", marginBottom: vs(28) }}>
          Your account is pending HR approval. You'll get a WhatsApp message once approved. This usually takes a few hours.
        </Text>
        <TouchableOpacity style={styles.btnPrimary} onPress={() => navigation.replace("Login")}>
          <Text style={styles.btnPrimaryText}>Back to Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const masked = form.phone.length === 10 ? `+91 ${form.phone.slice(0, 2)}●●●●● ${form.phone.slice(-3)}` : form.phone;

  return (
    <View style={styles.screenRoot}>
      {/* Background: sits outside KeyboardAvoidingView so it always fills the screen */}
      <View style={StyleSheet.absoluteFill}>
        <View style={styles.bgBase} />
        <View style={styles.blob1} />
        <View style={styles.blob2} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.glass}>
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

          {step === "details" ? (
            <>
              <Text style={styles.heading}>Create Account</Text>
              <Text style={styles.headingSub}>Fill in the fields below. Required fields are marked *</Text>

              <SectionLabel>Personal</SectionLabel>
              <View style={styles.fields}>
                <View style={{ flexDirection: "row", gap: scale(10) }}>
                  <View style={{ flex: 1 }}>
                    <InputField placeholder="First name *" value={form.firstName} onChangeText={(v: string) => update("firstName", v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <InputField placeholder="Last name *" value={form.lastName} onChangeText={(v: string) => update("lastName", v)} />
                  </View>
                </View>

                <View style={styles.genderRow}>
                  {(["male", "female", "other"] as const).map((g) => (
                    <TouchableOpacity key={g} style={[styles.genderBtn, form.gender === g && styles.genderActive]}
                      onPress={() => update("gender", g)}>
                      <Text style={[styles.genderText, form.gender === g && { color: "#fff" }]}>
                        {g.charAt(0).toUpperCase() + g.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <InputField icon={<PhoneIcon />} placeholder="Mobile number *" value={form.phone} onChangeText={(v: string) => update("phone", v)} keyboardType="phone-pad" maxLength={10} />
              </View>

              <SectionLabel>Work</SectionLabel>
              <View style={styles.fields}>
                <PickerField
                  placeholder="Select company *"
                  value={form.companyId}
                  options={companies}
                  onSelect={(id) => { update("companyId", id); update("departmentId", 0); }}
                />
                <PickerField
                  placeholder={form.companyId ? "Select department *" : "Select company first"}
                  value={form.departmentId}
                  options={departments}
                  disabled={!form.companyId}
                  onSelect={(id) => update("departmentId", id)}
                />
                <InputField icon={<TagIcon />} placeholder="Designation *" value={form.designation} onChangeText={(v: string) => update("designation", v)} />
                {!!form.hodName && (
                  <InputField icon={<BuildingIcon />} placeholder="HOD Name" value={form.hodName} onChangeText={() => {}} editable={false} />
                )}
              </View>

              <SectionLabel>Account</SectionLabel>
              <View style={styles.fields}>
                <InputField icon={<UserIcon />} placeholder="Choose a username *" value={form.username} onChangeText={(v: string) => update("username", v)} />
                <InputField icon={<LockIcon />} placeholder="Password (min 6 chars) *" value={form.password} onChangeText={(v: string) => update("password", v)} secureTextEntry />
                <InputField icon={<LockIcon />} placeholder="Confirm password *" value={form.confirmPassword} onChangeText={(v: string) => update("confirmPassword", v)} secureTextEntry />
              </View>

              {err && <Text style={styles.err}>{err}</Text>}

              <TouchableOpacity style={[styles.btnPrimary, busy && { opacity: 0.75 }]} onPress={submitDetails} disabled={busy}>
                <Text style={styles.btnPrimaryText}>{busy ? "Please wait…" : "Create account  →"}</Text>
              </TouchableOpacity>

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
              <Text style={styles.heading}>Verify your WhatsApp</Text>
              <Text style={styles.headingSub}>We sent a 6-digit code to {masked}</Text>

              <View style={styles.fields}>
                <InputField icon={<PhoneIcon />} placeholder="6-digit OTP" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6} />
              </View>

              <View style={{ marginTop: vs(10) }}>
                {resend > 0 ? (
                  <Text style={styles.signupMuted}>Resend OTP in 0:{resend.toString().padStart(2, "0")}</Text>
                ) : (
                  <TouchableOpacity onPress={resendOtp} disabled={busy}>
                    <Text style={styles.linkText}>Didn't get it? Resend OTP</Text>
                  </TouchableOpacity>
                )}
              </View>

              {err && <Text style={styles.err}>{err}</Text>}

              <TouchableOpacity style={[styles.btnPrimary, (busy || otp.length !== 6) && { opacity: 0.5 }]}
                onPress={submitSignup} disabled={busy || otp.length !== 6}>
                <Text style={styles.btnPrimaryText}>{busy ? "Creating account…" : "Verify & Create Account  →"}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.btnSecondary} onPress={() => { setStep("details"); setOtp(""); setErr(null); }}>
                <Text style={styles.btnSecondaryText}>← Back</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    ...(Platform.OS === "web" ? { position: "fixed", top: 0, left: 0, right: 0, bottom: 0 } as any : {}),
  },
  bgBase: { ...StyleSheet.absoluteFillObject, backgroundColor: "#F5EEE8" },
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
    width: scale(60), height: scale(60), borderRadius: scale(16),
    backgroundColor: "#FF8703",
    alignItems: "center", justifyContent: "center",
    marginBottom: vs(12),
    shadowColor: "#FF8703", shadowOpacity: 0.45, shadowRadius: scale(10), shadowOffset: { width: 0, height: scale(4) },
    elevation: 8,
  },
  logoText: { color: "#fff", fontSize: ms(20), fontWeight: "800", letterSpacing: 1 },
  titleRow: { flexDirection: "row", alignItems: "baseline", marginBottom: vs(5) },
  titleBlack: { fontSize: ms(24), fontWeight: "800", color: "#1A1A1A" },
  titleOrange: { fontSize: ms(24), fontWeight: "800", color: "#FF8703" },
  subtitleRow: {
    flexDirection: "row", alignItems: "center",
    gap: scale(8), marginBottom: vs(20), width: "100%",
  },
  divLine: { flex: 1, height: 1, backgroundColor: "rgba(0,0,0,0.1)" },
  subtitle: { fontSize: ms(11), color: "#6B7280", fontWeight: "500", letterSpacing: 0.3 },
  heading: {
    fontSize: ms(isSmall ? 20 : 23),
    fontWeight: "800", color: "#111827",
    letterSpacing: -0.3,
    alignSelf: "center", textAlign: "center",
    lineHeight: ms(isSmall ? 26 : 29),
    marginBottom: vs(4),
  },
  headingSub: {
    fontSize: ms(12), color: "#7A7068",
    textAlign: "center", marginBottom: vs(16),
  },
  sectionLabel: {
    alignSelf: "flex-start",
    fontSize: ms(11), fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6,
    color: "#A3998F", marginTop: vs(14), marginBottom: vs(8),
  },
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
  inputText: { flex: 1, fontSize: ms(15), color: "#1A1A1A", padding: 0, ...inputWebReset },
  modalOverlay: {
    flex: 1, backgroundColor: "rgba(26,20,15,0.45)",
    alignItems: "center", justifyContent: "center", padding: scale(24),
  },
  modalSheet: {
    width: "100%", maxWidth: 420,
    backgroundColor: "#fff", borderRadius: scale(18),
    paddingVertical: vs(12), paddingHorizontal: scale(6),
    shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 20, elevation: 12,
  },
  modalTitle: {
    fontSize: ms(13), fontWeight: "700", color: "#1A1A1A",
    paddingHorizontal: scale(14), paddingBottom: vs(8),
  },
  modalEmpty: { padding: scale(16), color: "#9CA3AF", fontSize: ms(13) },
  modalOption: { paddingVertical: vs(12), paddingHorizontal: scale(14), borderRadius: scale(10) },
  modalOptionActive: { backgroundColor: "#FFF4E6" },
  modalOptionText: { fontSize: ms(14), color: "#1A1A1A" },
  genderRow: { flexDirection: "row", width: "100%", gap: scale(8) },
  genderBtn: {
    flex: 1, paddingVertical: vs(10),
    borderRadius: scale(10),
    borderWidth: 1.5, borderColor: "rgba(234,88,12,0.3)",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  genderActive: { backgroundColor: "#FF8703", borderColor: "#FF8703" },
  genderText: { fontSize: ms(13), color: "#374151", fontWeight: "500" },
  err: { color: "#DC2626", marginTop: vs(10), fontSize: ms(12), alignSelf: "flex-start" },
  btnPrimary: {
    marginTop: vs(18), width: "100%",
    height: vs(isSmall ? 48 : 52),
    borderRadius: scale(26),
    backgroundColor: "#FF8703",
    alignItems: "center", justifyContent: "center",
    shadowColor: "#FF8703", shadowOpacity: 0.5, shadowRadius: scale(12), shadowOffset: { width: 0, height: scale(5) },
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
  linkText: { color: "#FF8703", fontWeight: "600", fontSize: ms(13), textAlign: "center" },
  signinRow: {
    flexDirection: "row", alignItems: "center",
    width: "100%", marginTop: vs(20), marginBottom: vs(10),
  },
  signupMuted: { fontSize: ms(11), color: "#9CA3AF", textAlign: "center", paddingHorizontal: scale(6) },
  signupLink: { fontSize: ms(16), color: "#FF8703", fontWeight: "700" },
});
