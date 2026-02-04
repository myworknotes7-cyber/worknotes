import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  PauseIcon,
  PlayIcon,
  SpeakerLoudIcon,
  TrackNextIcon,
  TrackPreviousIcon,
} from "@radix-ui/react-icons";

import { formatPlayerTime } from "../../utils/inboxUtils";

export function AudioPlayer(props: {
  src: string;
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  autoPlay?: boolean;
  onLoadStart?: () => void;
  onCanPlay?: () => void;
  onError?: () => void;
}) {
  const { src, hasPrev, hasNext, onPrev, onNext, autoPlay, onLoadStart, onCanPlay, onError } = props;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
  }, [src]);
  useEffect(() => {
    if (!autoPlay) return;
    const audio = audioRef.current;
    if (!audio) return;
    const play = async () => {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    };
    void play();
  }, [autoPlay, src]);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    function handleTime() {
      setCurrent(audio.currentTime || 0);
    }
    function handleMeta() {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    }
    function handleEnded() {
      setPlaying(false);
    }
    function handleVolume() {
      setVolume(audio.volume);
      setMuted(audio.muted);
    }
    audio.addEventListener("timeupdate", handleTime);
    audio.addEventListener("loadedmetadata", handleMeta);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("volumechange", handleVolume);
    return () => {
      audio.removeEventListener("timeupdate", handleTime);
      audio.removeEventListener("loadedmetadata", handleMeta);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("volumechange", handleVolume);
    };
  }, []);
  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }
  function updateSeek(next: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(next)) return;
    audio.currentTime = next;
    setCurrent(next);
  }
  function updateVolume(next: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(next)) return;
    audio.volume = Math.min(1, Math.max(0, next));
    if (audio.volume == 0) audio.muted = true;
    else audio.muted = false;
  }
  function toggleMute() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
    setMuted(audio.muted);
  }
  return (
    <div className="flex flex-nowrap items-center gap-1 rounded-[12px] border border-[var(--glass-border)] bg-[var(--surface2)] px-2 py-1 w-full max-w-full">
      <button
        type="button"
        className="h-6 w-6 shrink-0 rounded-full bg-[var(--surface)] border border-[var(--glass-border)] flex items-center justify-center"
        onClick={hasPrev ? onPrev : undefined}
        disabled={!hasPrev}
        aria-label="Предыдущий трек"
      >
        <TrackPreviousIcon width={13} height={13} className="text-[var(--text)]" />
      </button>
      <button
        type="button"
        className="h-7 w-7 shrink-0 rounded-full bg-[var(--surface)] border border-[var(--glass-border)] flex items-center justify-center"
        onClick={togglePlay}
        aria-label={playing ? "Пауза" : "Воспроизвести"}
      >
        {playing ? <PauseIcon width={15} height={15} /> : <PlayIcon width={15} height={15} />}
      </button>
      <div className={`flex items-center gap-0.5 shrink-0 ${playing ? "" : "opacity-40"}`} aria-hidden="true">
        <span className={`h-1.5 w-0.5 rounded-full bg-[var(--muted)] ${playing ? "animate-pulse" : ""}`} style={{ animationDelay: "0ms" }} />
        <span className={`h-2.5 w-0.5 rounded-full bg-[var(--muted)] ${playing ? "animate-pulse" : ""}`} style={{ animationDelay: "120ms" }} />
        <span className={`h-1.5 w-0.5 rounded-full bg-[var(--muted)] ${playing ? "animate-pulse" : ""}`} style={{ animationDelay: "240ms" }} />
      </div>
      <div className="text-[10px] tabular-nums min-w-[44px] shrink-0 whitespace-nowrap">
        -{formatPlayerTime(Math.max(0, duration - current))}
      </div>
      <input
        type="range"
        min={0}
        max={Math.max(0.1, duration || 0)}
        step={0.1}
        value={Math.min(current, duration || 0)}
        onChange={(e) => updateSeek(Number(e.target.value))}
        className="flex-1 min-w-[64px] accent-[var(--accent)]"
        aria-label="Перемотка"
      />
      <button
        type="button"
        className={`h-6 w-6 shrink-0 rounded-full bg-[var(--surface)] border border-[var(--glass-border)] flex items-center justify-center ${muted ? "opacity-60" : ""}`}
        onClick={toggleMute}
        aria-label={muted ? "Включить звук" : "Выключить звук"}
      >
        <SpeakerLoudIcon width={13} height={13} />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={muted ? 0 : volume}
        onChange={(e) => updateVolume(Number(e.target.value))}
        className="w-12 min-w-[36px] accent-[var(--accent)]"
        aria-label="Громкость"
      />
      <button
        type="button"
        className="h-6 w-6 shrink-0 rounded-full bg-[var(--surface)] border border-[var(--glass-border)] flex items-center justify-center"
        onClick={hasNext ? onNext : undefined}
        disabled={!hasNext}
        aria-label="Следующий трек"
      >
        <TrackNextIcon width={13} height={13} className="text-[var(--text)]" />
      </button>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadStart={onLoadStart}
        onCanPlay={onCanPlay}
        onError={onError}
      />
    </div>
  );
}
export function ImageViewer(props: {
  src: string;
  testId?: string;
  onOpen?: () => void;
  showLink?: boolean;
  linkLabel?: string;
  heightClass?: string;
}) {
  const { src, testId, onOpen, showLink, linkLabel, heightClass } = props;
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  useEffect(() => {
    if (!src) {
      setStatus("error");
      return;
    }
    setStatus("loading");
  }, [src]);
  return (
    <div data-testid={testId}>
      {status === "loading" ? <div className="small muted mb-2">{"Загрузка изображения..."}</div> : null}
      {status === "error" ? (
        <div className="small text-[var(--danger)] mb-2">{"Не удалось загрузить изображение."}</div>
      ) : null}
      {src ? (
        onOpen ? (
          <button
            type="button"
            className="block w-full"
            onClick={onOpen}
            aria-label="Открыть изображение"
          >
            <img
              src={src}
              alt=""
              className={`w-full ${heightClass || "max-h-[320px]"} object-contain rounded border border-[var(--border)] bg-[var(--surface)]`}
              onLoad={() => setStatus("ready")}
              onError={() => setStatus("error")}
            />
          </button>
        ) : (
          <div className="w-full">
            <img
              src={src}
              alt=""
              className={`w-full ${heightClass || "max-h-[320px]"} object-contain rounded border border-[var(--border)] bg-[var(--surface)]`}
              onLoad={() => setStatus("ready")}
              onError={() => setStatus("error")}
            />
          </div>
        )
      ) : null}
      {showLink && src ? (
        <div className="row mt-2">
          <a href={src} target="_blank" rel="noreferrer" className="small muted underline">
            {linkLabel || "Открыть/скачать"}
          </a>
        </div>
      ) : null}
    </div>
  );
}
export function FileVisual(props: {
  visual: { kind: string; icon: ReactNode; thumbUrl?: string };
  size: number;
  showThumb?: boolean;
  iconTestId?: string;
  thumbTestId?: string;
}) {
  const { visual, size, showThumb, iconTestId = "file-icon", thumbTestId = "file-thumb" } = props;
  const sizeClass =
    size >= 56
      ? "h-14 w-14"
      : size >= 36
        ? "h-9 w-9"
        : size >= 32
          ? "h-8 w-8"
          : "h-7 w-7";
  if (showThumb && visual.kind === "image" && visual.thumbUrl) {
    return (
      <div className={`fileThumb ${sizeClass}`} data-testid={thumbTestId}>
        <img src={visual.thumbUrl} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div className={`fileIcon ${sizeClass}`} data-testid={iconTestId}>
      {visual.icon}
    </div>
  );
}
