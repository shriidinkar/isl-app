import fs from "node:fs";
import path from "node:path";

interface AlphabetArtifact {
  modelType: string;
  classes: string[];
  gridSize: number;
  hiddenSize: number;
  trainSamples: number;
  testSamples: number;
  testAccuracy: number;
  perClassAccuracy: Array<{ class: string; accuracy: number; support: number }>;
  W1: number[];
  b1: number[];
  W2: number[];
  b2: number[];
}

const MODEL_PATH = path.join(
  process.cwd(),
  "ml",
  "models",
  "isl_alphabet_mlp.json"
);

let loaded: AlphabetArtifact | null = null;
try {
  if (fs.existsSync(MODEL_PATH)) {
    loaded = JSON.parse(fs.readFileSync(MODEL_PATH, "utf-8")) as AlphabetArtifact;
  }
} catch {
  loaded = null;
}

export function getAlphabetModelSummary() {
  if (!loaded) return null;
  return {
    modelType: loaded.modelType,
    classes: loaded.classes,
    gridSize: loaded.gridSize,
    trainSamples: loaded.trainSamples,
    testSamples: loaded.testSamples,
    testAccuracy: loaded.testAccuracy,
    perClassAccuracy: loaded.perClassAccuracy,
  };
}

export function predictAlphabetFromGrid(rawGrid: number[]) {
  if (!loaded) {
    throw new Error("Trained alphabet model weights not found.");
  }
  const inDim = loaded.gridSize * loaded.gridSize;
  if (rawGrid.length !== inDim) {
    throw new Error(`Expected ${inDim} grid features, got ${rawGrid.length}`);
  }

  // Zero-mean unit-variance contrast normalization matching training
  let sum = 0;
  for (let i = 0; i < inDim; i++) sum += rawGrid[i];
  const mean = sum / inDim;
  let varSum = 0;
  const x = new Float32Array(inDim);
  for (let i = 0; i < inDim; i++) {
    const d = rawGrid[i] - mean;
    x[i] = d;
    varSum += d * d;
  }
  const std = Math.sqrt(varSum / inDim) || 1;
  for (let i = 0; i < inDim; i++) x[i] /= std;

  const hidden = new Float32Array(loaded.hiddenSize);
  for (let h = 0; h < loaded.hiddenSize; h++) {
    let acc = loaded.b1[h];
    const off = h * inDim;
    for (let i = 0; i < inDim; i++) acc += loaded.W1[off + i] * x[i];
    hidden[h] = acc > 0 ? acc : 0;
  }

  const outDim = loaded.classes.length;
  const logits = new Float32Array(outDim);
  let maxLogit = -Infinity;
  for (let c = 0; c < outDim; c++) {
    let acc = loaded.b2[c];
    const off = c * loaded.hiddenSize;
    for (let h = 0; h < loaded.hiddenSize; h++) acc += loaded.W2[off + h] * hidden[h];
    logits[c] = acc;
    if (acc > maxLogit) maxLogit = acc;
  }

  let expSum = 0;
  const probs = new Float32Array(outDim);
  for (let c = 0; c < outDim; c++) {
    const e = Math.exp(logits[c] - maxLogit);
    probs[c] = e;
    expSum += e;
  }

  const ranked = loaded.classes
    .map((letter, idx) => ({
      letter,
      confidence: Number((probs[idx] / expSum).toFixed(4)),
    }))
    .sort((a, b) => b.confidence - a.confidence);

  return {
    letter: ranked[0].letter,
    confidence: ranked[0].confidence,
    top3: ranked.slice(0, 3),
    modelType: loaded.modelType,
    testAccuracy: loaded.testAccuracy,
  };
}
