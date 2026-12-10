import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import {
  Camera,
  CameraOff,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type { SignPrediction, VocabEntry } from "../types";

interface RecognizePanelProps {
  vocab: VocabEntry[];
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export function RecognizePanel({ vocab }: RecognizePanelProps) {
  const recognitionSigns = useMemo(
    () => vocab.filter((v) => v.in_recognition_25),
    [vocab]
  );

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [mediapipeReady, setMediapipeReady] = useState(false);
  const [autoCapture, setAutoCapture] = useState(false);
  const [handsDetected, setHandsDetected] = useState(0);
  const [signPhase, setSignPhase] = useState<"Idle" | "Signing" | "Hold">("Idle");

  const [recognitionMode, setRecognitionMode] = useState<"words25" | "alphabet">("words25");
  const [prediction, setPrediction] = useState<SignPrediction | null>(null);
  const [alphaPred, setAlphaPred] = useState<{
    letter: string;
    confidence: number;
    top3: Array<{ letter: string; confidence: number }>;
  } | null>(null);
  const [recognizing, setRecognizing] = useState(false);

  const [glossBuffer, setGlossBuffer] = useState<string[]>([
    "HELLO",
    "I",
    "WATER",
    "WANT",
  ]);
  const [targetLang, setTargetLang] = useState<"en" | "hi">("en");
  const [sentence, setSentence] = useState("");
  const [sentenceLoading, setSentenceLoading] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);

  const prevWristRef = useRef<{ x: number; y: number } | null>(null);
  const holdFramesRef = useRef(0);
  const lastCaptureAtRef = useRef(0);
  const recognizingRef = useRef(false);
  const autoCaptureRef = useRef(false);

  useEffect(() => {
    autoCaptureRef.current = autoCapture;
  }, [autoCapture]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setHandsDetected(0);
    setSignPhase("Idle");
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      landmarkerRef.current?.close();
    };
  }, [stopCamera]);

  const extract20x20Grid = (source: CanvasImageSource, w: number, h: number): number[] => {
    const size = Math.min(w, h);
    const sx = Math.floor((w - size) / 2);
    const sy = Math.floor((h - size) / 2);
    const small = document.createElement("canvas");
    small.width = 20;
    small.height = 20;
    const ctx = small.getContext("2d");
    if (!ctx) return [];
    ctx.drawImage(source, sx, sy, size, size, 0, 0, 20, 20);
    const img = ctx.getImageData(0, 0, 20, 20).data;
    const grid: number[] = [];
    for (let i = 0; i < img.length; i += 4) {
      const lum = (0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2]) / 255;
      grid.push(lum);
    }
    return grid;
  };

  const runAlphabetInferenceOnImage = async (imgUrl: string) => {
    setRecognizing(true);
    setError(null);
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = imgUrl;
      });
      const grid = extract20x20Grid(img, img.naturalWidth, img.naturalHeight);
      const res = await fetch("/api/recognize-alphabet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Alphabet inference failed");
      setAlphaPred(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Alphabet inference failed");
    } finally {
      setRecognizing(false);
    }
  };

  const captureAndRecognize = useCallback(async () => {
    if (!videoRef.current || recognizingRef.current) return;
    const video = videoRef.current;
    if (video.videoWidth === 0 || video.videoHeight === 0) return;

    recognizingRef.current = true;
    setRecognizing(true);
    setError(null);

    try {
      if (recognitionMode === "alphabet") {
        const grid = extract20x20Grid(video, video.videoWidth, video.videoHeight);
        const res = await fetch("/api/recognize-alphabet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ grid }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Alphabet recognition failed");
        setAlphaPred(data);
        return;
      }

      const offscreen = document.createElement("canvas");
      offscreen.width = 480;
      offscreen.height = Math.round((video.videoHeight / video.videoWidth) * 480);
      const ctx = offscreen.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, offscreen.width, offscreen.height);
      const dataUrl = offscreen.toDataURL("image/jpeg", 0.82);
      const base64 = dataUrl.split(",")[1] || "";

      const res = await fetch("/api/recognize-sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mimeType: "image/jpeg" }),
      });
      const data: SignPrediction & { error?: string } = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Sign recognition failed");
      }
      setPrediction(data);
      if (data.gloss && data.confidence >= 0.55) {
        setGlossBuffer((prev) =>
          prev[prev.length - 1] === data.gloss ? prev : [...prev, data.gloss!]
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to recognize sign frame"
      );
    } finally {
      recognizingRef.current = false;
      setRecognizing(false);
    }
  }, [recognitionMode]);

  const startCamera = async () => {
    setError(null);
    setCameraLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      // Initialize MediaPipe HandLandmarker lazily
      if (!landmarkerRef.current) {
        try {
          const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
          );
          landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numHands: 2,
          });
          setMediapipeReady(true);
        } catch {
          // Camera still works even if MediaPipe WASM CDN is blocked offline
          setMediapipeReady(false);
        }
      } else {
        setMediapipeReady(true);
      }

      const loop = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;

        if (video.readyState >= 2) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            if (landmarkerRef.current) {
              const result = landmarkerRef.current.detectForVideo(
                video,
                performance.now()
              );
              const hands = result.landmarks ?? [];
              setHandsDetected(hands.length);

              if (hands.length > 0) {
                // Draw mirrored skeleton overlay
                for (const hand of hands) {
                  ctx.strokeStyle = "#60A5FA";
                  ctx.lineWidth = 2.5;
                  for (const [a, b] of HAND_CONNECTIONS) {
                    const p1 = hand[a];
                    const p2 = hand[b];
                    if (!p1 || !p2) continue;
                    ctx.beginPath();
                    ctx.moveTo((1 - p1.x) * canvas.width, p1.y * canvas.height);
                    ctx.lineTo((1 - p2.x) * canvas.width, p2.y * canvas.height);
                    ctx.stroke();
                  }
                  for (const pt of hand) {
                    ctx.fillStyle = "#EFF6FF";
                    ctx.beginPath();
                    ctx.arc(
                      (1 - pt.x) * canvas.width,
                      pt.y * canvas.height,
                      3.5,
                      0,
                      Math.PI * 2
                    );
                    ctx.fill();
                  }
                }

                // Sign start/end motion-energy boundary detector
                const wrist = hands[0][0];
                if (prevWristRef.current) {
                  const dist = Math.hypot(
                    wrist.x - prevWristRef.current.x,
                    wrist.y - prevWristRef.current.y
                  );
                  if (dist < 0.014) {
                    holdFramesRef.current += 1;
                    if (holdFramesRef.current >= 14) {
                      setSignPhase("Hold");
                      const now = Date.now();
                      if (
                        autoCaptureRef.current &&
                        now - lastCaptureAtRef.current > 2800 &&
                        !recognizingRef.current
                      ) {
                        lastCaptureAtRef.current = now;
                        holdFramesRef.current = 0;
                        captureAndRecognize();
                      }
                    }
                  } else {
                    holdFramesRef.current = 0;
                    setSignPhase("Signing");
                  }
                }
                prevWristRef.current = { x: wrist.x, y: wrist.y };
              } else {
                holdFramesRef.current = 0;
                prevWristRef.current = null;
                setSignPhase("Idle");
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };

      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}`
          : "Camera permission denied. Use the 25-sign quick compose panel below."
      );
      stopCamera();
    } finally {
      setCameraLoading(false);
    }
  };

  const convertToSentence = async () => {
    if (glossBuffer.length === 0) return;
    setSentenceLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/glosses-to-sentence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ glosses: glossBuffer, lang: targetLang }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Sentence generation failed");
      }
      setSentence(data.sentence || "");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate sentence"
      );
    } finally {
      setSentenceLoading(false);
    }
  };

  const speakSentence = async () => {
    if (!sentence.trim()) return;
    setTtsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: sentence, lang: targetLang }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "TTS failed");
      }
      const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to play speech");
    } finally {
      setTtsLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Column: Live Camera + MediaPipe JS Overlay + 25-Sign Quick Compose */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          {/* Camera Stage */}
          <div className="relative bg-slate-950 aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover -scale-x-100 ${
                cameraActive ? "block" : "hidden"
              }`}
            />
            <canvas
              ref={canvasRef}
              className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
                cameraActive ? "block" : "hidden"
              }`}
            />

            {!cameraActive && (
              <div className="text-center px-6 max-w-md">
                <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto mb-3 text-slate-300">
                  <Camera className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  Live ISL Camera Recognition
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Uses MediaPipe hand landmark tracking with sign-boundary hold detection across the 25-sign recognition vocabulary.
                </p>
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={cameraLoading}
                  className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  {cameraLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  Enable Camera
                </button>
              </div>
            )}

            {/* Predicted Sign HUD Overlay */}
            {cameraActive && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 py-4 flex items-end justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono text-slate-300">
                    {mediapipeReady
                      ? `MediaPipe Active · Hands: ${handsDetected} · Phase: ${signPhase}`
                      : "Camera Active · Manual / Frame Capture"}
                  </div>
                  <div className="text-lg font-mono font-semibold text-white mt-0.5">
                    {recognitionMode === "alphabet" ? (
                      alphaPred ? (
                        <>
                          Letter {alphaPred.letter}{" "}
                          <span className="text-xs font-normal text-blue-300 tabular-nums">
                            ({Math.round(alphaPred.confidence * 100)}% · MLP 98.45%)
                          </span>
                        </>
                      ) : (
                        <span className="text-sm font-sans font-normal text-slate-300">
                          Frame hand centered or click Recognize Letter
                        </span>
                      )
                    ) : prediction?.gloss ? (
                      <>
                        {prediction.gloss}{" "}
                        <span className="text-xs font-normal text-blue-300 tabular-nums">
                          ({Math.round(prediction.confidence * 100)}% confidence)
                        </span>
                      </>
                    ) : (
                      <span className="text-sm font-sans font-normal text-slate-300">
                        Hold a sign steady in frame or click Recognize Sign
                      </span>
                    )}
                  </div>
                  {recognitionMode === "words25" && prediction?.reasoning && (
                    <p className="text-xs text-slate-300 mt-0.5">
                      {prediction.reasoning}
                    </p>
                  )}
                  {recognitionMode === "alphabet" && alphaPred && (
                    <p className="text-xs font-mono text-slate-300 mt-0.5 tabular-nums">
                      Top 3: {alphaPred.top3.map((t) => `${t.letter} ${Math.round(t.confidence * 100)}%`).join(" · ")}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={captureAndRecognize}
                    disabled={recognizing}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {recognizing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {recognitionMode === "alphabet" ? "Recognize Letter" : "Recognize Sign"}
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    aria-label="Stop camera"
                    className="p-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 transition-colors"
                  >
                    <CameraOff className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Camera Toolbar */}
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setRecognitionMode("words25")}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  recognitionMode === "words25"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                25-Sign Words
              </button>
              <button
                type="button"
                onClick={() => setRecognitionMode("alphabet")}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  recognitionMode === "alphabet"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                A–Z Trained Model (98.45%)
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoCapture}
                onChange={(e) => setAutoCapture(e.target.checked)}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Auto-recognize on pose hold
            </label>
          </div>

          {/* Trained A-Z Model Quick Evaluator */}
          {recognitionMode === "alphabet" && (
            <div className="px-5 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Test Trained A–Z Classifier (`isl_alphabet_mlp.json` · 98.45% test accuracy)
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {alphaPred
                    ? `Predicted: ${alphaPred.letter} (${Math.round(alphaPred.confidence * 100)}%) — Top 3: ${alphaPred.top3.map((t) => `${t.letter} ${Math.round(t.confidence * 100)}%`).join(", ")}`
                    : "Click a sample letter image or upload a hand photo to run local neural inference."}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {["A", "C", "H", "P", "Y"].map((ltr) => (
                  <button
                    key={ltr}
                    type="button"
                    onClick={() => runAlphabetInferenceOnImage(`/fingerspell/${ltr}.jpg`)}
                    className="px-2.5 py-1.5 rounded border border-slate-200 hover:border-blue-600 hover:bg-blue-50 font-mono text-xs font-semibold text-slate-800 transition-colors"
                  >
                    Test {ltr}
                  </button>
                ))}
                <label className="cursor-pointer px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors whitespace-nowrap">
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const url = URL.createObjectURL(f);
                        runAlphabetInferenceOnImage(url);
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* 25-Sign Quick Compose Tray (works with or without camera) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                25-Sign Recognition Vocabulary
              </h3>
              <p className="text-xs text-slate-500">
                Click any sign to append it directly to the gloss buffer for testing
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {recognitionSigns.map((sign) => (
              <button
                key={sign.gloss_id}
                type="button"
                onClick={() =>
                  setGlossBuffer((prev) => [...prev, sign.gloss_id])
                }
                className="px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50/60 hover:border-blue-500 hover:bg-blue-50 text-left transition-colors"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-semibold text-slate-900 truncate">
                    {sign.gloss_id}
                  </span>
                  <Plus className="w-3 h-3 text-slate-400 shrink-0" />
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  {sign.word_en} · {sign.word_hi}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Column: Gloss Buffer -> Sentence -> TTS Audio */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col gap-5 h-full">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Glosses to Sentence & Speech
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Reconstruct natural English or Hindi grammar from ISL glosses
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(["en", "hi"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setTargetLang(l)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    targetLang === l
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {l === "en" ? "English" : "हिन्दी"}
                </button>
              ))}
            </div>
          </div>

          {/* Gloss Buffer */}
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 min-h-[120px] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500">
                Recognized Gloss Sequence ({glossBuffer.length})
              </span>
              {glossBuffer.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setGlossBuffer([]);
                    setSentence("");
                  }}
                  className="text-xs text-slate-500 hover:text-red-600 flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            {glossBuffer.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Capture signs from camera or click signs from the 25-sign grid to build a sequence.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {glossBuffer.map((g, idx) => (
                  <button
                    key={`${g}-${idx}`}
                    type="button"
                    onClick={() =>
                      setGlossBuffer((prev) => prev.filter((_, i) => i !== idx))
                    }
                    title="Click to remove"
                    className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:border-red-300 hover:bg-red-50 font-mono text-xs font-semibold text-slate-800 flex items-center gap-1.5 transition-colors"
                  >
                    <span>{g}</span>
                    <X className="w-3 h-3 text-slate-400" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={convertToSentence}
            disabled={sentenceLoading || glossBuffer.length === 0}
            className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {sentenceLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Convert Glosses to {targetLang === "hi" ? "Hindi" : "English"} Sentence
          </button>

          {/* Reconstructed Output + TTS */}
          <div className="border-t border-slate-100 pt-4 flex-1 flex flex-col justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">
                Natural {targetLang === "hi" ? "Hindi" : "English"} Output
              </div>
              {sentence ? (
                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-lg font-medium text-slate-900 leading-relaxed">
                    {sentence}
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-400">
                  Click "Convert Glosses" to reconstruct a natural sentence from your ISL gloss sequence.
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={speakSentence}
                disabled={ttsLoading || !sentence.trim()}
                className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-900 text-xs font-semibold flex items-center gap-2 transition-colors"
              >
                {ttsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                ) : (
                  <Volume2 className="w-4 h-4 text-blue-700" />
                )}
                Speak Aloud
              </button>
              <span className="text-[11px] text-slate-500">
                Neural voice synthesis (WAV)
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
