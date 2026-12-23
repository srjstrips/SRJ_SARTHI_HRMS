import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View, type ViewToken,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../auth/AuthContext";
import { C } from "../../theme";
import { feedApi, queueSeen, type FeedTab, type Post, type PostType } from "../feed/lib";
import { Avatar, PostCard, confirmAsk, notify } from "../feed/parts";

const TABS: { v: FeedTab; label: string }[] = [
  { v: "all", label: "All" },
  { v: "official", label: "Official" },
  { v: "my_department", label: "My dept" },
  { v: "reels", label: "Reels" },
  { v: "mine", label: "My posts" },
  { v: "drafts", label: "Drafts" },
];
const EMPTY: Record<FeedTab, string> = {
  all: "No posts yet. Be the first to share an update!",
  official: "No official notices right now.",
  my_department: "Nobody from your department has posted yet.",
  reels: "No reels yet.",
  mine: "You haven't posted anything yet.",
  drafts: "No drafts.",
};

/** Explore feed — used as a bottom tab and as a stack screen ("Notices"). */
export default function NoticesScreen({ navigation, route }: any) {
  const { user } = useAuth();
  const [tab, setTab] = useState<FeedTab>("all");
  const [posts, setPosts] = useState<Post[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [active, setActive] = useState<Set<number>>(new Set());
  const req = useRef(0);
  const meId = user?.id;

  const load = useCallback(async (t: FeedTab) => {
    const id = ++req.current;
    setLoading(true);
    try {
      const page = await feedApi.feed(t);
      if (id !== req.current) return;
      setPosts([...page.pinned, ...page.items]);
      setCursor(page.nextCursor);
    } catch (e) {
      if (id === req.current) notify("Could not load", (e as Error).message);
    } finally {
      if (id === req.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(tab); }, [tab, load]);
  // Come back from "New post" / a post: refresh so changes show.
  useEffect(() => navigation.addListener("focus", () => load(tab)), [navigation, tab, load]);

  async function loadMore() {
    if (!cursor || more || loading) return;
    setMore(true);
    const id = req.current;
    try {
      const page = await feedApi.feed(tab, cursor);
      if (id !== req.current) return;
      setPosts((cur) => [...cur, ...page.items.filter((p) => !cur.some((c) => c.id === p.id))]);
      setCursor(page.nextCursor);
    } catch { /* keep what we have */ } finally { setMore(false); }
  }

  async function refresh() { setRefreshing(true); await load(tab); setRefreshing(false); }

  const replace = useCallback((p: Post) => setPosts((cur) => cur.map((x) => (x.id === p.id ? { ...x, ...p } : x))), []);

  async function remove(p: Post) {
    const ok = await confirmAsk(p.status === "draft" ? "Delete draft?" : "Delete post?", "Its photos, likes and comments will be removed too.");
    if (!ok) return;
    try {
      await feedApi.remove(p.id);
      setPosts((cur) => cur.filter((x) => x.id !== p.id));
    } catch (e) { notify("Could not delete", (e as Error).message); }
  }

  // Which posts are on screen: reels play, and views are counted.
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const ids = new Set<number>();
    for (const v of viewableItems) {
      const p = v.item as Post;
      if (!p) continue;
      ids.add(p.id);
      if (p.status === "published" && !p.seenByMe && p.author.id !== meIdRef.current) queueSeen(p.id);
    }
    setActive(ids);
  }).current;
  const meIdRef = useRef(meId);
  meIdRef.current = meId;
  const viewConfig = useRef({ itemVisiblePercentThreshold: 60, minimumViewTime: 800 }).current;

  const openNew = (type: PostType) => navigation.navigate("NoticeNew", { type });
  const isStack = route?.name === "Notices";

  return (
    <View style={st.page}>
      <View style={st.header}>
        {isStack && navigation.canGoBack() && (
          <TouchableOpacity onPress={() => navigation.goBack()} style={{ paddingRight: 6 }} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={24} color={C.ink} />
          </TouchableOpacity>
        )}
        <Text style={st.h1}>Explore</Text>
        <View style={{ flex: 1 }} />
        <TouchableOpacity onPress={() => openNew("photo")} style={st.iconBtn} accessibilityLabel="New post">
          <Ionicons name="add" size={24} color={C.ink} />
        </TouchableOpacity>
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          {TABS.map((t) => (
            <TouchableOpacity key={t.v} onPress={() => setTab(t.v)} style={[st.chip, tab === t.v && st.chipOn]}>
              <Text style={[st.chipTxt, tab === t.v && st.chipTxtOn]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={posts}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: 12, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={viewConfig}
        removeClippedSubviews={false}
        ListHeaderComponent={
          tab !== "drafts" ? (
            <View style={st.composer}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Avatar name={user?.name ?? "?"} />
                <TouchableOpacity style={st.fakeInput} onPress={() => openNew("text")}>
                  <Text style={st.fakeInputTxt} numberOfLines={1}>Share an update, photo or reel…</Text>
                </TouchableOpacity>
              </View>
              <View style={st.quick}>
                {([["photo", "image-outline", "Photo"], ["video", "videocam-outline", "Video"], ["reel", "film-outline", "Reel"]] as const).map(([t, icon, label]) => (
                  <TouchableOpacity key={t} style={st.quickBtn} onPress={() => openNew(t)}>
                    <Ionicons name={icon} size={17} color={C.primary} />
                    <Text style={st.quickTxt}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null
        }
        ListEmptyComponent={
          loading ? <ActivityIndicator style={{ marginTop: 40 }} color={C.primary} />
            : <Text style={st.empty}>{EMPTY[tab]}</Text>
        }
        ListFooterComponent={more ? <ActivityIndicator style={{ marginVertical: 16 }} color={C.primary} /> : null}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            meId={meId}
            meName={user?.name ?? ""}
            active={active.has(item.id)}
            onOpen={(p) => navigation.navigate("NoticeDetail", { id: p.id })}
            onChange={replace}
            onEdit={(p) => navigation.navigate("NoticeNew", { editId: p.id })}
            onDelete={remove}
          />
        )}
      />
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border },
  h1: { fontSize: 22, fontWeight: "700", color: C.ink },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  chips: { gap: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: C.card },
  chip: { borderWidth: 1.5, borderColor: C.border, borderRadius: 999, paddingHorizontal: 14, height: 36, justifyContent: "center", backgroundColor: "#fff" },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryTint },
  chipTxt: { fontSize: 14, color: C.text2, fontWeight: "600" },
  chipTxtOn: { color: C.primaryDark },
  composer: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 12, marginBottom: 14 },
  fakeInput: { flex: 1, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.border, justifyContent: "center", paddingHorizontal: 14, backgroundColor: C.page },
  fakeInputTxt: { color: C.muted, fontSize: 14 },
  quick: { flexDirection: "row", gap: 8, marginTop: 10 },
  quickBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingHorizontal: 12, height: 36 },
  quickTxt: { fontSize: 14, color: C.text2, fontWeight: "600" },
  empty: { textAlign: "center", color: C.muted, marginTop: 40, fontSize: 15, paddingHorizontal: 24 },
});
