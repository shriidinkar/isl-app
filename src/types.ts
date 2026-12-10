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

export interface MediaSentence {
  text: string;
  lang: "en" | "hi";
  items: GlossItem[];
  gloss_sequence: string[];
  is_question: boolean;
  warnings: string[];
}

export interface SignPrediction {
  gloss: string | null;
  confidence: number;
  reasoning: string;
}

export type ActiveTab = "translate" | "recognize" | "vocabulary" | "qa";
