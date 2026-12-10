import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import {
  RECOGNITION_25,
  attachClipToVocab,
  describeItems,
  getVocab,
  itemsFromSequence,
  textToGloss,
} from "./server/gloss.ts";
import {
  chunkMediaToSentences,
  generateSpeechWav,
  glossesToNaturalSentence,
  llmGlossSequence,
  recognizeSignFromImage,
  transcribeAudio,
} from "./server/gemini.ts";
import {
  getAlphabetModelSummary,
  predictAlphabetFromGrid,
} from "./server/alphabetModel.ts";

const PORT = 3000;
const CLIPS_DIR = path.join(process.cwd(), "clips");
fs.mkdirSync(CLIPS_DIR, { recursive: true });

// Simple in-memory sliding-window rate limiter (hardening per Day 8-11 plan)
const rateMap = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${req.ip || "local"}:${req.path}`;
    const now = Date.now();
    const bucket = rateMap.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateMap.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (bucket.count >= maxPerMinute) {
      return res.status(429).json({
        error: "Rate limit exceeded. Please wait a moment before trying again.",
      });
    }
    bucket.count += 1;
    return next();
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const clipStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CLIPS_DIR),
  filename: (req, file, cb) => {
    const safeGloss = String(req.params.glossId || "clip")
      .replace(/[^A-Za-z0-9_-]/g, "")
      .toUpperCase();
    const ext = path.extname(file.originalname || ".mp4") || ".mp4";
    cb(null, `${safeGloss}${ext}`);
  },
});
const clipUpload = multer({
  storage: clipStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  // Serve real sign clips
  app.use("/clips", express.static(CLIPS_DIR));

  // Health & vocabulary endpoints
  app.get(["/api/health", "/health"], (_req, res) => {
    const vocab = getVocab();
    res.json({
      status: "ok",
      vocab_size: vocab.length,
      recognition_size: RECOGNITION_25.size,
      clips_ready: vocab.filter((v) => v.status === "ready").length,
    });
  });

  app.get(["/api/vocab", "/vocab"], (_req, res) => {
    res.json(getVocab());
  });

  app.post(
    "/api/vocab/:glossId/clip",
    clipUpload.single("file"),
    (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "No video clip file provided." });
      }
      const updated = attachClipToVocab(
        String(req.params.glossId || "").toUpperCase(),
        req.file.filename
      );
      if (!updated) {
        return res.status(404).json({ error: "Unknown gloss_id in vocabulary." });
      }
      return res.json({ ok: true, entry: updated });
    }
  );

  // Direction A: Text -> ISL Glosses
  app.post(["/api/text-to-isl", "/text-to-isl"], rateLimit(120), async (req, res) => {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text) {
      return res.status(400).json({ error: "Please enter English or Hindi text." });
    }
    const reorder = req.body?.reorder !== false;
    const useLlm = req.body?.use_llm === true;

    const result = textToGloss(text, reorder);
    if (useLlm) {
      try {
        const seq = await llmGlossSequence(text, getVocab());
        const items = itemsFromSequence(seq);
        result.items = items;
        result.gloss_sequence = describeItems(items);
        result.mode = "llm";
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        result.warnings.push(`LLM mode unavailable, used rules (${msg.slice(0, 100)})`);
      }
    }
    return res.json(result);
  });

  // Direction A: Speech -> Text
  app.post(
    ["/api/speech-to-text", "/speech-to-text"],
    rateLimit(30),
    upload.single("file"),
    async (req, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({ error: "No audio file uploaded." });
        }
        const langHint = typeof req.body?.lang === "string" ? req.body.lang : undefined;
        const transcript = await transcribeAudio(
          req.file.buffer,
          req.file.mimetype,
          langHint
        );
        return res.json(transcript);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return res.status(502).json({ error: `Transcription failed: ${msg}` });
      }
    }
  );

  // Direction A: Audio or Video Media -> Chunked Sentences -> ISL
  app.post(
    ["/api/media-to-isl", "/media-to-isl"],
    rateLimit(20),
    upload.single("file"),
    async (req, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({ error: "No audio or video file uploaded." });
        }
        const langHint = typeof req.body?.lang === "string" ? req.body.lang : undefined;
        const reorder = req.body?.reorder !== "false";
        const chunks = await chunkMediaToSentences(
          req.file.buffer,
          req.file.mimetype,
          langHint
        );
        const sentences = chunks.map((chunk) => {
          const glossed = textToGloss(chunk.text, reorder);
          return {
            text: chunk.text,
            lang: chunk.lang,
            items: glossed.items,
            gloss_sequence: glossed.gloss_sequence,
            is_question: glossed.is_question,
            warnings: glossed.warnings,
          };
        });
        return res.json({ sentences });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return res.status(502).json({ error: `Media processing failed: ${msg}` });
      }
    }
  );

  // Direction B: ISL Glosses -> Natural EN/HI Sentence
  app.post(
    ["/api/glosses-to-sentence", "/glosses-to-sentence"],
    rateLimit(40),
    async (req, res) => {
      try {
        const glosses = Array.isArray(req.body?.glosses)
          ? req.body.glosses.map(String).filter(Boolean)
          : [];
        if (glosses.length === 0) {
          return res.status(400).json({ error: "Provide at least one ISL gloss." });
        }
        const lang: "en" | "hi" = req.body?.lang === "hi" ? "hi" : "en";
        const sentence = await glossesToNaturalSentence(glosses, lang);
        return res.json({ sentence, lang });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return res.status(502).json({ error: `Sentence generation failed: ${msg}` });
      }
    }
  );

  // Direction B: Webcam Frame -> 25-Sign Recognition
  app.post("/api/recognize-sign", rateLimit(60), async (req, res) => {
    try {
      const imageBase64 =
        typeof req.body?.imageBase64 === "string" ? req.body.imageBase64 : "";
      if (!imageBase64) {
        return res.status(400).json({ error: "Missing imageBase64 frame." });
      }
      const mimeType =
        typeof req.body?.mimeType === "string" ? req.body.mimeType : "image/jpeg";
      const candidates = Array.from(RECOGNITION_25);
      const prediction = await recognizeSignFromImage(imageBase64, mimeType, candidates);
      return res.json(prediction);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(502).json({ error: `Sign recognition failed: ${msg}` });
    }
  });

  // Direction B: Trained Local A-Z Fingerspelling Model (98.45% test accuracy)
  app.get("/api/alphabet-model", (_req, res) => {
    const summary = getAlphabetModelSummary();
    if (!summary) {
      return res.status(404).json({ error: "Trained alphabet model not available." });
    }
    return res.json(summary);
  });

  app.post("/api/recognize-alphabet", rateLimit(120), (req, res) => {
    try {
      const grid = Array.isArray(req.body?.grid)
        ? req.body.grid.map(Number)
        : [];
      const result = predictAlphabetFromGrid(grid);
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(400).json({ error: msg });
    }
  });

  // Direction B: Text-to-Speech (Gemini TTS WAV)
  app.post("/api/tts", rateLimit(30), async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (!text) {
        return res.status(400).json({ error: "Text is required for speech output." });
      }
      const lang: "en" | "hi" = req.body?.lang === "hi" ? "hi" : "en";
      const audioBase64 = await generateSpeechWav(text, lang);
      return res.json({ audioBase64, mimeType: "audio/wav" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(502).json({ error: `Speech synthesis failed: ${msg}` });
    }
  });

  // Dev vs Production static handling
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ISL Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
