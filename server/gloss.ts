import fs from "node:fs";
import path from "node:path";

export interface VocabEntry {
  gloss_id: string;
  word_en: string;
  word_hi: string;
  category: string;
  clip_file: string;
  status: string;
  in_recognition_25?: boolean;
}

export interface GlossItem {
  type: "sign" | "fingerspell";
  gloss?: string;
  clip?: string | null;
  ambiguous?: boolean;
  word?: string;
  letters?: string[];
  approximate?: boolean;
  needs_transliteration?: boolean;
}

export interface TextToIslResult {
  input: string;
  items: GlossItem[];
  gloss_sequence: string[];
  is_question: boolean;
  mode: "rules" | "llm";
  warnings: string[];
}

const ROOT_DIR = process.cwd();
const VOCAB_PATH = path.join(ROOT_DIR, "data", "vocab.csv");
const ALIAS_PATH = path.join(ROOT_DIR, "data", "aliases.csv");
const VOCAB_25_PATH = path.join(ROOT_DIR, "ml", "vocab_25.json");
const CLIPS_DIR = path.join(ROOT_DIR, "clips");

export function norm(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/\u093c/g, "") // nukta
    .replace(/\u0901/g, "\u0902") // chandrabindu -> anusvara
    .replace(/[\u200d\u200c]/g, "")
    .trim();
}

function parseCsvRows(raw: string): Record<string, string>[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return [];

  const splitLine = (line: string): string[] => {
    const cells: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cells.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur);
    return cells;
  };

  const headers = splitLine(lines[0]).map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = splitLine(lines[i]);
    const obj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = vals[j] ?? "";
    }
    rows.push(obj);
  }
  return rows;
}

function serializeCsv(headers: string[], rows: VocabEntry[]): string {
  const esc = (v: string) =>
    v.includes(",") || v.includes('"') || v.includes("\n")
      ? `"${v.replace(/"/g, '""')}"`
      : v;
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.gloss_id,
        row.word_en,
        row.word_hi,
        row.category,
        row.clip_file,
        row.status,
      ]
        .map((v) => esc(v ?? ""))
        .join(",")
    );
  }
  return lines.join("\n") + "\n";
}

function loadRecognitionSet(): Set<string> {
  try {
    const parsed = JSON.parse(fs.readFileSync(VOCAB_25_PATH, "utf-8"));
    if (Array.isArray(parsed.classes)) {
      return new Set(parsed.classes.map(String));
    }
  } catch {
    // ignore missing ml/vocab_25.json
  }
  return new Set();
}

export const RECOGNITION_25 = loadRecognitionSet();

function loadVocabData() {
  const vocabRaw = fs.readFileSync(VOCAB_PATH, "utf-8");
  const rows = parseCsvRows(vocabRaw);
  const vocab: VocabEntry[] = rows.map((r) => ({
    gloss_id: (r.gloss_id ?? "").trim(),
    word_en: (r.word_en ?? "").trim(),
    word_hi: (r.word_hi ?? "").trim(),
    category: (r.category ?? "").trim(),
    clip_file: (r.clip_file ?? "").trim(),
    status: (r.status ?? "todo").trim(),
    in_recognition_25: RECOGNITION_25.has((r.gloss_id ?? "").trim()),
  }));

  const byId = new Map<string, VocabEntry>();
  const lookup = new Map<string, string>();

  for (const v of vocab) {
    byId.set(v.gloss_id, v);
    if (v.word_en && !lookup.has(norm(v.word_en))) {
      lookup.set(norm(v.word_en), v.gloss_id);
    }
    if (v.word_hi && !lookup.has(norm(v.word_hi))) {
      lookup.set(norm(v.word_hi), v.gloss_id);
    }
  }

  if (fs.existsSync(ALIAS_PATH)) {
    const aliasRaw = fs.readFileSync(ALIAS_PATH, "utf-8");
    for (const row of parseCsvRows(aliasRaw)) {
      const gid = (row.gloss_id ?? "").trim();
      const surface = (row.surface ?? "").trim();
      if (gid && byId.has(gid) && surface) {
        const key = norm(surface);
        if (!lookup.has(key)) {
          lookup.set(key, gid);
        }
      }
    }
  }

  return { vocab, byId, lookup };
}

let state = loadVocabData();

export function getVocab(): VocabEntry[] {
  return state.vocab.map((v) => {
    const clipName = v.clip_file.trim();
    const clipExists = clipName ? fs.existsSync(path.join(CLIPS_DIR, clipName)) : false;
    return {
      ...v,
      status: clipExists ? "ready" : v.status,
    };
  });
}

export function attachClipToVocab(glossId: string, filename: string): VocabEntry | null {
  const entry = state.byId.get(glossId);
  if (!entry) return null;
  entry.clip_file = filename;
  entry.status = "ready";
  fs.writeFileSync(
    VOCAB_PATH,
    serializeCsv(["gloss_id", "word_en", "word_hi", "category", "clip_file", "status"], state.vocab),
    "utf-8"
  );
  state = loadVocabData();
  return state.byId.get(glossId) ?? null;
}

const PHRASES = new Set(Array.from(state.lookup.keys()).filter((k) => k.includes(" ")));
const MAX_PHRASE = Math.max(1, ...Array.from(PHRASES).map((p) => p.split(" ").length));

const EN_STOP = new Set(
  `a an the is am are was were be been being to of do does did will would shall
can could should must may might in on at for with by from and or but that this
these those it its has have had just also very so as if than then there here`
    .trim()
    .split(/\s+/)
);

const HI_STOP = new Set(
  `है हैं हूँ हूं हो था थी थे थीं रहा रही रहे का की के को में से ने पर तो ही
भी और कि यह ये इस उस लिए`
    .trim()
    .split(/\s+/)
    .map(norm)
);

const STOP = new Set([...EN_STOP, ...HI_STOP]);
const NEG_TOKENS = new Set(["not", "never", norm("न"), norm("ना"), norm("मत")]);
const KYA = norm("क्या");
const KHANA = norm("खाना");
const KAL = norm("कल");

const HI_PAST = new Set(
  `था थी थे थीं गया गई गयी गए किया लिया खाया आया देखा सोया दिया`
    .trim()
    .split(/\s+/)
    .map(norm)
);

const TIME_FRONT = new Set([
  "TODAY",
  "TOMORROW",
  "YESTERDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
]);

const EAT_FORMS = new Set(
  Array.from(state.lookup.entries())
    .filter(([k, g]) => g === "EAT" && k !== KHANA)
    .map(([k]) => k)
);

export function tokenize(text: string): string[] {
  let t = norm(text).replace(/\u2019/g, "'");
  t = t.replace(/\bcan't\b/g, "can not");
  t = t.replace(/\bwon't\b/g, "will not");
  t = t.replace(/n't\b/g, " not");
  t = t.replace(/'(m|re|s|ve|ll|d)\b/g, "");
  return t.match(/[a-z0-9_\u0900-\u097F]+/gi) ?? [];
}

function mergePhrases(tokens: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    let matched = false;
    for (let n = MAX_PHRASE; n >= 2; n--) {
      if (i + n <= tokens.length) {
        const candidate = tokens.slice(i, i + n).join(" ");
        if (PHRASES.has(candidate)) {
          out.push(candidate);
          i += n;
          matched = true;
          break;
        }
      }
    }
    if (!matched) {
      out.push(tokens[i]);
      i += 1;
    }
  }
  return out;
}

function enCandidates(tok: string): string[] {
  if (!/^[\x00-\x7F]+$/.test(tok) || tok.length < 4) return [];
  const c: string[] = [];
  if (tok.endsWith("ing")) {
    const stem = tok.slice(0, -3);
    c.push(stem, stem + "e");
    if (stem.length > 1 && stem[stem.length - 1] === stem[stem.length - 2]) {
      c.push(stem.slice(0, -1));
    }
  }
  if (tok.endsWith("ed")) {
    const stem = tok.slice(0, -2);
    c.push(stem, stem + "e");
    if (stem.length > 1 && stem[stem.length - 1] === stem[stem.length - 2]) {
      c.push(stem.slice(0, -1));
    }
  }
  if (tok.endsWith("ies")) c.push(tok.slice(0, -3) + "y");
  if (tok.endsWith("es")) c.push(tok.slice(0, -2));
  if (tok.endsWith("s")) c.push(tok.slice(0, -1));
  return c.filter((x) => x.length >= 3);
}

function resolveToken(tok: string): string | null {
  const g = state.lookup.get(tok);
  if (g) return g;
  if (STOP.has(tok)) return "";
  for (const cand of enCandidates(tok)) {
    const hit = state.lookup.get(cand);
    if (hit) return hit;
  }
  return null;
}

function resolveKhana(toks: string[], idx: number): [string, boolean] {
  if (toks.some((t) => EAT_FORMS.has(t))) return ["FOOD", false];
  if (idx + 1 < toks.length && toks[idx + 1] === norm("चाहिए")) return ["FOOD", false];
  return ["EAT", true];
}

function resolveKal(toks: string[], idx: number): [string, boolean] {
  const others = toks.slice(0, idx).concat(toks.slice(idx + 1));
  const past = others.some((t) => HI_PAST.has(t));
  const futureSuffixes = [norm("गा"), norm("गी"), norm("गे")];
  const future = others.some(
    (t) => t.length >= 3 && futureSuffixes.some((suf) => t.endsWith(suf))
  );
  if (past && !future) return ["YESTERDAY", false];
  if (future && !past) return ["TOMORROW", false];
  return ["TOMORROW", true];
}

// Clean Devanagari -> Latin transliteration (ITRANS-style) for fingerspelling fallback
const DEV_VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ii", उ: "u", ऊ: "uu", ऋ: "ri",
  ए: "e", ऐ: "ai", ओ: "o", औ: "au",
};
const DEV_MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu", "ृ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
};
const DEV_CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "ng",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "ny",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
  ळ: "l",
};
const DEV_DIGITS: Record<string, string> = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};

function transliterateDevanagari(word: string): string | null {
  const chars = Array.from(word);
  let out = "";
  let i = 0;
  let hasDevanagari = false;

  while (i < chars.length) {
    const ch = chars[i];
    if (DEV_DIGITS[ch]) {
      out += DEV_DIGITS[ch];
      hasDevanagari = true;
      i++;
      continue;
    }
    if (DEV_VOWELS[ch]) {
      out += DEV_VOWELS[ch];
      hasDevanagari = true;
      i++;
      continue;
    }
    if (DEV_CONSONANTS[ch]) {
      hasDevanagari = true;
      out += DEV_CONSONANTS[ch];
      const next = chars[i + 1];
      if (next === "्") {
        // Virama suppresses inherent 'a'
        i += 2;
      } else if (next && DEV_MATRAS[next]) {
        out += DEV_MATRAS[next];
        i += 2;
      } else {
        // Inherent 'a', except standard schwa deletion at word end when preceded by vowel/consonant
        if (i < chars.length - 1) {
          out += "a";
        }
        i += 1;
      }
      continue;
    }
    if (ch === "ं" || ch === "ँ") {
      out += "n";
      hasDevanagari = true;
      i++;
      continue;
    }
    if (ch === "ः") {
      out += "h";
      hasDevanagari = true;
      i++;
      continue;
    }
    if (/[a-z0-9]/i.test(ch)) {
      out += ch.toLowerCase();
    }
    i++;
  }

  if (!hasDevanagari) return null;
  out = out
    .replace(/[^a-z0-9]/g, "")
    .replace(/(aa)|(ii)|(uu)/g, (m) => m[0]);
  return out || null;
}

function makeSign(glossId: string, ambiguous?: boolean): GlossItem {
  const row = state.byId.get(glossId);
  const clip = row?.clip_file?.trim() ?? "";
  const clipExists = clip ? fs.existsSync(path.join(CLIPS_DIR, clip)) : false;
  const item: GlossItem = {
    type: "sign",
    gloss: glossId,
    clip: clip ? `/clips/${clip}` : null,
  };
  if (ambiguous) item.ambiguous = true;
  if (clip && !clipExists) {
    // Keep clip URL null if physical video isn't on disk yet so UI shows animated sign card cleanly
    item.clip = null;
  }
  return item;
}

function makeFingerspell(word: string): GlossItem {
  if (/^[\x00-\x7F]+$/.test(word)) {
    return {
      type: "fingerspell",
      word,
      letters: Array.from(word),
    };
  }
  const t = transliterateDevanagari(word);
  if (t) {
    return {
      type: "fingerspell",
      word,
      letters: Array.from(t),
      approximate: true,
    };
  }
  return {
    type: "fingerspell",
    word,
    letters: [],
    needs_transliteration: true,
  };
}

export function describeItems(items: GlossItem[]): string[] {
  return items.map((i) =>
    i.type === "sign"
      ? i.gloss ?? ""
      : "#" + ((i.letters?.join("") || i.word || "").toUpperCase())
  );
}

export function itemsFromSequence(seq: unknown[]): GlossItem[] {
  const items: GlossItem[] = [];
  for (const entry of seq) {
    if (typeof entry === "string" && state.byId.has(entry)) {
      items.push(makeSign(entry));
    } else if (
      entry &&
      typeof entry === "object" &&
      "fingerspell" in entry &&
      typeof (entry as { fingerspell: unknown }).fingerspell === "string" &&
      (entry as { fingerspell: string }).fingerspell.trim().length > 0
    ) {
      const cleaned = norm((entry as { fingerspell: string }).fingerspell).replace(/\s+/g, "");
      items.push(makeFingerspell(cleaned));
    } else {
      throw new Error(`Invalid gloss entry: ${JSON.stringify(entry)}`);
    }
  }
  return items;
}

type Role = "verb" | "neg" | "wh" | null;

function reorderEntries(entries: Array<[GlossItem, Role]>): GlossItem[] {
  const front = entries
    .filter(([i]) => i.gloss && TIME_FRONT.has(i.gloss))
    .map(([i]) => i);
  const rest = entries
    .filter(([i, r]) => r === null && !(i.gloss && TIME_FRONT.has(i.gloss)))
    .map(([i]) => i);
  const verbs = entries.filter(([, r]) => r === "verb").map(([i]) => i);
  const neg = entries.filter(([, r]) => r === "neg").map(([i]) => i);
  const wh = entries.filter(([, r]) => r === "wh").map(([i]) => i);
  return [...front, ...rest, ...verbs, ...neg, ...wh];
}

export function textToGloss(text: string, reorderSov = true): TextToIslResult {
  const toks = mergePhrases(tokenize(text));
  let isQuestion = text.includes("?");
  const warnings: string[] = [];
  let entries: Array<[GlossItem, Role]> = [];

  for (let idx = 0; idx < toks.length; idx++) {
    const tok = toks[idx];
    if (idx === 0 && tok === KYA && toks.length > 1) {
      isQuestion = true;
      continue;
    }
    if (NEG_TOKENS.has(tok)) {
      entries.push([makeSign("NO"), "neg"]);
      continue;
    }

    let gloss: string | null = null;
    let ambiguous = false;

    if (tok === KHANA) {
      [gloss, ambiguous] = resolveKhana(toks, idx);
    } else if (tok === KAL) {
      [gloss, ambiguous] = resolveKal(toks, idx);
    } else {
      gloss = resolveToken(tok);
    }

    if (gloss === "") continue;
    if (gloss === null) {
      entries.push([makeFingerspell(tok), null]);
      continue;
    }

    const item = makeSign(gloss, ambiguous);
    if (ambiguous) {
      warnings.push(
        `'${tok}' is ambiguous; chose ${gloss} from context. Please verify.`
      );
    }
    const cat = state.byId.get(gloss)?.category ?? "";
    const role: Role =
      cat === "verb" ? "verb" : cat === "question" ? "wh" : null;
    entries.push([item, role]);
  }

  if (entries.length > 1) {
    entries = entries.map(([i, r]) => [
      i,
      i.gloss === "NO" && r === null ? "neg" : r,
    ]);
  }

  const items = reorderSov
    ? reorderEntries(entries)
    : entries.map(([i]) => i);

  return {
    input: text,
    items,
    gloss_sequence: describeItems(items),
    is_question: isQuestion,
    mode: "rules",
    warnings,
  };
}
