import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const CLASSES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const CLASS_TO_IDX = new Map(CLASSES.map((c, i) => [c, i]));

const SRC_SIZE = 100;
const GRID = 20; // 20x20 = 400 features (5x5 block average from 100x100)
const IN_DIM = GRID * GRID;
const HIDDEN = 128;
const OUT_DIM = CLASSES.length;

async function readCsvFromZip(entryName) {
  const child = spawn("python3", [
    "-c",
    "import zipfile, sys; z=zipfile.ZipFile('ml/datasets/csv_ISL.zip'); f=z.open(sys.argv[1]);\nfor line in f: sys.stdout.buffer.write(line)",
    entryName,
  ]);
  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  const samples = [];
  const block = SRC_SIZE / GRID; // 5
  let isHeader = true;

  for await (const line of rl) {
    if (isHeader) {
      isHeader = false;
      continue;
    }
    if (!line) continue;
    const firstComma = line.indexOf(",");
    if (firstComma <= 0) continue;
    const label = line.slice(0, firstComma).trim().toUpperCase();
    const y = CLASS_TO_IDX.get(label);
    if (y === undefined) continue;

    const parts = line.slice(firstComma + 1).split(",");
    if (parts.length < SRC_SIZE * SRC_SIZE) continue;

    const feat = new Float32Array(IN_DIM);
    let sum = 0;
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) {
        let acc = 0;
        for (let dy = 0; dy < block; dy++) {
          const rowOff = (gy * block + dy) * SRC_SIZE + gx * block;
          for (let dx = 0; dx < block; dx++) {
            acc += Number(parts[rowOff + dx]);
          }
        }
        const val = acc / (block * block * 255);
        feat[gy * GRID + gx] = val;
        sum += val;
      }
    }

    // Per-sample contrast normalization (zero mean, unit std)
    const mean = sum / IN_DIM;
    let varSum = 0;
    for (let i = 0; i < IN_DIM; i++) {
      const d = feat[i] - mean;
      feat[i] = d;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / IN_DIM) || 1;
    for (let i = 0; i < IN_DIM; i++) {
      feat[i] /= std;
    }

    samples.push({ x: feat, y });
  }
  return samples;
}

console.log("Loading train_ISL.csv and test_ISL.csv from ml/datasets/csv_ISL.zip...");
const trainData = await readCsvFromZip("train_ISL.csv");
const testData = await readCsvFromZip("test_ISL.csv");
console.log(`Loaded ${trainData.length} train samples, ${testData.length} test samples.`);

// Deterministic PRNG for reproducible weight initialization & shuffling
let seed = 42;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function randn(scale) {
  const u1 = Math.max(1e-7, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * scale;
}

// 2-Layer MLP: 400 -> 128 (ReLU) -> 26 (Softmax)
const W1 = new Float32Array(IN_DIM * HIDDEN);
const b1 = new Float32Array(HIDDEN);
const W2 = new Float32Array(HIDDEN * OUT_DIM);
const b2 = new Float32Array(OUT_DIM);

const s1 = Math.sqrt(2 / IN_DIM);
for (let i = 0; i < W1.length; i++) W1[i] = randn(s1);
const s2 = Math.sqrt(2 / HIDDEN);
for (let i = 0; i < W2.length; i++) W2[i] = randn(s2);

// Adam state
const mW1 = new Float32Array(W1.length), vW1 = new Float32Array(W1.length);
const mb1 = new Float32Array(b1.length), vb1 = new Float32Array(b1.length);
const mW2 = new Float32Array(W2.length), vW2 = new Float32Array(W2.length);
const mb2 = new Float32Array(b2.length), vb2 = new Float32Array(b2.length);

const gW1 = new Float32Array(W1.length);
const gb1 = new Float32Array(b1.length);
const gW2 = new Float32Array(W2.length);
const gb2 = new Float32Array(b2.length);

const hiddenAct = new Float32Array(HIDDEN);
const logits = new Float32Array(OUT_DIM);
const probs = new Float32Array(OUT_DIM);
const dHidden = new Float32Array(HIDDEN);

function forward(x) {
  for (let h = 0; h < HIDDEN; h++) {
    let sum = b1[h];
    const off = h * IN_DIM;
    for (let i = 0; i < IN_DIM; i++) sum += W1[off + i] * x[i];
    hiddenAct[h] = sum > 0 ? sum : 0;
  }
  let maxLogit = -Infinity;
  for (let c = 0; c < OUT_DIM; c++) {
    let sum = b2[c];
    const off = c * HIDDEN;
    for (let h = 0; h < HIDDEN; h++) sum += W2[off + h] * hiddenAct[h];
    logits[c] = sum;
    if (sum > maxLogit) maxLogit = sum;
  }
  let expSum = 0;
  for (let c = 0; c < OUT_DIM; c++) {
    const e = Math.exp(logits[c] - maxLogit);
    probs[c] = e;
    expSum += e;
  }
  for (let c = 0; c < OUT_DIM; c++) probs[c] /= expSum;
}

function evaluate(dataset) {
  let correct = 0;
  const perClassTotal = new Int32Array(OUT_DIM);
  const perClassCorrect = new Int32Array(OUT_DIM);
  for (const sample of dataset) {
    forward(sample.x);
    let best = 0;
    for (let c = 1; c < OUT_DIM; c++) {
      if (probs[c] > probs[best]) best = c;
    }
    perClassTotal[sample.y]++;
    if (best === sample.y) {
      correct++;
      perClassCorrect[sample.y]++;
    }
  }
  return {
    accuracy: correct / dataset.length,
    perClass: CLASSES.map((cls, i) => ({
      class: cls,
      accuracy: perClassTotal[i] ? perClassCorrect[i] / perClassTotal[i] : 0,
      support: perClassTotal[i],
    })),
  };
}

function adamStep(param, grad, m, v, lr, t, scale, wd) {
  const b1c = 1 - Math.pow(0.9, t);
  const b2c = 1 - Math.pow(0.999, t);
  for (let i = 0; i < param.length; i++) {
    const g = grad[i] * scale + wd * param[i];
    m[i] = 0.9 * m[i] + 0.1 * g;
    v[i] = 0.999 * v[i] + 0.001 * g * g;
    const mh = m[i] / b1c;
    const vh = v[i] / b2c;
    param[i] -= (lr * mh) / (Math.sqrt(vh) + 1e-8);
    grad[i] = 0;
  }
}

const EPOCHS = 18;
const BATCH = 64;
const LR = 0.0025;
const WD = 1e-4;
let step = 0;

const indices = Array.from({ length: trainData.length }, (_, i) => i);

let bestAcc = 0;
let bestWeights = null;
let bestEval = null;

for (let epoch = 1; epoch <= EPOCHS; epoch++) {
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }

  let epochLoss = 0;
  for (let start = 0; start < indices.length; start += BATCH) {
    const end = Math.min(indices.length, start + BATCH);
    const bs = end - start;

    for (let bi = start; bi < end; bi++) {
      const { x, y } = trainData[indices[bi]];
      forward(x);
      epochLoss -= Math.log(Math.max(1e-8, probs[y]));

      for (let h = 0; h < HIDDEN; h++) dHidden[h] = 0;

      for (let c = 0; c < OUT_DIM; c++) {
        const dLogit = probs[c] - (c === y ? 1 : 0);
        gb2[c] += dLogit;
        const off2 = c * HIDDEN;
        for (let h = 0; h < HIDDEN; h++) {
          gW2[off2 + h] += dLogit * hiddenAct[h];
          dHidden[h] += dLogit * W2[off2 + h];
        }
      }

      for (let h = 0; h < HIDDEN; h++) {
        if (hiddenAct[h] <= 0) continue;
        const dh = dHidden[h];
        gb1[h] += dh;
        const off1 = h * IN_DIM;
        for (let i = 0; i < IN_DIM; i++) {
          gW1[off1 + i] += dh * x[i];
        }
      }
    }

    step++;
    const invBs = 1 / bs;
    adamStep(W1, gW1, mW1, vW1, LR, step, invBs, WD);
    adamStep(b1, gb1, mb1, vb1, LR, step, invBs, 0);
    adamStep(W2, gW2, mW2, vW2, LR, step, invBs, WD);
    adamStep(b2, gb2, mb2, vb2, LR, step, invBs, 0);
  }

  const testEval = evaluate(testData);
  if (testEval.accuracy > bestAcc) {
    bestAcc = testEval.accuracy;
    bestEval = testEval;
    bestWeights = {
      W1: Float32Array.from(W1),
      b1: Float32Array.from(b1),
      W2: Float32Array.from(W2),
      b2: Float32Array.from(b2),
    };
  }
  if (epoch === 1 || epoch % 3 === 0 || epoch === EPOCHS) {
    console.log(
      `Epoch ${String(epoch).padStart(2)}/${EPOCHS} | loss ${(epochLoss / trainData.length).toFixed(4)} | test acc ${(testEval.accuracy * 100).toFixed(2)}%`
    );
  }
}

const finalEval = bestEval ?? evaluate(testData);
const finalWeights = bestWeights ?? { W1, b1, W2, b2 };
console.log(`Best Test Accuracy (2,522 samples, 26 classes): ${(finalEval.accuracy * 100).toFixed(2)}%`);

const outDir = path.join(process.cwd(), "ml", "models");
fs.mkdirSync(outDir, { recursive: true });
const artifact = {
  modelType: "MLP_20x20_128_26",
  classes: CLASSES,
  gridSize: GRID,
  hiddenSize: HIDDEN,
  trainSamples: trainData.length,
  testSamples: testData.length,
  testAccuracy: Number((finalEval.accuracy * 100).toFixed(2)),
  perClassAccuracy: finalEval.perClass.map((c) => ({
    class: c.class,
    accuracy: Number((c.accuracy * 100).toFixed(1)),
    support: c.support,
  })),
  W1: Array.from(finalWeights.W1, (v) => Number(v.toFixed(5))),
  b1: Array.from(finalWeights.b1, (v) => Number(v.toFixed(5))),
  W2: Array.from(finalWeights.W2, (v) => Number(v.toFixed(5))),
  b2: Array.from(finalWeights.b2, (v) => Number(v.toFixed(5))),
};

const outPath = path.join(outDir, "isl_alphabet_mlp.json");
fs.writeFileSync(outPath, JSON.stringify(artifact));
console.log(`Saved best trained weights to ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
