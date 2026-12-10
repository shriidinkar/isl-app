import { GoogleGenAI, Type } from "@google/genai";
import type { VocabEntry } from "./gloss.ts";

let aiClient: GoogleGenAI | null = null;
let ttsClient: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

function getTtsAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  if (!ttsClient) {
    ttsClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return ttsClient;
}

export async function llmGlossSequence(
  text: string,
  vocab: VocabEntry[]
): Promise<Array<string | { fingerspell: string }>> {
  const ai = getAi();
  const vocabList = vocab
    .map((v) => `${v.gloss_id}=${v.word_en}/${v.word_hi}`)
    .join(", ");

  const systemInstruction = `You convert English or Hindi sentences into Indian Sign Language (ISL) gloss sequences for a fixed vocabulary.
Rules:
- Use ONLY exact gloss IDs from the provided vocabulary list.
- Drop function words (articles, auxiliaries, prepositions, tense markers).
- Put time words (TODAY, TOMORROW, YESTERDAY, day names) first.
- Put the verb near the end, then negation (NO), then question words last.
- For proper names or words missing from the vocabulary, output an object {"fingerspell": "<word in Latin letters>"}.
- Output ONLY a JSON array matching the schema.`;

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: `Vocabulary:\n${vocabList}\n\nSentence: ${text}`,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            gloss: {
              type: Type.STRING,
              description: "Exact gloss_id from vocabulary if matched",
            },
            fingerspell: {
              type: Type.STRING,
              description: "Latin letters to fingerspell if not in vocabulary",
            },
          },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "[]").trim());
  if (!Array.isArray(parsed)) {
    throw new Error("LLM did not return a JSON array");
  }
  return parsed
    .map((item: { gloss?: string; fingerspell?: string }) => {
      if (item.gloss && item.gloss.trim()) return item.gloss.trim();
      if (item.fingerspell && item.fingerspell.trim()) {
        return { fingerspell: item.fingerspell.trim() };
      }
      return null;
    })
    .filter((x): x is string | { fingerspell: string } => x !== null);
}

export async function transcribeAudio(
  buffer: Buffer,
  mimeType: string,
  langHint?: string
): Promise<{ text: string; lang: "en" | "hi"; duration: number }> {
  const ai = getAi();
  const hintNote =
    langHint === "hi"
      ? "The audio is in Hindi. Transcribe strictly in Devanagari script."
      : langHint === "en"
        ? "The audio is in English. Transcribe strictly in English."
        : "The audio is either English or Hindi. Transcribe verbatim in its original script (Latin for English, Devanagari for Hindi).";

  const response = await ai.models.generateContent({
    model: "gemini-3.5-transcribe",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || "audio/webm",
            data: buffer.toString("base64"),
          },
        },
        {
          text: `${hintNote} Return only the clean transcript text without timestamps or commentary.`,
        },
      ],
    },
  });

  const text = (response.text ?? "").trim();
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const lang: "en" | "hi" =
    langHint === "hi" || hasDevanagari ? "hi" : "en";

  return { text, lang, duration: 0 };
}

export async function chunkMediaToSentences(
  buffer: Buffer,
  mimeType: string,
  langHint?: string
): Promise<Array<{ text: string; lang: "en" | "hi" }>> {
  const ai = getAi();
  const hint =
    langHint === "hi"
      ? "Language hint: Hindi (transcribe in Devanagari)."
      : langHint === "en"
        ? "Language hint: English."
        : "Language may be English or Hindi (use Devanagari for Hindi, Latin for English).";

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || "audio/mp4",
            data: buffer.toString("base64"),
          },
        },
        {
          text: `Listen carefully to this audio/video recording. ${hint} Transcribe all spoken speech verbatim and split it into natural individual sentences for sign language translation.`,
        },
      ],
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: {
              type: Type.STRING,
              description: "One transcribed sentence in English or Hindi Devanagari",
            },
            lang: {
              type: Type.STRING,
              description: "Language code: 'en' or 'hi'",
            },
          },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "[]").trim());
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((s) => typeof s?.text === "string" && s.text.trim().length > 0)
    .map((s) => ({
      text: s.text.trim(),
      lang: s.lang === "hi" || /[\u0900-\u097F]/.test(s.text) ? "hi" : "en",
    }));
}

export async function glossesToNaturalSentence(
  glosses: string[],
  lang: "en" | "hi"
): Promise<string> {
  const ai = getAi();
  const targetLang = lang === "hi" ? "Hindi (Devanagari script)" : "English";

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: `ISL Gloss sequence: ${JSON.stringify(glosses)}\nTarget output language: ${targetLang}`,
    config: {
      systemInstruction: `You translate Indian Sign Language (ISL) gloss sequences into natural, grammatically fluent ${targetLang} sentences.
Rules:
- ISL uses SOV word order, puts time markers first, places negation (NO) after the verb, and places question words at the end.
- Tokens prefixed with # (e.g., #PRIYA) are fingerspelled proper nouns/names.
- Output ONLY the single natural translated sentence in ${targetLang}. Do not add quotes or explanations.`,
    },
  });

  return (response.text ?? "").trim();
}

export async function recognizeSignFromImage(
  imageBase64: string,
  mimeType: string,
  candidateGlosses: string[]
): Promise<{ gloss: string | null; confidence: number; reasoning: string }> {
  const ai = getAi();

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || "image/jpeg",
            data: imageBase64,
          },
        },
        {
          text: `Identify if the person in this frame is actively performing one of these 25 Indian Sign Language (ISL) signs: ${candidateGlosses.join(", ")}.
If the hands are resting, out of frame, or unclear, return gloss "NONE" with low confidence.`,
        },
      ],
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          gloss: {
            type: Type.STRING,
            description: "Exact matching gloss ID from the 25 signs, or 'NONE'",
          },
          confidence: {
            type: Type.NUMBER,
            description: "Confidence score from 0.0 to 1.0",
          },
          reasoning: {
            type: Type.STRING,
            description: "Brief 1-sentence description of the observed hand/arm posture",
          },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text ?? "{}").trim());
  const rawGloss = typeof parsed.gloss === "string" ? parsed.gloss.trim().toUpperCase() : "NONE";
  const matched = candidateGlosses.includes(rawGloss) ? rawGloss : null;
  const confidence =
    typeof parsed.confidence === "number"
      ? Math.max(0, Math.min(1, parsed.confidence))
      : 0;

  return {
    gloss: matched,
    confidence,
    reasoning: typeof parsed.reasoning === "string" ? parsed.reasoning : "",
  };
}

export async function generateSpeechWav(
  text: string,
  lang: "en" | "hi"
): Promise<string> {
  const ttsAi = getTtsAi();
  const style =
    lang === "hi"
      ? "Clear, warm, natural Indian Hindi speaker"
      : "Clear, warm, natural Indian English speaker";

  const response = await ttsAi.models.generateContent({
    model: "gemini-3.8-flash-lite-tts",
    contents: [
      {
        role: "user",
        parts: [
          {
            text,
            speechMetadata: { style },
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: "Kore" },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error("No audio data returned by TTS model.");
  }
  return base64Audio;
}
