import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  FileAudio,
  Loader2,
  Mic,
  Square,
  Upload,
} from "lucide-react";
import type { MediaSentence, TextToIslResult, VocabEntry } from "../types";
import { SignStagePlayer } from "./SignStagePlayer";

interface TranslatePanelProps {
  vocab: VocabEntry[];
  onOpenFingerspellChart: () => void;
}

const SAMPLE_PHRASES = [
  { label: "EN · School", text: "I am going to school" },
  { label: "EN · Name", text: "Hello my name is Priya" },
  { label: "EN · Question", text: "What is your name?" },
  { label: "HI · School", text: "मैं कल स्कूल जाऊँगा" },
  { label: "HI · Question", text: "क्या तुम स्कूल जाते हो" },
  { label: "HI · Food", text: "मैं खाना खाता हूँ" },
];

export function TranslatePanel({
  vocab,
  onOpenFingerspellChart,
}: TranslatePanelProps) {
  const [text, setText] = useState("I am going to school");
  const [lang, setLang] = useState<"auto" | "en" | "hi">("auto");
  const [reorder, setReorder] = useState(true);
  const [useLlm, setUseLlm] = useState(false);

  const [result, setResult] = useState<TextToIslResult | null>(null);
  const [mediaSentences, setMediaSentences] = useState<MediaSentence[]>([]);
  const [selectedSentenceIdx, setSelectedSentenceIdx] = useState(0);

  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>([15, 22, 18, 26, 16, 20]);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const vocabMap = useMemo(() => {
    const m = new Map<string, VocabEntry>();
    for (const v of vocab) m.set(v.gloss_id, v);
    return m;
  }, [vocab]);

  const translateText = async (overrideText?: string) => {
    const input = (overrideText ?? text).trim();
    if (!input) return;
    setLoading(true);
    setError(null);
    setMediaSentences([]);
    try {
      const res = await fetch("/api/text-to-isl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: input,
          lang: lang === "auto" ? "en" : lang,
          reorder,
          use_llm: useLlm,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Translation failed");
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to translate text");
    } finally {
      setLoading(false);
    }
  };

  // Run initial translation on mount so the stage starts populated
  useEffect(() => {
    translateText("I am going to school");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      // Live audio visualizer
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      source.connect(analyser);
      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(dataArr);
        setAudioLevels([
          Math.max(12, Math.round((dataArr[1] / 255) * 100)),
          Math.max(12, Math.round((dataArr[2] / 255) * 100)),
          Math.max(12, Math.round((dataArr[3] / 255) * 100)),
          Math.max(12, Math.round((dataArr[4] / 255) * 100)),
          Math.max(12, Math.round((dataArr[5] / 255) * 100)),
          Math.max(12, Math.round((dataArr[6] / 255) * 100)),
        ]);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        audioCtxRef.current?.close().catch(() => {});
        stream.getTracks().forEach((t) => t.stop());

        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 200) return;
        setLoading(true);
        try {
          const form = new FormData();
          form.append("file", blob, "recording.webm");
          if (lang !== "auto") form.append("lang", lang);

          const sttRes = await fetch("/api/speech-to-text", {
            method: "POST",
            body: form,
          });
          const sttData = await sttRes.json();
          if (!sttRes.ok) {
            throw new Error(sttData.error || "Transcription failed");
          }
          if (sttData.text) {
            setText(sttData.text);
            await translateText(sttData.text);
          } else {
            setError("No speech detected in recording.");
          }
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Microphone transcription failed"
          );
        } finally {
          setLoading(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Microphone unavailable: ${err.message}`
          : "Microphone permission denied."
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleMediaUpload = async (file: File) => {
    setError(null);
    setMediaLoading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      if (lang !== "auto") form.append("lang", lang);
      form.append("reorder", String(reorder));

      const res = await fetch("/api/media-to-isl", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Media processing failed");
      }
      const list: MediaSentence[] = Array.isArray(data.sentences)
        ? data.sentences
        : [];
      if (list.length === 0) {
        setError("No spoken sentences found in the uploaded media.");
        return;
      }
      setMediaSentences(list);
      setSelectedSentenceIdx(0);
      setText(list[0].text);
      setResult({
        input: list[0].text,
        items: list[0].items,
        gloss_sequence: list[0].gloss_sequence,
        is_question: list[0].is_question,
        mode: "rules",
        warnings: list[0].warnings,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to process media file"
      );
    } finally {
      setMediaLoading(false);
    }
  };

  const activeItems = result?.items ?? [];
  const activeWarnings = result?.warnings ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Column: Input, Speech & Media Controls */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-5 h-full">
          {/* Header + Mode Segmented Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Speech & Text to ISL
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                English or Hindi (Devanagari) · 100-word vocabulary + fingerspelling
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(["auto", "en", "hi"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    lang === l
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {l === "auto" ? "Auto" : l === "en" ? "English" : "हिन्दी"}
                </button>
              ))}
            </div>
          </div>

          {/* Text Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              translateText();
            }}
            className="flex flex-col gap-3"
          >
            <label htmlFor="isl-source-text" className="sr-only">
              English or Hindi sentence
            </label>
            <textarea
              id="isl-source-text"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type English or Hindi… e.g. मैं कल स्कूल जाऊँगा"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />

            {/* Engine & Grammar Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={reorder}
                    onChange={(e) => setReorder(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  ISL SOV word order
                </label>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                  <button
                    type="button"
                    onClick={() => setUseLlm(false)}
                    className={`px-2 py-1 text-xs rounded transition-colors ${
                      !useLlm
                        ? "bg-white text-slate-900 font-medium shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Rules
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseLlm(true)}
                    className={`px-2 py-1 text-xs rounded transition-colors ${
                      useLlm
                        ? "bg-white text-slate-900 font-medium shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Gemini LLM
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !text.trim()}
                className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
                Translate
              </button>
            </div>
          </form>

          {/* Sample Phrases */}
          <div className="border-t border-slate-100 pt-3">
            <p className="text-xs font-medium text-slate-500 mb-2">
              Quick bilingual samples
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {SAMPLE_PHRASES.map((s) => (
                <button
                  key={s.text}
                  type="button"
                  onClick={() => {
                    setText(s.text);
                    translateText(s.text);
                  }}
                  className="text-xs text-slate-600 hover:text-blue-700 underline decoration-slate-300 hover:decoration-blue-600 underline-offset-4 transition-colors text-left"
                >
                  {s.label}: {s.text}
                </button>
              ))}
            </div>
          </div>

          {/* Mic Recorder & Media File Upload */}
          <div className="border-t border-slate-100 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 mt-auto">
            <button
              type="button"
              onClick={recording ? stopRecording : startRecording}
              className={`flex items-center justify-between px-4 py-3 rounded-lg border text-left transition-colors ${
                recording
                  ? "border-red-500 bg-red-50 text-red-900"
                  : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {recording ? (
                  <Square className="w-4 h-4 text-red-600 fill-red-600 shrink-0" />
                ) : (
                  <Mic className="w-4 h-4 text-blue-700 shrink-0" />
                )}
                <div>
                  <div className="text-xs font-semibold">
                    {recording ? "Stop Recording" : "Speak to Translate"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {recording ? "Listening EN / HI…" : "Mic via Whisper/Gemini"}
                  </div>
                </div>
              </div>
              {recording && (
                <div className="flex items-end gap-0.5 h-5" aria-hidden="true">
                  {audioLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      style={{ height: `${lvl}%` }}
                      className="w-1 bg-red-500 rounded-xs transition-all duration-75"
                    />
                  ))}
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={mediaLoading}
              className="flex items-center gap-2.5 px-4 py-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-left transition-colors disabled:opacity-60"
            >
              {mediaLoading ? (
                <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" />
              ) : (
                <Upload className="w-4 h-4 text-blue-700 shrink-0" />
              )}
              <div>
                <div className="text-xs font-semibold">
                  {mediaLoading ? "Chunking media…" : "Upload Audio / Video"}
                </div>
                <div className="text-[11px] text-slate-500">
                  MP3, WAV, M4A, MP4, MOV
                </div>
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleMediaUpload(file);
                e.target.value = "";
              }}
            />
          </div>

          {/* Multi-sentence Media Chunks */}
          {mediaSentences.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-2">
                <FileAudio className="w-3.5 h-3.5 text-blue-700" />
                Extracted Sentences ({mediaSentences.length})
              </div>
              <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto">
                {mediaSentences.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelectedSentenceIdx(idx);
                      setText(s.text);
                      setResult({
                        input: s.text,
                        items: s.items,
                        gloss_sequence: s.gloss_sequence,
                        is_question: s.is_question,
                        mode: "rules",
                        warnings: s.warnings,
                      });
                    }}
                    className={`px-3 py-2 rounded-lg border text-left text-xs transition-colors ${
                      idx === selectedSentenceIdx
                        ? "border-blue-600 bg-blue-50 text-blue-950"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span className="font-mono text-[11px] text-slate-400 mr-2">
                      {idx + 1}.
                    </span>
                    {s.text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Error & Ambiguity Warnings */}
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {activeWarnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex flex-col gap-1">
              {activeWarnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Sign Clip & Fingerspelling Stage */}
      <div className="lg:col-span-7">
        <SignStagePlayer
          items={activeItems}
          isQuestion={result?.is_question ?? false}
          vocabMap={vocabMap}
          onOpenFingerspellChart={onOpenFingerspellChart}
        />
      </div>
    </div>
  );
}
