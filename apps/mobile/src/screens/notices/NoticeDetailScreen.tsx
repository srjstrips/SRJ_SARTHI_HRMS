import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../auth/AuthContext";
import { C } from "../../theme";
import { compact, feedApi, longDate, personLine, shortDate, timeAgo, audienceLabel, type Comment, type PostDetail } from "../feed/lib";
import { Avatar, MoreMenu, Pill, PostMedia, RichText, confirmAsk, notify } from "../feed/parts";

const MODERATORS = ["super_admin", "hr"];

export default function NoticeDetailScreen({ route, navigation }: any) {
  const id = Number(route.params?.id);
  const { user } = useAuth();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<{ id: number; name: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const input = useRef<TextInput>(null);
  const likeBusy = useRef(false);

  async function load() {
    try { setPost(await feedApi.get(id)); setError(null); }
    catch (e) { setError((e as Error).message); }
  }
  useEffect(() => { load(); }, [id]);
  useEffect(() => navigation.addListener("focus", load), [navigation, id]);

  if (error) return <View style={st.center}><Text style={st.muted}>{error}</Text></View>;
  if (!post) return <View style={st.center}><ActivityIndicator color={C.primary} /></View>;

  const isVideo = post.type === "video" || post.type === "reel";
  const canModerate = !!user && (MODERATORS.includes(user.role) || post.author.id === user.id);

  async function like() {
    if (!post || likeBusy.current) return;
    likeBusy.current = true;
    const before = post;
    setPost({ ...post, likedByMe: !post.likedByMe, likeCount: post.likeCount + (post.likedByMe ? -1 : 1) });
    try {
      const r = await feedApi.like(post.id);
      setPost((p) => p && { ...p, likedByMe: r.liked, likeCount: r.likeCount });
    } catch (e) { setPost(before); notify("Could not like", (e as Error).message); } finally { likeBusy.current = false; }
  }

  function patch(cid: number, fn: (c: Comment) => Comment) {
    setPost((p) => p && {
      ...p,
      comments: p.comments.map((c) => (c.id === cid ? fn(c) : { ...c, replies: c.replies.map((r) => (r.id === cid ? fn(r) : r)) })),
    });
  }

  async function likeComment(c: Comment) {
    patch(c.id, (x) => ({ ...x, likedByMe: !x.likedByMe, likeCount: x.likeCount + (x.likedByMe ? -1 : 1) }));
    try {
      const r = await feedApi.likeComment(c.id);
      patch(c.id, (x) => ({ ...x, likedByMe: r.liked, likeCount: r.likeCount }));
    } catch { patch(c.id, () => c); }
  }

  async function deleteComment(c: Comment) {
    if (!(await confirmAsk("Delete comment?", "This can't be undone."))) return;
    try {
      await feedApi.deleteComment(c.id);
      const removed = 1 + (c.parentId ? 0 : c.replies.length);
      setPost((p) => p && {
        ...p,
        commentCount: p.commentCount - removed,
        comments: c.parentId
          ? p.comments.map((t) => ({ ...t, replies: t.replies.filter((r) => r.id !== c.id) }))
          : p.comments.filter((t) => t.id !== c.id),
      });
    } catch (e) { notify("Could not delete", (e as Error).message); }
  }

  async function send() {
    const body = text.trim();
    if (!body || sending || !post) return;
    setSending(true);
    try {
      const c = await feedApi.comment(post.id, body, replyTo?.id);
      setPost((p) => p && {
        ...p,
        commentCount: p.commentCount + 1,
        comments: c.parentId
          ? p.comments.map((t) => (t.id === c.parentId ? { ...t, replies: [...t.replies, c] } : t))
          : [...p.comments, c],
      });
      if (c.parentId) setOpen((s) => new Set(s).add(c.parentId!));
      setText("");
      setReplyTo(null);
    } catch (e) { notify("Could not comment", (e as Error).message); } finally { setSending(false); }
  }

  async function removePost() {
    if (!post || !(await confirmAsk("Delete post?", "Its photos, likes and comments will be removed too."))) return;
    try { await feedApi.remove(post.id); navigation.goBack(); }
    catch (e) { notify("Could not delete", (e as Error).message); }
  }

  const menu = [
    ...(post.canEdit ? [{ label: "Edit post", onPress: () => navigation.navigate("NoticeNew", { editId: post.id }) }] : []),
    ...(post.canDelete ? [{ label: "Delete post", danger: true, onPress: removePost }] : []),
  ];

  const row = (c: Comment, reply = false) => (
    <View key={c.id} style={[st.cRow, reply && { marginTop: 12 }]}>
      <Avatar name={c.user.name} size={reply ? 28 : 34} />
      <View style={{ flex: 1 }}>
        <RichText text={c.content} prefix={c.user.name} style={{ fontSize: 14 }} />
        <View style={st.cMeta}>
          <Text style={st.cMetaTxt}>{timeAgo(c.createdAt)}</Text>
          {c.likeCount > 0 && <Text style={st.cMetaTxt}>{c.likeCount} like{c.likeCount === 1 ? "" : "s"}</Text>}
          <Text
            style={[st.cMetaTxt, { fontWeight: "700" }]}
            onPress={() => { setReplyTo({ id: c.parentId ?? c.id, name: c.user.name }); setText(`@${c.user.name.split(" ")[0]} `); input.current?.focus(); }}
          >Reply</Text>
          {user && (c.user.id === user.id || canModerate) && (
            <Text style={st.cMetaTxt} onPress={() => deleteComment(c)}>Delete</Text>
          )}
        </View>
      </View>
      <TouchableOpacity onPress={() => likeComment(c)} style={{ paddingTop: 2 }} accessibilityLabel="Like comment">
        <Ionicons name={c.likedByMe ? "heart" : "heart-outline"} size={15} color={c.likedByMe ? C.primary : C.muted} />
      </TouchableOpacity>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.card }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
        <View style={st.head}>
          <Avatar name={post.author.name} />
          <View style={{ flex: 1 }}>
            <Text style={st.name}>{post.author.name}</Text>
            <Text style={st.muted} numberOfLines={1}>{personLine(post.author)} · {timeAgo(post.publishedAt ?? post.createdAt)}</Text>
          </View>
          <MoreMenu items={menu} />
        </View>

        {post.isOfficial && (
          <View style={st.chips}>
            <Pill icon="shield-checkmark-outline" label="Official notice" tone="brand" />
            <Pill icon="people-outline" label={audienceLabel(post)} />
            {post.expiresAt && <Pill icon="time-outline" label={`Expires ${shortDate(post.expiresAt)}`} />}
          </View>
        )}

        <PostMedia type={post.type} media={post.attachments} active />

        <View style={st.actions}>
          <TouchableOpacity onPress={like} accessibilityLabel={post.likedByMe ? "Unlike" : "Like"}>
            <Ionicons name={post.likedByMe ? "heart" : "heart-outline"} size={26} color={post.likedByMe ? C.primary : C.ink} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => input.current?.focus()} accessibilityLabel="Comment">
            <Ionicons name="chatbubble-outline" size={24} color={C.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
          <Text style={st.muted}>{isVideo ? `${compact(post.viewCount)} views` : `Seen by ${compact(post.viewCount)}`}</Text>
        </View>
        <View style={{ paddingHorizontal: 16 }}>
          <Text style={st.likes}>{post.likeCount} like{post.likeCount === 1 ? "" : "s"}</Text>
          {post.title ? <Text style={st.title}>{post.title}</Text> : null}
          {post.content ? <RichText text={post.content} prefix={post.type !== "text" ? post.author.name : undefined} /> : null}
          {post.publishedAt && <Text style={[st.muted, { marginTop: 4 }]}>{longDate(post.publishedAt)}</Text>}
        </View>

        <View style={st.cBox}>
          <Text style={st.cHead}>{post.commentCount} COMMENT{post.commentCount === 1 ? "" : "S"}</Text>
          {post.comments.length === 0 && <Text style={st.muted}>No comments yet. Start the conversation.</Text>}
          {post.comments.map((c) => (
            <View key={c.id} style={{ marginBottom: 14 }}>
              {row(c)}
              {c.replies.length > 0 && (
                <View style={{ marginLeft: 44 }}>
                  {open.has(c.id) ? c.replies.map((r) => row(r, true)) : (
                    <Text style={st.viewReplies} onPress={() => setOpen((s) => new Set(s).add(c.id))}>
                      —  View {c.replies.length} repl{c.replies.length === 1 ? "y" : "ies"}
                    </Text>
                  )}
                </View>
              )}
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={st.inputBar}>
        {replyTo && (
          <View style={st.replying}>
            <Text style={st.muted}>Replying to <Text style={{ fontWeight: "700", color: C.ink }}>{replyTo.name}</Text></Text>
            <Text style={st.muted} onPress={() => { setReplyTo(null); setText(""); }}>Cancel</Text>
          </View>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Avatar name={user?.name ?? "?"} size={32} />
          <TextInput
            ref={input}
            value={text}
            onChangeText={setText}
            placeholder="Add a comment…"
            placeholderTextColor={C.muted}
            maxLength={1000}
            style={st.input}
            multiline
          />
          <TouchableOpacity onPress={send} disabled={!text.trim() || sending}>
            <Text style={[st.post, (!text.trim() || sending) && { color: C.muted }]}>Post</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: C.page },
  muted: { fontSize: 13, color: C.muted },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, zIndex: 10 },
  name: { fontSize: 15, fontWeight: "700", color: C.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 14, paddingBottom: 10 },
  actions: { flexDirection: "row", alignItems: "center", gap: 18, paddingHorizontal: 16, paddingTop: 12 },
  likes: { fontSize: 15, fontWeight: "700", color: C.ink, marginTop: 8, marginBottom: 4 },
  title: { fontSize: 17, fontWeight: "700", color: C.ink, marginBottom: 4 },
  cBox: { borderTopWidth: 1, borderTopColor: C.border, marginTop: 14, paddingHorizontal: 16, paddingTop: 14 },
  cHead: { fontSize: 12, fontWeight: "700", color: C.text2, letterSpacing: 0.6, marginBottom: 12 },
  cRow: { flexDirection: "row", gap: 10 },
  cMeta: { flexDirection: "row", gap: 14, marginTop: 4 },
  cMetaTxt: { fontSize: 12, color: C.muted },
  viewReplies: { fontSize: 12, fontWeight: "700", color: C.muted, marginTop: 8 },
  inputBar: { borderTopWidth: 1, borderTopColor: C.border, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: C.card },
  replying: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  input: { flex: 1, minHeight: 40, maxHeight: 110, borderWidth: 1, borderColor: C.border, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, fontSize: 14, color: C.ink },
  post: { fontSize: 15, fontWeight: "700", color: C.primary },
});
