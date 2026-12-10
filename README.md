# ISL Studio — English / Hindi ↔ Indian Sign Language

Bidirectional English/Hindi ↔ Indian Sign Language (ISL) web application combining deterministic bilingual gloss grammar rules, Gemini multimodal speech/video/vision understanding, MediaPipe browser landmark tracking, and an accessible 100-word vocabulary studio.

## Features
- **Direction A (Speech / Text / Media → ISL)**:
  - Bilingual English & Hindi (`Devanagari`) text-to-ISL gloss conversion with SOV/time-front/negation/WH reordering, phrase merging, `खाना`/`कल` context disambiguation, and ITRANS fingerspelling fallback (`#NAME`).
  - Optional Gemini LLM reordering (`gemini-4-hydrogen`) with automatic rule-engine fallback.
  - Live microphone recording (`/api/speech-to-text`) and audio/video upload with sentence chunking (`/api/media-to-isl`).
  - Interactive sign clip & articulated fingerspelling player (`A–Z`, `0–9`), speed controls, facial-expression question markers, and synchronized captions.
- **Direction B (ISL Camera → Glosses → Sentence & Speech)**:
  - Live webcam feed with real-time MediaPipe Hands/Pose landmark overlay and sign-boundary motion detection.
  - 25-sign recognition (`ml/vocab_25.json`) plus quick-compose gloss buffer.
  - Natural English/Hindi sentence reconstruction (`/api/glosses-to-sentence`) and playable neural TTS audio (`/api/tts`).
- **Vocabulary & QA Suite**:
  - Searchable 100-word bilingual vocabulary (`data/vocab.csv`) with live `.mp4`/`.webm` clip upload & preview.
  - 30-sentence automated bilingual QA runner verifying English and Hindi gloss sequences.

## API Contract
- `GET /api/health` — Service health & vocabulary count
- `GET /api/vocab` — Full 100-word vocabulary + 25-sign recognition flags
- `POST /api/text-to-isl` — `{ text, lang, reorder, use_llm }` → `{ input, items, gloss_sequence, is_question, mode, warnings }`
- `POST /api/speech-to-text` — Multipart audio → `{ text, lang, duration }`
- `POST /api/media-to-isl` — Multipart audio/video → `{ sentences: [{ text, lang, items, gloss_sequence, is_question, warnings }] }`
- `POST /api/glosses-to-sentence` — `{ glosses, lang }` → `{ sentence, lang }`
- `POST /api/tts` — `{ text, lang }` → `{ audioBase64, mimeType }`
- `POST /api/recognize-sign` — `{ imageBase64, candidateGlosses }` → `{ gloss, confidence, reasoning }`

## Clip Sources & Licenses
| Source | License / Terms | Link | Permission Status |
|---|---|---|---|
| INCLUDE Dataset (ML training landmarks) | Research / Academic (CC BY 4.0) | https://zenodo.org/record/4010759 | Pending team verification |
| ISL A–Z Alphabet Dataset (`dataset_ISL.zip`, `csv_ISL.zip`) | Apache License 2.0 | https://github.com/ayesha-hannure/Indian-Sign-Language-dataset | Pulled to `ml/datasets/` |
| ISLRTC Dictionary Clips | Pending institutional permission | https://islrtc.nic.in | To be contacted (Person 3) |
