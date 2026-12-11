"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Heart, MessageCircle, Pause, Play, Volume2 } from "lucide-react";
import { FLAGSHIP_COMPANIONS } from "@/data/companions";
import { CHARACTERS } from "@/lib/characters";
import { SHORTS_GENRES, SHORTS_SERIES } from "@/lib/shortsCatalog";
import { staticPortraitUrl } from "@/lib/portraitFallback";
import { speakWithNeuralVoice } from "@/lib/kokoroTts";
import { generateStudioVideoClip } from "@/lib/canvasVideoExporter";
import {
  isTypingTarget,
  kenBurnsMotion,
  stepFromKey,
  stepFromSwipe,
  stepFromWheel,
  usableShortVideo,
  type WheelGate,
} from "@/lib/shortsPlayback";

const CAST: Record<string, string> = {
  "yes-maam": "sloane-kensington",
  "neighbor-key": "chloe-parker",
  "cuck-toast": "nadine-okoye",
  "joi-nights": "aria-velasco",
  stepsister: "yumi-chen",
  "sph-desk": "camille-laurent",
  "blindfold-hour": "raven-vance",
};

export function ShortsFeed({
  onHome,
  onChat,
}: {
  onHome: () => void;
  onChat: (id: string) => void;
}) {
  const [genre, setGenre] = useState<string>("All");
  const [paused, setPaused] = useState(false);
  const [pace, setPace] = useState<1 | 1.5>(1);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [failedVideo, setFailedVideo] = useState<Record<string, boolean>>({});
  const stageRef = useRef<HTMLDivElement>(null);
  const wheelGate = useRef<WheelGate>({ accum: 0, lockedUntil: 0 });
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const activeRef = useRef(0);
  const countRef = useRef(1);

  const items = useMemo(() => {
    const filtered = genre === "All" ? SHORTS_SERIES : SHORTS_SERIES.filter((s) => s.genre === genre);
    return filtered.map((series, idx) => {
      const companion = FLAGSHIP_COMPANIONS.find((c) => c.id === CAST[series.id]);
      const character =
        (companion && CHARACTERS.find((c) => c.id === companion.id)) ||
        CHARACTERS[idx % CHARACTERS.length];
      const ep = series.episodes[0];
      return {
        series,
        ep,
        character,
        portrait: companion?.portraitUrl || staticPortraitUrl(character.id),
        videoUrl: usableShortVideo(companion?.previewVideoUrl),
        motion: kenBurnsMotion(idx),
      };
    });
  }, [genre]);

  useEffect(() => {
    setActive(0);
  }, [genre]);

  useEffect(() => {
    activeRef.current = active;
    countRef.current = items.length;
  }, [active, items.length]);

  const go = useCallback((dir: -1 | 1) => {
    setActive((i) => {
      const next = i + dir;
      if (next < 0 || next >= countRef.current) return i;
      return next;
    });
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const step = stepFromKey(e.key);
      if (!step) return;
      e.preventDefault();
      go(step);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = performance.now();
      const next = stepFromWheel(wheelGate.current, e.deltaY, now);
      wheelGate.current = next.gate;
      if (next.step) go(next.step);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
    };
  }, [go]);

  const exportClip = async (seriesId: string, portraitUrl: string, title: string) => {
    if (exportingId) return;
    setExportingId(seriesId);
    setExportNote("Rendering 5s WebM motion clip…");
    try {
      const res = await generateStudioVideoClip({
        imageUrl: portraitUrl,
        motionId: "slow-zoom-blink",
        durationSec: 5,
        speed: pace === 1.5 ? 1.25 : 1,
        prompt: `${title}, smooth motion loop, adult fictional companion`,
      });
      const a = document.createElement("a");
      a.href = res.videoUrl;
      a.download = `${seriesId}.webm`;
      a.click();
      setExportNote(`Saved 5s clip via ${res.engine}`);
    } catch {
      setExportNote("Video export failed — try again in a desktop/mobile Chromium browser.");
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <button type="button" onClick={onHome} className="text-xs text-[#00f5ff] hover:underline">
          ← Home
        </button>
        <h1 className="font-display text-xl font-extrabold text-[#f7f7fc] neon-text-glow">Velvet Shorts 2.0</h1>
        <span className="rounded-full border border-[#ff1e8e]/35 bg-[#ff1e8e]/10 px-2.5 py-0.5 text-[10px] font-bold text-pink-200">
          {items.length} clips
        </span>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-2">
        {["All", ...SHORTS_GENRES].map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGenre(g)}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold border transition ${
              genre === g ? "chip-active" : "border-white/15 text-[#a6a6c4] hover:border-[#ff1e8e]/50"
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      <div
        ref={stageRef}
        className="relative min-h-0 flex-1 overflow-hidden rounded-3xl"
        style={{ touchAction: "none" }}
        aria-label="Shorts feed"
        onTouchStart={(e) => {
          if ((e.target as HTMLElement).closest("button, a, input, textarea")) return;
          const t = e.changedTouches[0];
          touchStart.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (!start) return;
          const t = e.changedTouches[0];
          const dx = start.x - t.clientX;
          const dy = start.y - t.clientY;
          if (Math.abs(dx) > Math.abs(dy)) return;
          const step = stepFromSwipe(dy);
          if (step) go(step);
        }}
      >
        {items.map(({ series, ep, character, portrait, videoUrl, motion }, idx) => {
          const isActive = idx === active;
          const showVideo = Boolean(videoUrl) && !failedVideo[series.id];
          const playing = isActive && !paused;
          const liked = Boolean(likedIds[series.id]);
          return (
            <section
              key={series.id}
              aria-hidden={!isActive}
              className="absolute inset-0"
              style={{
                transform: `translate3d(0, ${(idx - active) * 100}%, 0)`,
                transition: "transform 420ms cubic-bezier(.22,.8,.3,1)",
              }}
            >
              <div className="relative h-full w-full overflow-hidden bg-[#05050a]">
                {isActive && showVideo ? (
                  <video
                    key={videoUrl}
                    src={videoUrl || undefined}
                    poster={portrait}
                    autoPlay={playing}
                    muted
                    loop
                    playsInline
                    className="absolute inset-0 h-full w-full object-cover object-top"
                    onError={() => setFailedVideo((prev) => ({ ...prev, [series.id]: true }))}
                    ref={(node) => {
                      if (!node) return;
                      if (playing) void node.play().catch(() => setFailedVideo((prev) => ({ ...prev, [series.id]: true })));
                      else node.pause();
                    }}
                  />
                ) : (
                  <img
                    src={portrait}
                    alt={character.name}
                    data-playing={playing ? "true" : "false"}
                    data-motion={motion}
                    style={{ animationDuration: pace === 1.5 ? "5.5s" : "8s" }}
                    className="vm-short-photo"
                  />
                )}

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05050a] via-transparent to-black/25" />
                <div className="absolute left-3 top-3 z-20 rounded-full border border-[#00ffa3]/40 bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-[#00ffa3]">
                  {paused ? "Paused" : showVideo && isActive ? "Clip" : "Portrait motion"} · {idx + 1}/{items.length}
                </div>

                <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2.5">
                  <button type="button" aria-label="Like Short" onClick={() => setLikedIds((prev) => ({ ...prev, [series.id]: !prev[series.id] }))} className={`flex h-11 w-11 items-center justify-center rounded-full neon-glass ${liked ? "text-[#ff1e8e]" : "text-white"}`}>
                    <Heart className={`h-5 w-5 ${liked ? "fill-current" : ""}`} />
                  </button>
                  <button type="button" aria-label="Chat in Scene" onClick={() => onChat(character.id)} className="flex h-11 w-11 items-center justify-center rounded-full neon-glass text-[#00f5ff]">
                    <MessageCircle className="h-5 w-5" />
                  </button>
                  <button type="button" aria-label="Play Audio" onClick={() => void speakWithNeuralVoice(`${ep.title}. ${series.blurb}`, { voiceId: character.voiceId })} className="flex h-11 w-11 items-center justify-center rounded-full neon-glass text-pink-200">
                    <Volume2 className="h-5 w-5" />
                  </button>
                  <button type="button" onClick={() => setPace((p) => (p === 1 ? 1.5 : 1))} className="flex h-11 w-11 items-center justify-center rounded-full neon-glass text-[11px] font-bold text-[#00f5ff]">
                    {pace}x
                  </button>
                  <button type="button" aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused((p) => !p)} className="flex h-11 w-11 items-center justify-center rounded-full neon-glass text-white">
                    {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                  <button type="button" aria-label="Export .webm video clip" disabled={exportingId === series.id} onClick={() => void exportClip(series.id, portrait, ep.title)} className="flex h-11 w-11 items-center justify-center rounded-full neon-glass text-[#00ffa3] disabled:opacity-50">
                    <Download className={`h-4 w-4 ${exportingId === series.id ? "animate-bounce" : ""}`} />
                  </button>
                </div>

                {exportNote && exportingId === null && isActive && (
                  <div className="absolute left-3 top-12 z-20 rounded-full border border-[#00ffa3]/40 bg-black/75 px-3 py-1 text-[10px] font-semibold text-[#00ffa3]">
                    {exportNote}
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#05050a] via-black/80 to-transparent p-5 pb-6 pr-16 lg:pb-5">
                  <div className="mb-1.5 flex items-center gap-2">
                    {ep.spicy && <span className="rounded-full bg-[#ff1e8e] px-2 py-0.5 text-[10px] font-bold text-white">18+ SPICY</span>}
                    <span className="rounded-full border border-[#00f5ff]/40 bg-[#00f5ff]/15 px-2 py-0.5 text-[10px] font-bold text-[#00f5ff]">{series.genre}</span>
                  </div>
                  <div className="text-xs font-semibold text-pink-300">{character.name} · {series.title}</div>
                  <div className="mt-0.5 text-base font-extrabold text-white">{ep.title}</div>
                  <p className="mt-1 line-clamp-2 text-xs text-[#a6a6c4]">{series.blurb}</p>
                  <button type="button" onClick={() => onChat(character.id)} className="neon-btn-primary mt-3 w-full rounded-full py-2.5 text-xs font-bold text-white">
                    💬 Chat in Scene with {character.name.split(" ")[0]}
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
