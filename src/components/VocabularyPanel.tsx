import { useMemo, useState } from "react";
import { CheckCircle2, Play, Search, Upload, X } from "lucide-react";
import {
  FINGERSPELL_DIGITS,
  FINGERSPELL_LETTERS,
  getFingerspellSpec,
} from "../data/fingerspelling";
import type { VocabEntry } from "../types";
import { HandDiagram } from "./HandDiagram";

interface VocabularyPanelProps {
  vocab: VocabEntry[];
  onVocabUpdated: () => void;
  initialSubTab?: "vocab" | "fingerspell";
}

export function VocabularyPanel({
  vocab,
  onVocabUpdated,
  initialSubTab = "vocab",
}: VocabularyPanelProps) {
  const [subTab, setSubTab] = useState<"vocab" | "fingerspell">(initialSubTab);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [onlyMl25, setOnlyMl25] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [previewClip, setPreviewClip] = useState<{
    gloss: string;
    url: string;
  } | null>(null);
  const [selectedChar, setSelectedChar] = useState("A");
  const [uploadError, setUploadError] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set(vocab.map((v) => v.category).filter(Boolean));
    return ["all", ...Array.from(set)];
  }, [vocab]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vocab.filter((v) => {
      if (category !== "all" && v.category !== category) return false;
      if (onlyMl25 && !v.in_recognition_25) return false;
      if (!q) return true;
      return (
        v.gloss_id.toLowerCase().includes(q) ||
        v.word_en.toLowerCase().includes(q) ||
        v.word_hi.includes(q)
      );
    });
  }, [vocab, query, category, onlyMl25]);

  const clipsReady = useMemo(
    () => vocab.filter((v) => v.status === "ready").length,
    [vocab]
  );

  const handleUploadClip = async (glossId: string, file: File) => {
    setUploadingId(glossId);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/vocab/${encodeURIComponent(glossId)}/clip`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Clip upload failed");
      }
      onVocabUpdated();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to upload clip"
      );
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Metrics & Sub-view Switch */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            ISL Vocabulary & Clip Library
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1 tabular-nums">
            <span>{vocab.length} core signs</span>
            <span aria-hidden="true">·</span>
            <span>25 ML recognition classes</span>
            <span aria-hidden="true">·</span>
            <span>
              {clipsReady} / {vocab.length} video clips uploaded
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab("vocab")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === "vocab"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            100-Word Lexicon
          </button>
          <button
            type="button"
            onClick={() => setSubTab("fingerspell")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === "fingerspell"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            A–Z & 0–9 Fingerspelling
          </button>
        </div>
      </div>

      {subTab === "vocab" ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Search & Filters */}
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search gloss, English, or हिन्दी…"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c === "all"
                      ? "All categories"
                      : c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyMl25}
                  onChange={(e) => setOnlyMl25(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                25 ML signs only
              </label>
            </div>
          </div>

          {uploadError && (
            <div className="px-4 py-2.5 bg-red-50 border-b border-red-200 text-xs text-red-800">
              {uploadError}
            </div>
          )}

          {/* Dense Vocabulary Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50/40">
                  <th className="py-2.5 px-4">Gloss ID</th>
                  <th className="py-2.5 px-4">English</th>
                  <th className="py-2.5 px-4">Hindi</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">ML Set</th>
                  <th className="py-2.5 px-4">Clip Status</th>
                  <th className="py-2.5 px-4 text-right">Clip Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((entry) => {
                  const isReady = entry.status === "ready" && entry.clip_file;
                  return (
                    <tr
                      key={entry.gloss_id}
                      className="hover:bg-slate-50/80 transition-colors h-10"
                    >
                      <td className="py-2 px-4 font-mono font-semibold text-slate-900">
                        {entry.gloss_id}
                      </td>
                      <td className="py-2 px-4 text-slate-700">
                        {entry.word_en}
                      </td>
                      <td className="py-2 px-4 text-slate-800">
                        {entry.word_hi}
                      </td>
                      <td className="py-2 px-4 text-slate-500 capitalize">
                        {entry.category}
                      </td>
                      <td className="py-2 px-4 font-mono text-slate-600">
                        {entry.in_recognition_25 ? "25-Sign" : "—"}
                      </td>
                      <td className="py-2 px-4">
                        {isReady ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Ready
                          </span>
                        ) : (
                          <span className="text-slate-400">Pending clip</span>
                        )}
                      </td>
                      <td className="py-2 px-4 text-right">
                        <div className="inline-flex items-center gap-3">
                          {isReady && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewClip({
                                  gloss: entry.gloss_id,
                                  url: `/clips/${entry.clip_file}`,
                                })
                              }
                              className="text-blue-700 hover:text-blue-800 font-medium inline-flex items-center gap-1"
                            >
                              <Play className="w-3 h-3" />
                              Preview
                            </button>
                          )}
                          <label className="cursor-pointer text-slate-700 hover:text-blue-700 font-medium inline-flex items-center gap-1">
                            <Upload className="w-3 h-3" />
                            {uploadingId === entry.gloss_id
                              ? "Uploading…"
                              : isReady
                                ? "Replace"
                                : "Upload MP4"}
                            <input
                              type="file"
                              accept="video/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadClip(entry.gloss_id, file);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-slate-400 text-xs"
                    >
                      No vocabulary entries match "{query}".
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* A-Z and 0-9 Fingerspelling Guide */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Letters A–Z (Two-Handed ISL Manual Alphabet)
              </h3>
              <div className="grid grid-cols-7 sm:grid-cols-9 gap-2 mt-3">
                {FINGERSPELL_LETTERS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setSelectedChar(ch)}
                    className={`py-2.5 rounded-lg border font-mono text-sm font-semibold transition-colors ${
                      selectedChar === ch
                        ? "border-blue-600 bg-blue-50 text-blue-900"
                        : "border-slate-200 bg-slate-50/50 text-slate-800 hover:border-slate-300"
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-base font-semibold text-slate-900">
                Digits 0–9
              </h3>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 mt-3">
                {FINGERSPELL_DIGITS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedChar(d)}
                    className={`py-2.5 rounded-lg border font-mono text-sm font-semibold tabular-nums transition-colors ${
                      selectedChar === d
                        ? "border-blue-600 bg-blue-50 text-blue-900"
                        : "border-slate-200 bg-slate-50/50 text-slate-800 hover:border-slate-300"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-950 text-white border border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between min-h-[340px]">
            <div className="px-5 pt-4 flex items-center justify-between text-xs text-slate-400">
              <span>Character Reference</span>
              <span className="font-mono text-slate-200">
                {getFingerspellSpec(selectedChar).mode}
              </span>
            </div>
            <HandDiagram mode="fingerspell" char={selectedChar} />
            <div className="px-5 pb-4 text-[11px] text-slate-400 text-center">
              Click any letter or digit on the left to inspect finger posture and contact point.
            </div>
          </div>
        </div>
      )}

      {/* Video Clip Preview Modal */}
      {previewClip && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="font-mono text-sm font-semibold text-slate-900">
                {previewClip.gloss}
              </span>
              <button
                type="button"
                onClick={() => setPreviewClip(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 p-4 flex items-center justify-center">
              <video
                src={previewClip.url}
                controls
                autoPlay
                loop
                muted
                className="max-h-72 rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
