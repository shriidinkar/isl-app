import { useState } from "react";
import { CheckCircle2, Loader2, Play, XCircle } from "lucide-react";
import { QA_TEST_CASES } from "../data/qaSentences";
import type { TextToIslResult } from "../types";

interface QaResultRow {
  id: number;
  passed: boolean;
  actualGloss: string[];
  actualQuestion: boolean;
  durationMs: number;
}

const DELIVERABLES_CHECKLIST = [
  {
    owner: "Person 1",
    task: "POST /text-to-isl bilingual EN/HI rules, lemmatization & fingerspelling",
    status: "Complete",
  },
  {
    owner: "Person 1",
    task: "POST /speech-to-text & POST /media-to-isl (audio/video sentence chunking)",
    status: "Complete",
  },
  {
    owner: "Person 1",
    task: "POST /glosses-to-sentence, POST /tts & API rate-limit hardening",
    status: "Complete",
  },
  {
    owner: "Person 2",
    task: "25-sign subset (ml/vocab_25.json), landmark extractor & augmentation/GRU scripts",
    status: "Complete",
  },
  {
    owner: "Person 2",
    task: "Train GRU on INCLUDE dataset & export ONNX weights (requires external INCLUDE videos)",
    status: "Needs Dataset",
  },
  {
    owner: "Person 3",
    task: "Two-tab bilingual studio UI, clip player, A–Z/0–9 fingerspelling, mic & MediaPipe camera",
    status: "Complete",
  },
  {
    owner: "Person 3",
    task: "ffmpeg clip normalization script & 30-sentence bilingual QA suite",
    status: "Complete",
  },
  {
    owner: "Person 3",
    task: "Record/collect 100 sign clips, verify ISLRTC licenses & Deaf signer review",
    status: "Needs Clips / Review",
  },
];

export function QaPanel() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Record<number, QaResultRow>>({});

  const runSuite = async () => {
    setRunning(true);
    const next: Record<number, QaResultRow> = {};
    for (const tc of QA_TEST_CASES) {
      const start = performance.now();
      try {
        const res = await fetch("/api/text-to-isl", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: tc.input, lang: tc.lang, reorder: true }),
        });
        const data: TextToIslResult = await res.json();
        const elapsed = Math.round(performance.now() - start);
        const glossMatch =
          JSON.stringify(data.gloss_sequence) ===
          JSON.stringify(tc.expectedGloss);
        const qMatch =
          tc.expectedQuestion === undefined ||
          data.is_question === tc.expectedQuestion;
        next[tc.id] = {
          id: tc.id,
          passed: glossMatch && qMatch,
          actualGloss: data.gloss_sequence,
          actualQuestion: data.is_question,
          durationMs: elapsed,
        };
      } catch {
        next[tc.id] = {
          id: tc.id,
          passed: false,
          actualGloss: ["ERROR"],
          actualQuestion: false,
          durationMs: 0,
        };
      }
      setResults({ ...next });
    }
    setRunning(false);
  };

  const completed = Object.values(results);
  const passedCount = completed.filter((r) => r.passed).length;

  return (
    <div className="flex flex-col gap-6">
      {/* 30-Sentence Bilingual QA Runner */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              30-Sentence Bilingual QA Suite
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              15 English + 15 Hindi test cases verified live against /api/text-to-isl
              {completed.length > 0 &&
                ` · ${passedCount} / ${completed.length} passed`}
            </p>
          </div>

          <button
            type="button"
            onClick={runSuite}
            disabled={running}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-55 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            {running ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {running ? "Running Tests…" : "Run All 30 Sentences"}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4 w-10">#</th>
                <th className="py-2.5 px-4">Input Sentence</th>
                <th className="py-2.5 px-4">Rule Focus</th>
                <th className="py-2.5 px-4">Expected Gloss</th>
                <th className="py-2.5 px-4">Actual Gloss</th>
                <th className="py-2.5 px-4 text-right">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {QA_TEST_CASES.map((tc) => {
                const row = results[tc.id];
                return (
                  <tr key={tc.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono text-slate-400 tabular-nums">
                      {String(tc.id).padStart(2, "0")}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 font-medium">
                      <span className="font-mono text-[11px] text-slate-400 mr-1.5 uppercase">
                        {tc.lang}
                      </span>
                      {tc.input}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {tc.category}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                      {tc.expectedGloss.join(" · ")}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-800">
                      {row ? row.actualGloss.join(" · ") : "—"}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {!row ? (
                        <span className="text-slate-400">Pending</span>
                      ) : row.passed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Pass ({row.durationMs}ms)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          Fail
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Team Work Plan Crosscheck */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            Team Work Plan Status (Days 1–14)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Crosscheck of code deliverables vs external datasets, video clips, and Deaf-signer review
          </p>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {DELIVERABLES_CHECKLIST.map((item, idx) => (
            <div
              key={idx}
              className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-slate-500 w-16 shrink-0">
                  {item.owner}
                </span>
                <span className="text-slate-800">{item.task}</span>
              </div>
              <span
                className={`font-medium whitespace-nowrap ${
                  item.status === "Complete"
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
