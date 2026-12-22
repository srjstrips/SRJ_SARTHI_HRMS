import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Modal, Dimensions,
} from "react-native";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import Sheet from "../components/Sheet";

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

interface Employee {
  id: number; username: string; name: string; email: string | null;
  role: string; status: "active" | "pending" | "inactive";
  designation: string | null;
  department?: { name: string } | null;
  profile?: { contactNumber: string | null; employeeId: string | null } | null;
}

const ROLES = ["", "super_admin", "director", "hr", "hod", "employee"];
const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin", director: "Director", hr: "HR",
  hod: "HOD", employee: "Employee",
};

const STATUS_COLOR: Record<string, string> = { active: "#16a34a", pending: "#d97706", inactive: "#dc2626" };
const STATUS_BG: Record<string, string> = { active: "#DCFCE7", pending: "#FEF3C7", inactive: "#FEE2E2" };

export default function EmployeesScreen({ navigation }: any) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { user } = useAuth();
  const myRole = user?.role ?? "";

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (ROLES[roleFilter]) params.set("role", ROLES[roleFilter]);
      const data = await api<{ items: Employee[] }>(`/users?${params}`);
      setEmployees(data.items ?? []);
      setErr(null);
    } catch (e) { setErr((e as Error).message); } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [search, roleFilter]);

  async function toggleActive(id: number, current: boolean) {
    try {
      if (current) await api(`/users/${id}/deactivate`, { method: "POST" });
      else await api(`/users/${id}`, { method: "PATCH", body: JSON.stringify({ status: "active" }) });
      setEmployees((prev) => prev.map((e) => e.id === id ? { ...e, status: current ? "inactive" : "active" } : e));
      setErr(null);
    } catch (e) { setErr((e as Error).message); }
  }

  const canManage = ["super_admin", "hr"].includes(myRole);

  return (
    <View style={styles.container}>
      {/* Search + filter */}
      <View style={styles.searchBar}>
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, username…"
          placeholderTextColor="#9CA3AF"
          returnKeyType="search"
        />
        {canManage && (
          <TouchableOpacity style={styles.addBtn} onPress={() => setShowAdd(true)}>
            <Text style={styles.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Role filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar} contentContainerStyle={{ paddingHorizontal: sc(16), gap: sc(8) }}>
        {ROLES.map((r, i) => (
          <TouchableOpacity key={i} style={[styles.filterChip, roleFilter === i && styles.filterChipActive]} onPress={() => setRoleFilter(i)}>
            <Text style={[styles.filterChipText, roleFilter === i && { color: "#fff" }]}>
              {r ? (ROLE_LABELS[r] ?? r) : "All"}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {err ? <Text style={[styles.errText, { textAlign: "center", marginTop: sc(8) }]}>{err}</Text> : null}

      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#FF8703" size="large" /></View>
      ) : employees.length === 0 ? (
        <View style={styles.center}><Text style={styles.emptyText}>No employees found</Text></View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }}>
          {employees.map((emp) => (
            <TouchableOpacity key={emp.id} style={styles.card} onPress={() => navigation.navigate("EmployeeDetail", { id: emp.id })}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{emp.name.charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.empName}>{emp.name}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: STATUS_BG[emp.status] }]}>
                    <Text style={[styles.statusText, { color: STATUS_COLOR[emp.status] }]}>{emp.status}</Text>
                  </View>
                </View>
                <Text style={styles.empUsername}>@{emp.username}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.roleBadge}>
                    <Text style={styles.roleText}>{ROLE_LABELS[emp.role] ?? emp.role}</Text>
                  </View>
                  {emp.department?.name && <Text style={styles.dept}>{emp.department.name}</Text>}
                </View>
                {emp.designation && <Text style={styles.designation}>{emp.designation}</Text>}
                {emp.profile?.contactNumber && <Text style={styles.phone}>📞 {emp.profile.contactNumber}</Text>}
                {canManage && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.actionBtn} onPress={() => toggleActive(emp.id, emp.status === "active")}>
                      <Text style={styles.actionBtnText}>{emp.status === "active" ? "Deactivate" : "Activate"}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {showAdd && <AddEmployeeModal visible={showAdd} onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); load(); }} />}
    </View>
  );
}

function AddEmployeeModal({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ name: "", username: "", email: "", password: "", role: "employee", contactNumber: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setErr(null);
    try {
      await api("/users", { method: "POST", body: JSON.stringify(form) });
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const fields = [
    { label: "Full Name", key: "name", secure: false, keyboard: "default" as any },
    { label: "Username", key: "username", secure: false, keyboard: "default" as any },
    { label: "Email", key: "email", secure: false, keyboard: "email-address" as any },
    { label: "Password", key: "password", secure: true, keyboard: "default" as any },
    { label: "Phone", key: "contactNumber", secure: false, keyboard: "phone-pad" as any },
  ];

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Add Employee</Text>
          <TouchableOpacity onPress={onClose}><Text style={styles.modalClose}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
          {fields.map(({ label, key, secure, keyboard }) => (
            <View key={key}>
              <Text style={styles.fieldLabel}>{label}</Text>
              <TextInput
                style={styles.input}
                value={(form as any)[key]}
                onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
                secureTextEntry={secure}
                keyboardType={keyboard}
                autoCapitalize="none"
                placeholderTextColor="#9CA3AF"
                placeholder={label}
              />
            </View>
          ))}
          <Text style={styles.fieldLabel}>Role</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: sc(16) }}>
            {ROLES.filter(Boolean).map((r) => (
              <TouchableOpacity key={r} style={[styles.filterChip, form.role === r && styles.filterChipActive, { marginRight: sc(8) }]} onPress={() => setForm(f => ({ ...f, role: r }))}>
                <Text style={[styles.filterChipText, form.role === r && { color: "#fff" }]}>{ROLE_LABELS[r] ?? r}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {err && <Text style={styles.errText}>{err}</Text>}
          <TouchableOpacity style={[styles.submitBtn, busy && { opacity: 0.7 }]} onPress={submit} disabled={busy}>
            <Text style={styles.submitBtnText}>{busy ? "Creating…" : "Create Employee"}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  searchBar: {
    flexDirection: "row", alignItems: "center", gap: sc(10),
    backgroundColor: "#fff", padding: sc(12), borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  searchInput: {
    flex: 1, backgroundColor: "#F3F4F6", borderRadius: sc(20),
    paddingHorizontal: sc(14), paddingVertical: sc(9),
    fontSize: sc(14), color: "#111827",
  },
  addBtn: { backgroundColor: "#FF8703", borderRadius: sc(20), paddingHorizontal: sc(14), paddingVertical: sc(9) },
  addBtnText: { color: "#fff", fontWeight: "600", fontSize: sc(13) },
  filterBar: { backgroundColor: "#fff", paddingVertical: sc(10), borderBottomWidth: 1, borderBottomColor: "#F3F4F6", maxHeight: sc(50) },
  filterChip: {
    borderRadius: sc(16), paddingHorizontal: sc(12), paddingVertical: sc(5),
    backgroundColor: "#F3F4F6", borderWidth: 1, borderColor: "#E5E7EB",
  },
  filterChipActive: { backgroundColor: "#FF8703", borderColor: "#FF8703" },
  filterChipText: { fontSize: sc(12), color: "#374151", fontWeight: "500" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: sc(14), color: "#6B7280" },
  card: {
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(14),
    marginBottom: sc(10), borderWidth: 1, borderColor: "#F3F4F6",
    flexDirection: "row", alignItems: "flex-start", gap: sc(12),
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(6), elevation: 2,
  },
  avatar: {
    width: sc(44), height: sc(44), borderRadius: sc(22),
    backgroundColor: "#FF8703", alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: "#fff", fontSize: sc(18), fontWeight: "700" },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  empName: { fontSize: sc(15), fontWeight: "600", color: "#111827", flex: 1 },
  empUsername: { fontSize: sc(12), color: "#6B7280", marginTop: 2 },
  statusBadge: { borderRadius: sc(12), paddingHorizontal: sc(8), paddingVertical: sc(3) },
  statusText: { fontSize: sc(11), fontWeight: "600", textTransform: "capitalize" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: sc(8), marginTop: sc(6) },
  roleBadge: { backgroundColor: "#EFF6FF", borderRadius: sc(10), paddingHorizontal: sc(8), paddingVertical: sc(3) },
  roleText: { fontSize: sc(11), color: "#2563EB", fontWeight: "600" },
  dept: { fontSize: sc(12), color: "#6B7280" },
  designation: { fontSize: sc(12), color: "#6B7280", marginTop: sc(2) },
  phone: { fontSize: sc(12), color: "#6B7280", marginTop: sc(2) },
  actionRow: { flexDirection: "row", gap: sc(8), marginTop: sc(8) },
  actionBtn: {
    borderWidth: 1, borderColor: "#E5E7EB", borderRadius: sc(12),
    paddingHorizontal: sc(10), paddingVertical: sc(4),
  },
  actionBtnText: { fontSize: sc(12), color: "#374151" },
  modal: { flex: 1, backgroundColor: "#fff" },
  modalHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: sc(20), borderBottomWidth: 1, borderBottomColor: "#F3F4F6",
  },
  modalTitle: { fontSize: sc(18), fontWeight: "700", color: "#111827" },
  modalClose: { fontSize: sc(18), color: "#6B7280", padding: sc(4) },
  modalBody: { padding: sc(20), paddingBottom: sc(40) },
  fieldLabel: { fontSize: sc(13), color: "#374151", fontWeight: "500", marginBottom: sc(6) },
  input: {
    backgroundColor: "#F9FAFB", borderRadius: sc(12), borderWidth: 1,
    borderColor: "#E5E7EB", padding: sc(12), fontSize: sc(14), color: "#111827", marginBottom: sc(14),
  },
  errText: { color: "#DC2626", fontSize: sc(13), marginBottom: sc(8) },
  submitBtn: {
    backgroundColor: "#FF8703", borderRadius: sc(26), paddingVertical: sc(14),
    alignItems: "center", marginTop: sc(8),
  },
  submitBtnText: { color: "#fff", fontWeight: "700", fontSize: sc(15) },
});
