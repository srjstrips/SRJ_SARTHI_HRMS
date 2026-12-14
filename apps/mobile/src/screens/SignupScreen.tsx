import { useEffect, useState } from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { TextInput, Button, Text, HelperText } from "react-native-paper";
import { api } from "../api/client";

type Company = { id: number; name: string };
type Department = { id: number; name: string; subDepartments: { id: number; name: string }[] };

export default function SignupScreen({ navigation }: any) {
  const [step, setStep] = useState<"phone" | "otp" | "form">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [companies, setCompanies] = useState<Company[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    companyId: 0,
    departmentId: 0,
    subDepartmentId: 0,
    designation: "",
    gender: "male",
    username: "",
    password: "",
    confirmPassword: "",
  });

  useEffect(() => {
    if (step === "form") {
      api<Company[]>("/masters/companies").then(setCompanies).catch(() => {});
    }
  }, [step]);

  useEffect(() => {
    if (form.companyId) {
      api<Department[]>(`/masters/departments?companyId=${form.companyId}`)
        .then(setDepartments)
        .catch(() => {});
    }
  }, [form.companyId]);

  async function sendOtp() {
    setErr(null);
    if (!/^\d{10}$/.test(phone)) return setErr("Enter 10-digit phone");
    setBusy(true);
    try {
      await api("/signup/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone }),
      });
      setStep("otp");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setErr(null);
    if (form.password !== form.confirmPassword)
      return setErr("Passwords do not match");
    setBusy(true);
    try {
      await api("/signup", {
        method: "POST",
        body: JSON.stringify({ ...form, phone, otp }),
      });
      navigation.replace("Login");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="headlineMedium">Create account</Text>

      {step === "phone" && (
        <>
          <TextInput
            label="Mobile (+91)"
            keyboardType="number-pad"
            value={phone}
            onChangeText={(t) => setPhone(t.replace(/\D/g, "").slice(0, 10))}
            style={styles.input}
          />
          <Button mode="contained" onPress={sendOtp} loading={busy} style={styles.btn}>
            Send OTP
          </Button>
        </>
      )}

      {step === "otp" && (
        <>
          <Text>OTP sent to +91{phone}</Text>
          <TextInput
            label="6-digit OTP"
            keyboardType="number-pad"
            value={otp}
            onChangeText={(t) => setOtp(t.replace(/\D/g, "").slice(0, 6))}
            style={styles.input}
          />
          <Button mode="contained" onPress={() => setStep("form")} style={styles.btn}>
            Verify &amp; continue
          </Button>
        </>
      )}

      {step === "form" && (
        <>
          <TextInput label="First name" value={form.firstName} onChangeText={(v) => setForm({ ...form, firstName: v })} style={styles.input} />
          <TextInput label="Last name" value={form.lastName} onChangeText={(v) => setForm({ ...form, lastName: v })} style={styles.input} />
          <Text style={{ marginTop: 12 }}>Company</Text>
          {companies.map((c) => (
            <Button key={c.id} mode={form.companyId === c.id ? "contained" : "outlined"} onPress={() => setForm({ ...form, companyId: c.id })}>
              {c.name}
            </Button>
          ))}
          <Text style={{ marginTop: 12 }}>Department</Text>
          {departments.map((d) => (
            <Button key={d.id} mode={form.departmentId === d.id ? "contained" : "outlined"} onPress={() => setForm({ ...form, departmentId: d.id })}>
              {d.name}
            </Button>
          ))}
          <TextInput label="Designation" value={form.designation} onChangeText={(v) => setForm({ ...form, designation: v })} style={styles.input} />
          <TextInput label="Username" autoCapitalize="none" value={form.username} onChangeText={(v) => setForm({ ...form, username: v })} style={styles.input} />
          <TextInput label="Password" secureTextEntry value={form.password} onChangeText={(v) => setForm({ ...form, password: v })} style={styles.input} />
          <TextInput label="Confirm password" secureTextEntry value={form.confirmPassword} onChangeText={(v) => setForm({ ...form, confirmPassword: v })} style={styles.input} />
          <Button mode="contained" onPress={submit} loading={busy} style={styles.btn}>
            Submit
          </Button>
        </>
      )}

      {err && <HelperText type="error" visible>{err}</HelperText>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, paddingTop: 48 },
  input: { marginTop: 10 },
  btn: { marginTop: 14 },
});
