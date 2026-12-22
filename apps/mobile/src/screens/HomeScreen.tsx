import React, { useEffect, useState, useRef } from "react";
import {
  ScrollView, StyleSheet, View, RefreshControl, TouchableOpacity,
  Text, Animated, Dimensions, TouchableWithoutFeedback, Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

const { width: SW } = Dimensions.get("window");
const DRAWER_W = Math.min(SW * 0.7, 250);
const ACTION_COLS = 3;
const ACTION_GAP = 10;
const ACTION_CARD_W = (SW - 16 * 2 - ACTION_GAP * (ACTION_COLS - 1)) / ACTION_COLS;
const KPI_GAP = 10;
const KPI_CARD_W = (SW - 32 - KPI_GAP) / 2;

// Brand palette — matches web app (sarthi HRMS) and the login/signup screens
const BRAND = "#FF8703";
const BRAND_SOFT = "#FF8703";
const BRAND_LIGHT = "#FFF4E6";
const INK = "#0F1419";
const TEXT_SECONDARY = "#334155";
const TEXT_MUTED = "#64748B";
const BORDER = "#E5E7EB";
const CREAM = "#FAF7F2";
const BRAND_BG = "#FFE8CC";

const TONES = {
  brand:   { bg: BRAND_LIGHT, fg: BRAND },
  warning: { bg: "#FEF3C7",   fg: "#D97706" },
  danger:  { bg: "#FEE2E2",   fg: "#DC2626" },
  success: { bg: "#DCFCE7",   fg: "#16A34A" },
  info:    { bg: "#DBEAFE",   fg: "#2563EB" },
} as const;
type Tone = keyof typeof TONES;

function IconBadge({ name, tone = "brand", size = 36 }: { name: string; tone?: Tone; size?: number }) {
  const t = TONES[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: t.bg, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={name as any} size={size * 0.55} color={t.fg} />
    </View>
  );
}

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

type NavItem = { label: string; screen: string; icon: string; tone: Tone; roles?: string[] };
type NavSection = { title?: string; items: NavItem[] };
const MGMT = ["super_admin", "director", "hr", "hod"];
const NAV_SECTIONS: NavSection[] = [
  { title: "My Work", items: [
    { label: "KRA & Ratings", screen: "KRA",        icon: "trophy-outline",   tone: "brand" },
    { label: "Kaizen",        screen: "Kaizen",     icon: "bulb-outline",     tone: "warning" },
    { label: "Checklists",    screen: "Checklist",  icon: "list-outline",     tone: "info" },
  ]},
  { title: "Team", items: [
    { label: "Employees",    screen: "Employees", icon: "people-outline",       tone: "info",    roles: MGMT },
    { label: "Projects",     screen: "Projects",  icon: "folder-open-outline",  tone: "brand",   roles: MGMT },
    { label: "KRA Team & Insights", screen: "KraHub",      icon: "trending-up-outline",  tone: "success", roles: MGMT },
  ]},
  { title: "Compliance", items: [
    { label: "SOPs",       screen: "SOPs",       icon: "document-text-outline", tone: "info" },
    { label: "Complaints", screen: "Complaints", icon: "alert-circle-outline",  tone: "danger" },
    { label: "Security",   screen: "Security",   icon: "lock-closed-outline",   tone: "danger", roles: ["super_admin", "director", "hr"] },
  ]},
  { title: "Communication", items: [
    { label: "Announcements", screen: "Notices", icon: "megaphone-outline",        tone: "brand" },
    { label: "Chat",          screen: "Chat",    icon: "chatbubble-ellipses-outline", tone: "success" },
  ]},
  { title: "Management", items: [
    { label: "Reports",         screen: "Reports",        icon: "bar-chart-outline",   tone: "info",    roles: MGMT },
    { label: "Training",        screen: "Training",       icon: "school-outline",      tone: "brand",   roles: ["super_admin", "director", "hr"] },
    { label: "Leave Balances",  screen: "LeaveBalances",  icon: "calendar-outline",    tone: "success", roles: ["super_admin", "director", "hr"] },
    { label: "Masters",         screen: "Masters",        icon: "settings-outline",    tone: "info",    roles: ["super_admin", "hr"] },
    { label: "Assignments",     screen: "Assignments",    icon: "git-network-outline", tone: "brand",   roles: ["super_admin", "director", "hr"] },
    { label: "Pending Signups", screen: "PendingSignups", icon: "person-add-outline",  tone: "warning", roles: MGMT },
  ]},
];

const QUICK_COUNT = 4;
const BOTTOM_TAB_SCREENS = ["Notices", "Chat"];
const KPI_SCREENS: Record<string, string[]> = {
  admin: ["Employees", "PendingSignups", "Leaves", "Complaints", "Kaizen", "Tasks"],
  director: ["Employees", "Tasks", "Projects"],
  hod: ["Employees", "Leaves", "Kaizen", "SOPs", "Tasks", "PendingSignups"],
  employee: ["Tasks", "Leaves", "Kaizen", "KRA"],
};
const roleKey = (r: string) => (r === "super_admin" || r === "hr" ? "admin" : r === "director" ? "director" : r === "hod" || r === "sub_hod" ? "hod" : "employee");

function KpiCard({ label, value, icon, progress, onPress }: { label: string; value: number | string; icon: string; tone?: Tone; progress?: number; onPress?: () => void }) {
  return (
    <TouchableOpacity style={s.kpiRow} onPress={onPress} activeOpacity={onPress ? 0.6 : 1}>
      <IconBadge name={icon} tone="brand" size={36} />
      <View style={{ flex: 1 }}>
        <Text style={s.kpiRowLabel} numberOfLines={1}>{label}</Text>
        {progress !== undefined && (
          <View style={[s.kpiTrack, { marginTop: 6 }]}><View style={[s.kpiFill, { width: `${Math.round(progress * 100)}%` }]} /></View>
        )}
      </View>
      <Text style={s.kpiRowValue}>{value}</Text>
      {onPress && <Ionicons name="chevron-forward" size={16} color="#CBD5E1" />}
    </TouchableOpacity>
  );
}

function ViewAllLink({ open, onPress }: { open: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={s.viewAllBtn} activeOpacity={0.7}>
      <Text style={s.viewAll}>{open ? "Show less" : "View all"}</Text>
      <Ionicons name={open ? "chevron-up" : "chevron-forward"} size={14} color={BRAND} />
    </TouchableOpacity>
  );
}

function KpiGrid({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const items = React.Children.toArray(children).filter(Boolean);
  const LIMIT = 4;
  return (
    <>
      <View style={s.kpiList}>{(open ? items : items.slice(0, LIMIT)).map((it, i) => (
        <View key={i} style={i > 0 ? s.kpiRowDivider : undefined}>{it}</View>
      ))}</View>
      {items.length > LIMIT && (
        <View style={{ alignItems: "flex-end", marginTop: -4, marginBottom: 10 }}>
          <ViewAllLink open={open} onPress={() => setOpen(!open)} />
        </View>
      )}
    </>
  );
}

function SectionCard({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={s.cardHeaderRow}>
        <Text style={s.cardTitle}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}


function taskPct(data: DashData) {
  const tk = data.tasks ?? {};
  const total = (tk.pending ?? 0) + (tk.in_progress ?? 0) + (tk.completed ?? 0);
  return total ? (tk.completed ?? 0) / total : 0;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning," : h < 17 ? "Good afternoon," : "Good evening,";
}

function AttentionStrip({ items, nav }: { items: { label: string; count: number; screen: string }[]; nav: any }) {
  const active = items.filter((i) => i.count > 0);
  if (active.length === 0) {
    return (
      <View style={s.attnDone}>
        <Ionicons name="checkmark-circle" size={20} color="#16A34A" />
        <Text style={s.attnDoneText}>All caught up — nothing needs your attention</Text>
      </View>
    );
  }
  return (
    <View style={s.attn}>
      <Text style={s.attnTitle}>Needs your attention</Text>
      <View style={s.attnChips}>
        {active.map((i) => (
          <TouchableOpacity key={i.label} style={s.attnChip} onPress={() => nav.navigate(i.screen)} activeOpacity={0.8}>
            <Text style={s.attnCount}>{i.count}</Text>
            <Text style={s.attnLabel}>{i.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function StackedBar({ title, segments, footer }: { title: string; segments: { label: string; value: number; color: string }[]; footer?: string }) {
  const total = segments.reduce((a, x) => a + x.value, 0);
  return (
    <SectionCard title={title} right={footer ? <Text style={s.insightBadge}>{footer}</Text> : undefined}>
      {total === 0 ? (
        <Text style={s.emptyText}>No data yet</Text>
      ) : (
        <View style={s.stackTrack}>
          {segments.filter((x) => x.value > 0).map((x) => (
            <View key={x.label} style={{ flex: x.value, backgroundColor: x.color }} />
          ))}
        </View>
      )}
      <View style={s.legendRow}>
        {segments.map((x) => (
          <View key={x.label} style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: x.color }]} />
            <Text style={s.legendText}>{x.label} <Text style={{ fontWeight: "800", color: INK }}>{x.value}</Text></Text>
          </View>
        ))}
      </View>
    </SectionCard>
  );
}

function TaskProgress({ data }: { data: DashData }) {
  const tk = data.tasks ?? {};
  const pending = tk.pending ?? 0, prog = tk.in_progress ?? 0, done = tk.completed ?? 0;
  const total = pending + prog + done;
  const pct = Math.round(taskPct(data) * 100);
  return (
    <View style={s.hero}>
      <View style={s.heroDecoA} /><View style={s.heroDecoB} />
      <View style={s.heroTop}>
        <View>
          <Text style={s.heroLabel}>Task completion</Text>
          <Text style={s.heroPct}>{total ? `${pct}%` : "—"}</Text>
        </View>
        <View style={s.heroIcon}><Ionicons name="checkmark-done" size={24} color={BRAND} /></View>
      </View>
      <View style={s.heroTrack}>
        {total > 0 && (
          <>
            <View style={{ flex: Math.max(done, 0.0001), backgroundColor: BRAND }} />
            <View style={{ flex: Math.max(prog, 0.0001), backgroundColor: "#FFC266" }} />
            <View style={{ flex: Math.max(pending, 0.0001), backgroundColor: "#E5E7EB" }} />
          </>
        )}
      </View>
      <View style={s.heroTiles}>
        {([["Completed", done], ["In progress", prog], ["Pending", pending]] as [string, number][]).map(([l, v]) => (
          <View key={l} style={s.heroTile}>
            <Text style={s.heroTileNum}>{v}</Text>
            <Text style={s.heroTileLabel}>{l}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function TrendChart({ rows: raw }: { rows: NonNullable<DashData["kpiTrend"]> }) {
  const rows = [...raw].reverse();
  const vals = rows.flatMap((r) => [Number(r._avg?.selfRating ?? 0), Number(r._avg?.hodRating ?? 0)]);
  const max = Math.max(5, ...vals);
  return (
    <SectionCard title="KPI Trend" right={<Text style={s.insightBadge}>Last 6 months</Text>}>
      {rows.length === 0 ? (
        <Text style={s.emptyText}>No ratings yet</Text>
      ) : (
        <View style={s.chartRow}>
          {rows.map((r) => (
            <View key={r.ratingMonth} style={s.chartCol}>
              <View style={s.chartBars}>
                <View style={{ alignItems: "center", justifyContent: "flex-end" }}>
                  <Text style={s.chartVal}>{Number(r._avg?.selfRating ?? 0).toFixed(1)}</Text>
                  <View style={[s.chartBar, { height: Math.max(4, (Number(r._avg?.selfRating ?? 0) / max) * 80), backgroundColor: "#FDBA74" }]} />
                </View>
                <View style={{ alignItems: "center", justifyContent: "flex-end" }}>
                  <Text style={s.chartVal}>{Number(r._avg?.hodRating ?? 0).toFixed(1)}</Text>
                  <View style={[s.chartBar, { height: Math.max(4, (Number(r._avg?.hodRating ?? 0) / max) * 80), backgroundColor: BRAND }]} />
                </View>
              </View>
              <Text style={s.chartLabel}>{r.ratingMonth.slice(-5)}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={s.legendRow}>
        <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: "#FDBA74" }]} /><Text style={s.legendText}>Self</Text></View>
        <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: BRAND }]} /><Text style={s.legendText}>HOD</Text></View>
      </View>
    </SectionCard>
  );
}

function LeaveBalance({ balance }: { balance: { casual: number; sick: number; earned: number } }) {
  const items: [string, number][] = [["Casual", Number(balance.casual)], ["Sick", Number(balance.sick)], ["Earned", Number(balance.earned)]];
  const max = Math.max(1, ...items.map((i) => i[1]));
  return (
    <SectionCard title="Leave Balance">
      <View style={s.leaveRow}>
        {items.map(([label, val]) => (
          <View key={label} style={s.leaveCell}>
            <View style={s.leaveCircle}>
              <View style={[s.leaveFill, { height: `${Math.max(12, (val / max) * 100)}%` }]} />
              <Text style={s.leaveNum}>{Math.round(val)}</Text>
            </View>
            <Text style={s.leaveType}>{label}</Text>
            
          </View>
        ))}
      </View>
    </SectionCard>
  );
}

function AdminDashboard({ data, nav }: { data: DashData; nav: any }) {
  return (
    <>
      <Text style={s.dashTitle}>Admin Dashboard</Text>
      <Text style={s.dashSub}>Overview of all HR operations</Text>
      <KpiGrid>
        <KpiCard label="Active Employees" icon="people-outline" tone="info" value={data.totalEmployees ?? 0} onPress={() => nav.navigate("Employees")} />
        <KpiCard label="Pending Signups" icon="person-add-outline" tone="warning" value={data.pendingSignups ?? 0} onPress={() => nav.navigate("PendingSignups")} />
        <KpiCard label="Open Leaves" icon="calendar-outline" tone="info" value={data.openLeaves ?? 0} onPress={() => nav.navigate("Leaves")} />
        <KpiCard label="Open Complaints" icon="alert-circle-outline" tone="danger" value={data.openComplaints ?? 0} onPress={() => nav.navigate("Complaints")} />
        <KpiCard label="Kaizen This Month" icon="bulb-outline" tone="brand" value={data.kaizenThisMonth ?? 0} onPress={() => nav.navigate("Kaizen")} />
        <KpiCard label="Tasks Pending" icon="time-outline" tone="warning" value={data.tasks?.pending ?? 0} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="In Progress" icon="sync-outline" tone="info" value={data.tasks?.in_progress ?? 0} onPress={() => nav.navigate("Tasks")} />
      </KpiGrid>
    </>
  );
}

function DirectorDashboard({ data, nav }: { data: DashData; nav: any }) {
  return (
    <>
      <Text style={s.dashTitle}>Director Dashboard</Text>
      <Text style={s.dashSub}>Company-wide performance overview</Text>
      <KpiGrid>
        <KpiCard label="Total Employees" icon="people-outline" tone="info" value={data.employees ?? 0} onPress={() => nav.navigate("Employees")} />
        <KpiCard label="HODs" icon="business-outline" tone="brand" value={data.hodCount ?? 0} />
        <KpiCard label="Tasks Pending" icon="time-outline" tone="warning" value={data.tasks?.pending ?? 0} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="Tasks Completed" icon="checkmark-done-outline" tone="success" progress={taskPct(data)} value={data.tasks?.completed ?? 0} />
        <KpiCard label="Projects Active" icon="folder-open-outline" tone="info" value={data.projects?.in_progress ?? 0} onPress={() => nav.navigate("Projects")} />
        <KpiCard label="Projects Done" icon="archive-outline" tone="success" value={data.projects?.completed ?? 0} />
      </KpiGrid>
    </>
  );
}

function HodDashboard({ data, nav }: { data: DashData; nav: any }) {
  return (
    <>
      <Text style={s.dashTitle}>HOD Dashboard</Text>
      <Text style={s.dashSub}>Your team at a glance</Text>
      <KpiGrid>
        <KpiCard label="Team Size" icon="people-outline" tone="info" value={data.teamSize ?? 0} onPress={() => nav.navigate("Employees")} />
        <KpiCard label="Pending Leaves" icon="calendar-outline" tone="warning" value={data.pendingLeaves ?? 0} onPress={() => nav.navigate("Leaves")} />
        <KpiCard label="Pending Kaizens" icon="bulb-outline" tone="brand" value={data.pendingKaizens ?? 0} onPress={() => nav.navigate("Kaizen")} />
        <KpiCard label="SOPs Pending" icon="document-text-outline" tone="warning" value={data.sopsPending ?? 0} onPress={() => nav.navigate("SOPs")} />
        <KpiCard label="Tasks Pending" icon="time-outline" tone="warning" value={data.tasks?.pending ?? 0} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="In Progress" icon="sync-outline" tone="info" value={data.tasks?.in_progress ?? 0} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="Completed" icon="checkmark-done-outline" tone="success" progress={taskPct(data)} value={data.tasks?.completed ?? 0} />
        {(data.pendingSignups ?? 0) > 0 && (
          <KpiCard label="Pending Signups" icon="person-add-outline" tone="warning" value={data.pendingSignups!} onPress={() => nav.navigate("PendingSignups")} />
        )}
      </KpiGrid>
    </>
  );
}

const BIG_ACTIONS: { label: string; hint: string; screen: string; icon: string; color: string }[] = [
  { label: "Attendance", hint: "Hazri", screen: "Attendance", icon: "finger-print-outline", color: "#0EA5E9" },
  { label: "Leave", hint: "Chhutti", screen: "Leaves", icon: "calendar-outline", color: "#F59E0B" },
  { label: "My Tasks", hint: "Mere kaam", screen: "Tasks", icon: "checkbox-outline", color: "#10B981" },
  { label: "Notices", hint: "Suchna", screen: "Notices", icon: "megaphone-outline", color: "#8B5CF6" },
  { label: "Chat", hint: "Baat-cheet", screen: "Chat", icon: "chatbubble-ellipses-outline", color: "#EC4899" },
  { label: "My KRA", hint: "Meri KRA", screen: "KRA", icon: "trending-up-outline", color: "#FF8703" },
];

/** Large, simple buttons for the most common employee tasks. */
function BigActions({ nav }: { nav: any }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginBottom: 8 }}>
      {BIG_ACTIONS.map((a) => (
        <TouchableOpacity
          key={a.screen}
          activeOpacity={0.8}
          onPress={() => nav.navigate(a.screen)}
          accessibilityRole="button"
          accessibilityLabel={`${a.label} (${a.hint})`}
          style={{ width: "48%", minHeight: 112, marginBottom: 12, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB", alignItems: "center", justifyContent: "center", paddingVertical: 14 }}
        >
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: a.color + "22", alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
            <Ionicons name={a.icon as any} size={30} color={a.color} />
          </View>
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#111827" }}>{a.label}</Text>
          <Text style={{ fontSize: 14, color: "#6B7280", marginTop: 2 }}>{a.hint}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function EmployeeDashboard({ data, nav }: { data: DashData; nav: any }) {
  return (
    <>
      <BigActions nav={nav} />
      <Text style={s.dashTitle}>My Dashboard</Text>
      <Text style={s.dashSub}>Your work summary</Text>
      <KpiGrid>
        <KpiCard label="My Open Tasks" icon="checkbox-outline" tone="info" value={(data.tasks?.pending ?? 0) + (data.tasks?.in_progress ?? 0)} onPress={() => nav.navigate("Tasks")} />
        <KpiCard label="Pending Leaves" icon="calendar-outline" tone="warning" value={data.pendingLeaves ?? 0} onPress={() => nav.navigate("Leaves")} />
        <KpiCard label="Kaizens Submitted" icon="bulb-outline" tone="brand" value={data.kaizenCount ?? 0} onPress={() => nav.navigate("Kaizen")} />
        <KpiCard label="Tasks Done" icon="checkmark-done-outline" tone="success" progress={taskPct(data)} value={data.tasks?.completed ?? 0} />
      </KpiGrid>
      {(data.currentMonthRatings ?? []).length > 0 && (
        <SectionCard
          title="This Month's KRA"
          right={
            <TouchableOpacity onPress={() => nav.navigate("KRA")}>
              <Text style={s.viewAll}>View all →</Text>
            </TouchableOpacity>
          }
        >
          {(data.currentMonthRatings ?? []).map((r, i) => (
            <View key={i} style={s.kraRow}>
              <Text style={s.kraPoint} numberOfLines={1}>{r.kraPoint?.pointText}</Text>
              <View style={s.kraScores}>
                <Text style={s.kraScore}>Self: <Text style={s.kraScoreVal}>{r.selfRating ?? "—"}</Text></Text>
                <Text style={s.kraScore}>HOD: <Text style={s.kraScoreVal}>{r.hodRating ?? "—"}</Text></Text>
              </View>
            </View>
          ))}
        </SectionCard>
      )}
    </>
  );
}

export default function HomeScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  const [data, setData] = useState<DashData>({});
  const [refreshing, setRefreshing] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerX = useRef(new Animated.Value(-DRAWER_W)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  async function load() {
    try { const d = await api<DashData>("/dashboard"); setData(d); setLoadErr(null); } catch (e) { setLoadErr((e as Error).message || "Could not load dashboard"); }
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
  const sectionsAll = NAV_SECTIONS
    .map((sec) => ({ ...sec, items: sec.items.filter((i) => !i.roles || i.roles.includes(role)) }))
    .filter((sec) => sec.items.length > 0);
  const attention =
    role === "super_admin" || role === "hr"
      ? [
          { label: "Open leaves", count: data.openLeaves ?? 0, screen: "Leaves" },
          { label: "Pending signups", count: data.pendingSignups ?? 0, screen: "PendingSignups" },
          { label: "Complaints", count: data.openComplaints ?? 0, screen: "Complaints" },
        ]
      : role === "hod"
      ? [
          { label: "Leaves", count: data.pendingLeaves ?? 0, screen: "Leaves" },
          { label: "Kaizens", count: data.pendingKaizens ?? 0, screen: "Kaizen" },
          { label: "SOPs", count: data.sopsPending ?? 0, screen: "SOPs" },
          { label: "Signups", count: data.pendingSignups ?? 0, screen: "PendingSignups" },
        ]
      : role === "director"
      ? [{ label: "Tasks pending", count: data.tasks?.pending ?? 0, screen: "Tasks" }]
      : [
          { label: "Leaves pending", count: data.pendingLeaves ?? 0, screen: "Leaves" },
          { label: "Tasks pending", count: data.tasks?.pending ?? 0, screen: "Tasks" },
        ];
  // Screens already linked from the KPI list on this role's dashboard — never repeat them elsewhere
  const kpiScreens = new Set(KPI_SCREENS[roleKey(role)]);
  const seen = new Set<string>();
  const available = sectionsAll.flatMap((sec) => sec.items).filter((i) => {
    if (i.screen === "Main" || BOTTOM_TAB_SCREENS.includes(i.screen) || kpiScreens.has(i.screen) || seen.has(i.screen)) return false;
    seen.add(i.screen);
    return true;
  });
  const quickActions = available.slice(0, QUICK_COUNT);
  const drawerLabels = new Set(available.slice(QUICK_COUNT).map((i) => i.label));
  const sections = sectionsAll
    .map((sec) => ({ ...sec, items: sec.items.filter((i) => drawerLabels.has(i.label)) }))
    .filter((sec) => sec.items.length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: "#FAF7F2" }}>
      {/* Top bar: fixed above the scroll area, always visible */}
      <View style={s.topBar}>
        <TouchableOpacity onPress={openDrawer} style={s.menuBtn}>
          <View style={s.menuLine} />
          <View style={s.menuLine} />
          <View style={s.menuLine} />
        </TouchableOpacity>
        <View style={{ alignItems: "center" }}>
          <View style={s.logoRow}>
            <Text style={s.logoBlack}>Sarthi </Text>
            <Text style={s.logoOrange}>HRMS</Text>
          </View>
          <Text style={s.logoSub}>SRJ STEEL GROUP</Text>
        </View>
        <TouchableOpacity style={s.avatarCircle} onPress={() => navigation.navigate("Profile")} activeOpacity={0.7}>
          <Text style={s.avatarText}>{(user?.name ?? "U")[0].toUpperCase()}</Text>
        </TouchableOpacity>
      </View>

      {/* Main scroll content */}
      <ScrollView
        style={s.root}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={BRAND} />}
      >
        {loadErr && (
          <Text style={{ margin: 12, padding: 12, borderRadius: 10, backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: 14 }}>
            Dashboard load nahi hua: {loadErr}. Neeche kheench kar dobara try karein.
          </Text>
        )}
        {/* Greeting */}
        <View style={s.greet}>
          <View style={{ flex: 1 }}>
          <Text style={s.greetSub}>{greeting()}</Text>
          <Text style={s.greetName}>{user?.name ?? "User"}</Text>
          <View style={s.greetRolePill}>
            <Text style={s.greetRole}>{role.replace(/_/g, " ")}</Text>
          </View>
          </View>
          <View style={s.greetDateBox}><Ionicons name="calendar-outline" size={14} color={BRAND} /><Text style={s.greetDate}>{new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</Text></View>
        </View>

        <View style={[s.section, { marginBottom: 0 }]}>
          <AttentionStrip nav={navigation} items={attention} />
        </View>

        {/* Role-based KPI dashboard */}
        <View style={s.section}>
          {(role === "super_admin" || role === "hr") && <AdminDashboard data={data} nav={navigation} />}
          {role === "director" && <DirectorDashboard data={data} nav={navigation} />}
          {(role === "hod" || role === "sub_hod") && <HodDashboard data={data} nav={navigation} />}
          {!["super_admin","hr","director","hod","sub_hod"].includes(role) && <EmployeeDashboard data={data} nav={navigation} />}
        </View>

        <View style={s.section}>
          <TaskProgress data={data} />
          {role === "director" && (
            <StackedBar
              title="Projects"
              segments={[
                { label: "Active", value: data.projects?.in_progress ?? 0, color: "#FDBA74" },
                { label: "Done", value: data.projects?.completed ?? 0, color: BRAND },
              ]}
            />
          )}
          {role === "director" && <TrendChart rows={data.kpiTrend ?? []} />}
          {!["super_admin", "hr", "director", "hod", "sub_hod"].includes(role) && data.leaveBalance && (
            <LeaveBalance balance={data.leaveBalance} />
          )}
        </View>

        {/* Birthday card */}
        {(data.birthdays ?? []).length > 0 && (
          <View style={[s.card, { marginHorizontal: 16, marginTop: 0 }]}>
            <View style={s.bdayHeader}>
              <View style={s.bdayHeaderIcon}><Ionicons name="gift" size={16} color={BRAND} /></View>
              <Text style={[s.cardTitle, { marginBottom: 0 }]}>Upcoming Birthdays</Text>
            </View>
            {(data.birthdays ?? []).map((b, i) => (
              <View key={i} style={s.birthdayRow}>
                <View style={s.bdayAvatar}><Text style={s.bdayAvatarText}>{b.name[0]?.toUpperCase()}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.birthdayName}>{b.name}</Text>
                  <Text style={s.birthdayDate}>{new Date(b.dob).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</Text>
                </View>
                <View style={[s.bdayPill, b.daysLeft === 0 && { backgroundColor: BRAND }]}>
                  <Text style={[s.bdayPillText, b.daysLeft === 0 && { color: "#fff" }]}>
                    {b.daysLeft === 0 ? "Today!" : `in ${b.daysLeft} day${b.daysLeft === 1 ? "" : "s"}`}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Quick Actions grid */}
        <View style={s.sectionHeaderRow}>
          <Text style={s.sectionTitle}>Quick Actions</Text>
        </View>
        <View style={s.grid}>
          {quickActions.map((a) => (
            <TouchableOpacity key={a.label} style={s.actionRow} onPress={() => navTo(a.screen)} activeOpacity={0.7}>
              <IconBadge name={a.icon} tone="brand" size={34} />
              <Text style={s.actionLabel}>{a.label}</Text>
              <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ height: 80 }} />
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
          <View style={s.drawerLogoBox}>
            <Text style={s.drawerLogoBoxText}>SRJ</Text>
          </View>
          <View style={s.drawerLogoRow}>
            <Text style={s.drawerLogoBlack}>Sarthi </Text>
            <Text style={s.drawerLogoOrange}>HRMS</Text>
          </View>
          <Text style={s.drawerLogoSub}>SRJ STEEL GROUP</Text>

          <View style={s.drawerUser}>
            <View style={s.drawerAvatar}>
              <Text style={s.drawerAvatarText}>{(user?.name ?? "U")[0].toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.drawerUserName} numberOfLines={1}>{user?.name}</Text>
              <Text style={s.drawerUserRole}>{role.replace(/_/g, " ")}</Text>
            </View>
          </View>
        </View>

        {/* Nav items */}
        <ScrollView style={s.drawerNav} showsVerticalScrollIndicator={false}>
          {sections.map((sec, si) => (
            <View key={si}>
              {si > 0 && <View style={s.navDivider} />}
              {sec.items.map((item) => (
                <TouchableOpacity key={item.label} style={s.navItem} onPress={() => navTo(item.screen)}>
                  <IconBadge name={item.icon} tone="brand" size={30} />
                  <Text style={s.navLabel}>{item.label}</Text>
                  <Ionicons name="chevron-forward" size={16} color="#CBD5E1" />
                </TouchableOpacity>
              ))}
            </View>
          ))}

          {/* Divider + Logout */}
          <View style={s.navDivider} />
          <TouchableOpacity style={s.navItem} onPress={() => { closeDrawer(); setTimeout(() => signOut(), 250); }}>
            <IconBadge name="log-out-outline" tone="danger" size={30} />
            <Text style={[s.navLabel, { color: "#DC2626" }]}>Logout</Text>
          </TouchableOpacity>

        </ScrollView>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },

  // Top bar
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: Platform.OS === "web" ? 16 : 46, paddingHorizontal: 16, paddingBottom: 22, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: BORDER, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  menuBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#F4F4F5", alignItems: "center", justifyContent: "center", gap: 4 },
  menuLine: { width: 18, height: 2, backgroundColor: INK, borderRadius: 2 },
  logoRow: { flexDirection: "row", alignItems: "baseline" },
  logoBlack: { fontSize: 18, fontWeight: "800", color: INK },
  logoOrange: { fontSize: 18, fontWeight: "800", color: BRAND },
  logoSub: { fontSize: 8.5, fontWeight: "700", letterSpacing: 1.6, color: TEXT_MUTED, marginTop: 1 },
  avatarCircle: { width: 40, height: 40, borderRadius: 12, backgroundColor: BRAND, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontWeight: "800", fontSize: 16 },

  // Greeting
  greet: { marginHorizontal: 16, marginTop: 16, marginBottom: 18, padding: 16, borderRadius: 18, backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", justifyContent: "space-between", shadowColor: "#0F1419", shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  greetSub: { fontSize: 13, color: TEXT_MUTED },
  greetName: { fontSize: 20, fontWeight: "800", color: INK, marginTop: 2 },
  greetRolePill: { alignSelf: "flex-start", marginTop: 8, backgroundColor: BRAND_LIGHT, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  greetRole: { fontSize: 11.5, color: BRAND, fontWeight: "700", textTransform: "capitalize" },
  greetDate: { fontSize: 12, color: BRAND, fontWeight: "700" },
  greetDateBox: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: BRAND_LIGHT, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },

  // Dashboard
  section: { paddingHorizontal: 16, marginBottom: 16 },
  dashTitle: { fontSize: 18, fontWeight: "800", color: INK, marginBottom: 2, borderLeftWidth: 4, borderLeftColor: INK, paddingLeft: 10 },
  dashSub: { fontSize: 13, color: TEXT_MUTED, marginBottom: 14, paddingLeft: 14 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: KPI_GAP, marginBottom: 14 },
  kpiCard: {
    width: "48.5%", gap: 10,
    backgroundColor: "#FFFFFF", borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: BORDER, borderLeftWidth: 4, borderLeftColor: BRAND,
    shadowColor: "#0F1419", shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },


  hero: { backgroundColor: "#FFFFFF", borderRadius: 20, padding: 18, marginBottom: 14, overflow: "hidden", borderWidth: 1, borderColor: BORDER },
  heroDecoA: { display: "none" },
  heroDecoB: { display: "none" },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroLabel: { fontSize: 13, color: TEXT_SECONDARY, fontWeight: "600" },
  heroPct: { fontSize: 40, fontWeight: "800", color: INK, lineHeight: 46 },
  heroIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: BRAND_LIGHT, alignItems: "center", justifyContent: "center" },
  heroTrack: { flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden", backgroundColor: "#F1F1F3", marginTop: 12 },
  heroTiles: { flexDirection: "row", gap: 8, marginTop: 14 },
  heroTile: { flex: 1, backgroundColor: "#F7F7F8", borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  heroTileNum: { fontSize: 20, fontWeight: "800", color: INK },
  heroTileLabel: { fontSize: 11, color: TEXT_SECONDARY, fontWeight: "600", marginTop: 1 },
  bdayHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  bdayHeaderIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: BRAND_LIGHT, alignItems: "center", justifyContent: "center" },
  bdayAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: BRAND_LIGHT, alignItems: "center", justifyContent: "center" },
  bdayAvatarText: { color: BRAND, fontWeight: "800", fontSize: 15 },
  bdayPill: { backgroundColor: BRAND_LIGHT, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  bdayPillText: { fontSize: 11.5, fontWeight: "700", color: BRAND },
  kpiList: { backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: BORDER, marginBottom: 14, overflow: "hidden", shadowColor: "#0F1419", shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  kpiRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  kpiRowDivider: { borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  kpiRowLabel: { fontSize: 14, fontWeight: "600", color: TEXT_SECONDARY },
  kpiRowValue: { fontSize: 20, fontWeight: "800", color: INK, minWidth: 28, textAlign: "right" },
  kpiTrack: { height: 5, borderRadius: 3, backgroundColor: "#F1F5F9", overflow: "hidden", marginTop: 2 },
  kpiFill: { height: 5, borderRadius: 3, backgroundColor: BRAND },
  attn: { backgroundColor: BRAND_LIGHT, borderRadius: 16, padding: 14 },
  attnTitle: { color: INK, fontSize: 13, fontWeight: "800", marginBottom: 10 },
  attnChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  attnChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FFFFFF", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  attnCount: { color: BRAND, fontSize: 15, fontWeight: "800" },
  attnLabel: { color: TEXT_SECONDARY, fontSize: 12, fontWeight: "600" },
  attnDone: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#F0FDF4", borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#BBF7D0" },
  attnDoneText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#166534" },
  insightBadge: { fontSize: 11.5, fontWeight: "700", color: BRAND, backgroundColor: BRAND_LIGHT, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, overflow: "hidden" },
  emptyText: { fontSize: 13, color: TEXT_MUTED, paddingVertical: 10 },
  stackTrack: { flexDirection: "row", height: 14, borderRadius: 7, overflow: "hidden", backgroundColor: "#F1F5F9" },
  legendRow: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 12 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { fontSize: 12, color: TEXT_SECONDARY },
  chartRow: { flexDirection: "row", justifyContent: "space-around", alignItems: "flex-end", height: 135, paddingTop: 6, borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  chartCol: { alignItems: "center", gap: 6 },
  chartBars: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 108 },
  chartVal: { fontSize: 9, fontWeight: "700", color: TEXT_MUTED, marginBottom: 2 },
  chartBar: { width: 14, borderRadius: 4 },
  chartLabel: { fontSize: 10.5, color: TEXT_MUTED },
  leaveCircle: { width: 68, height: 68, borderRadius: 34, borderWidth: 3, borderColor: "#FDBA74", backgroundColor: BRAND_LIGHT, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  leaveFill: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#FDBA74", opacity: 0.55 },
  leaveTrack: { width: 56, height: 5, borderRadius: 3, backgroundColor: "#F1F5F9", overflow: "hidden", marginTop: 8 },
  kpiValue: { fontSize: 28, fontWeight: "800", color: INK, lineHeight: 32 },
  kpiLabel: { fontSize: 12.5, fontWeight: "600", color: TEXT_SECONDARY, marginTop: -6 },

  card: { backgroundColor: "#FFFFFF", borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1.5, borderColor: BORDER },
  cardTitle: { fontSize: 14.5, fontWeight: "800", color: INK, marginBottom: 10 },
  cardHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  viewAll: { fontSize: 13, color: BRAND, fontWeight: "700" },
  tableRow: { flexDirection: "row", paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  tableCell: { flex: 1, fontSize: 13, color: TEXT_SECONDARY },
  leaveRow: { flexDirection: "row", justifyContent: "space-around", paddingVertical: 8 },
  leaveCell: { alignItems: "center" },
  leaveNum: { fontSize: 22, fontWeight: "800", color: BRAND },
  leaveType: { fontSize: 13, color: TEXT_MUTED, marginTop: 6 },
  kraRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 9, borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  kraPoint: { flex: 1, fontSize: 13, color: TEXT_SECONDARY, marginRight: 8 },
  kraScores: { flexDirection: "row", gap: 12 },
  kraScore: { fontSize: 13, color: TEXT_MUTED },
  kraScoreVal: { fontWeight: "700", color: INK },
  birthdayRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  birthdayName: { fontSize: 14, fontWeight: "700", color: INK },
  birthdayDate: { fontSize: 12, color: TEXT_MUTED, marginTop: 1 },
  birthdayDays: { fontSize: 12, fontWeight: "700", color: TEXT_MUTED, textAlign: "right" },

  // Quick actions grid
  sectionHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingRight: 16, marginTop: 8, marginBottom: 10 },
  viewAllBtn: { flexDirection: "row", alignItems: "center", gap: 2 },
  sectionTitle: { fontSize: 15.5, fontWeight: "800", color: INK, marginLeft: 16, paddingLeft: 10, borderLeftWidth: 4, borderLeftColor: INK },
  grid: { paddingHorizontal: 16, gap: 10 },
  actionRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "#FFFFFF", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14,
    borderWidth: 1, borderColor: BORDER, borderLeftWidth: 1,
    shadowColor: "#0F1419", shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1,
  },
  actionLabel: { flex: 1, fontSize: 14.5, fontWeight: "700", color: INK },

  // Drawer
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "#000" },
  drawer: { position: "absolute", top: 0, bottom: 0, left: 0, width: DRAWER_W, backgroundColor: "#FFFFFF", shadowColor: "#000", shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 20 },
  drawerHeader: { backgroundColor: CREAM, paddingTop: Platform.OS === "web" ? 20 : 48, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: BORDER },
  drawerLogoBox: { width: 42, height: 42, borderRadius: 12, backgroundColor: BRAND, alignItems: "center", justifyContent: "center", marginBottom: 10, shadowColor: BRAND, shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  drawerLogoBoxText: { color: "#fff", fontWeight: "800", fontSize: 14, letterSpacing: 0.5 },
  drawerLogoRow: { flexDirection: "row", alignItems: "baseline" },
  drawerLogoBlack: { fontSize: 18, fontWeight: "800", color: INK },
  drawerLogoOrange: { fontSize: 18, fontWeight: "800", color: BRAND },
  drawerLogoSub: { fontSize: 9, fontWeight: "700", letterSpacing: 1.6, color: TEXT_MUTED, marginTop: 1, marginBottom: 16 },
  drawerUser: { flexDirection: "row", alignItems: "center", gap: 12 },
  drawerAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: BRAND, alignItems: "center", justifyContent: "center" },
  drawerAvatarText: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  drawerUserName: { color: INK, fontWeight: "700", fontSize: 15 },
  drawerUserRole: { color: TEXT_MUTED, fontSize: 12, marginTop: 2, textTransform: "capitalize" },

  // Nav items
  drawerNav: { flex: 1, paddingTop: 8 },
  navSectionTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 1.2, color: TEXT_MUTED, paddingHorizontal: 16, marginTop: 10, marginBottom: 2 },
  navItem: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 5 },
  navLabel: { flex: 1, fontSize: 13.5, fontWeight: "600", color: INK },
  navDivider: { height: 1, backgroundColor: BORDER, marginHorizontal: 20, marginVertical: 8 },
});
