import { useEffect, useState, useRef } from "react";
import {
  ScrollView, StyleSheet, View, RefreshControl, TouchableOpacity,
  Text, Animated, Dimensions, TouchableWithoutFeedback, Platform,
} from "react-native";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

const { width: SW } = Dimensions.get("window");
const DRAWER_W = Math.min(SW * 0.78, 300);

interface DashData {
  totalEmployees?: number;
  pendingSignups?: number;
  openLeaves?: number;
  openComplaints?: number;
  kaizenThisMonth?: number;
  tasks?: { pending?: number; in_progress?: number; completed?: number };
  employees?: number;
  hodCount?: number;
  projects?: { in_progress?: number; completed?: number };
  kpiTrend?: { ratingMonth: string; _avg?: { selfRating?: number; hodRating?: number } }[];
  teamSize?: number;
  pendingLeaves?: number;
  pendingKaizens?: number;
  sopsPending?: number;
  leaveBalance?: { casual: number; sick: number; earned: number };
  kaizenCount?: number;
  currentMonthRatings?: { kraPoint?: { pointText: string }; selfRating?: number; hodRating?: number }[];
  birthdays?: { name: string; dob: string; daysLeft: number }[];
}

type NavItem = { label: string; screen: string; emoji: string; roles?: string[] };
const NAV: NavItem[] = [
  { label: "Dashboard",       screen: "Main",           emoji: "🏠" },
  { label: "Tasks",           screen: "Tasks",          emoji: "✅" },
  { label: "Attendance",      screen: "Attendance",     emoji: "⏰" },
  { label: "Leave",           screen: "Leaves",         emoji: "📅" },
  { label: "Announcements",   screen: "Notices",        emoji: "📢" },
  { label: "Chat",            screen: "Chat",           emoji: "💬" },
  { label: "KRA & Ratings",   screen: "KRA",            emoji: "🎯" },
  { label: "Kaizen",          screen: "Kaizen",         emoji: "💡" },
  { label: "SOPs",            screen: "SOPs",           emoji: "📄" },
  { label: "Checklists",      screen: "Checklist",      emoji: "📋" },
  { label: "Complaints",      screen: "Complaints",     emoji: "⚠️" },
  { label: "Projects",        screen: "Projects",       emoji: "🗂️",  roles: ["super_admin","director","hr","hod"] },
  { label: "Employees",       screen: "Employees",      emoji: "👥",  roles: ["super_admin","director","hr","hod"] },
  { label: "KRA Insights",    screen: "KRA",            emoji: "📈",  roles: ["super_admin","director","hr","hod"] },
  { label: "Reports",         screen: "Reports",        emoji: "📊",  roles: ["super_admin","director","hr","hod"] },
  { label: "Training",        screen: "Training",       emoji: "🎓",  roles: ["super_admin","director","hr"] },
  { label: "Security",        screen: "Security",       emoji: "🔒",  roles: ["super_admin","director","hr"] },
  { label: "Pending Signups", screen: "PendingSignups", emoji: "📝",  roles: ["super_admin","director","hr","hod"] },
];

function KpiCard({ label, value, onPress }: { label: string; value: number | string; onPress?: () => void }) {
  return (
    <TouchableOpacity style={s.kpiCard} onPress={onPress} activeOpacity={onPress ? 0.7 : 1}>
      <Text style={s.kpiValue}>{value}</Text>
      <Text style={s.kpiLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function AdminDashboard({ data, nav }: { data: DashData; nav: any }) {
  return (
    <>
      <Text style={s.dashTitle}>Admin Dashboard</Text>
      <Text style={s.dashSub}>Overview of all HR operations</Text>
      <View style={s.kpiGrid}>
        <KpiCard label="Active Employees" value={data.totalEmployees ?? 0} onPress={() => nav.navigate("Employees")} />
        <KpiCard label="Pending Signups" value={data.pendingSignups ?? 0} onPress={() => nav.navigate("PendingSignups")} />
        <KpiCard label="Open Leaves" value={data.openLeaves ?? 0} onPress={() => nav.navigate("Leaves")} />
        <KpiCard label="Open Complaints" value={data.openComplaints ?? 0} onPress={() => nav.navigate("Complaints")} />
        <KpiCard label="Kaizen This Month" value={data.kaizenThisMonth ?? 0} onPress={() => nav.navigate("Kaizen")} />
        <KpiCard label="Tasks Pending" value={data.tasks?.pending ?? 0} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="In Progress" value={data.tasks?.in_progress ?? 0} onPress={() => nav.navigate("Tasks")} />
      </View>
    </>
  );
}

function DirectorDashboard({ data, nav }: { data: DashData; nav: any }) {
  return (
    <>
      <Text style={s.dashTitle}>Director Dashboard</Text>
      <Text style={s.dashSub}>Company-wide performance overview</Text>
      <View style={s.kpiGrid}>
        <KpiCard label="Total Employees" value={data.employees ?? 0} onPress={() => nav.navigate("Employees")} />
        <KpiCard label="HODs" value={data.hodCount ?? 0} />
        <KpiCard label="Tasks Pending" value={data.tasks?.pending ?? 0} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="Tasks Completed" value={data.tasks?.completed ?? 0} />
        <KpiCard label="Projects Active" value={data.projects?.in_progress ?? 0} onPress={() => nav.navigate("Projects")} />
        <KpiCard label="Projects Done" value={data.projects?.completed ?? 0} />
      </View>
      {(data.kpiTrend ?? []).length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>KPI Trend (Last 6 months)</Text>
          {(data.kpiTrend ?? []).map((row) => (
            <View key={row.ratingMonth} style={s.tableRow}>
              <Text style={[s.tableCell, { flex: 2 }]}>{row.ratingMonth}</Text>
              <Text style={s.tableCell}>Self: {row._avg?.selfRating?.toFixed(1) ?? "—"}</Text>
              <Text style={s.tableCell}>HOD: {row._avg?.hodRating?.toFixed(1) ?? "—"}</Text>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

function HodDashboard({ data, nav }: { data: DashData; nav: any }) {
  return (
    <>
      <Text style={s.dashTitle}>HOD Dashboard</Text>
      <Text style={s.dashSub}>Your team at a glance</Text>
      <View style={s.kpiGrid}>
        <KpiCard label="Team Size" value={data.teamSize ?? 0} onPress={() => nav.navigate("Employees")} />
        <KpiCard label="Pending Leaves" value={data.pendingLeaves ?? 0} onPress={() => nav.navigate("Leaves")} />
        <KpiCard label="Pending Kaizens" value={data.pendingKaizens ?? 0} onPress={() => nav.navigate("Kaizen")} />
        <KpiCard label="SOPs Pending" value={data.sopsPending ?? 0} onPress={() => nav.navigate("SOPs")} />
        <KpiCard label="Tasks Pending" value={data.tasks?.pending ?? 0} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="In Progress" value={data.tasks?.in_progress ?? 0} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="Completed" value={data.tasks?.completed ?? 0} />
        {(data.pendingSignups ?? 0) > 0 && (
          <KpiCard label="Pending Signups" value={data.pendingSignups!} onPress={() => nav.navigate("PendingSignups")} />
        )}
      </View>
    </>
  );
}

function EmployeeDashboard({ data, nav }: { data: DashData; nav: any }) {
  const balance = data.leaveBalance;
  return (
    <>
      <Text style={s.dashTitle}>My Dashboard</Text>
      <Text style={s.dashSub}>Your work summary</Text>
      <View style={s.kpiGrid}>
        <KpiCard label="My Open Tasks" value={(data.tasks?.pending ?? 0) + (data.tasks?.in_progress ?? 0)} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="Pending Leaves" value={data.pendingLeaves ?? 0} onPress={() => nav.navigate("Leaves")} />
        <KpiCard label="Kaizens Submitted" value={data.kaizenCount ?? 0} onPress={() => nav.navigate("Kaizen")} />
        <KpiCard label="Tasks Done" value={data.tasks?.completed ?? 0} />
      </View>
      {balance && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Leave Balance</Text>
          <View style={s.leaveRow}>
            {([["Casual", balance.casual], ["Sick", balance.sick], ["Earned", balance.earned]] as [string, number][]).map(([label, val]) => (
              <View key={label} style={s.leaveCell}>
                <Text style={s.leaveNum}>{Math.round(val)}</Text>
                <Text style={s.leaveType}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
      {(data.currentMonthRatings ?? []).length > 0 && (
        <View style={s.card}>
          <View style={s.cardHeaderRow}>
            <Text style={s.cardTitle}>This Month's KRA</Text>
            <TouchableOpacity onPress={() => nav.navigate("KRA")}>
              <Text style={s.viewAll}>View all →</Text>
            </TouchableOpacity>
          </View>
          {(data.currentMonthRatings ?? []).map((r, i) => (
            <View key={i} style={s.kraRow}>
              <Text style={s.kraPoint} numberOfLines={1}>{r.kraPoint?.pointText}</Text>
              <View style={s.kraScores}>
                <Text style={s.kraScore}>Self: <Text style={s.kraScoreVal}>{r.selfRating ?? "—"}</Text></Text>
                <Text style={s.kraScore}>HOD: <Text style={s.kraScoreVal}>{r.hodRating ?? "—"}</Text></Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

export default function HomeScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  const [data, setData] = useState<DashData>({});
  const [refreshing, setRefreshing] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerX = useRef(new Animated.Value(-DRAWER_W)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  async function load() {
    try { const d = await api<DashData>("/dashboard"); setData(d); } catch { /* ignore */ }
  }
  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, []);

  function openDrawer() {
    setDrawerOpen(true);
    Animated.parallel([
      Animated.timing(drawerX, { toValue: 0, duration: 260, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: 0.5, duration: 260, useNativeDriver: true }),
    ]).start();
  }

  function closeDrawer() {
    Animated.parallel([
      Animated.timing(drawerX, { toValue: -DRAWER_W, duration: 220, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => setDrawerOpen(false));
  }

  function navTo(screen: string) {
    closeDrawer();
    setTimeout(() => { try { navigation.navigate(screen); } catch {} }, 230);
  }

  const role = user?.role ?? "";
  const filteredNav = NAV.filter((a) => !a.roles || a.roles.includes(role));

  return (
    <View style={{ flex: 1, backgroundColor: "#F8FAFC" }}>
      {/* Main scroll content */}
      <ScrollView
        style={s.root}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1d4ed8" />}
      >
        {/* Top bar */}
        <View style={s.topBar}>
          <TouchableOpacity onPress={openDrawer} style={s.menuBtn}>
            <View style={s.menuLine} />
            <View style={s.menuLine} />
            <View style={s.menuLine} />
          </TouchableOpacity>
          <View>
            <View style={s.logoRow}>
              <Text style={s.logoText}>SARTHI </Text>
              <Text style={s.logoStar}>✦</Text>
            </View>
            <Text style={s.logoSub}>HR MANAGEMENT SYSTEM</Text>
          </View>
          <View style={s.avatarCircle}>
            <Text style={s.avatarText}>{(user?.name ?? "U")[0].toUpperCase()}</Text>
          </View>
        </View>

        {/* Greeting */}
        <View style={s.greet}>
          <Text style={s.greetSub}>Welcome back,</Text>
          <Text style={s.greetName}>{user?.name ?? "User"}</Text>
          <Text style={s.greetRole}>{role.replace(/_/g, " ")}</Text>
        </View>

        {/* Role-based KPI dashboard */}
        <View style={s.section}>
          {(role === "super_admin" || role === "hr") && <AdminDashboard data={data} nav={navigation} />}
          {role === "director" && <DirectorDashboard data={data} nav={navigation} />}
          {(role === "hod" || role === "sub_hod") && <HodDashboard data={data} nav={navigation} />}
          {!["super_admin","hr","director","hod","sub_hod"].includes(role) && <EmployeeDashboard data={data} nav={navigation} />}
        </View>

        {/* Birthday card */}
        {(data.birthdays ?? []).length > 0 && (
          <View style={[s.card, { marginHorizontal: 16, marginTop: 0 }]}>
            <Text style={s.cardTitle}>🎂 Upcoming Birthdays</Text>
            {(data.birthdays ?? []).map((b, i) => (
              <View key={i} style={s.birthdayRow}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontSize: 20 }}>🎉</Text>
                  <Text style={s.birthdayName}>{b.name}</Text>
                </View>
                <View>
                  <Text style={s.birthdayDate}>{new Date(b.dob).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</Text>
                  <Text style={[s.birthdayDays, b.daysLeft === 0 && { color: "#1d4ed8" }]}>
                    {b.daysLeft === 0 ? "🎁 Today!" : `in ${b.daysLeft} day${b.daysLeft === 1 ? "" : "s"}`}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Quick Actions grid */}
        <Text style={s.sectionTitle}>Quick Actions</Text>
        <View style={s.grid}>
          {filteredNav.map((a) => (
            <TouchableOpacity key={a.label} style={s.actionCard} onPress={() => navTo(a.screen)}>
              <Text style={s.actionEmoji}>{a.emoji}</Text>
              <Text style={s.actionLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Drawer overlay */}
      {drawerOpen && (
        <TouchableWithoutFeedback onPress={closeDrawer}>
          <Animated.View style={[s.overlay, { opacity: overlayOpacity }]} />
        </TouchableWithoutFeedback>
      )}

      {/* Sidebar drawer */}
      <Animated.View style={[s.drawer, { transform: [{ translateX: drawerX }] }]}>
        {/* Drawer header */}
        <View style={s.drawerHeader}>
          <View style={s.drawerLogoRow}>
            <Text style={s.drawerLogo}>SARTHI </Text>
            <Text style={s.drawerLogoStar}>✦</Text>
          </View>
          <Text style={s.drawerLogoSub}>HR MANAGEMENT SYSTEM</Text>
          <View style={s.drawerUser}>
            <View style={s.drawerAvatar}>
              <Text style={s.drawerAvatarText}>{(user?.name ?? "U")[0].toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.drawerUserName}>{user?.name}</Text>
              <Text style={s.drawerUserRole}>{role.replace(/_/g, " ")}</Text>
            </View>
          </View>
        </View>

        {/* Nav items */}
        <ScrollView style={s.drawerNav} showsVerticalScrollIndicator={false}>
          {filteredNav.map((item) => (
            <TouchableOpacity key={item.label} style={s.navItem} onPress={() => navTo(item.screen)}>
              <Text style={s.navEmoji}>{item.emoji}</Text>
              <Text style={s.navLabel}>{item.label}</Text>
            </TouchableOpacity>
          ))}

          {/* Divider + Logout */}
          <View style={s.navDivider} />
          <TouchableOpacity style={s.navItem} onPress={() => { closeDrawer(); setTimeout(() => signOut(), 250); }}>
            <Text style={s.navEmoji}>🚪</Text>
            <Text style={[s.navLabel, { color: "#DC2626" }]}>Logout</Text>
          </TouchableOpacity>

          {/* Slogan */}
          <View style={s.sloganCard}>
            <Text style={s.sloganText}>Together We Build{"\n"}A Better Tomorrow</Text>
            <Text style={s.sloganSub}>SRJ Steel Group</Text>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8FAFC" },

  // Top bar
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 50, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  menuBtn: { padding: 6, gap: 5 },
  menuLine: { width: 22, height: 2, backgroundColor: "#374151", borderRadius: 2 },
  logoRow: { flexDirection: "row", alignItems: "flex-end" },
  logoText: { fontSize: 18, fontWeight: "800", color: "#111827", letterSpacing: 0.5 },
  logoStar: { fontSize: 14, color: "#1d4ed8", marginBottom: 2 },
  logoSub: { fontSize: 9, fontWeight: "600", letterSpacing: 2, color: "#64748B", marginTop: 1 },
  avatarCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#1d4ed8", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },

  // Greeting
  greet: { paddingHorizontal: 16, paddingVertical: 16 },
  greetSub: { fontSize: 13, color: "#6B7280" },
  greetName: { fontSize: 22, fontWeight: "700", color: "#111827", marginTop: 2 },
  greetRole: { fontSize: 12, color: "#1d4ed8", fontWeight: "600", marginTop: 3, textTransform: "capitalize" },

  // Dashboard
  section: { paddingHorizontal: 16, marginBottom: 16 },
  dashTitle: { fontSize: 18, fontWeight: "700", color: "#111827", marginBottom: 2 },
  dashSub: { fontSize: 13, color: "#6B7280", marginBottom: 14 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 14 },
  kpiCard: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 16, minWidth: "47%", flex: 1, borderWidth: 1, borderColor: "#E2E8F0" },
  kpiValue: { fontSize: 26, fontWeight: "700", color: "#111827" },
  kpiLabel: { fontSize: 12, color: "#6B7280", marginTop: 4 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#E2E8F0" },
  cardTitle: { fontSize: 14, fontWeight: "700", color: "#111827", marginBottom: 10 },
  cardHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  viewAll: { fontSize: 13, color: "#1d4ed8", fontWeight: "500" },
  tableRow: { flexDirection: "row", paddingVertical: 7, borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  tableCell: { flex: 1, fontSize: 13, color: "#374151" },
  leaveRow: { flexDirection: "row", justifyContent: "space-around", paddingVertical: 8 },
  leaveCell: { alignItems: "center" },
  leaveNum: { fontSize: 28, fontWeight: "700", color: "#1d4ed8" },
  leaveType: { fontSize: 13, color: "#6B7280", marginTop: 2 },
  kraRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  kraPoint: { flex: 1, fontSize: 13, color: "#374151", marginRight: 8 },
  kraScores: { flexDirection: "row", gap: 12 },
  kraScore: { fontSize: 13, color: "#6B7280" },
  kraScoreVal: { fontWeight: "600", color: "#111827" },
  birthdayRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  birthdayName: { fontSize: 13, fontWeight: "500", color: "#374151" },
  birthdayDate: { fontSize: 12, color: "#6B7280", textAlign: "right" },
  birthdayDays: { fontSize: 12, fontWeight: "600", color: "#6B7280", textAlign: "right" },

  // Quick actions grid
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#111827", paddingHorizontal: 16, marginTop: 8, marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 16, gap: 10 },
  actionCard: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 14, alignItems: "center", width: "30%", flex: 1, borderWidth: 1, borderColor: "#E2E8F0" },
  actionEmoji: { fontSize: 26 },
  actionLabel: { fontSize: 11, fontWeight: "600", color: "#374151", marginTop: 6, textAlign: "center" },

  // Drawer
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "#000" },
  drawer: { position: "absolute", top: 0, bottom: 0, left: 0, width: DRAWER_W, backgroundColor: "#FFFFFF", shadowColor: "#000", shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 20 },
  drawerHeader: { backgroundColor: "#1d4ed8", paddingTop: 52, paddingHorizontal: 20, paddingBottom: 20 },
  drawerLogoRow: { flexDirection: "row", alignItems: "flex-end" },
  drawerLogo: { fontSize: 20, fontWeight: "800", color: "#FFFFFF", letterSpacing: 0.5 },
  drawerLogoStar: { fontSize: 16, color: "#93C5FD", marginBottom: 2 },
  drawerLogoSub: { fontSize: 9, fontWeight: "600", letterSpacing: 2, color: "rgba(255,255,255,0.7)", marginTop: 1, marginBottom: 16 },
  drawerUser: { flexDirection: "row", alignItems: "center", gap: 12 },
  drawerAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center" },
  drawerAvatarText: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  drawerUserName: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  drawerUserRole: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 2, textTransform: "capitalize" },

  // Nav items
  drawerNav: { flex: 1, paddingTop: 8 },
  navItem: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 13, gap: 14 },
  navEmoji: { fontSize: 20, width: 28, textAlign: "center" },
  navLabel: { fontSize: 14, fontWeight: "500", color: "#374151" },
  navDivider: { height: 1, backgroundColor: "#E2E8F0", marginHorizontal: 20, marginVertical: 8 },
  sloganCard: { margin: 16, marginTop: 8, backgroundColor: "#EFF6FF", borderRadius: 12, padding: 16 },
  sloganText: { fontSize: 13, fontWeight: "600", color: "#1d4ed8", lineHeight: 20 },
  sloganSub: { fontSize: 11, color: "#60A5FA", marginTop: 4 },
});
