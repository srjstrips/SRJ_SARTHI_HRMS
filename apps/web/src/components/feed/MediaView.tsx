"use client";
import { useEffect, useRef, useState } from "react";
import type { Media, PostType } from "./lib";
import { ChevronLeft, ChevronRight, MuteIcon, PlayIcon, SoundIcon } from "./bits";

const cx = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(" ");

/** Photos (carousel), video or reel for one post. `fill` = stretch to parent height (detail view). */
export function MediaView({
  type,
  media,
  fill = false,
  onOpen,
}: {
  type: PostType;
  media: Media[];
  fill?: boolean;
  onOpen?: () => void;
}) {
  if (!media.length) return null;
  if (type === "reel" || type === "video") {
    const v = media.find((m) => m.kind === "video") ?? media[0];
    return <VideoPlayer media={v} reel={type === "reel"} fill={fill} />;
  }
  return <PhotoCarousel media={media} fill={fill} onOpen={onOpen} />;
}

function PhotoCarousel({ media, fill, onOpen }: { media: Media[]; fill: boolean; onOpen?: () => void }) {
  const [i, setI] = useState(0);
  const n = media.length;
  const go = (d: number) => setI((v) => Math.min(n - 1, Math.max(0, v + d)));
  const touchX = useRef<number | null>(null);

  return (
    <div
      className={cx("relative w-full select-none overflow-hidden bg-[#0f1115]", fill ? "aspect-[4/5] md:aspect-auto md:h-full" : "aspect-[4/5]")}
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        touchX.current = null;
      }}
    >
      <div className="flex h-full transition-transform duration-300" style={{ transform: `translateX(-${i * 100}%)` }}>
        {media.map((m, idx) => (
          <div key={m.id} className="flex h-full w-full shrink-0 items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={m.url}
              alt={m.fileName}
              loading={idx === 0 ? "eager" : "lazy"}
              onClick={onOpen}
              className={cx("h-full w-full object-contain", onOpen && "cursor-pointer")}
              draggable={false}
            />
          </div>
        ))}
      </div>

      {n > 1 && (
        <>
          <span className="absolute right-3 top-3 rounded-full border border-white/40 bg-black/50 px-2 py-0.5 text-[1.125rem] font-medium text-white">
            {i + 1} / {n}
          </span>
          {i > 0 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => go(-1)}
              className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow hover:bg-white"
            >
              <ChevronLeft size={18} />
            </button>
          )}
          {i < n - 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => go(1)}
              className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow hover:bg-white"
            >
              <ChevronRight size={18} />
            </button>
          )}
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {media.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                aria-label={`Photo ${idx + 1}`}
                onClick={() => setI(idx)}
                className={cx("h-1.5 w-1.5 rounded-full", idx === i ? "bg-brand" : "bg-white/60")}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function fmt(sec: number) {
  if (!Number.isFinite(sec)) return "";
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function VideoPlayer({ media, reel, fill }: { media: Media; reel: boolean; fill: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);

  // Reels autoplay muted while at least 60% visible, like a social feed.
  useEffect(() => {
    if (!reel || !wrap.current) return;
    const el = wrap.current;
    const io = new IntersectionObserver(
      ([e]) => {
        const v = ref.current;
        if (!v) return;
        if (e.intersectionRatio >= 0.6) v.play().catch(() => undefined);
        else v.pause();
      },
      { threshold: [0, 0.6, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reel]);

  if (!reel) {
    return (
      <div className={cx("w-full bg-[#0f1115]", fill ? "aspect-video md:flex md:aspect-auto md:h-full md:items-center" : "aspect-video")}>
        <video
          src={media.url}
          controls
          preload="metadata"
          playsInline
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div ref={wrap} className={cx("flex w-full justify-center bg-[#0f1115]", fill ? "py-4 md:h-full md:items-center md:py-0" : "py-4")}>
      <div className={cx("relative overflow-hidden rounded-lg bg-black", fill ? "aspect-[9/16] w-[min(100%,320px)] md:h-full md:w-auto" : "aspect-[9/16] w-[min(100%,320px)]")}>
        <video
          ref={ref}
          src={`${media.url}#t=0.1`}
          muted={muted}
          loop
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onClick={() => {
            const v = ref.current;
            if (!v) return;
            if (v.paused) v.play().catch(() => undefined);
            else v.pause();
          }}
          className="h-full w-full cursor-pointer object-cover"
        />
        <span className="pointer-events-none absolute left-2 top-2 rounded-full border border-white/40 bg-black/50 px-2 py-0.5 text-[1.125rem] font-medium text-white">
          Reel
        </span>
        {duration > 0 && (
          <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[1.125rem] font-medium text-white">
            {fmt(duration)}
          </span>
        )}
        {!playing && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink">
            <PlayIcon size={22} />
          </span>
        )}
        <button
          type="button"
          aria-label={muted ? "Unmute" : "Mute"}
          onClick={() => setMuted((m) => !m)}
          className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white"
        >
          {muted ? <MuteIcon size={16} /> : <SoundIcon size={16} />}
        </button>
      </div>
    </div>
  );
}
