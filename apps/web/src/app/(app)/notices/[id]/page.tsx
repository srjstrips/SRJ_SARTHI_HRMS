"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { feedApi, type Post } from "@/components/feed/lib";
import { ChevronLeft } from "@/components/feed/bits";
import { PostDetailView } from "@/components/feed/PostDetailView";
import { CreatePostModal } from "@/components/feed/CreatePostModal";
import { ViewersModal } from "@/components/feed/Overlays";
import { useFeedBasics } from "@/components/feed/useFeedBasics";

/** Single post page — used by shared links and notifications. */
export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const postId = Number(id);
  const { me, departments, deptName } = useFeedBasics();
  const [editing, setEditing] = useState<Post | null>(null);
  const [viewersOf, setViewersOf] = useState<Post | null>(null);
  const [version, setVersion] = useState(0);

  async function remove(p: Post) {
    if (!confirm("Delete this post? Its photos, likes and comments will be removed too.")) return;
    try {
      await feedApi.remove(p.id);
      toast.success("Post deleted");
      router.push("/notices");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-[1180px] space-y-4">
      <Link href="/notices" className="inline-flex items-center gap-1 text-[1.125rem] text-ink-secondary hover:text-ink">
        <ChevronLeft size={16} /> Announcements
      </Link>
      {Number.isInteger(postId) && postId > 0 ? (
        <PostDetailView
          key={version}
          postId={postId}
          me={me}
          deptName={deptName}
          layout="page"
          onEdit={setEditing}
          onDelete={remove}
          onShowViewers={setViewersOf}
        />
      ) : (
        <p className="py-10 text-center text-[1.125rem] text-ink-secondary">Post not found</p>
      )}

      {editing && me && (
        <CreatePostModal
          me={me}
          departments={departments}
          initialType={editing.type}
          editing={editing}
          onClose={() => setEditing(null)}
          onSaved={() => setVersion((v) => v + 1)}
        />
      )}
      {viewersOf && <ViewersModal post={viewersOf} onClose={() => setViewersOf(null)} />}
    </div>
  );
}
