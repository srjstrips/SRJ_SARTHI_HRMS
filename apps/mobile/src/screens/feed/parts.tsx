import { useEffect, useRef, useState } from "react";
import {
  Alert, FlatList, Image, Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View,
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useVideoPlayer, VideoView } from "expo-video";
import { C } from "../../theme";
import {
  audienceLabel, compact, feedApi, initials, mediaUri, personLine, shortDate, timeAgo,
  type Media, type Post, type PostType,
} from "./lib";

/** Yes/no question that also works on the web build (Alert has no buttons there). */
export function confirmAsk(title: string, message: string, okText = "Delete"): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: okText, style: "destructive", onPress: () => resolve(true) },
    ]),
  );
}
export function notify(title: string, message?: string) {
  if (Platform.OS === "web") window.alert(message ? `${title}\n\n${message}` : title);
  else Alert.alert(title, message);
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[s.avatarTxt, { fontSize: Math.max(10, Math.round(size * 0.34)) }]}>{initials(name)}</Text>
    </View>
  );
}

export function Pill({ icon, label, tone = "neutral" }: { icon?: any; label: string; tone?: "neutral" | "brand" }) {
  const brand = tone === "brand";
  return (
    <View style={[s.pill, brand && { backgroundColor: C.primaryTint, borderColor: C.primaryBorder }]}>
      {icon && <Ionicons name={icon} size={12} color={brand ? C.primaryDark : C.muted} />}
      <Text style={[s.pillTxt, brand && { color: C.primaryDark }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** Caption with @mentions / #tags in brand colour; long text folds behind "more". */
export function RichText({ text, clamp, prefix, style }: { text: string; clamp?: number; prefix?: string; style?: any }) {
  const [open, setOpen] = useState(false);
  const long = clamp !== undefined && text.length > clamp;
  const shown = long && !open ? text.slice(0, clamp).replace(/\s+\S*$/, "") + "…" : text;
  const parts = shown.split(/([@#][\p{L}\p{N}_.]+)/u);
  return (
    <Text style={[s.body, style]}>
      {prefix && <Text style={s.bold}>{prefix} </Text>}
      {parts.map((p, i) => (/^[@#][\p{L}\p{N}_.]+$/u.test(p) ? <Text key={i} style={s.tag}>{p}</Text> : p))}
      {long && !open && <Text style={s.more} onPress={() => setOpen(true)}> more</Text>}
    </Text>
  );
}

/* ───────────── media ───────────── */

export function PostMedia({ type, media, active, onOpen }: { type: PostType; media: Media[]; active?: boolean; onOpen?: () => void }) {
  if (!media.length || type === "text") return null;
  if (type === "video" || type === "reel") {
    const v = media.find((m) => m.kind === "video") ?? media[0];
    return <VideoBox uri={mediaUri(v.url)} reel={type === "reel"} active={!!active} />;
  }
  return <Carousel media={media} onOpen={onOpen} />;
}

function Carousel({ media, onOpen }: { media: Media[]; onOpen?: () => void }) {
  const [w, setW] = useState(0);
  const [i, setI] = useState(0);
  const list = useRef<FlatList<Media>>(null);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!w) return;
    setI(Math.round(e.nativeEvent.contentOffset.x / w));
  };
  const go = (n: number) => list.current?.scrollToOffset({ offset: n * w, animated: true });
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={s.carousel}>
      {w > 0 && (
        <FlatList
          ref={list}
          data={media}
          keyExtractor={(m) => String(m.id)}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}
          renderItem={({ item }) => (
            <Pressable onPress={onOpen} style={{ width: w, height: w * 1.25 }}>
              <Image source={{ uri: mediaUri(item.url) }} style={{ width: w, height: w * 1.25 }} resizeMode="contain" />
            </Pressable>
          )}
        />
      )}
      {media.length > 1 && (
        <>
          <View style={s.counter}><Text style={s.counterTxt}>{i + 1} / {media.length}</Text></View>
          {Platform.OS === "web" && i > 0 && (
            <TouchableOpacity style={[s.arrow, { left: 10 }]} onPress={() => go(i - 1)}><Ionicons name="chevron-back" size={18} color={C.ink} /></TouchableOpacity>
          )}
          {Platform.OS === "web" && i < media.length - 1 && (
            <TouchableOpacity style={[s.arrow, { right: 10 }]} onPress={() => go(i + 1)}><Ionicons name="chevron-forward" size={18} color={C.ink} /></TouchableOpacity>
          )}
          <View style={s.dots}>
            {media.map((m, k) => <View key={m.id} style={[s.dot, k === i && { backgroundColor: C.primary }]} />)}
          </View>
        </>
      )}
    </View>
  );
}

function VideoBox({ uri, reel, active }: { uri: string; reel: boolean; active: boolean }) {
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const player = useVideoPlayer(uri, (p) => {
    p.loop = reel;
    p.muted = reel;
  });

  // Reels play muted while on screen and pause when scrolled away.
  useEffect(() => {
    if (!reel) return;
    try {
      if (active) { player.play(); setPlaying(true); }
      else { player.pause(); setPlaying(false); }
    } catch { /* player released */ }
  }, [active, reel, player]);

  useEffect(() => { try { player.muted = muted; } catch { /* released */ } }, [muted, player]);

  if (!reel) {
    return (
      <View style={s.videoWrap}>
        <VideoView player={player} style={{ width: "100%", aspectRatio: 16 / 9 }} nativeControls contentFit="contain" />
      </View>
    );
  }
  return (
    <View style={[s.videoWrap, { paddingVertical: 12, alignItems: "center" }]}>
      <Pressable
        onPress={() => {
          try {
            if (playing) { player.pause(); setPlaying(false); } else { player.play(); setPlaying(true); }
          } catch { /* released */ }
        }}
        style={s.reel}
      >
        <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="cover" />
        <View style={[s.reelTag, { top: 8, left: 8 }]}><Text style={s.reelTagTxt}>Reel</Text></View>
        {!playing && (
          <View style={s.playBig}><Ionicons name="play" size={26} color={C.ink} /></View>
        )}
        <TouchableOpacity onPress={() => setMuted((m) => !m)} style={s.muteBtn} accessibilityLabel={muted ? "Unmute" : "Mute"}>
          <Ionicons name={muted ? "volume-mute" : "volume-high"} size={18} color="#fff" />
        </TouchableOpacity>
      </Pressable>
    </View>
  );
}

/* ───────────── menu ───────────── */

export function MoreMenu({ items }: { items: { label: string; onPress: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <View>
      <TouchableOpacity onPress={() => setOpen((v) => !v)} style={{ padding: 6 }} accessibilityLabel="More options">
        <Ionicons name="ellipsis-horizontal" size={20} color={C.muted} />
      </TouchableOpacity>
      {open && (
        <View style={s.menu}>
          {items.map((it) => (
            <TouchableOpacity key={it.label} style={s.menuItem} onPress={() => { setOpen(false); it.onPress(); }}>
              <Text style={[s.menuTxt, it.danger && { color: C.danger }]}>{it.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

/* ───────────── card ───────────── */

export function PostCard({
  post, meId, meName, active, onOpen, onChange, onEdit, onDelete,
}: {
  post: Post;
  meId?: number;
  meName: string;
  active: boolean;
  onOpen: (p: Post) => void;
  onChange: (p: Post) => void;
  onEdit: (p: Post) => void;
  onDelete: (p: Post) => void;
}) {
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const isDraft = post.status === "draft";
  const hasMedia = post.type !== "text" && post.attachments.length > 0;
  const isVideo = post.type === "video" || post.type === "reel";
  const pinned = post.isPinned && !isDraft;

  async function like() {
    if (busy.current) return;
    busy.current = true;
    const before = post;
    onChange({ ...post, likedByMe: !post.likedByMe, likeCount: post.likeCount + (post.likedByMe ? -1 : 1) });
    try {
      const r = await feedApi.like(post.id);
      onChange({ ...before, likedByMe: r.liked, likeCount: r.likeCount });
    } catch (e) {
      onChange(before);
      notify("Could not like", (e as Error).message);
    } finally { busy.current = false; }
  }

  async function send() {
    const t = comment.trim();
    if (!t || sending) return;
    setSending(true);
    try {
      await feedApi.comment(post.id, t);
      setComment("");
      onChange({ ...post, commentCount: post.commentCount + 1 });
    } catch (e) { notify("Could not comment", (e as Error).message); } finally { setSending(false); }
  }

  const menu = [
    ...(post.canEdit ? [{ label: isDraft ? "Edit draft" : "Edit post", onPress: () => onEdit(post) }] : []),
    ...(post.canDelete ? [{ label: isDraft ? "Delete draft" : "Delete post", danger: true, onPress: () => onDelete(post) }] : []),
  ];

  return (
    <View style={[s.card, pinned && s.cardPinned, isDraft && s.cardDraft]}>
      {pinned && (
        <View style={s.banner}>
          <Ionicons name="pin" size={13} color={C.primaryDark} />
          <Text style={s.bannerTxt}>{post.expiresAt ? `Pinned until ${shortDate(post.expiresAt)}` : "Pinned to top"}</Text>
        </View>
      )}
      {isDraft && (
        <View style={[s.banner, { backgroundColor: C.neutralTint }]}>
          <Ionicons name="time-outline" size={13} color={C.muted} />
          <Text style={[s.bannerTxt, { color: C.muted }]}>Draft · only you can see this</Text>
        </View>
      )}

      <View style={s.head}>
        <Avatar name={post.author.name} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.name} numberOfLines={1}>{post.author.name}</Text>
          <Text style={s.meta} numberOfLines={1}>
            {personLine(post.author)}{!isDraft && post.publishedAt ? ` · ${timeAgo(post.publishedAt)}` : ""}
          </Text>
        </View>
        {post.isOfficial ? <Pill icon="shield-checkmark-outline" label="Official" tone="brand" />
          : post.visibility !== "all" ? <Pill label={audienceLabel(post)} /> : null}
        <MoreMenu items={menu} />
      </View>

      {post.isOfficial && (
        <View style={s.chips}>
          <Pill icon="people-outline" label={audienceLabel(post)} />
          {post.expiresAt && <Pill icon="time-outline" label={`Expires ${shortDate(post.expiresAt)}`} />}
        </View>
      )}

      {!hasMedia && (
        <Pressable onPress={() => !isDraft && onOpen(post)} style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
          {post.title ? <Text style={s.title}>{post.title}</Text> : null}
          {post.content ? <RichText text={post.content} clamp={240} style={{ color: C.text2 }} /> : null}
        </Pressable>
      )}

      {hasMedia && <PostMedia type={post.type} media={post.attachments} active={active} onOpen={() => !isDraft && onOpen(post)} />}

      {!isDraft && (
        <View style={s.actions}>
          <TouchableOpacity onPress={like} style={s.action} accessibilityLabel={post.likedByMe ? "Unlike" : "Like"}>
            <Ionicons name={post.likedByMe ? "heart" : "heart-outline"} size={23} color={post.likedByMe ? C.primary : C.text2} />
            <Text style={s.actionTxt}>{compact(post.likeCount)}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => onOpen(post)} style={s.action} accessibilityLabel="Comments">
            <Ionicons name="chatbubble-outline" size={21} color={C.text2} />
            <Text style={s.actionTxt}>{compact(post.commentCount)}</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
          <Ionicons name="eye-outline" size={15} color={C.muted} />
          <Text style={s.seen}>{isVideo ? `${compact(post.viewCount)} views` : `Seen by ${compact(post.viewCount)}`}</Text>
        </View>
      )}

      {hasMedia && (post.title || post.content) ? (
        <View style={{ paddingHorizontal: 14, paddingTop: 6 }}>
          {post.title ? <Text style={s.title}>{post.title}</Text> : null}
          {post.content ? <RichText text={post.content} clamp={120} prefix={post.author.name} /> : null}
        </View>
      ) : null}

      {isDraft ? (
        <View style={{ flexDirection: "row", gap: 8, padding: 14 }}>
          <TouchableOpacity style={s.smallBtn} onPress={() => onEdit(post)}><Text style={s.smallBtnTxt}>Edit & post</Text></TouchableOpacity>
          <TouchableOpacity style={s.smallBtn} onPress={() => onDelete(post)}><Text style={[s.smallBtnTxt, { color: C.danger }]}>Delete</Text></TouchableOpacity>
        </View>
      ) : (
        <>
          {post.commentCount > 0 && (
            <Text style={s.viewAll} onPress={() => onOpen(post)}>
              View all {post.commentCount} comment{post.commentCount === 1 ? "" : "s"}
            </Text>
          )}
          <View style={s.commentRow}>
            <Avatar name={meName || "?"} size={28} />
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Add a comment…"
              placeholderTextColor={C.muted}
              maxLength={1000}
              style={s.commentInput}
              onSubmitEditing={send}
              returnKeyType="send"
            />
            <TouchableOpacity onPress={send} disabled={!comment.trim() || sending}>
              <Text style={[s.postBtn, (!comment.trim() || sending) && { color: C.muted }]}>Post</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

export const s = StyleSheet.create({
  avatar: { backgroundColor: C.primaryTint, borderWidth: 1, borderColor: C.primaryBorder, alignItems: "center", justifyContent: "center" },
  avatarTxt: { color: C.primaryDark, fontWeight: "700" },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, maxWidth: 150 },
  pillTxt: { fontSize: 12, fontWeight: "600", color: C.muted },
  body: { fontSize: 15, color: C.ink, lineHeight: 21 },
  bold: { fontWeight: "700", color: C.ink },
  tag: { color: C.primary, fontWeight: "600" },
  more: { color: C.muted, fontWeight: "600" },
  carousel: { width: "100%", backgroundColor: "#0f1115" },
  counter: { position: "absolute", top: 10, right: 10, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  counterTxt: { color: "#fff", fontSize: 12, fontWeight: "600" },
  arrow: { position: "absolute", top: "45%", width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.9)", alignItems: "center", justifyContent: "center" },
  dots: { position: "absolute", bottom: 10, alignSelf: "center", flexDirection: "row", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.6)" },
  videoWrap: { width: "100%", backgroundColor: "#0f1115" },
  reel: { width: "70%", maxWidth: 320, aspectRatio: 9 / 16, borderRadius: 12, overflow: "hidden", backgroundColor: "#000" },
  reelTag: { position: "absolute", backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  reelTagTxt: { color: "#fff", fontSize: 11, fontWeight: "700" },
  playBig: { position: "absolute", top: "50%", left: "50%", marginLeft: -28, marginTop: -28, width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center" },
  muteBtn: { position: "absolute", right: 8, bottom: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  menu: { position: "absolute", right: 0, top: 34, zIndex: 20, elevation: 6, backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: C.border, minWidth: 150, paddingVertical: 4, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  menuItem: { paddingHorizontal: 14, paddingVertical: 10 },
  menuTxt: { fontSize: 15, color: C.ink },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, overflow: "visible", marginBottom: 14 },
  cardPinned: { borderColor: C.primaryBorder, borderWidth: 1.5 },
  cardDraft: { borderStyle: "dashed" },
  banner: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.primaryTint, paddingHorizontal: 14, paddingVertical: 7, borderTopLeftRadius: 15, borderTopRightRadius: 15 },
  bannerTxt: { fontSize: 12, fontWeight: "700", color: C.primaryDark },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, zIndex: 10 },
  name: { fontSize: 15, fontWeight: "700", color: C.ink },
  meta: { fontSize: 12, color: C.muted, marginTop: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 14, paddingBottom: 8 },
  title: { fontSize: 17, fontWeight: "700", color: C.ink, marginBottom: 4 },
  actions: { flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 14, paddingTop: 10 },
  action: { flexDirection: "row", alignItems: "center", gap: 5 },
  actionTxt: { fontSize: 14, color: C.text2, fontWeight: "600" },
  seen: { fontSize: 12, color: C.muted, marginLeft: 4 },
  viewAll: { fontSize: 13, color: C.muted, paddingHorizontal: 14, paddingTop: 6 },
  commentRow: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, borderTopColor: C.border, marginTop: 10, paddingHorizontal: 14, paddingVertical: 8 },
  commentInput: { flex: 1, fontSize: 14, color: C.ink, paddingVertical: 6 },
  postBtn: { fontSize: 14, fontWeight: "700", color: C.primary },
  smallBtn: { borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  smallBtnTxt: { fontSize: 14, fontWeight: "600", color: C.ink },
});
