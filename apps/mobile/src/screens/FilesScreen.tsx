import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator, FlatList, Modal, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api/client";
import { openAuthedFile, pickFiles } from "../api/files";
import { confirmAsk } from "../components/confirm";
import { C } from "../theme";

// Mobile twin of web /files ("My Files"). Employee: own files. HOD: own department. Admin: everyone.
type Folder = { id: number; name: string; items: number; updatedAt: string };
type DFile = { id: number; name: string; size: number; mime: string; updatedAt: string };
type Listing = {
  owner: { id: number; name: string };
  folder: { id: number; name: string; parentId: number | null } | null;
  breadcrumb: { id: number; name: string }[];
  folders: Folder[];
  files: DFile[];
  usage: { used: number; files: number; limit: number };
};
type Person = { id: number; name: string; designation: string | null; department: string | null; files: number };
type Row = { kind: "folder"; item: Folder } | { kind: "file"; item: DFile };

const MAX_FILE = 20 * 1024 * 1024;

function size(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function extTag(name: string) {
  const ext = (name.split(".").pop() ?? "").toUpperCase();
  if (!ext || ext === name.toUpperCase() || ext.length > 5) return { ext: "", bg: "#F5F2EE", fg: C.text2 };
  if (ext === "PDF") return { ext, bg: "#FEE2E2", fg: "#B91C1C" };
  if (["XLS", "XLSX", "CSV"].includes(ext)) return { ext, bg: "#DCFCE7", fg: "#15803D" };
  if (["DOC", "DOCX", "TXT", "RTF"].includes(ext)) return { ext, bg: "#DBEAFE", fg: "#1D4ED8" };
  if (["DWG", "DXF"].includes(ext)) return { ext, bg: "#EDE9FE", fg: "#6D28D9" };
  if (["JPG", "JPEG", "PNG", "GIF", "WEBP", "HEIC"].includes(ext)) return { ext, bg: "#FFF1E6", fg: C.primary };
  return { ext, bg: "#F5F2EE", fg: C.text2 };
}

export default function FilesScreen() {
  const [people, setPeople] = useState<Person[]>([]);
  const [me, setMe] = useState<number | null>(null);
  const [ownerId, setOwnerId] = useState<number | null>(null);
  const [folderId, setFolderId] = useState<number | null>(null);
  const [data, setData] = useState<Listing | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [q, setQ] = useState("");
  const [pickPerson, setPickPerson] = useState(false);
  const [menu, setMenu] = useState<Row | null>(null);
  const [nameDlg, setNameDlg] = useState<{ kind: "newFolder" | "renameFolder" | "renameFile"; id?: number; value: string } | null>(null);

  useEffect(() => {
    api<Person[]>("/drive/people")
      .then((p) => { setPeople(p); if (p[0]) { setMe(p[0].id); setOwnerId(p[0].id); } })
      .catch((e) => setMsg({ text: (e as Error).message, ok: false }));
  }, []);

  const load = useCallback(async () => {
    if (ownerId == null) return;
    try {
      const qs = `ownerId=${ownerId}${folderId ? `&folderId=${folderId}` : ""}`;
      setData(await api<Listing>(`/drive?${qs}`));
    } catch (e) { setMsg({ text: (e as Error).message, ok: false }); }
  }, [ownerId, folderId]);
  useEffect(() => { load(); }, [load]);

  const isMine = ownerId === me;
  const query = q.trim().toLowerCase();
  const rows: Row[] = useMemo(() => [
    ...(data?.folders ?? []).filter((f) => f.name.toLowerCase().includes(query)).map((item) => ({ kind: "folder" as const, item })),
    ...(data?.files ?? []).filter((f) => f.name.toLowerCase().includes(query)).map((item) => ({ kind: "file" as const, item })),
  ], [data, query]);
  const pct = data ? Math.min(100, (data.usage.used / data.usage.limit) * 100) : 0;
  const ownerName = isMine ? "My files" : `${data?.owner.name ?? "…"}'s files`;

  async function upload() {
    setMsg(null);
    try {
      const picked = await pickFiles();
      if (!picked.length || ownerId == null) return;
      const big = picked.find((f) => (f.size ?? 0) > MAX_FILE);
      if (big) { setMsg({ text: `"${big.name}" is larger than 20 MB.`, ok: false }); return; }
      if (picked.length > 20) { setMsg({ text: "Upload up to 20 files at a time.", ok: false }); return; }
      const fd = new FormData();
      fd.append("ownerId", String(ownerId));
      if (folderId) fd.append("folderId", String(folderId));
      for (const f of picked) {
        if (Platform.OS === "web" && f.file) fd.append("files", f.file, f.name);
        else fd.append("files", { uri: f.uri, name: f.name, type: f.mimeType ?? "application/octet-stream" } as any);
      }
      setBusy(`Uploading ${picked.length} file${picked.length === 1 ? "" : "s"}…`);
      await api("/drive/files", { method: "POST", body: fd });
      setMsg({ text: picked.length === 1 ? `"${picked[0].name}" uploaded` : `${picked.length} files uploaded`, ok: true });
      await load();
    } catch (e) {
      const m = (e as Error).message;
      setMsg({ text: m === "File too large" ? "Each file must be 20 MB or smaller." : m, ok: false });
    } finally { setBusy(null); }
  }

  async function open(f: DFile) {
    setMsg(null); setBusy(`Opening ${f.name}…`);
    try { await openAuthedFile(`/drive/files/${f.id}/download`, f.name, f.mime); }
    catch (e) { setMsg({ text: (e as Error).message, ok: false }); }
    finally { setBusy(null); }
  }

  async function saveName() {
    if (!nameDlg) return;
    const name = nameDlg.value.trim();
    if (!name) return;
    try {
      if (nameDlg.kind === "newFolder") await api("/drive/folders", { method: "POST", body: JSON.stringify({ name, ownerId, parentId: folderId }) });
      else if (nameDlg.kind === "renameFolder") await api(`/drive/folders/${nameDlg.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      else await api(`/drive/files/${nameDlg.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      setNameDlg(null);
      setMsg({ text: nameDlg.kind === "newFolder" ? `Folder "${name}" created` : "Renamed", ok: true });
      await load();
    } catch (e) { setMsg({ text: (e as Error).message, ok: false }); }
  }

  function remove(r: Row) {
    const what = r.kind === "folder" ? `the folder "${r.item.name}" and everything inside it` : `"${r.item.name}"`;
    confirmAsk(`Delete ${what}? This cannot be undone.`, async () => {
      try {
        await api(`/drive/${r.kind === "folder" ? "folders" : "files"}/${r.item.id}`, { method: "DELETE" });
        setMsg({ text: "Deleted", ok: true });
        await load();
      } catch (e) { setMsg({ text: (e as Error).message, ok: false }); }
    }, "Delete");
  }

  if (!data) return <View style={s.center}><ActivityIndicator color={C.primary} size="large" />{msg ? <Text style={s.err}>{msg.text}</Text> : null}</View>;

  return (
    <View style={s.page}>
      <FlatList
        data={rows}
        keyExtractor={(r) => `${r.kind}${r.item.id}`}
        contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 10 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            {people.length > 1 && (
              <TouchableOpacity style={s.owner} onPress={() => setPickPerson(true)} accessibilityRole="button" accessibilityLabel="Choose whose files to view">
                <Ionicons name="people-outline" size={20} color={C.text2} />
                <Text style={s.ownerText} numberOfLines={1}>Viewing: {ownerName}</Text>
                <Ionicons name="chevron-down" size={18} color={C.muted} />
              </TouchableOpacity>
            )}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: "center", gap: 4 }}>
              <TouchableOpacity onPress={() => setFolderId(null)}><Text style={[s.crumb, !data.breadcrumb.length && s.crumbOn]}>{ownerName}</Text></TouchableOpacity>
              {data.breadcrumb.map((c, i) => (
                <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Ionicons name="chevron-forward" size={14} color={C.muted} />
                  <TouchableOpacity onPress={() => setFolderId(c.id)}>
                    <Text style={[s.crumb, i === data.breadcrumb.length - 1 && s.crumbOn]} numberOfLines={1}>{c.name}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>

            <View>
              <View style={s.usageRow}><Text style={s.muted}>{size(data.usage.used)} of 1 GB used</Text><Text style={s.muted}>Max 20 MB per file</Text></View>
              <View style={s.bar}><View style={[s.barFill, { width: `${Math.max(pct, data.usage.used ? 1 : 0)}%`, backgroundColor: pct > 90 ? C.danger : C.primary }]} /></View>
            </View>

            <View style={s.search}>
              <Ionicons name="search" size={18} color={C.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder="Search in this folder" placeholderTextColor="#A8A29E" style={s.searchInput} />
            </View>

            {msg ? <Text style={{ color: msg.ok ? C.successText : C.dangerText, fontSize: 15 }}>{msg.text}</Text> : null}
            {busy ? <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><ActivityIndicator color={C.primary} /><Text style={s.muted}>{busy}</Text></View> : null}

            {data.folder && (
              <TouchableOpacity style={s.row} onPress={() => setFolderId(data.folder!.parentId)}>
                <View style={[s.icon, { backgroundColor: "#F5F2EE" }]}><Ionicons name="arrow-undo-outline" size={20} color={C.text2} /></View>
                <Text style={s.name}>Back</Text>
              </TouchableOpacity>
            )}
          </View>
        }
        ListEmptyComponent={
          <View style={s.empty}>
            <View style={s.emptyIcon}><Ionicons name="folder-open-outline" size={30} color={C.primary} /></View>
            <Text style={s.emptyTitle}>{query ? "Nothing matches your search" : "This folder is empty"}</Text>
            {!query && <Text style={s.emptyText}>Tap Upload to add files. Any file type, up to 20 MB each.</Text>}
          </View>
        }
        renderItem={({ item: r }) => {
          if (r.kind === "folder") {
            const f = r.item;
            return (
              <View style={s.row}>
                <TouchableOpacity style={s.rowMain} onPress={() => { setFolderId(f.id); setQ(""); }} accessibilityRole="button">
                  <View style={[s.icon, { backgroundColor: "#FFF1E6" }]}><Ionicons name="folder" size={22} color={C.primary} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name} numberOfLines={1}>{f.name}</Text>
                    <Text style={s.meta}>{f.items} item{f.items === 1 ? "" : "s"} · {when(f.updatedAt)}</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setMenu(r)} style={s.more} accessibilityLabel={`More options for ${f.name}`}>
                  <Ionicons name="ellipsis-vertical" size={20} color={C.muted} />
                </TouchableOpacity>
              </View>
            );
          }
          const f = r.item;
          const t = extTag(f.name);
          return (
            <View style={s.row}>
              <TouchableOpacity style={s.rowMain} onPress={() => open(f)} accessibilityRole="button">
                <View style={[s.icon, { backgroundColor: t.bg }]}>
                  {t.ext ? <Text style={[s.ext, { color: t.fg }]}>{t.ext}</Text> : <Ionicons name="document-outline" size={20} color={t.fg} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.name} numberOfLines={1}>{f.name}</Text>
                  <Text style={s.meta}>{size(f.size)} · {when(f.updatedAt)}</Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setMenu(r)} style={s.more} accessibilityLabel={`More options for ${f.name}`}>
                <Ionicons name="ellipsis-vertical" size={20} color={C.muted} />
              </TouchableOpacity>
            </View>
          );
        }}
      />

      {/* Bottom actions */}
      <View style={s.actions}>
        <TouchableOpacity style={s.secondary} onPress={() => setNameDlg({ kind: "newFolder", value: "" })} accessibilityRole="button">
          <Ionicons name="folder-outline" size={20} color={C.primaryDark} />
          <Text style={s.secondaryText}>New folder</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.primary, !!busy && { opacity: 0.6 }]} onPress={upload} disabled={!!busy} accessibilityRole="button">
          <Ionicons name="cloud-upload-outline" size={20} color="#fff" />
          <Text style={s.primaryText}>Upload</Text>
        </TouchableOpacity>
      </View>

      {/* Item menu */}
      <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <TouchableOpacity style={s.overlay} activeOpacity={1} onPress={() => setMenu(null)}>
          <View style={s.sheet}>
            <Text style={s.sheetTitle} numberOfLines={1}>{menu?.item.name}</Text>
            {menu?.kind === "file" && (
              <TouchableOpacity style={s.sheetItem} onPress={() => { const f = menu.item as DFile; setMenu(null); open(f); }}>
                <Ionicons name="download-outline" size={22} color={C.ink} /><Text style={s.sheetText}>Open / download</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={s.sheetItem} onPress={() => { const r = menu!; setMenu(null); setNameDlg({ kind: r.kind === "folder" ? "renameFolder" : "renameFile", id: r.item.id, value: r.item.name }); }}>
              <Ionicons name="create-outline" size={22} color={C.ink} /><Text style={s.sheetText}>Rename</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.sheetItem} onPress={() => { const r = menu!; setMenu(null); remove(r); }}>
              <Ionicons name="trash-outline" size={22} color={C.dangerText} /><Text style={[s.sheetText, { color: C.dangerText }]}>Delete</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* New folder / rename */}
      <Modal visible={!!nameDlg} transparent animationType="fade" onRequestClose={() => setNameDlg(null)}>
        <View style={s.overlay}>
          <View style={s.sheet}>
            <Text style={s.sheetTitle}>{nameDlg?.kind === "newFolder" ? "New folder" : "Rename"}</Text>
            <TextInput
              autoFocus
              value={nameDlg?.value ?? ""}
              onChangeText={(v) => setNameDlg((d) => (d ? { ...d, value: v } : d))}
              onSubmitEditing={saveName}
              maxLength={200}
              placeholder="Name"
              placeholderTextColor="#A8A29E"
              style={s.input}
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={[s.secondary, { flex: 1 }]} onPress={() => setNameDlg(null)}><Text style={s.secondaryText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={[s.primary, { flex: 1 }]} onPress={saveName}><Text style={s.primaryText}>{nameDlg?.kind === "newFolder" ? "Create" : "Save"}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Whose files */}
      <Modal visible={pickPerson} transparent animationType="fade" onRequestClose={() => setPickPerson(false)}>
        <TouchableOpacity style={s.overlay} activeOpacity={1} onPress={() => setPickPerson(false)}>
          <View style={[s.sheet, { maxHeight: "75%" }]}>
            <Text style={s.sheetTitle}>Whose files?</Text>
            <ScrollView>
              {people.map((p) => (
                <TouchableOpacity key={p.id} style={s.sheetItem} onPress={() => { setOwnerId(p.id); setFolderId(null); setQ(""); setPickPerson(false); }}>
                  <Ionicons name={p.id === ownerId ? "radio-button-on" : "radio-button-off"} size={20} color={p.id === ownerId ? C.primary : C.muted} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.sheetText} numberOfLines={1}>{p.id === me ? "My files" : p.name}</Text>
                    {p.id !== me && <Text style={s.meta} numberOfLines={1}>{[p.designation, p.department].filter(Boolean).join(" · ")}{p.files ? ` · ${p.files} files` : ""}</Text>}
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.page, gap: 12 },
  err: { color: C.dangerText, fontSize: 15, padding: 16, textAlign: "center" },
  owner: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  ownerText: { flex: 1, fontSize: 16, fontWeight: "700", color: C.ink },
  crumb: { fontSize: 15, fontWeight: "700", color: C.primary, maxWidth: 180, paddingVertical: 4 },
  crumbOn: { color: C.ink },
  usageRow: { flexDirection: "row", justifyContent: "space-between" },
  muted: { fontSize: 14, color: C.muted },
  bar: { height: 6, borderRadius: 3, backgroundColor: "#EFEAE3", marginTop: 6, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 3 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 46, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: "#E0D8CE", backgroundColor: "#fff" },
  searchInput: { flex: 1, fontSize: 16, color: C.ink, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : {}) },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, paddingLeft: 12, minHeight: 64 },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  icon: { width: 42, height: 42, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  ext: { fontSize: 11, fontWeight: "700" },
  name: { fontSize: 16, fontWeight: "700", color: C.ink },
  meta: { fontSize: 14, color: C.muted, marginTop: 2 },
  more: { width: 48, height: 56, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, paddingVertical: 28, paddingHorizontal: 20 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#FFF1E6", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: C.ink },
  emptyText: { fontSize: 15, color: C.muted, textAlign: "center", marginTop: 6, lineHeight: 21 },
  actions: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", gap: 10, padding: 12, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.border },
  primary: { flex: 1, height: 48, borderRadius: 12, backgroundColor: C.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  secondary: { flex: 1, height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: C.primaryBorder, backgroundColor: "#FFF8F1", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  secondaryText: { color: C.primaryDark, fontSize: 16, fontWeight: "700" },
  overlay: { flex: 1, backgroundColor: "rgba(26,20,15,0.45)", justifyContent: "center", padding: 20 },
  sheet: { backgroundColor: "#fff", borderRadius: 18, padding: 16, maxWidth: 440, width: "100%", alignSelf: "center" },
  sheetTitle: { fontSize: 18, fontWeight: "700", color: C.ink, marginBottom: 8 },
  sheetItem: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50 },
  sheetText: { fontSize: 16, color: C.ink, fontWeight: "600" },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1.5, borderColor: "#E0D8CE", paddingHorizontal: 14, fontSize: 16, color: C.ink },
});
