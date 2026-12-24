import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { C } from "../../theme";
import { confirmAsk } from "../../components/confirm";

// Mobile twin of web /admin/signup-approvers. Super admin picks who approves sign-ups, per department.
type Dept = { id: number; name: string; companyId: number };
type Company = { id: number; name: string };
type Person = { id: number; name: string; username: string; role: string; designation: string | null; status?: string; department?: { name: string } | null };
type Approver = { user: Person; departments: { id: number; name: string }[] };

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super admin", director: "Director", hr: "HR", hod: "HOD", sub_hod: "Sub HOD", employee: "Employee",
};
const isHr = (p: Person) => p.role === "hr" || /\bhr\b|human resource/i.test(p.designation ?? "");
const meta = (p: Person) => [p.designation, ROLE_LABEL[p.role] ?? p.role, p.department?.name].filter(Boolean).join(" · ");

export default function SignupApproversScreen() {
  const { user } = useAuth();
  const [approvers, setApprovers] = useState<Approver[] | null>(null);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [editing, setEditing] = useState<{ person: Person | null; deptIds: number[] } | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function loadApprovers() {
    try { setApprovers(await api<Approver[]>("/signup/approvers")); }
    catch (e) { setMsg({ text: (e as Error).message, ok: false }); setApprovers([]); }
  }

  useEffect(() => {
    if (user?.role !== "super_admin") return;
    loadApprovers();
    api<Dept[]>("/masters/departments").then(setDepts).catch(() => undefined);
    api<Company[]>("/masters/companies").then(setCompanies).catch(() => undefined);
    api<{ items: Person[] }>("/users?status=active").then((r) => setPeople(r.items ?? [])).catch(() => undefined);
  }, []);

  if (user?.role !== "super_admin") {
    return <View style={s.center}><Text style={s.muted}>Only Super admin can manage sign-up approvers.</Text></View>;
  }

  if (editing) {
    return (
      <ApproverEditor
        initial={editing}
        people={people}
        depts={depts}
        companies={companies}
        takenIds={(approvers ?? []).map((a) => a.user.id)}
        onClose={() => setEditing(null)}
        onSaved={(text) => { setEditing(null); setMsg({ text, ok: true }); loadApprovers(); }}
      />
    );
  }

  function remove(a: Approver) {
    confirmAsk(`Remove ${a.user.name} as a sign-up approver?`, async () => {
      try {
        await api(`/signup/approvers/${a.user.id}`, { method: "PUT", body: JSON.stringify({ departmentIds: [] }) });
        setMsg({ text: `${a.user.name} removed`, ok: true });
        loadApprovers();
      } catch (e) { setMsg({ text: (e as Error).message, ok: false }); }
    });
  }

  return (
    <ScrollView style={s.page} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}>
      <Text style={s.muted}>Choose who approves new employee sign-ups, and for which departments. Super admin can always approve every sign-up.</Text>
      <TouchableOpacity style={s.primary} onPress={() => setEditing({ person: null, deptIds: [] })} accessibilityRole="button">
        <Text style={s.primaryTxt}>+ Add approver</Text>
      </TouchableOpacity>
      {msg && <Text style={{ color: msg.ok ? C.successText : C.dangerText, fontSize: 15 }}>{msg.text}</Text>}

      {approvers === null ? <ActivityIndicator color={C.primary} style={{ marginTop: 24 }} />
        : approvers.length === 0 ? <View style={s.card}><Text style={s.muted}>No approvers yet, so only Super admin can approve sign-ups.</Text></View>
        : approvers.map((a) => (
          <View key={a.user.id} style={s.card}>
            <Text style={s.name}>{a.user.name} <Text style={s.muted}>@{a.user.username}</Text></Text>
            <Text style={s.muted}>
              {[a.user.designation, ROLE_LABEL[a.user.role] ?? a.user.role].filter(Boolean).join(" · ")}
              {a.user.status && a.user.status !== "active" ? `  (account ${a.user.status})` : ""}
            </Text>
            <View style={s.chips}>
              {a.departments.map((d) => <View key={d.id} style={s.chip}><Text style={s.chipTxt}>{d.name}</Text></View>)}
            </View>
            <View style={s.row}>
              <TouchableOpacity style={s.outline} onPress={() => setEditing({ person: a.user, deptIds: a.departments.map((d) => d.id) })}>
                <Text style={s.outlineTxt}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.outline, { borderColor: C.dangerBorder }]} onPress={() => remove(a)}>
                <Text style={[s.outlineTxt, { color: C.dangerText }]}>Remove</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
    </ScrollView>
  );
}

function ApproverEditor({ initial, people, depts, companies, takenIds, onClose, onSaved }: {
  initial: { person: Person | null; deptIds: number[] };
  people: Person[]; depts: Dept[]; companies: Company[]; takenIds: number[];
  onClose: () => void; onSaved: (msg: string) => void;
}) {
  const [person, setPerson] = useState<Person | null>(initial.person);
  const [deptIds, setDeptIds] = useState<number[]>(initial.deptIds);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const isEdit = !!initial.person;

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return people
      .filter((p) => p.role !== "super_admin" && !takenIds.includes(p.id))
      .filter((p) => !t || p.name.toLowerCase().includes(t) || p.username.toLowerCase().includes(t) || (p.designation ?? "").toLowerCase().includes(t))
      .sort((a, b) => Number(isHr(b)) - Number(isHr(a)) || a.name.localeCompare(b.name))
      .slice(0, 30);
  }, [people, q, takenIds]);

  const groups = useMemo(() => {
    const byCo = new Map<number, Dept[]>();
    for (const d of depts) byCo.set(d.companyId, [...(byCo.get(d.companyId) ?? []), d]);
    return [...byCo.entries()].map(([cid, list]) => ({
      company: companies.find((c) => c.id === cid)?.name ?? `Company #${cid}`,
      depts: list.sort((a, b) => a.name.localeCompare(b.name)),
    })).sort((a, b) => a.company.localeCompare(b.company));
  }, [depts, companies]);

  const toggle = (id: number) => setDeptIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleAll = (ids: number[], on: boolean) => setDeptIds((cur) => (on ? [...new Set([...cur, ...ids])] : cur.filter((x) => !ids.includes(x))));

  async function save() {
    if (!person) return setErr("Choose a person first");
    if (!deptIds.length) return setErr("Tick at least one department");
    setSaving(true); setErr(null);
    try {
      await api(`/signup/approvers/${person.id}`, { method: "PUT", body: JSON.stringify({ departmentIds: deptIds }) });
      onSaved(`${person.name} can now approve sign-ups for ${deptIds.length} department${deptIds.length === 1 ? "" : "s"}`);
    } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  }

  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={s.h2}>{isEdit ? `Edit ${initial.person!.name}` : "Add sign-up approver"}</Text>

        <Text style={s.h3}>1. Who approves</Text>
        {person ? (
          <View style={[s.card, { borderColor: C.primary, borderWidth: 2, backgroundColor: C.primaryTint }]}>
            <Text style={s.name}>{person.name}</Text>
            <Text style={s.muted}>{meta(person)}</Text>
            {!isEdit && <TouchableOpacity onPress={() => setPerson(null)}><Text style={s.link}>Change</Text></TouchableOpacity>}
          </View>
        ) : (
          <>
            <TextInput style={s.input} value={q} onChangeText={setQ} placeholder="Search name, username or designation" placeholderTextColor={C.muted} />
            <View style={s.card}>
              {matches.length === 0 && <Text style={s.muted}>No matching active employees</Text>}
              {matches.map((p) => (
                <TouchableOpacity key={p.id} style={s.pick} onPress={() => setPerson(p)}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{p.name}</Text>
                    <Text style={s.muted}>{meta(p)}</Text>
                  </View>
                  {isHr(p) && <View style={[s.chip, { backgroundColor: C.infoTint }]}><Text style={[s.chipTxt, { color: C.infoText }]}>HR</Text></View>}
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        <Text style={s.h3}>2. Departments they approve ({deptIds.length} selected)</Text>
        {groups.length === 0 && <Text style={s.muted}>Loading departments…</Text>}
        {groups.map((g) => {
          const ids = g.depts.map((d) => d.id);
          const allOn = ids.every((id) => deptIds.includes(id));
          return (
            <View key={g.company} style={s.card}>
              <View style={[s.row, { justifyContent: "space-between", marginTop: 0 }]}>
                <Text style={[s.name, { flex: 1 }]}>{g.company}</Text>
                <TouchableOpacity onPress={() => toggleAll(ids, !allOn)}><Text style={s.link}>{allOn ? "Clear all" : "Select all"}</Text></TouchableOpacity>
              </View>
              {g.depts.map((d) => {
                const on = deptIds.includes(d.id);
                return (
                  <TouchableOpacity key={d.id} style={s.pick} onPress={() => toggle(d.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                    <Ionicons name={on ? "checkbox" : "square-outline"} size={24} color={on ? C.primary : C.muted} />
                    <Text style={{ fontSize: 15, color: C.ink, flex: 1 }}>{d.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })}
        {err && <Text style={{ color: C.dangerText, fontSize: 15 }}>{err}</Text>}
      </ScrollView>
      <View style={[s.row, s.footer]}>
        <TouchableOpacity style={[s.outline, { flex: 1 }]} onPress={onClose} disabled={saving}><Text style={s.outlineTxt}>Cancel</Text></TouchableOpacity>
        <TouchableOpacity style={[s.primary, { flex: 1, opacity: saving || !person || !deptIds.length ? 0.6 : 1 }]} onPress={save} disabled={saving}>
          <Text style={s.primaryTxt}>{saving ? "Saving…" : "Save"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: C.page },
  card: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 14, gap: 4 },
  name: { fontSize: 16, fontWeight: "700", color: C.ink },
  muted: { fontSize: 15, color: C.muted, fontWeight: "400" },
  h2: { fontSize: 20, fontWeight: "700", color: C.ink },
  h3: { fontSize: 16, fontWeight: "700", color: C.text2, marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  chip: { backgroundColor: C.tintStrong, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipTxt: { fontSize: 13, fontWeight: "700", color: C.primaryDark },
  row: { flexDirection: "row", gap: 10, marginTop: 10, alignItems: "center" },
  primary: { minHeight: 44, borderRadius: 12, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  primaryTxt: { color: "#fff", fontSize: 15, fontWeight: "700" },
  outline: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, backgroundColor: "#fff" },
  outlineTxt: { fontSize: 15, fontWeight: "700", color: C.text2 },
  input: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: C.inputBorder, backgroundColor: "#fff", paddingHorizontal: 12, fontSize: 15, color: C.ink },
  pick: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingVertical: 6 },
  link: { fontSize: 15, fontWeight: "700", color: C.primary },
  footer: { padding: 12, marginTop: 0, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.card },
});
