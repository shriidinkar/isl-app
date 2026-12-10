import { useState } from "react";
import "./App.css";

const API = "http://localhost:8000";
const EXAMPLES = ["Hello my name Priya", "मैं कल स्कूल जाऊँगा", "What is your name?"];

export default function App() {
  const [text, setText] = useState("");
  const [reorder, setReorder] = useState(true);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function translate(input) {
    const value = (input ?? text).trim();
    if (!value) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API}/text-to-isl`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value, lang: "en", reorder }),
      });
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      setResult(await res.json());
    } catch {
      setResult(null);
      setError(
        "Can't reach the backend. In the backend folder, activate the virtual environment and run: uvicorn app.main:app --reload --port 8000"
      );
    } finally {
      setLoading(false);
    }
  }

  function runExample(example) {
    setText(example);
    translate(example);
  }

  return (
    <main className="page">
      <header className="head">
        <h1>Text to Indian Sign Language</h1>
        <p>Type English or Hindi. See the sign sequence.</p>
      </header>

      <label htmlFor="input" className="field-label">
        Your sentence
      </label>
      <textarea
        id="input"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Hello, मैं school जाना"
      />

      <div className="actions">
        <div className="row">
          <button className="primary" onClick={() => translate()} disabled={loading || !text.trim()}>
            {loading ? "Translating" : "Show signs"}
          </button>
          <label className="check">
            <input type="checkbox" checked={reorder} onChange={(e) => setReorder(e.target.checked)} />
            Use ISL word order
          </label>
        </div>
        <div className="examples" role="group" aria-label="Example sentences">
          {EXAMPLES.map((ex) => (
            <button key={ex} className="ghost" onClick={() => runExample(ex)}>
              {ex}
            </button>
          ))}
        </div>
      </div>

      <section aria-live="polite" className="results">
        {error && <p className="error">{error}</p>}

        {!error && !result && (
          <p className="empty">Enter a sentence above, or pick an example, to see its signs.</p>
        )}

        {result && result.items.length === 0 && (
          <p className="empty">No words found. Try a different sentence.</p>
        )}

        {result && result.items.length > 0 && (
          <>
            <p className="gloss-line">
              <span className="gloss-label">Gloss</span> {result.gloss_sequence.join("  ")}
              {result.is_question && <span className="badge">Question</span>}
            </p>

            {result.warnings?.map((w) => (
              <p key={w} className="warning">{w}</p>
            ))}

            <ol className="strip">
              {result.items.map((item, i) => (
                <li key={`${i}-${item.gloss ?? item.word}`} className={`card ${item.type}`}>
                  {item.type === "sign" ? (
                    <>
                      <span className="gloss">{item.gloss}</span>
                      {item.clip ? (
                        <video src={`${API}${item.clip}`} muted loop playsInline controls />
                      ) : (
                        <span className="note">No clip yet</span>
                      )}
                      {item.ambiguous && <span className="note flag">Check this sign</span>}
                    </>
                  ) : (
                    <>
                      <span className="gloss">{item.word}</span>
                      <span className="letters">{item.letters.join(" ") || "?"}</span>
                      <span className="note">
                        {item.needs_transliteration
                          ? "Could not convert to letters"
                          : item.approximate
                            ? "Fingerspelled (approximate spelling)"
                            : "Fingerspelled"}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </main>
  );
}
