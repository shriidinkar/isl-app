import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Repeat,
  RotateCcw,
} from "lucide-react";
import type { GlossItem, VocabEntry } from "../types";
import { HandDiagram } from "./HandDiagram";

interface SignStagePlayerProps {
  items: GlossItem[];
  isQuestion: boolean;
  vocabMap: Map<string, VocabEntry>;
  onOpenFingerspellChart?: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25];

export function SignStagePlayer({
  items,
  isQuestion,
  vocabMap,
  onOpenFingerspellChart,
}: SignStagePlayerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [letterIndex, setLetterIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [speed, setSpeed] = useState(1);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Reset player cleanly when items change
  useEffect(() => {
    setActiveIndex(0);
    setLetterIndex(0);
    setIsPlaying(items.length > 0);
  }, [items]);

  const currentItem = items[activeIndex] ?? null;

  const activeLetters = useMemo(() => {
    if (!currentItem || currentItem.type !== "fingerspell") return [];
    const raw =
      currentItem.letters && currentItem.letters.length > 0
        ? currentItem.letters
        : Array.from(currentItem.word ?? "");
    return raw.map((c) => c.toUpperCase());
  }, [currentItem]);

  const activeVocab =
    currentItem?.type === "sign" && currentItem.gloss
      ? vocabMap.get(currentItem.gloss)
      : undefined;

  // Apply playbackRate to video element when playing real clips
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
      if (isPlaying) {
        videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
      }
    }
  }, [isPlaying, speed, activeIndex, currentItem?.clip]);

  const advanceStep = () => {
    if (items.length === 0) return;
    if (
      currentItem?.type === "fingerspell" &&
      letterIndex + 1 < activeLetters.length
    ) {
      setLetterIndex((prev) => prev + 1);
      return;
    }
    if (activeIndex + 1 < items.length) {
      setActiveIndex((prev) => prev + 1);
      setLetterIndex(0);
    } else if (loop) {
      setActiveIndex(0);
      setLetterIndex(0);
    } else {
      setIsPlaying(false);
    }
  };

  // Timer for schematic / fingerspelling steps when there is no video clip
  useEffect(() => {
    if (!isPlaying || !currentItem) return;
    if (currentItem.type === "sign" && currentItem.clip) {
      return; // handled by video onEnded
    }
    const baseMs = currentItem.type === "fingerspell" ? 950 : 1600;
    const timer = window.setTimeout(advanceStep, baseMs / speed);
    return () => window.clearTimeout(timer);
  });

  const handlePrev = () => {
    if (items.length === 0) return;
    setLetterIndex(0);
    setActiveIndex((i) => Math.max(0, i - 1));
  };

  const handleNext = () => {
    if (items.length === 0) return;
    setLetterIndex(0);
    setActiveIndex((i) => Math.min(items.length - 1, i + 1));
  };

  const handleReplay = () => {
    setActiveIndex(0);
    setLetterIndex(0);
    setIsPlaying(true);
  };

  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col items-center justify-center min-h-[430px] text-center">
        <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 font-mono text-sm mb-3">
          ISL
        </div>
        <h3 className="text-base font-semibold text-slate-900">
          Ready to translate into Indian Sign Language
        </h3>
        <p className="text-sm text-slate-500 max-w-md mt-1">
          Enter English or Hindi text, record speech from your microphone, or upload an audio/video file to preview the ordered ISL gloss sequence.
        </p>
      </div>
    );
  }

  const activeChar = activeLetters[letterIndex] ?? activeLetters[0] ?? "";

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col h-full">
      {/* Stage Viewport */}
      <div className="relative bg-slate-950 text-white min-h-[320px] flex flex-col justify-between">
        {/* Top stage bar */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2 text-xs text-slate-300 z-10">
          <div className="flex items-center gap-2 font-mono tabular-nums">
            <span>
              Step {activeIndex + 1} / {items.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {currentItem?.type === "fingerspell"
                ? "Fingerspelling"
                : activeVocab?.category ?? "Sign"}
            </span>
          </div>
          {isQuestion && (
            <span className="text-xs font-medium text-amber-300">
              Question expression: Raised eyebrows + forward lean
            </span>
          )}
        </div>

        {/* Center Visual: Video Clip OR Articulated Schematic */}
        <div className="flex-1 flex items-center justify-center px-4 py-2">
          {currentItem?.type === "sign" && currentItem.clip ? (
            <video
              ref={videoRef}
              key={`${activeIndex}-${currentItem.clip}`}
              src={currentItem.clip}
              muted
              playsInline
              onEnded={advanceStep}
              className="max-h-[240px] w-auto rounded-lg object-contain bg-slate-900"
            />
          ) : currentItem?.type === "fingerspell" ? (
            <HandDiagram mode="fingerspell" char={activeChar} />
          ) : (
            <HandDiagram
              mode="sign"
              gloss={currentItem?.gloss}
              category={activeVocab?.category}
              isQuestion={isQuestion}
            />
          )}
        </div>

        {/* Bottom Caption Scrim */}
        <div className="bg-gradient-to-t from-black/80 via-black/45 to-transparent px-5 py-4 flex items-end justify-between gap-4">
          <div>
            {currentItem?.type === "fingerspell" ? (
              <>
                <div className="flex items-center gap-1.5 font-mono text-lg font-semibold tracking-wider">
                  <span className="text-blue-400">#</span>
                  {activeLetters.map((ltr, idx) => (
                    <button
                      key={`${ltr}-${idx}`}
                      type="button"
                      onClick={() => {
                        setLetterIndex(idx);
                        setIsPlaying(false);
                      }}
                      className={`px-1.5 py-0.5 rounded transition-colors ${
                        idx === letterIndex
                          ? "bg-blue-600 text-white"
                          : "text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {ltr}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Source word: {currentItem.word}
                  {currentItem.approximate ? " · Devanagari transliteration" : ""}
                </p>
              </>
            ) : (
              <>
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xl font-semibold tracking-tight text-white">
                    {currentItem?.gloss}
                  </span>
                  {activeVocab && (
                    <span className="text-sm text-slate-300">
                      {activeVocab.word_en} · {activeVocab.word_hi}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {onOpenFingerspellChart && (
            <button
              type="button"
              onClick={onOpenFingerspellChart}
              className="text-xs text-slate-300 hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              A–Z / 0–9 guide
            </button>
          )}
        </div>
      </div>

      {/* Transport Controls */}
      <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrev}
            disabled={activeIndex === 0}
            aria-label="Previous sign"
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Play Sequence
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={activeIndex >= items.length - 1}
            aria-label="Next sign"
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay sequence"
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setLoop((l) => !l)}
            aria-label="Toggle loop"
            aria-pressed={loop}
            className={`p-2 rounded-lg border transition-colors ${
              loop
                ? "border-blue-600 bg-blue-50 text-blue-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Repeat className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors ${
                speed === s
                  ? "bg-white text-slate-900 font-semibold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Ordered Gloss Timeline Strip */}
      <div className="p-5 flex-1">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-medium text-slate-500">
            Ordered ISL Gloss Timeline
          </span>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {items.length} {items.length === 1 ? "token" : "tokens"}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {items.map((item, idx) => {
            const label =
              item.type === "sign"
                ? item.gloss ?? ""
                : `#${(item.letters?.join("") || item.word || "").toUpperCase()}`;
            const isActive = idx === activeIndex;
            const vocab = item.gloss ? vocabMap.get(item.gloss) : undefined;
            return (
              <button
                key={`${label}-${idx}`}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setLetterIndex(0);
                  setIsPlaying(false);
                }}
                className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                  isActive
                    ? "border-blue-600 bg-blue-50 text-blue-950"
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="font-mono text-xs font-semibold">
                    {label}
                  </span>
                  {item.ambiguous && (
                    <span className="text-[11px] font-medium text-amber-700">
                      Check
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[140px]">
                  {item.type === "fingerspell"
                    ? "Fingerspell"
                    : vocab
                      ? `${vocab.word_en} · ${vocab.word_hi}`
                      : "Sign"}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
