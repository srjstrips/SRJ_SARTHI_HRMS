import { useState, type ReactNode } from "react";
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View, type TextInputProps,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Login / sign-up look, matching the web (/login, /signup): dark brand header + white card.
export const A = {
  dark: "#292524",
  orange: "#EC6B24",
  orangeSoft: "#FDBA74",
  brand: "#C2410C",
  brandDark: "#9A3412",
  ink: "#1C1917",
  ink2: "#44403C",
  muted: "#57534E",
  faint: "#A8A29E",
  border: "#E0D8CE",
  line: "#E7E1D8",
  page: "#FBF8F3",
  soft: "#F5F2EE",
  softOrange: "#FFF8F1",
  softOrangeBorder: "#FED7AA",
  tint: "#FFF1E6",
  danger: "#991B1B",
};

export const HR_PHONE = "91300 33372";
const HR_TEL = "tel:+919130033372";
const LOGO_WHITE = require("../../assets/sarthi-logo-white.png"); // 889×210

const webInputReset = Platform.OS === "web"
  ? ({ outlineStyle: "none", borderWidth: 0, backgroundColor: "transparent" } as any)
  : {};

/** Whole auth page: dark header (logo, headline, HR help) and the white form card below. */
export function AuthScreen({ title, text, children, signup }: { title: string; text: string; children: ReactNode; signup?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={s.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={[s.header, { paddingTop: insets.top + 28 }]}>
            <Image source={LOGO_WHITE} style={s.logo} resizeMode="contain" accessibilityLabel="SARTHI" />
            <View style={s.brandRow}>
              <Text style={s.brandSteel}>SRJ Steel</Text>
              <View style={s.brandDot} />
              <Text style={s.brandHrms}>HRMS</Text>
            </View>
            {signup ? <View style={s.bar} /> : null}
            <Text style={[s.headline, signup && { marginTop: 20 }]}>{title}</Text>
            <Text style={s.headText}>{text}</Text>
            <TouchableOpacity style={s.help} onPress={() => Linking.openURL(HR_TEL).catch(() => {})}
              accessibilityRole="button" accessibilityLabel={`Need help? Call HR on ${HR_PHONE}`}>
              <View style={s.helpIcon}><Ionicons name="call-outline" size={22} color="#fff" /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.helpLabel}>Need help {signup ? "signing up" : "logging in"}? Call HR</Text>
                <Text style={s.helpPhone}>{HR_PHONE}</Text>
              </View>
            </TouchableOpacity>
          </View>

          <View style={s.body}>
            <View style={s.card}>{children}</View>
            <Text style={[s.footer, { marginBottom: insets.bottom + 24 }]}>© SRJ Steel · SARTHI HRMS</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function AuthHeading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <View style={{ marginBottom: 24 }}>
      <Text style={s.h1} accessibilityRole="header">{title}</Text>
      {subtitle ? <Text style={s.h1Sub}>{subtitle}</Text> : null}
    </View>
  );
}

export function AuthTabs<T extends string>({ value, onChange, options }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: keyof typeof Ionicons.glyphMap }[];
}) {
  return (
    <View style={s.tabs} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <TouchableOpacity key={o.value} style={[s.tab, on && s.tabOn]} onPress={() => onChange(o.value)}
            accessibilityRole="tab" accessibilityState={{ selected: on }}>
            {o.icon ? <Ionicons name={o.icon} size={17} color={on ? A.brand : A.ink2} /> : null}
            <Text style={[s.tabText, on && { color: A.brand }]} numberOfLines={1}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** Numbered section header: (1) PERSONAL ──────── */
export function AuthSection({ n, children, first }: { n: number; children: string; first?: boolean }) {
  return (
    <View style={[s.section, first ? { marginTop: 0 } : null]}>
      <View style={s.sectionBadge}><Text style={s.sectionNum}>{n}</Text></View>
      <Text style={s.sectionText}>{children.toUpperCase()}</Text>
      <View style={s.sectionLine} />
    </View>
  );
}

/** Grey helper line under a field. */
export function FieldHint({ children, icon }: { children: string; icon?: boolean }) {
  return (
    <View style={s.hintRow}>
      {icon ? <Ionicons name="information-circle-outline" size={16} color={A.muted} /> : null}
      <Text style={s.hint}>{children}</Text>
    </View>
  );
}

/** Four bars under the password field (display only). */
export function StrengthBars({ password }: { password: string }) {
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  const color = ["#E7E1D8", "#DC2626", "#FB923C", "#D97706", "#15803D"][score];
  return (
    <View style={{ flexDirection: "row", gap: 6, marginTop: 10 }}>
      {[1, 2, 3, 4].map((b) => <View key={b} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: score >= b ? color : "#E7E1D8" }} />)}
    </View>
  );
}

export function FieldLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={s.labelRow}>
      <Text style={s.label}>{children}</Text>
      {right}
    </View>
  );
}

type InputProps = TextInputProps & { icon?: keyof typeof Ionicons.glyphMap; secure?: boolean; prefix?: string };

/** Rounded field with an optional left icon, "+91" prefix, or Show/Hide pill for passwords. */
export function AuthInput({ icon, secure, prefix, editable, style, ...rest }: InputProps) {
  const [hide, setHide] = useState(true);
  const [focus, setFocus] = useState(false);
  return (
    <View style={[s.field, focus && s.fieldFocus, editable === false && { opacity: 0.6 }]}>
      {prefix ? (
        <View style={s.prefix}><Ionicons name="chatbubble-outline" size={17} color={A.ink2} /><Text style={s.prefixText}>{prefix}</Text></View>
      ) : icon ? (
        <Ionicons name={icon} size={20} color={A.muted} style={{ marginLeft: 16 }} />
      ) : null}
      <TextInput
        placeholderTextColor={A.faint}
        autoCapitalize="none"
        autoCorrect={false}
        editable={editable}
        secureTextEntry={secure ? hide : false}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[s.input, icon && !prefix ? { paddingLeft: 12 } : null, webInputReset, style]}
        {...rest}
      />
      {secure && (
        <TouchableOpacity onPress={() => setHide((h) => !h)} style={s.showBtn} accessibilityRole="button"
          accessibilityLabel={hide ? "Show password" : "Hide password"}>
          <Text style={s.showText}>{hide ? "Show" : "Hide"}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/** Tap-to-pick field that looks like AuthInput. */
export function PickerBox({ text, placeholder, onPress, disabled }: { text?: string; placeholder: string; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity style={[s.field, { paddingRight: 16 }, disabled && s.fieldDisabled]} onPress={onPress} disabled={disabled} accessibilityRole="button">
      <Text style={[s.input, { color: text && !disabled ? A.ink : A.faint, lineHeight: 46 }]} numberOfLines={1}>{text || placeholder}</Text>
      <Ionicons name="chevron-down" size={18} color={A.muted} />
    </TouchableOpacity>
  );
}

export function KeepCheckbox({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: string }) {
  return (
    <TouchableOpacity onPress={onPress} style={s.checkRow} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View style={[s.check, checked && s.checkOn]}>{checked && <Ionicons name="checkmark" size={15} color="#fff" />}</View>
      <Text style={s.checkLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

export function PrimaryButton({ title, onPress, busy, busyText, disabled, arrow = true }: {
  title: string; onPress: () => void; busy?: boolean; busyText?: string; disabled?: boolean; arrow?: boolean;
}) {
  return (
    <TouchableOpacity style={[s.primary, (busy || disabled) && { opacity: 0.6 }]} onPress={onPress} disabled={busy || disabled} accessibilityRole="button">
      {busy ? <ActivityIndicator color="#fff" /> : null}
      <Text style={s.primaryText}>{busy ? busyText ?? "Please wait…" : title}</Text>
      {arrow && !busy ? <Ionicons name="arrow-forward" size={19} color="#fff" /> : null}
    </TouchableOpacity>
  );
}

export function SoftButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={s.soft} onPress={onPress} accessibilityRole="button">
      <Text style={s.softText}>{title}</Text>
    </TouchableOpacity>
  );
}

export function AuthDivider({ children }: { children: string }) {
  return (
    <View style={s.divider}>
      <View style={s.dividerLine} />
      <Text style={s.dividerText}>{children}</Text>
      <View style={s.dividerLine} />
    </View>
  );
}

export function AuthError({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <View style={s.error} accessibilityRole="alert">
      <Ionicons name="alert-circle-outline" size={20} color={A.danger} />
      <Text style={s.errorText}>{children}</Text>
    </View>
  );
}

export function LinkText({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} accessibilityRole="link" hitSlop={8}>
      <Text style={s.link}>{children}</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: A.page, ...(Platform.OS === "web" ? ({ position: "fixed", inset: 0 } as any) : {}) },
  header: { backgroundColor: A.dark, paddingHorizontal: 22, paddingBottom: 26 },
  logo: { width: 185, height: Math.round(185 * 210 / 889) },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 6 },
  brandSteel: { color: "#D6D3D1", fontSize: 15 },
  brandDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: A.orange },
  brandHrms: { color: A.orangeSoft, fontSize: 15, fontWeight: "700", letterSpacing: 2.6 },
  bar: { width: 32, height: 4, borderRadius: 2, backgroundColor: A.orange, marginTop: 22 },
  headline: { color: "#fff", fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.3, marginTop: 30 },
  headText: { color: "#E7E5E4", fontSize: 16, lineHeight: 25, marginTop: 10 },
  help: {
    flexDirection: "row", alignItems: "center", gap: 14, marginTop: 24, paddingHorizontal: 14, paddingVertical: 11,
    borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", backgroundColor: "rgba(255,255,255,0.06)",
  },
  helpIcon: { width: 42, height: 42, borderRadius: 10, backgroundColor: A.orange, alignItems: "center", justifyContent: "center" },
  helpLabel: { color: "#D6D3D1", fontSize: 14 },
  helpPhone: { color: "#fff", fontSize: 21, fontWeight: "700", letterSpacing: 0.6, marginTop: 1 },

  body: { paddingHorizontal: 16, paddingTop: 24 },
  card: {
    backgroundColor: "#fff", borderRadius: 20, borderWidth: 1, borderColor: "#EFE7DD", paddingHorizontal: 20, paddingTop: 26, paddingBottom: 24,
    shadowColor: "#78350F", shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 2,
  },
  footer: { textAlign: "center", color: A.faint, fontSize: 15, marginTop: 24 },

  h1: { fontSize: 28, lineHeight: 34, fontWeight: "700", color: A.ink, letterSpacing: -0.4 },
  h1Sub: { fontSize: 16, color: A.ink2, marginTop: 6, lineHeight: 22 },

  tabs: { flexDirection: "row", backgroundColor: A.soft, borderRadius: 12, padding: 4, gap: 4 },
  tab: { flex: 1, height: 40, borderRadius: 9, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  tabOn: { backgroundColor: "#fff", shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  tabText: { fontSize: 15, fontWeight: "700", color: A.ink2 },

  section: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 32, marginBottom: 20 },
  sectionBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: A.tint, alignItems: "center", justifyContent: "center" },
  sectionNum: { fontSize: 13, fontWeight: "700", color: A.brand },
  sectionText: { fontSize: 13, fontWeight: "700", letterSpacing: 1.8, color: A.ink2 },
  sectionLine: { flex: 1, height: 1, backgroundColor: "#EFEAE3" },

  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  label: { fontSize: 16, fontWeight: "700", color: A.ink },
  hintRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  hint: { fontSize: 14, color: A.muted },
  field: {
    flexDirection: "row", alignItems: "center", height: 48, borderRadius: 12, borderWidth: 1.5,
    borderColor: A.border, backgroundColor: "#fff", overflow: "hidden",
  },
  fieldFocus: { borderColor: A.brand },
  fieldDisabled: { borderStyle: "dashed", borderColor: "#D6CFC4", backgroundColor: A.soft },
  input: { flex: 1, height: "100%", fontSize: 16, color: A.ink, paddingHorizontal: 16 },
  prefix: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "stretch", paddingHorizontal: 14, borderRightWidth: 1.5, borderRightColor: A.border },
  prefixText: { fontSize: 16, fontWeight: "700", color: A.ink },
  showBtn: { marginRight: 6, paddingHorizontal: 14, height: 36, borderRadius: 8, backgroundColor: A.soft, justifyContent: "center" },
  showText: { fontSize: 15, fontWeight: "700", color: A.ink },

  checkRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 32 },
  check: { width: 20, height: 20, borderRadius: 5, borderWidth: 2, borderColor: A.brand, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: A.brand },
  checkLabel: { flex: 1, fontSize: 16, color: A.ink },

  primary: {
    height: 50, borderRadius: 12, backgroundColor: A.brand, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    shadowColor: A.brand, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  primaryText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  soft: { height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: A.softOrangeBorder, backgroundColor: A.softOrange, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  softText: { color: A.brandDark, fontSize: 17, fontWeight: "700" },

  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 24 },
  dividerLine: { flex: 1, height: 1, backgroundColor: A.line },
  dividerText: { color: A.faint, fontSize: 15 },

  error: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: "#FCA5A5", backgroundColor: "#FEE2E2", marginBottom: 16 },
  errorText: { flex: 1, color: A.danger, fontSize: 15, fontWeight: "700" },
  link: { color: A.brand, fontSize: 15, fontWeight: "700", textDecorationLine: "underline" },
});
