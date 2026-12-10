import { useCallback, useEffect, useState } from "react";
import { TranslatePanel } from "./components/TranslatePanel";
import { RecognizePanel } from "./components/RecognizePanel";
import { VocabularyPanel } from "./components/VocabularyPanel";
import { QaPanel } from "./components/QaPanel";
import type { ActiveTab, VocabEntry } from "./types";

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: "translate", label: "Translate" },
  { id: "recognize", label: "Recognize" },
  { id: "vocabulary", label: "Vocabulary" },
  { id: "qa", label: "QA Suite" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("translate");
  const [vocabSubTab, setVocabSubTab] = useState<"vocab" | "fingerspell">("vocab");
  const [vocab, setVocab] = useState<VocabEntry[]>([]);
  const [vocabLoading, setVocabLoading] = useState(true);

  const loadVocab = useCallback(async () => {
    try {
      const res = await fetch("/api/vocab");
      if (res.ok) {
        const data = await res.json();
        setVocab(Array.isArray(data) ? data : []);
      }
    } catch {
      // ignore initial fetch error; UI displays cleanly
    } finally {
      setVocabLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVocab();
  }, [loadVocab]);

  const openFingerspellingGuide = () => {
    setVocabSubTab("fingerspell");
    setActiveTab("vocabulary");
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones (wordmark, 4 concise nav links, 1 primary action) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#translate"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab("translate");
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ISL Studio
          </a>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === "vocabulary") setVocabSubTab("vocab");
                    setActiveTab(item.id);
                  }}
                  className={`text-sm font-medium py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? "text-blue-700 border-blue-700"
                      : "text-slate-600 border-transparent hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() =>
                setActiveTab(activeTab === "recognize" ? "translate" : "recognize")
              }
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === "recognize" ? "Text to ISL" : "Live Camera"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Compact Workspace Heading */}
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
              English & हिन्दी ↔ Indian Sign Language
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {vocabLoading
                ? "Loading bilingual lexicon…"
                : `${vocab.length} core glosses · 25-sign camera recognition · A–Z & 0–9 fingerspelling`}
            </p>
          </div>
        </div>

        {activeTab === "translate" && (
          <TranslatePanel
            vocab={vocab}
            onOpenFingerspellChart={openFingerspellingGuide}
          />
        )}

        {activeTab === "recognize" && <RecognizePanel vocab={vocab} />}

        {activeTab === "vocabulary" && (
          <VocabularyPanel
            key={vocabSubTab}
            vocab={vocab}
            onVocabUpdated={loadVocab}
            initialSubTab={vocabSubTab}
          />
        )}

        {activeTab === "qa" && <QaPanel />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>ISL Studio · English / Hindi ↔ Indian Sign Language</span>
          <span>100-word bilingual lexicon · Needs Deaf-signer validation & clip recording</span>
        </div>
      </footer>
    </div>
  );
}
