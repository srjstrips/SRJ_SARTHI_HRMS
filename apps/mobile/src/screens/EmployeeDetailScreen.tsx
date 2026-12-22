import { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";

interface EmployeeDetail {
  id: number; username: string; name: string; email: string | null;
  role: string; status: string; designation: string | null;
  lastLoginAt: string | null; createdAt: string;
  department?: { id: number; name: string } | null;
  subDepartment?: { id: number; name: string } | null;
  profile?: {
    contactNumber: string | null; employeeId: string | null; doj: string | null;
    address: string | null; city: string | null; state: string | null;
  } | null;
  companyMap?: { company: { id: number; name: string } }[];
  hodOfSubDepartments?: { subDepartment: { id: number; name: string } }[];
}
interface LeaveBalance { casual: number | string; sick: number | string; earned: number | string; year: number }
interface ChangeLog { id: number; field: string; oldValue: string; newValue: string; createdAt: string }

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin", director: "Director", hr: "HR", hod: "HOD", employee: "Employee",
};
const FIELD_LABEL: Record<string, string> = {
  name: "Name", email: "Email", role: "Role", status: "Status", designation: "Designation",
  departmentId: "Department", subDepartmentId: "Sub-Department", profilePicture: "Profile Picture",
};
const STATUS_COLOR: Record<string, string> = { active: "#16a34a", pending: "#d97706", inactive: "#dc2626" };
const STATUS_BG: Record<string, string> = { active: "#DCFCE7", pending: "#FEF3C7", inactive: "#FEE2E2" };

const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-IN") : undefined);

export default function EmployeeDetailScreen({ route }: any) {
  const { id } = route.params;
  const { user } = useAuth();
  const canSeeAdmin = ["super_admin", "director", "hr"].includes(user?.role ?? "");

  const [emp, setEmp] = useState<EmployeeDetail | null>(null);
  const [balance, setBalance] = useState<LeaveBalance | null>(null);
  const [history, setHistory] = useState<ChangeLog[] | null>(null);
  const [tab, setTab] = useState<"overview" | "history">("overview");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<EmployeeDetail>(`/users/${id}`).then(setEmp).catch((e) => setErr((e as Error).message));
    if (canSeeAdmin) {
      api<LeaveBalance>(`/leave/admin/balance/${id}?year=${new Date().getFullYear()}`).then(setBalance).catch(() => {});
    }
  }, [id]);

  function openHistory() {
    setTab("history");
    if (history === null) {
      api<ChangeLog[]>(`/users/${id}/change-history`).then((h) => setHistory(h ?? [])).catch(() => setHistory([]));
    }
  }

  if (err) return <View style={s.center}><Text style={{ color: "#DC2626" }}>{err}</Text></View>;
  if (!emp) return <View style={s.center}><ActivityIndicator color="#FF8703" size="large" /></View>;

  const company = emp.companyMap?.[0]?.company;

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={s.header}>
        <View style={s.avatar}><Text style={s.avatarText}>{emp.name.charAt(0).toUpperCase()}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{emp.name}</Text>
          <Text style={s.sub}>@{emp.username}</Text>
          <View style={s.badges}>
            <View style={s.roleBadge}><Text style={s.roleText}>{ROLE_LABEL[emp.role] ?? emp.role}</Text></View>
            <View style={[s.roleBadge, { backgroundColor: STATUS_BG[emp.status] ?? "#F3F4F6" }]}>
              <Text style={[s.roleText, { color: STATUS_COLOR[emp.status] ?? "#374151", textTransform: "capitalize" }]}>{emp.status}</Text>
            </View>
          </View>
          {emp.designation ? <Text style={[s.sub, { marginTop: 6 }]}>{emp.designation}</Text> : null}
        </View>
      </View>

      {canSeeAdmin && (
        <View style={s.tabs}>
          <TouchableOpacity style={[s.tab, tab === "overview" && s.tabOn]} onPress={() => setTab("overview")}>
            <Text style={[s.tabText, tab === "overview" && { color: "#FF8703" }]}>Overview</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.tab, tab === "history" && s.tabOn]} onPress={openHistory}>
            <Text style={[s.tabText, tab === "history" && { color: "#FF8703" }]}>Change History</Text>
          </TouchableOpacity>
        </View>
      )}

      {tab === "overview" ? (
        <>
          <Card title="Company">
            <Row label="Company" value={company?.name} />
          </Card>
          <Card title="Department">
            <Row label="Department" value={emp.department?.name} />
            <Row label="Sub-Department" value={emp.subDepartment?.name} />
            {emp.role === "hod" && emp.hodOfSubDepartments && emp.hodOfSubDepartments.length > 0 && (
              <Row label="HOD of" value={emp.hodOfSubDepartments.map((h) => h.subDepartment.name).join(", ")} />
            )}
          </Card>
          <Card title="Contact">
            <Row label="Email" value={emp.email} />
            <Row label="Phone" value={emp.profile?.contactNumber} />
            <Row label="Employee ID" value={emp.profile?.employeeId} />
          </Card>
          <Card title="Employment">
            <Row label="Date of joining" value={fmtDate(emp.profile?.doj)} />
            <Row label="Created" value={fmtDate(emp.createdAt)} />
            <Row label="Last login" value={emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleString("en-IN") : undefined} />
          </Card>
          {balance && (
            <Card title={`Leave balance — ${balance.year}`}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["casual", "sick", "earned"] as const).map((k) => (
                  <View key={k} style={s.balBox}>
                    <Text style={s.balNum}>{Number(balance[k])}</Text>
                    <Text style={s.balLabel}>{k}</Text>
                  </View>
                ))}
              </View>
            </Card>
          )}
        </>
      ) : history === null ? (
        <ActivityIndicator color="#FF8703" style={{ marginTop: 24 }} />
      ) : history.length === 0 ? (
        <Text style={s.empty}>No change records</Text>
      ) : (
        <View style={s.card}>
          {history.map((log) => (
            <View key={log.id} style={s.logRow}>
              <Text style={s.logField}>
                {FIELD_LABEL[log.field] ?? log.field}
                <Text style={s.logDate}>  {new Date(log.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</Text>
              </Text>
              <Text style={s.logChange}>
                <Text style={{ color: "#DC2626", textDecorationLine: "line-through" }}>{log.oldValue || "—"}</Text>
                {"  →  "}
                <Text style={{ color: "#16a34a", fontWeight: "600" }}>{log.newValue || "—"}</Text>
              </Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={s.rowValue}>{value || "—"}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  header: { flexDirection: "row", gap: 14, backgroundColor: "#fff", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "#F3F4F6" },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#FF8703", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontSize: 24, fontWeight: "700" },
  name: { fontSize: 18, fontWeight: "700", color: "#111827" },
  sub: { fontSize: 13, color: "#6B7280", marginTop: 2 },
  badges: { flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap" },
  roleBadge: { backgroundColor: "#EFF6FF", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  roleText: { fontSize: 11, color: "#2563EB", fontWeight: "600" },
  tabs: { flexDirection: "row", marginTop: 14, borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  tab: { paddingHorizontal: 16, paddingVertical: 10 },
  tabOn: { borderBottomWidth: 2, borderBottomColor: "#FF8703" },
  tabText: { fontSize: 14, fontWeight: "600", color: "#6B7280" },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 14, marginTop: 12, borderWidth: 1, borderColor: "#F3F4F6" },
  cardTitle: { fontSize: 11, fontWeight: "700", color: "#9CA3AF", textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 5 },
  rowLabel: { fontSize: 13, color: "#6B7280" },
  rowValue: { fontSize: 13, color: "#111827", fontWeight: "600", flexShrink: 1, textAlign: "right" },
  balBox: { flex: 1, backgroundColor: "#F9FAFB", borderRadius: 12, padding: 12, alignItems: "center" },
  balNum: { fontSize: 22, fontWeight: "700", color: "#111827" },
  balLabel: { fontSize: 12, color: "#6B7280", textTransform: "capitalize", marginTop: 2 },
  empty: { textAlign: "center", color: "#6B7280", marginTop: 32 },
  logRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  logField: { fontSize: 14, fontWeight: "700", color: "#111827" },
  logDate: { fontSize: 11, fontWeight: "400", color: "#9CA3AF" },
  logChange: { fontSize: 13, marginTop: 4 },
});
