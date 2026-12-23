import { useEffect, useLayoutEffect, useState } from "react";
import {
  ActivityIndicator, Image, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useAuth } from "../../auth/AuthContext";
import { api } from "../../api/client";
import DateField from "../../components/DateField";
import { C } from "../../theme";
import {
  MAX_CAPTION, MAX_PHOTOS, MAX_REEL_SECONDS, MAX_VIDEO_MB, PRIVILEGED, ROLE_LABEL, feedApi, mediaUri, sendPost,
  type Media, type PostType, type Visibility,
} from "../feed/lib";
import { notify } from "../feed/parts";

type Item =
  | { key: string; kind: "existing"; media: Media }
  | { key: string; kind: "new"; asset: ImagePicker.ImagePickerAsset };

const TYPES: { v: PostType; label: string }[] = [
  { v: "text", label: "Text" }, { v: "photo", label: "Photo" }, { v: "video", label: "Video" }, { v: "reel", label: "Reel" },
];
const isVideo = (it: Item) => (it.kind === "existing" ? it.media.kind === "video" : it.asset.type === "video");
const thumb = (it: Item) => (it.kind === "existing" ? mediaUri(it.media.url) : it.asset.uri);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const toDate = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

export default function NoticeNewScreen({ route, navigation }: any) {
  const { user } = useAuth();
  const editId: number | undefined = route.params?.editId;
  const privileged = PRIVILEGED.includes(user?.role ?? "");

  const [loading, setLoading] = useState(!!editId);
  const [status, setStatus] = useState<"draft" | "published" | null>(null);
  const [type, setType] = useState<PostType>(route.params?.type ?? "photo");
  const [items, setItems] = useState<Item[]>([]);
  const [removed, setRemoved] = useState<number[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("all");
  const [deptIds, setDeptIds] = useState<number[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [official, setOfficial] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [expires, setExpires] = useState("");
  const [depts, setDepts] = useState<{ id: number; name: string }[]>([]);
  const [myDept, setMyDept] = useState<{ id: number; name: string } | null>(null);
  const [busy, setBusy] = useState<null | "draft" | "post">(null);
  const [progress, setProgress] = useState(0);

  const editingPublished = status === "published";
  const wantsVideo = type === "video" || type === "reel";
  const maxItems = wantsVideo ? 1 : MAX_PHOTOS;

  useEffect(() => {
    api<{ id: number; name: string }[]>("/masters/departments")
      .then((d) => setDepts([...d].sort((a, b) => a.name.localeCompare(b.name)))).catch(() => undefined);
    api<{ department: { id: number; name: string } | null }>("/users/me").then((u) => {
      setMyDept(u.department ?? null);
      if (!editId && u.department) setVisibility("my_department");
    }).catch(() => undefined);
    if (!editId) return;
    feedApi.get(editId).then((p) => {
      setStatus(p.status);
      setType(p.type);
      setItems(p.attachments.map((m) => ({ key: `e${m.id}`, kind: "existing" as const, media: m })));
      setTitle(p.title ?? "");
      setContent(p.content);
      setVisibility(p.visibility);
      setDeptIds(p.visibility === "custom" ? p.targetDeptIds : []);
      setRoles(p.targetRoles);
      setOfficial(p.isOfficial);
      setPinned(p.isPinned);
      setExpires(toDate(p.expiresAt));
    }).catch((e) => notify("Could not open the post", (e as Error).message)).finally(() => setLoading(false));
  }, [editId]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: editId ? (editingPublished ? "Edit post" : "Edit draft") : "New post",
      headerRight: editingPublished ? undefined : () => (
        <TouchableOpacity onPress={() => submit(true)} disabled={!!busy} style={{ paddingHorizontal: 8 }}>
          <Text style={{ color: busy ? C.muted : C.primary, fontWeight: "700", fontSize: 15 }}>{busy === "draft" ? "Saving…" : "Draft"}</Text>
        </TouchableOpacity>
      ),
    });
  });

  function drop(keep: (it: Item) => boolean) {
    const gone = items.filter((it) => !keep(it));
    setRemoved((r) => [...r, ...gone.filter((g) => g.kind === "existing").map((g) => (g as { media: Media }).media.id)]);
    setItems(items.filter(keep));
  }

  function changeType(t: PostType) {
    if (t === type) return;
    if (editingPublished && (t === "text") !== (type === "text")) {
      return notify("Can't switch", "A published post can't switch between text and media. Create a new post instead.");
    }
    const nextVideo = t === "video" || t === "reel";
    if (t === "text") drop(() => false);
    else if (nextVideo) drop(isVideo);
    else drop((it) => !isVideo(it));
    setType(t);
  }

  function accept(assets: ImagePicker.ImagePickerAsset[]) {
    const ok: Item[] = [];
    for (const a of assets) {
      if (wantsVideo) {
        if (a.type !== "video") { notify("Pick a video"); continue; }
        if (a.fileSize && a.fileSize > MAX_VIDEO_MB * 1024 * 1024) { notify("Video too large", `Max ${MAX_VIDEO_MB} MB`); continue; }
        if (type === "reel" && a.duration && a.duration / 1000 > MAX_REEL_SECONDS + 0.5) {
          notify("Reel too long", `Reels can be up to ${MAX_REEL_SECONDS} seconds. Post it as a Video instead.`);
          continue;
        }
      } else if (a.type === "video") { notify("Pick photos", "Switch to Video or Reel for videos."); continue; }
      ok.push({ key: `n${Date.now()}-${Math.random()}`, kind: "new", asset: a });
    }
    if (!ok.length) return;
    if (wantsVideo) { drop(() => false); setItems([ok[0]]); return; }
    const room = maxItems - items.length;
    if (ok.length > room) notify(`Up to ${MAX_PHOTOS} photos per post`);
    setItems((cur) => [...cur, ...ok.slice(0, Math.max(0, room))]);
  }

  async function pick() {
    if (type === "text") return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return notify("Permission needed", "Allow access to photos to add them.");
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: wantsVideo ? ["videos"] : ["images"],
      allowsMultipleSelection: !wantsVideo,
      selectionLimit: wantsVideo ? 1 : Math.max(1, maxItems - items.length),
      quality: 0.85,
    });
    if (!res.canceled) accept(res.assets);
  }

  async function record() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return notify("Permission needed", "Allow camera access to record.");
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: wantsVideo ? ["videos"] : ["images"],
      videoMaxDuration: type === "reel" ? MAX_REEL_SECONDS : undefined,
      quality: 0.85,
    });
    if (!res.canceled) accept(res.assets);
  }

  function moveEarlier(i: number) {
    if (i === 0) return;
    setItems((cur) => {
      const n = [...cur];
      [n[i - 1], n[i]] = [n[i], n[i - 1]];
      return n;
    });
  }

  function appendFile(fd: FormData, a: ImagePicker.ImagePickerAsset) {
    const name = a.fileName ?? `${a.type === "video" ? "video" : "photo"}-${Date.now()}.${a.type === "video" ? "mp4" : "jpg"}`;
    const mime = a.mimeType ?? (a.type === "video" ? "video/mp4" : "image/jpeg");
    if (Platform.OS === "web" && (a as any).file) fd.append("files", (a as any).file as File, name);
    else fd.append("files", { uri: a.uri, name, type: mime } as any);
  }

  async function submit(asDraft: boolean) {
    if (busy) return;
    const caption = content.trim();
    if (!asDraft) {
      if (type === "text" && !caption && !title.trim()) return notify("Write something before posting");
      if (type === "photo" && !items.length) return notify("Add at least one photo");
      if (wantsVideo && !items.length) return notify("Add a video");
    }
    if (visibility === "custom" && !deptIds.length && !roles.length) return notify("Pick at least one department or role");

    const fd = new FormData();
    fd.append("type", type);
    fd.append("title", title.trim());
    fd.append("content", caption);
    fd.append("visibility", visibility);
    fd.append("targetDeptIds", JSON.stringify(visibility === "custom" ? deptIds : []));
    fd.append("targetRoles", JSON.stringify(visibility === "custom" ? roles : []));
    if (privileged) {
      fd.append("isOfficial", String(official));
      fd.append("isPinned", String(pinned));
      fd.append("expiresAt", expires);
    }
    if (!editingPublished) fd.append("status", asDraft ? "draft" : "published");
    const keptOrder = items.filter((it) => it.kind === "existing").map((it) => (it as { media: Media }).media.id);
    const fresh = items.filter((it): it is Extract<Item, { kind: "new" }> => it.kind === "new");
    fresh.forEach((it) => appendFile(fd, it.asset));
    if (editId) {
      fd.append("removeAttachmentIds", JSON.stringify(removed));
      fd.append("attachmentOrder", JSON.stringify(keptOrder));
    }

    setBusy(asDraft ? "draft" : "post");
    setProgress(0);
    try {
      let saved = await sendPost(editId ? "PATCH" : "POST", editId ? `/notices/${editId}` : "/notices", fd, fresh.length ? setProgress : undefined);
      // New files are appended after kept ones; fix the order if the user moved a new one earlier.
      if (fresh.length && items.length > 1) {
        const kept = new Set(keptOrder);
        const newIds = saved.attachments.filter((a) => !kept.has(a.id)).sort((a, b) => a.sortOrder - b.sortOrder).map((a) => a.id);
        let n = 0;
        const wanted = items.map((it) => (it.kind === "existing" ? it.media.id : newIds[n++])).filter(Boolean) as number[];
        if (wanted.join() !== saved.attachments.map((a) => a.id).join()) {
          const fix = new FormData();
          fix.append("attachmentOrder", JSON.stringify(wanted));
          saved = await sendPost("PATCH", `/notices/${saved.id}`, fix);
        }
      }
      navigation.goBack();
      if (asDraft) notify("Draft saved", "Find it under the Drafts tab.");
    } catch (e) {
      notify("Could not save", (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <View style={st.center}><ActivityIndicator color={C.primary} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        {/* type */}
        <View style={st.seg}>
          {TYPES.map((t, i) => (
            <TouchableOpacity key={t.v} onPress={() => changeType(t.v)} style={[st.segBtn, i > 0 && st.segBorder, type === t.v && st.segOn]}>
              <Text style={[st.segTxt, type === t.v && st.segTxtOn]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* media */}
        {type !== "text" && (
          <View style={{ marginTop: 14 }}>
            {items.length === 0 ? (
              <View style={st.drop}>
                <Ionicons name={type === "photo" ? "images-outline" : type === "reel" ? "film-outline" : "videocam-outline"} size={34} color={C.primary} />
                <Text style={st.dropTitle}>{type === "photo" ? "Add photos" : type === "reel" ? "Record or pick a reel" : "Record or pick a video"}</Text>
                <Text style={st.muted}>
                  {type === "photo" ? `Up to ${MAX_PHOTOS} photos · shown at 4:5` : type === "reel" ? `9:16 · up to ${MAX_REEL_SECONDS} s` : `Max ${MAX_VIDEO_MB} MB`}
                </Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <TouchableOpacity style={st.outlineBtn} onPress={pick}><Text style={st.outlineTxt}>Gallery</Text></TouchableOpacity>
                  {Platform.OS !== "web" && (
                    <TouchableOpacity style={st.outlineBtn} onPress={record}><Text style={st.outlineTxt}>{wantsVideo ? "Record" : "Camera"}</Text></TouchableOpacity>
                  )}
                </View>
              </View>
            ) : (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {items.map((it, i) => (
                    <View key={it.key} style={st.thumb}>
                      {isVideo(it)
                        ? <View style={[st.thumbImg, st.thumbVideo]}><Ionicons name="play" size={22} color="#fff" /></View>
                        : <Image source={{ uri: thumb(it) }} style={st.thumbImg} />}
                      {!wantsVideo && <View style={st.num}><Text style={st.numTxt}>{i + 1}</Text></View>}
                      <TouchableOpacity style={st.remove} onPress={() => drop((x) => x.key !== it.key)} accessibilityLabel="Remove">
                        <Ionicons name="close" size={14} color="#fff" />
                      </TouchableOpacity>
                      {!wantsVideo && i > 0 && (
                        <TouchableOpacity style={st.left} onPress={() => moveEarlier(i)} accessibilityLabel="Move earlier">
                          <Ionicons name="chevron-back" size={14} color="#fff" />
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}
                  {items.length < maxItems && (
                    <TouchableOpacity style={[st.thumb, st.add]} onPress={pick} accessibilityLabel="Add more">
                      <Ionicons name="add" size={26} color={C.muted} />
                    </TouchableOpacity>
                  )}
                  {wantsVideo && (
                    <TouchableOpacity style={[st.thumb, st.add]} onPress={pick}><Text style={st.muted}>Replace</Text></TouchableOpacity>
                  )}
                </ScrollView>
                {!wantsVideo && <Text style={[st.muted, { marginTop: 6 }]}>Use ‹ to move a photo earlier · first photo is the cover</Text>}
              </>
            )}
          </View>
        )}

        {(type === "text" || official) && (
          <>
            <Text style={st.label}>TITLE (OPTIONAL)</Text>
            <TextInput value={title} onChangeText={setTitle} maxLength={200} placeholder="e.g. Plant shutdown on Sunday" placeholderTextColor={C.muted} style={st.input} />
          </>
        )}

        <Text style={st.label}>{type === "text" ? "TEXT" : "CAPTION"}</Text>
        <TextInput
          value={content}
          onChangeText={(v) => setContent(v.slice(0, MAX_CAPTION))}
          multiline
          placeholder={type === "text" ? "Share an update with your team…" : "Write a caption… @ to mention, # to tag"}
          placeholderTextColor={C.muted}
          style={[st.input, { minHeight: 110, textAlignVertical: "top", paddingTop: 10 }]}
        />
        <Text style={[st.muted, { textAlign: "right", marginTop: 4 }]}>{content.length} / {MAX_CAPTION.toLocaleString("en-IN")}</Text>

        {/* audience */}
        <View style={st.box}>
          <Text style={st.boxHead}>WHO CAN SEE THIS</Text>
          <Radio on={visibility === "all"} onPress={() => setVisibility("all")} title="All employees" hint="Everyone in the company" />
          <Radio on={visibility === "my_department"} disabled={!myDept} onPress={() => setVisibility("my_department")} title="My department" hint={myDept?.name ?? "You are not in a department"} />
          <Radio on={visibility === "custom"} onPress={() => setVisibility("custom")} title="Choose departments or roles" hint={visibility === "custom" ? `${deptIds.length} departments · ${roles.length} roles` : "Pick departments or roles"} last />
          {visibility === "custom" && (
            <View style={{ padding: 12, paddingTop: 0 }}>
              <Text style={st.subHead}>Departments</Text>
              <View style={st.wrap}>
                {depts.map((d) => {
                  const on = deptIds.includes(d.id);
                  return (
                    <TouchableOpacity key={d.id} style={[st.tick, on && st.tickOn]} onPress={() => setDeptIds((c) => (on ? c.filter((x) => x !== d.id) : [...c, d.id]))}>
                      <Text style={[st.tickTxt, on && st.tickTxtOn]}>{d.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={[st.subHead, { marginTop: 10 }]}>Roles</Text>
              <View style={st.wrap}>
                {Object.entries(ROLE_LABEL).map(([v, l]) => {
                  const on = roles.includes(v);
                  return (
                    <TouchableOpacity key={v} style={[st.tick, on && st.tickOn]} onPress={() => setRoles((c) => (on ? c.filter((x) => x !== v) : [...c, v]))}>
                      <Text style={[st.tickTxt, on && st.tickTxtOn]}>{l}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {privileged && (
          <View style={[st.box, st.privBox]}>
            <Text style={[st.boxHead, { color: C.primaryDark }]}>HR & HOD ONLY</Text>
            <ToggleRow title="Official notice" hint="Adds the Official badge and notifies the audience" on={official} onChange={setOfficial} />
            <ToggleRow title="Pin to top" hint="Stays first until it expires" on={pinned} onChange={setPinned} />
            <View style={{ paddingHorizontal: 12, paddingVertical: 10 }}>
              <Text style={st.rowTitle}>Expires on</Text>
              <Text style={[st.muted, { marginBottom: 6 }]}>Post leaves the feed after this date</Text>
              <DateField value={expires} onChange={setExpires} placeholder="No expiry" clearable minDate={today()} />
            </View>
          </View>
        )}
      </ScrollView>

      <View style={st.footer}>
        {busy && progress > 0 && progress < 100 && (
          <View style={{ marginBottom: 8 }}>
            <Text style={st.muted}>Uploading… {progress}%</Text>
            <View style={st.bar}><View style={[st.barFill, { width: `${progress}%` }]} /></View>
          </View>
        )}
        <Text style={[st.muted, { textAlign: "center", marginBottom: 8 }]}>
          {editingPublished ? "Changes show up straight away" : "Goes live straight away for the people you chose"}
        </Text>
        <TouchableOpacity style={[st.primary, busy && { opacity: 0.6 }]} onPress={() => submit(false)} disabled={!!busy}>
          <Text style={st.primaryTxt}>{busy === "post" ? (progress > 0 && progress < 100 ? "Uploading…" : "Posting…") : editingPublished ? "Save changes" : "Post"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Radio({ on, onPress, title, hint, disabled, last }: { on: boolean; onPress: () => void; title: string; hint: string; disabled?: boolean; last?: boolean }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} style={[st.radioRow, !last && st.rowBorder, disabled && { opacity: 0.5 }]}>
      <View style={{ flex: 1 }}>
        <Text style={st.rowTitle}>{title}</Text>
        <Text style={st.muted}>{hint}</Text>
      </View>
      <View style={[st.radio, on && { borderColor: C.primary }]}>{on && <View style={st.radioDot} />}</View>
    </TouchableOpacity>
  );
}

function ToggleRow({ title, hint, on, onChange }: { title: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={[st.radioRow, st.rowBorder]}>
      <View style={{ flex: 1 }}>
        <Text style={st.rowTitle}>{title}</Text>
        <Text style={st.muted}>{hint}</Text>
      </View>
      <Switch value={on} onValueChange={onChange} trackColor={{ true: C.primary, false: C.border }} thumbColor="#fff" />
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  muted: { fontSize: 13, color: C.muted },
  seg: { flexDirection: "row", borderWidth: 1.5, borderColor: C.border, borderRadius: 12, overflow: "hidden", backgroundColor: "#fff" },
  segBtn: { flex: 1, height: 44, alignItems: "center", justifyContent: "center" },
  segBorder: { borderLeftWidth: 1, borderLeftColor: C.border },
  segOn: { backgroundColor: C.primary },
  segTxt: { fontSize: 14, fontWeight: "600", color: C.text2 },
  segTxtOn: { color: "#fff" },
  drop: { borderWidth: 2, borderStyle: "dashed", borderColor: C.primaryBorder, borderRadius: 16, alignItems: "center", paddingVertical: 26, paddingHorizontal: 16, backgroundColor: "#fff" },
  dropTitle: { fontSize: 16, fontWeight: "700", color: C.ink, marginTop: 8, marginBottom: 2 },
  outlineBtn: { borderWidth: 1.5, borderColor: C.primary, borderRadius: 10, paddingHorizontal: 16, height: 40, justifyContent: "center" },
  outlineTxt: { color: C.primaryDark, fontWeight: "700", fontSize: 14 },
  thumb: { width: 84, height: 84, borderRadius: 10, overflow: "hidden" },
  thumbImg: { width: 84, height: 84, backgroundColor: "#0f1115" },
  thumbVideo: { alignItems: "center", justifyContent: "center" },
  num: { position: "absolute", left: 4, top: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  numTxt: { color: "#fff", fontSize: 11, fontWeight: "700" },
  remove: { position: "absolute", right: 4, top: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center" },
  left: { position: "absolute", left: 4, bottom: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center" },
  add: { borderWidth: 2, borderStyle: "dashed", borderColor: C.border, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  label: { fontSize: 12, fontWeight: "700", color: C.ink, letterSpacing: 0.6, marginTop: 16, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: C.inputBorder, borderRadius: 12, backgroundColor: "#fff", paddingHorizontal: 12, minHeight: 44, fontSize: 15, color: C.ink },
  box: { borderWidth: 1, borderColor: C.border, borderRadius: 14, backgroundColor: "#fff", marginTop: 16, overflow: "hidden" },
  privBox: { borderStyle: "dashed", borderColor: C.primaryBorder },
  boxHead: { fontSize: 12, fontWeight: "700", color: C.ink, letterSpacing: 0.6, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 },
  subHead: { fontSize: 13, fontWeight: "700", color: C.text2, marginBottom: 6 },
  radioRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 11 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: C.border },
  rowTitle: { fontSize: 15, fontWeight: "600", color: C.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.muted, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: C.primary },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tick: { borderWidth: 1.5, borderColor: C.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  tickOn: { borderColor: C.primary, backgroundColor: C.primaryTint },
  tickTxt: { fontSize: 13, color: C.text2, fontWeight: "600" },
  tickTxtOn: { color: C.primaryDark },
  footer: { borderTopWidth: 1, borderTopColor: C.border, padding: 12, backgroundColor: C.card },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.neutralTint, overflow: "hidden", marginTop: 4 },
  barFill: { height: 6, backgroundColor: C.primary },
  primary: { height: 50, borderRadius: 14, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  primaryTxt: { color: "#fff", fontSize: 16, fontWeight: "700" },
});
