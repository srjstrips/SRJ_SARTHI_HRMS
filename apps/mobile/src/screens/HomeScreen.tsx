import React, { useEffect, useState, useRef } from "react";
import {
  ScrollView, StyleSheet, View, RefreshControl, TouchableOpacity,
  Text, Animated, TouchableWithoutFeedback, Platform, Image,
} from "react-native";
// SARTHI wordmark (SARTHI icon pack, dark text) — 889×210
const SARTHI_LOGO = require("../../assets/sarthi-logo.png");
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

// ── Design tokens (from the Sarthi HRMS Pro mobile design) ──────────────────
const ORANGE = "#C2410C";
const AMBER = "#F59E0B";
const ORANGE_SOFT = "#FFF1E6";
const BG = "#FBF8F3";
const CARD = "#FFFFFF";
const TEXT = "#1F2933";
const MUTED = "#57534E";
const LINE = "#E7E1D8";
const DANGER = "#B91C1C";
const DANGER_BG = "#FEE2E2";
const TRACK = "#F1EBE2";
const R = 16;
const R_SM = 12;
const TAP = 48;
const DRAWER_OFF = -340;

const SHADOW = {
  shadowColor: "#1F2933", shadowOpacity: 0.07, shadowRadius: 14,
  shadowOffset: { width: 0, height: 5 }, elevation: 3,
} as const;

// Orange → amber gradient: real CSS gradient on web, solid + soft glow on native.
const GRADIENT: any = {};

interface DashData {
  totalEmployees?: number;
  pendingSignups?: number;
  canApproveSignups?: boolean;
  pendingSignupList?: { id: number; name: string; username: string; designation: string | null; createdAt: string; department?: { name: string } | null }[];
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

type NavItem = { label: string; screen: string; icon: string; roles?: string[] };
const MGMT = ["super_admin", "director", "hr", "hod"];
const TOP = ["super_admin", "director", "hr"];
const NAV_ITEMS: NavItem[] = [
  { label: "KRA & Ratings", screen: "KRA", icon: "ribbon-outline" },
  { label: "Kaizen", screen: "Kaizen", icon: "bulb-outline" },
  { label: "Checklists", screen: "Checklist", icon: "checkbox-outline" },
  { label: "Employees", screen: "Employees", icon: "people-outline", roles: MGMT },
  { label: "Projects", screen: "Projects", icon: "folder-outline", roles: MGMT },
  { label: "KRA Team & Insights", screen: "KraHub", icon: "trending-up-outline", roles: MGMT },
  { label: "SOPs", screen: "SOPs", icon: "document-text-outline" },
  { label: "Complaints", screen: "Complaints", icon: "alert-circle-outline" },
  { label: "Security", screen: "Security", icon: "lock-closed-outline", roles: TOP },
  { label: "Reports", screen: "Reports", icon: "bar-chart-outline", roles: MGMT },
  { label: "Training", screen: "Training", icon: "school-outline", roles: TOP },
  { label: "Leave Balances", screen: "LeaveBalances", icon: "calendar-outline", roles: TOP },
  { label: "Masters", screen: "Masters", icon: "settings-outline", roles: ["super_admin", "hr"] },
  { label: "Assignments", screen: "Assignments", icon: "git-network-outline", roles: TOP },
  // shown to Super admin and to the approvers Super admin assigned (see canApproveSignups)
  { label: "Pending Signups", screen: "PendingSignups", icon: "person-add-outline" },
];

// Side menu: every page this role can open, in simple groups (same pages as web sidebar / More).
const DRAWER_GROUPS: { title: string; items: NavItem[] }[] = [
  { title: "Daily", items: [
    { label: "Leave", screen: "Leaves", icon: "calendar-outline" },
    { label: "Tasks", screen: "Tasks", icon: "checkbox-outline" },
    { label: "Explore", screen: "Notices", icon: "compass-outline" },
    { label: "Chat", screen: "Chat", icon: "chatbubble-ellipses-outline" },
    { label: "My Files", screen: "Files", icon: "folder-open-outline" },
  ] },
  { title: "Plant work", items: [
    { label: "Checklists", screen: "Checklist", icon: "list-outline" },
    { label: "SOPs", screen: "SOPs", icon: "document-text-outline" },
    { label: "Kaizen ideas", screen: "Kaizen", icon: "bulb-outline" },
    { label: "Complaints", screen: "Complaints", icon: "alert-circle-outline" },
  ] },
  { title: "Performance", items: [
    { label: "My KRA", screen: "KRA", icon: "ribbon-outline" },
    { label: "KRA team & insights", screen: "KraHub", icon: "trending-up-outline", roles: MGMT },
  ] },
  { title: "Team", items: [
    { label: "Employees", screen: "Employees", icon: "people-outline", roles: MGMT },
    { label: "Projects", screen: "Projects", icon: "folder-outline", roles: MGMT },
    { label: "Reports", screen: "Reports", icon: "bar-chart-outline", roles: MGMT },
    { label: "Pending signups", screen: "PendingSignups", icon: "person-add-outline" },
  ] },
  { title: "Admin", items: [
    { label: "Leave balances", screen: "LeaveBalances", icon: "calendar-number-outline", roles: TOP },
    { label: "Training", screen: "Training", icon: "school-outline", roles: TOP },
    { label: "Assignments", screen: "Assignments", icon: "git-network-outline", roles: TOP },
    { label: "Masters", screen: "Masters", icon: "settings-outline", roles: ["super_admin", "hr"] },
    { label: "Signup approvers", screen: "SignupApprovers", icon: "shield-checkmark-outline", roles: ["super_admin"] },
    { label: "Leave approvers", screen: "LeaveApprovers", icon: "calendar-number-outline", roles: ["super_admin"] },
    { label: "Chat admin", screen: "ChatAdmin", icon: "chatbubbles-outline", roles: TOP },
    { label: "Security", screen: "Security", icon: "lock-closed-outline", roles: TOP },
  ] },
  { title: "Account", items: [
    { label: "My profile", screen: "Profile", icon: "person-circle-outline" },
  ] },
];

const BOTTOM_TAB_SCREENS = ["Notices", "Chat"];
const EMPLOYEE_QUICK = ["Checklist", "SOPs", "Complaints"];
const KPI_SCREENS: Record<string, string[]> = {
  admin: ["Employees", "PendingSignups", "Leaves", "Complaints", "Kaizen", "Tasks"],
  director: ["Employees", "Tasks", "Projects"],
  hod: ["Employees", "Leaves", "Kaizen", "SOPs", "Tasks", "PendingSignups"],
  employee: ["Tasks", "Leaves", "Kaizen", "KRA"],
};
const roleKey = (r: string) => (r === "super_admin" || r === "hr" ? "admin" : r === "director" ? "director" : r === "hod" || r === "sub_hod" ? "hod" : "employee");

type Kpi = { label: string; value: number | string; icon: string; screen?: string; alert?: boolean };

function kpisFor(role: string, d: DashData): Kpi[] {
  const tk = d.tasks ?? {};
  switch (roleKey(role)) {
    case "admin":
      return [
        { label: "Active Employees", value: d.totalEmployees ?? 0, icon: "people-outline", screen: "Employees" },
        { label: "Pending Signups", value: d.pendingSignups ?? 0, icon: "person-add-outline", screen: "PendingSignups" },
        { label: "Open Leaves", value: d.openLeaves ?? 0, icon: "calendar-outline", screen: "Leaves" },
        { label: "Open Complaints", value: d.openComplaints ?? 0, icon: "alert-circle-outline", screen: "Complaints", alert: (d.openComplaints ?? 0) > 0 },
        { label: "Kaizen This Month", value: d.kaizenThisMonth ?? 0, icon: "bulb-outline", screen: "Kaizen" },
        { label: "Tasks Pending", value: tk.pending ?? 0, icon: "time-outline", screen: "Tasks" },
        { label: "In Progress", value: tk.in_progress ?? 0, icon: "sync-outline", screen: "Tasks" },
      ];
    case "director":
      return [
        { label: "Total Employees", value: d.employees ?? 0, icon: "people-outline", screen: "Employees" },
        { label: "HODs", value: d.hodCount ?? 0, icon: "business-outline" },
        { label: "Tasks Pending", value: tk.pending ?? 0, icon: "time-outline", screen: "Tasks" },
        { label: "Tasks Completed", value: tk.completed ?? 0, icon: "checkmark-done-outline" },
        { label: "Projects Active", value: d.projects?.in_progress ?? 0, icon: "folder-open-outline", screen: "Projects" },
        { label: "Projects Done", value: d.projects?.completed ?? 0, icon: "archive-outline" },
      ];
    case "hod": {
      const list: Kpi[] = [
        { label: "Team Size", value: d.teamSize ?? 0, icon: "people-outline", screen: "Employees" },
        { label: "Pending Leaves", value: d.pendingLeaves ?? 0, icon: "calendar-outline", screen: "Leaves" },
        { label: "Pending Kaizens", value: d.pendingKaizens ?? 0, icon: "bulb-outline", screen: "Kaizen" },
        { label: "SOPs Pending", value: d.sopsPending ?? 0, icon: "document-text-outline", screen: "SOPs" },
        { label: "Tasks Pending", value: tk.pending ?? 0, icon: "time-outline", screen: "Tasks" },
        { label: "In Progress", value: tk.in_progress ?? 0, icon: "sync-outline", screen: "Tasks" },
        { label: "Completed", value: tk.completed ?? 0, icon: "checkmark-done-outline" },
      ];
      if ((d.pendingSignups ?? 0) > 0) list.push({ label: "Pending Signups", value: d.pendingSignups!, icon: "person-add-outline", screen: "PendingSignups" });
      return list;
    }
    default:
      return [
        { label: "My Open Tasks", value: (tk.pending ?? 0) + (tk.in_progress ?? 0), icon: "checkbox-outline", screen: "Tasks" },
        { label: "Pending Leaves", value: d.pendingLeaves ?? 0, icon: "calendar-outline", screen: "Leaves" },
        { label: "Kaizens Submitted", value: d.kaizenCount ?? 0, icon: "bulb-outline", screen: "Kaizen" },
        { label: "Tasks Done", value: tk.completed ?? 0, icon: "checkmark-done-outline" },
      ];
  }
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function today() {
  const d = new Date();
  return `${WD[d.getDay()]}, ${d.getDate()} ${MO[d.getMonth()]}`;
}
const titleCase = (r: string) => (r === "hod" || r === "hr" ? r.toUpperCase() : r.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));

function IconBox({ name, size = 40, alert }: { name: string; size?: number; alert?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: R_SM, backgroundColor: alert ? DANGER_BG : ORANGE_SOFT, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={name as any} size={Math.round(size * 0.5)} color={alert ? DANGER : ORANGE} />
    </View>
  );
}

function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/** Progress ring built from small segments (no SVG dependency). Starts at 12 o'clock, clockwise. */
function Ring({ pct, label }: { pct: number; label: string }) {
  const SIZE = 96, STROKE = 10, N = 72, r = 40;
  const seg = (2 * Math.PI * r) / N + 1.6;
  const filled = Math.round(Math.max(0, Math.min(1, pct)) * N);
  return (
    <View style={{ width: SIZE, height: SIZE }}>
      {Array.from({ length: N }, (_, i) => (
        <View
          key={i}
          style={{
            position: "absolute", left: SIZE / 2 - seg / 2, top: SIZE / 2 - STROKE / 2,
            width: seg, height: STROKE,
            backgroundColor: i < filled ? mix(ORANGE, AMBER, filled > 1 ? i / (filled - 1) : 0) : TRACK,
            transform: [{ rotate: `${(i * 360) / N}deg` }, { translateY: -r }],
          }}
        />
      ))}
      <View style={{ ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 18, fontWeight: "700", color: TEXT }}>{label}</Text>
      </View>
    </View>
  );
}

function Section({ title, link, onLink, children }: { title: string; link?: string; onLink?: () => void; children: React.ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={s.secHead}>
        <Text style={s.secTitle}>{title}</Text>
        {link ? (
          <TouchableOpacity onPress={onLink} style={s.secLinkBtn} accessibilityRole="button">
            <Text style={s.secLink}>{link}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function TaskCompletion({ data }: { data: DashData }) {
  const tk = data.tasks ?? {};
  const pending = tk.pending ?? 0, prog = tk.in_progress ?? 0, done = tk.completed ?? 0;
  const total = pending + prog + done;
  const pct = total ? done / total : 0;
  const rows: [string, number, string][] = [["Completed", done, ORANGE], ["In progress", prog, AMBER], ["Pending", pending, TRACK]];
  return (
    <Section title="Task completion">
      <View style={[s.card, { flexDirection: "row", alignItems: "center", gap: 20 }]}>
        <Ring pct={pct} label={total ? `${Math.round(pct * 100)}%` : "—"} />
        <View style={{ flex: 1, gap: 12 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: TEXT }}>Overall progress</Text>
          {rows.map(([l, v, c]) => (
            <View key={l} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c }} />
              <Text style={{ fontSize: 15, color: TEXT }}>{l}</Text>
              <Text style={{ marginLeft: "auto", fontSize: 15, fontWeight: "700", color: TEXT }}>{v}</Text>
            </View>
          ))}
        </View>
      </View>
    </Section>
  );
}

function StackedBar({ title, segments }: { title: string; segments: { label: string; value: number; color: string }[] }) {
  const total = segments.reduce((a, x) => a + x.value, 0);
  return (
    <Section title={title}>
      <View style={s.card}>
        {total === 0 ? (
          <Text style={s.empty}>No data yet</Text>
        ) : (
          <View style={{ flexDirection: "row", height: 14, borderRadius: 7, overflow: "hidden", backgroundColor: TRACK }}>
            {segments.filter((x) => x.value > 0).map((x) => <View key={x.label} style={{ flex: x.value, backgroundColor: x.color }} />)}
          </View>
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 12 }}>
          {segments.map((x) => (
            <View key={x.label} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: x.color }} />
              <Text style={{ fontSize: 15, color: TEXT }}>{x.label} <Text style={{ fontWeight: "700" }}>{x.value}</Text></Text>
            </View>
          ))}
        </View>
      </View>
    </Section>
  );
}

function TrendChart({ rows: raw }: { rows: NonNullable<DashData["kpiTrend"]> }) {
  const rows = [...raw].reverse();
  const vals = rows.flatMap((r) => [Number(r._avg?.selfRating ?? 0), Number(r._avg?.hodRating ?? 0)]);
  const max = Math.max(5, ...vals);
  return (
    <Section title="KPI trend (last 6 months)">
      <View style={s.card}>
        {rows.length === 0 ? (
          <Text style={s.empty}>No ratings yet</Text>
        ) : (
          <View style={{ flexDirection: "row", justifyContent: "space-around", alignItems: "flex-end", height: 135 }}>
            {rows.map((r) => (
              <View key={r.ratingMonth} style={{ alignItems: "center", gap: 6 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, height: 108 }}>
                  {([["selfRating", AMBER], ["hodRating", ORANGE]] as const).map(([k, c]) => (
                    <View key={k} style={{ alignItems: "center", justifyContent: "flex-end" }}>
                      <Text style={{ fontSize: 15, color: MUTED }}>{Number(r._avg?.[k] ?? 0).toFixed(1)}</Text>
                      <View style={{ width: 14, borderRadius: 4, backgroundColor: c, height: Math.max(4, (Number(r._avg?.[k] ?? 0) / max) * 80) }} />
                    </View>
                  ))}
                </View>
                <Text style={{ fontSize: 15, color: MUTED }}>{r.ratingMonth.slice(-5)}</Text>
              </View>
            ))}
          </View>
        )}
        <Text style={{ marginTop: 12, fontSize: 15, color: MUTED }}>
          <Text style={{ color: AMBER }}>●</Text> Self    <Text style={{ color: ORANGE }}>●</Text> HOD
        </Text>
      </View>
    </Section>
  );
}

export default function HomeScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<DashData>({});
  const [refreshing, setRefreshing] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const drawerX = useRef(new Animated.Value(DRAWER_OFF)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  async function load() {
    try { const d = await api<DashData>("/dashboard"); setData(d); setLoadErr(null); }
    catch (e) { setLoadErr((e as Error).message || "Could not load dashboard"); }
  }
  async function approveSignup(id: number) {
    setApprovingId(id);
    try {
      await api(`/signup/${id}/approve`, { method: "POST" });
      setData((d) => ({ ...d, pendingSignups: Math.max(0, (d.pendingSignups ?? 1) - 1), pendingSignupList: (d.pendingSignupList ?? []).filter((x) => x.id !== id) }));
    } catch (e) { setLoadErr((e as Error).message || "Could not approve signup"); } finally { setApprovingId(null); }
  }
  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }
  useEffect(() => { load(); }, []);

  function openDrawer() {
    setDrawerOpen(true);
    Animated.parallel([
      Animated.timing(drawerX, { toValue: 0, duration: 250, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: 0.4, duration: 250, useNativeDriver: true }),
    ]).start();
  }
  function closeDrawer() {
    Animated.parallel([
      Animated.timing(drawerX, { toValue: DRAWER_OFF, duration: 220, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => setDrawerOpen(false));
  }
  function go(screen: string, fromDrawer = false) {
    if (fromDrawer) { closeDrawer(); setTimeout(() => { try { navigation.navigate(screen); } catch {} }, 230); }
    else { try { navigation.navigate(screen); } catch {} }
  }

  const role = user?.role ?? "";
  const rk = roleKey(role);
  const kpis = kpisFor(role, data);
  const shownKpis = showAll ? kpis : kpis.slice(0, 4);

  // Needs-attention items for the hero card
  const attention =
    rk === "admin"
      ? [
          { label: "Open leaves", count: data.openLeaves ?? 0, screen: "Leaves" },
          { label: "Pending signups", count: data.pendingSignups ?? 0, screen: "PendingSignups" },
          { label: "Complaints", count: data.openComplaints ?? 0, screen: "Complaints" },
        ]
      : rk === "hod"
      ? [
          { label: "Leaves", count: data.pendingLeaves ?? 0, screen: "Leaves" },
          { label: "Kaizens", count: data.pendingKaizens ?? 0, screen: "Kaizen" },
          { label: "SOPs", count: data.sopsPending ?? 0, screen: "SOPs" },
          { label: "Signups", count: data.pendingSignups ?? 0, screen: "PendingSignups" },
        ]
      : rk === "director"
      ? [{ label: "Tasks pending", count: data.tasks?.pending ?? 0, screen: "Tasks" }]
      : [
          { label: "Leaves pending", count: data.pendingLeaves ?? 0, screen: "Leaves" },
          { label: "Tasks pending", count: data.tasks?.pending ?? 0, screen: "Tasks" },
        ];
  const activeAttn = attention.filter((a) => a.count > 0);

  // Quick actions (4) + the rest in the drawer
  const kpiScreens = new Set(KPI_SCREENS[rk]);
  const seen = new Set<string>();
  const available = NAV_ITEMS.filter((i) => {
    if (i.roles && !i.roles.includes(role)) return false;
    if (i.screen === "PendingSignups" && !data.canApproveSignups) return false;
    if (BOTTOM_TAB_SCREENS.includes(i.screen) || kpiScreens.has(i.screen) || seen.has(i.screen)) return false;
    seen.add(i.screen);
    return true;
  });
  const quick = rk === "employee"
    ? (EMPLOYEE_QUICK.map((sc) => available.find((i) => i.screen === sc)).filter(Boolean) as NavItem[])
    : available.slice(0, 4);
  const quickSet = new Set(quick.map((q) => q.screen));
  const initial = (user?.name ?? "U")[0]?.toUpperCase() ?? "U";

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={openDrawer} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Open menu">
          <Ionicons name="menu" size={24} color={TEXT} />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Image source={SARTHI_LOGO} style={s.logo} resizeMode="contain" accessibilityLabel="SARTHI" />
          <Text style={s.brandSub}>SRJ Steel Group</Text>
        </View>
        <TouchableOpacity style={s.avatar} onPress={() => go("Profile")} accessibilityRole="button" accessibilityLabel="My profile">
          <Text style={s.avatarText}>{initial}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 32, gap: 20 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ORANGE} />}
      >
        {loadErr && (
          <Text style={s.errBanner}>Could not load the dashboard: {loadErr}. Pull down to try again.</Text>
        )}

        {/* Hero greeting */}
        <View style={[s.hero, GRADIENT]}>
          <View style={s.heroTop}>
            <Text style={s.heroTopText}>{greeting()}</Text>
            <Text style={s.heroTopText}>{today()}</Text>
          </View>
          <Text style={s.heroName} numberOfLines={2}>{user?.name ?? "User"}</Text>
          <View style={s.heroRole}><Text style={s.heroRoleText}>{titleCase(role)}</Text></View>
          <View style={s.heroStatus}>
            <Ionicons name={activeAttn.length ? "alert-circle-outline" : "checkmark"} size={20} color="#fff" />
            <Text style={s.heroStatusText}>
              {activeAttn.length
                ? `${activeAttn.reduce((a, x) => a + x.count, 0)} item(s) need your attention`
                : "All caught up. Nothing needs your attention."}
            </Text>
          </View>
          {activeAttn.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              {activeAttn.map((a) => (
                <TouchableOpacity key={a.label} onPress={() => go(a.screen)} style={s.chip} accessibilityRole="button">
                  <Text style={s.chipText}>{a.count} {a.label} ›</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Overview KPIs */}
        <Section title="Overview" link={kpis.length > 4 ? (showAll ? "Show less" : "View all ›") : undefined} onLink={() => setShowAll(!showAll)}>
          <View style={s.kpis}>
            {shownKpis.map((k, i) => (
              <TouchableOpacity
                key={k.label}
                style={[s.kpi, i > 0 && s.kpiDivider]}
                activeOpacity={k.screen ? 0.7 : 1}
                onPress={() => k.screen && go(k.screen)}
                accessibilityRole={k.screen ? "button" : undefined}
                accessibilityLabel={`${k.label}: ${k.value}`}
              >
                <IconBox name={k.icon} alert={k.alert} />
                <Text style={s.kpiLabel} numberOfLines={1}>{k.label}</Text>
                <Text style={s.kpiVal}>{k.value}</Text>
                {k.screen && <Ionicons name="chevron-forward" size={16} color="#57534E" />}
              </TouchableOpacity>
            ))}
          </View>
        </Section>

        {/* Task completion */}
        <TaskCompletion data={data} />

        {/* Pending signups (HR / admin) */}
        {(data.pendingSignupList ?? []).length > 0 && (
          <Section title="Pending signups" link="View all ›" onLink={() => go("PendingSignups")}>
            <View style={s.card}>
              {(data.pendingSignupList ?? []).map((u, i) => (
                <View key={u.id} style={[s.kraRow, i > 0 && { borderTopWidth: 1, borderTopColor: LINE }]}>
                  <View style={s.bdayAvatar}><Text style={{ color: ORANGE, fontWeight: "700", fontSize: 15 }}>{u.name[0]?.toUpperCase()}</Text></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: TEXT }} numberOfLines={1}>{u.name}</Text>
                    <Text style={{ fontSize: 15, color: MUTED }} numberOfLines={1}>
                      {[u.designation, u.department?.name].filter(Boolean).join(" · ") || `@${u.username}`} · {new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => approveSignup(u.id)} disabled={approvingId === u.id}
                    style={[s.bdayPill, { backgroundColor: ORANGE, opacity: approvingId === u.id ? 0.5 : 1 }]} accessibilityRole="button" accessibilityLabel={`Approve ${u.name}`}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: "#fff" }}>{approvingId === u.id ? "…" : "Approve"}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </Section>
        )}

        {rk === "director" && (
          <StackedBar
            title="Projects"
            segments={[
              { label: "Active", value: data.projects?.in_progress ?? 0, color: AMBER },
              { label: "Done", value: data.projects?.completed ?? 0, color: ORANGE },
            ]}
          />
        )}
        {rk === "director" && <TrendChart rows={data.kpiTrend ?? []} />}

        {/* Employee: leave balance + this month's KRA */}
        {rk === "employee" && data.leaveBalance && (
          <Section title="Leave balance">
            <View style={[s.card, { flexDirection: "row", justifyContent: "space-around" }]}>
              {([["Casual", data.leaveBalance.casual], ["Sick", data.leaveBalance.sick], ["Earned", data.leaveBalance.earned]] as [string, number][]).map(([l, v]) => (
                <View key={l} style={{ alignItems: "center", gap: 6 }}>
                  <View style={s.leaveCircle}><Text style={s.leaveNum}>{Math.round(Number(v))}</Text></View>
                  <Text style={{ fontSize: 15, color: MUTED }}>{l}</Text>
                </View>
              ))}
            </View>
          </Section>
        )}
        {rk === "employee" && (data.currentMonthRatings ?? []).length > 0 && (
          <Section title="This month's KRA" link="View all ›" onLink={() => go("KRA")}>
            <View style={s.card}>
              {(data.currentMonthRatings ?? []).map((r, i) => (
                <View key={i} style={[s.kraRow, i > 0 && { borderTopWidth: 1, borderTopColor: LINE }]}>
                  <Text style={{ flex: 1, fontSize: 15, color: TEXT }} numberOfLines={2}>{r.kraPoint?.pointText}</Text>
                  <Text style={{ fontSize: 15, color: MUTED }}>Self <Text style={{ fontWeight: "700", color: TEXT }}>{r.selfRating ?? "—"}</Text>  HOD <Text style={{ fontWeight: "700", color: TEXT }}>{r.hodRating ?? "—"}</Text></Text>
                </View>
              ))}
            </View>
          </Section>
        )}

        {/* Upcoming birthdays */}
        {(data.birthdays ?? []).length > 0 && (
          <Section title="Upcoming birthdays">
            <View style={s.card}>
              {(data.birthdays ?? []).map((b, i) => (
                <View key={i} style={[s.kraRow, i > 0 && { borderTopWidth: 1, borderTopColor: LINE }]}>
                  <View style={s.bdayAvatar}><Text style={{ color: ORANGE, fontWeight: "700", fontSize: 15 }}>{b.name[0]?.toUpperCase()}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: TEXT }}>{b.name}</Text>
                    <Text style={{ fontSize: 15, color: MUTED }}>{new Date(b.dob).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</Text>
                  </View>
                  <View style={[s.bdayPill, b.daysLeft === 0 && { backgroundColor: ORANGE }]}>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: b.daysLeft === 0 ? "#fff" : ORANGE }}>
                      {b.daysLeft === 0 ? "Today!" : `in ${b.daysLeft} day${b.daysLeft === 1 ? "" : "s"}`}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </Section>
        )}

        {/* Quick actions */}
        <Section title="Quick actions">
          <View style={s.actions}>
            {quick.map((a) => (
              <TouchableOpacity key={a.label} style={s.action} activeOpacity={0.75} onPress={() => go(a.screen)} accessibilityRole="button">
                <IconBox name={a.icon} size={36} />
                <Text style={s.actionLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Section>
      </ScrollView>

      {/* Drawer */}
      {drawerOpen && (
        <TouchableWithoutFeedback onPress={closeDrawer}>
          <Animated.View style={[s.scrim, { opacity: overlayOpacity }]} />
        </TouchableWithoutFeedback>
      )}
      <Animated.View style={[s.drawer, { transform: [{ translateX: drawerX }] }]} pointerEvents={drawerOpen ? "auto" : "none"}>
        <View style={[s.drawerHead, GRADIENT, { paddingTop: insets.top + 24 }]}>
          <Text style={{ color: "#fff", fontSize: 18, fontWeight: "700" }} numberOfLines={1}>{user?.name}</Text>
          <Text style={{ color: "#fff", fontSize: 15, opacity: 0.9 }}>{titleCase(role)} · Sarthi HRMS</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 24 }}>
          {DRAWER_GROUPS.map((g) => {
            const items = g.items.filter((i) =>
              (!i.roles || i.roles.includes(role)) && (i.screen !== "PendingSignups" || !!data.canApproveSignups));
            if (!items.length) return null;
            return (
              <View key={g.title} style={{ marginBottom: 8 }}>
                <Text style={s.menuGroup}>{g.title}</Text>
                {items.map((item) => (
                  <TouchableOpacity key={item.screen} style={s.menuItem} onPress={() => go(item.screen, true)} accessibilityRole="button">
                    <IconBox name={item.icon} size={36} />
                    <Text style={s.menuLabel}>{item.label}</Text>
                    <Ionicons name="chevron-forward" size={18} color="#B8A99A" />
                  </TouchableOpacity>
                ))}
              </View>
            );
          })}
          <TouchableOpacity style={[s.menuItem, { marginTop: 12 }]} onPress={() => { closeDrawer(); setTimeout(() => signOut(), 250); }} accessibilityRole="button">
            <IconBox name="log-out-outline" size={36} alert />
            <Text style={[s.menuLabel, { color: DANGER }]}>Logout</Text>
          </TouchableOpacity>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: BG },
  iconBtn: { width: TAP, height: TAP, borderRadius: R_SM, backgroundColor: CARD, alignItems: "center", justifyContent: "center", ...SHADOW },
  brand: { fontSize: 18, fontWeight: "700", color: TEXT, letterSpacing: -0.2 },
  logo: { width: Math.round(28 * 889 / 210), height: 28, marginBottom: 2 },
  brandSub: { fontSize: 15, color: MUTED, letterSpacing: 0.5 },
  avatar: { width: TAP, height: TAP, borderRadius: R_SM, backgroundColor: ORANGE, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontWeight: "700", fontSize: 18 },

  errBanner: { padding: 12, borderRadius: R_SM, backgroundColor: DANGER_BG, color: "#B91C1C", fontSize: 15 },

  hero: { backgroundColor: ORANGE, borderRadius: R, padding: 20, overflow: "hidden", ...SHADOW },
  heroGlow: { position: "absolute", right: -50, top: -50, width: 200, height: 200, borderRadius: 100, backgroundColor: AMBER, opacity: 0.55 },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroTopText: { color: "#fff", fontSize: 15, opacity: 0.95 },
  heroName: { color: "#fff", fontSize: 26, fontWeight: "700", lineHeight: 32, marginTop: 8 },
  heroRole: { alignSelf: "flex-start", marginTop: 12, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.22)" },
  heroRoleText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  heroStatus: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16, padding: 12, borderRadius: R_SM, backgroundColor: "rgba(255,255,255,0.2)" },
  heroStatusText: { flex: 1, color: "#fff", fontSize: 15, fontWeight: "700" },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "#fff", justifyContent: "center" },
  chipText: { color: ORANGE, fontSize: 15, fontWeight: "700" },

  muted: { fontSize: 15, color: MUTED },
  bigTime: { fontSize: 26, fontWeight: "700", color: TEXT },
  bigBtn: { minHeight: 44, borderRadius: R_SM, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  bigBtnTxt: { color: "#fff", fontSize: 18, fontWeight: "700" },
  secHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  secTitle: { fontSize: 18, fontWeight: "700", color: TEXT },
  secLinkBtn: { minHeight: TAP, justifyContent: "center" },
  secLink: { fontSize: 15, fontWeight: "700", color: ORANGE },

  kpis: { backgroundColor: CARD, borderRadius: R, overflow: "hidden", ...SHADOW },
  kpi: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, paddingVertical: 10, paddingHorizontal: 14 },
  kpiDivider: { borderTopWidth: 1, borderTopColor: LINE },
  kpiVal: { fontSize: 18, fontWeight: "700", color: TEXT, minWidth: 30, textAlign: "right" },
  kpiLabel: { flex: 1, fontSize: 15, fontWeight: "700", color: "#44403C" },

  card: { backgroundColor: CARD, borderRadius: R, padding: 20, ...SHADOW },
  empty: { fontSize: 15, color: MUTED, paddingVertical: 8 },
  kraRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  leaveCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: ORANGE_SOFT, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: AMBER },
  leaveNum: { fontSize: 18, fontWeight: "700", color: ORANGE },
  bdayAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: ORANGE_SOFT, alignItems: "center", justifyContent: "center" },
  bdayPill: { backgroundColor: ORANGE_SOFT, borderRadius: 999, paddingHorizontal: 14, minHeight: 44, justifyContent: "center" },

  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  action: { width: "48%", minHeight: 104, backgroundColor: CARD, borderRadius: R, padding: 16, justifyContent: "space-between", ...SHADOW },
  actionLabel: { fontSize: 15, fontWeight: "700", color: TEXT },

  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "#1F2933" },
  drawer: { position: "absolute", top: 0, bottom: 0, left: 0, width: "80%", maxWidth: 320, backgroundColor: CARD, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 4, height: 0 }, elevation: 20 },
  menuGroup: { fontSize: 13, fontWeight: "700", letterSpacing: 1.2, color: "#A8A29E", textTransform: "uppercase", marginTop: 8, marginBottom: 2, marginLeft: 8 },
  drawerHead: { backgroundColor: ORANGE, paddingHorizontal: 16, paddingBottom: 16, gap: 6 },
  menuItem: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, paddingVertical: 8, paddingHorizontal: 10, borderRadius: R_SM },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: "700", color: TEXT },
});
