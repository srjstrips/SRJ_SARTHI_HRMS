import { useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Dimensions, Alert, Platform,
} from "react-native";
import { api } from "../api/client";

// Capped so the UI does not blow up on wide web/tablet screens.
const width = Math.min(Dimensions.get("window").width, 480);
const sc = (n: number) => Math.round((width / 375) * n);

function toCSV(rows: Record<string, any>[], cols: string[]): string {
  const escape = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [cols.join(","), ...rows.map((r) => cols.map((c) => escape(r[c])).join(","))].join("\n");
}

function downloadCSV(filename: string, csv: string) {
  if (Platform.OS === "web") {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  } else {
    Alert.alert("Export", "CSV download is available on web version.");
  }
}

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function MonthPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  function changeMonth(dir: -1 | 1) {
    const [y, m] = value.split("-").map(Number);
    const d = new Date(y, m - 1 + dir, 1);
    onChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return (
    <View style={styles.monthPicker}>
      <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.monthArrow}>
        <Text style={styles.monthArrowText}>‹</Text>
      </TouchableOpacity>
      <Text style={styles.monthValue}>
        {new Date(value + "-01").toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
      </Text>
      <TouchableOpacity onPress={() => changeMonth(1)} style={styles.monthArrow}>
        <Text style={styles.monthArrowText}>›</Text>
      </TouchableOpacity>
    </View>
  );
}

const TASK_STATUSES = ["", "pending", "in_progress", "completed", "cancelled"];

export default function ReportsScreen() {
  const [leaveMonth, setLeaveMonth] = useState(currentMonth());
  const [attMonth, setAttMonth] = useState(currentMonth());
  const [taskStatus, setTaskStatus] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);

  async function exportLeave() {
    setBusy("leave");
    try {
      const year = leaveMonth.split("-")[0];
      const all = await api<any[]>(`/leave/all?year=${year}`).catch(() => []);
      const cols = ["id", "userName", "type", "startDate", "endDate", "days", "status", "reason"];
      const rows = (all ?? []).map((l: any) => ({
        id: l.id, userName: l.user?.name ?? "", type: l.type,
        startDate: l.startDate?.slice(0, 10), endDate: l.endDate?.slice(0, 10),
        days: l.days, status: l.status, reason: l.reason,
      }));
      downloadCSV(`leave-report-${year}.csv`, toCSV(rows, cols));
    } catch (e) { Alert.alert("Error", (e as Error).message); } finally { setBusy(null); }
  }

  async function exportTasks() {
    setBusy("tasks");
    try {
      const status = TASK_STATUSES[taskStatus];
      const params = status ? `?status=${status}&scope=team` : "?scope=team";
      const data = await api<any[]>(`/tasks${params}`);
      const cols = ["id", "title", "assignedTo", "priority", "status", "dueDate"];
      const rows = (data ?? []).map((t: any) => ({
        id: t.id, title: t.title, assignedTo: t.assignedTo?.name ?? "",
        priority: t.priority, status: t.status, dueDate: t.dueDate?.slice(0, 10) ?? "",
      }));
      downloadCSV(`tasks-report.csv`, toCSV(rows, cols));
    } catch (e) { Alert.alert("Error", (e as Error).message); } finally { setBusy(null); }
  }

  async function exportAttendance() {
    setBusy("att");
    try {
      const data = await api<any[]>(`/attendance/my?month=${attMonth}`);
      const cols = ["date", "checkIn", "checkOut", "status"];
      const rows = (data ?? []).map((r: any) => ({
        date: r.date?.slice(0, 10),
        checkIn: r.checkIn ? new Date(r.checkIn).toLocaleTimeString("en-IN") : "",
        checkOut: r.checkOut ? new Date(r.checkOut).toLocaleTimeString("en-IN") : "",
        status: r.status,
      }));
      downloadCSV(`attendance-${attMonth}.csv`, toCSV(rows, cols));
    } catch (e) { Alert.alert("Error", (e as Error).message); } finally { setBusy(null); }
  }

  async function exportEmployees() {
    setBusy("emp");
    try {
      const data = await api<{ items: any[] }>("/users?status=active");
      const cols = ["id", "name", "username", "role", "department", "designation", "phone"];
      const rows = (data.items ?? []).map((u: any) => ({
        id: u.id, name: u.name, username: u.username, role: u.role,
        department: u.department?.name ?? "", designation: u.designation ?? "",
        phone: u.profile?.contactNumber ?? "",
      }));
      downloadCSV("employees.csv", toCSV(rows, cols));
    } catch (e) { Alert.alert("Error", (e as Error).message); } finally { setBusy(null); }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: sc(16), paddingBottom: sc(32) }} showsVerticalScrollIndicator={false}>

      {/* Leave Report */}
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View>
            <Text style={styles.cardTitle}>Leave Report</Text>
            <Text style={styles.cardDesc}>All leave applications with status</Text>
          </View>
          <TouchableOpacity style={[styles.exportBtn, busy === "leave" && { opacity: 0.6 }]} onPress={exportLeave} disabled={busy === "leave"}>
            <Text style={styles.exportBtnText}>{busy === "leave" ? "…" : "Export CSV"}</Text>
          </TouchableOpacity>
        </View>
        <MonthPicker value={leaveMonth} onChange={setLeaveMonth} />
      </View>

      {/* Tasks Report */}
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View>
            <Text style={styles.cardTitle}>Tasks Report</Text>
            <Text style={styles.cardDesc}>All tasks with assignee and status</Text>
          </View>
          <TouchableOpacity style={[styles.exportBtn, busy === "tasks" && { opacity: 0.6 }]} onPress={exportTasks} disabled={busy === "tasks"}>
            <Text style={styles.exportBtnText}>{busy === "tasks" ? "…" : "Export CSV"}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.filterLabel}>Filter by status</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: sc(6) }}>
          {TASK_STATUSES.map((s, i) => (
            <TouchableOpacity key={i} style={[styles.filterChip, taskStatus === i && styles.filterChipActive]} onPress={() => setTaskStatus(i)}>
              <Text style={[styles.filterChipText, taskStatus === i && { color: "#fff" }]}>
                {s || "All"}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Attendance Report */}
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View>
            <Text style={styles.cardTitle}>Attendance Report</Text>
            <Text style={styles.cardDesc}>Monthly check-in/out history</Text>
          </View>
          <TouchableOpacity style={[styles.exportBtn, busy === "att" && { opacity: 0.6 }]} onPress={exportAttendance} disabled={busy === "att"}>
            <Text style={styles.exportBtnText}>{busy === "att" ? "…" : "Export CSV"}</Text>
          </TouchableOpacity>
        </View>
        <MonthPicker value={attMonth} onChange={setAttMonth} />
      </View>

      {/* Employees Report */}
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View>
            <Text style={styles.cardTitle}>Employee Directory</Text>
            <Text style={styles.cardDesc}>All active employees with contact info</Text>
          </View>
          <TouchableOpacity style={[styles.exportBtn, busy === "emp" && { opacity: 0.6 }]} onPress={exportEmployees} disabled={busy === "emp"}>
            <Text style={styles.exportBtnText}>{busy === "emp" ? "…" : "Export CSV"}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {Platform.OS !== "web" && (
        <View style={styles.hint}>
          <Text style={styles.hintText}>💡 CSV export is available on the web version. Mobile shows data preview.</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB" },
  card: {
    backgroundColor: "#fff", borderRadius: sc(16), padding: sc(16),
    marginBottom: sc(12), borderWidth: 1, borderColor: "#F3F4F6",
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: sc(8), elevation: 2,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  cardTitle: { fontSize: sc(15), fontWeight: "600", color: "#111827" },
  cardDesc: { fontSize: sc(12), color: "#6B7280", marginTop: 2 },
  exportBtn: {
    backgroundColor: "#F3F4F6", borderRadius: sc(16),
    paddingHorizontal: sc(12), paddingVertical: sc(7),
    borderWidth: 1, borderColor: "#E5E7EB",
  },
  exportBtnText: { fontSize: sc(12), color: "#374151", fontWeight: "600" },
  monthPicker: { flexDirection: "row", alignItems: "center", marginTop: sc(12) },
  monthArrow: { padding: sc(6) },
  monthArrowText: { fontSize: sc(20), color: "#FF8703", fontWeight: "600" },
  monthValue: { fontSize: sc(14), fontWeight: "600", color: "#111827", marginHorizontal: sc(8) },
  filterLabel: { fontSize: sc(12), color: "#6B7280", marginTop: sc(12), fontWeight: "500" },
  filterChip: {
    borderRadius: sc(16), paddingHorizontal: sc(12), paddingVertical: sc(6),
    backgroundColor: "#F3F4F6", marginRight: sc(8), borderWidth: 1, borderColor: "#E5E7EB",
  },
  filterChipActive: { backgroundColor: "#FF8703", borderColor: "#FF8703" },
  filterChipText: { fontSize: sc(12), color: "#374151", fontWeight: "500", textTransform: "capitalize" },
  hint: { backgroundColor: "#FFF7ED", borderRadius: sc(12), padding: sc(14), marginTop: sc(4) },
  hintText: { fontSize: sc(13), color: "#92400E" },
});
