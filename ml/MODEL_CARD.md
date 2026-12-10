# ISL Recognition Model Card

## 1. Trained A–Z Fingerspelling Classifier (`ml/models/isl_alphabet_mlp.json`)
- **Dataset**: `ml/datasets/csv_ISL.zip` (`ayesha-hannure/Indian-Sign-Language-dataset`, Apache-2.0) — 10,114 training images, 2,522 test images across 26 English alphabet classes (`A`–`Z`).
- **Input Features**: `20×20` (400-dim) block-averaged grayscale image with per-sample zero-mean / unit-variance contrast normalization.
- **Architecture**: `400 → 128 (ReLU) → 26 (Softmax)` trained for 18 epochs with Adam (`lr=0.0025`, `wd=1e-4`, batch 64).
- **Measured Held-Out Test Accuracy**: **98.45%** on 2,522 `test_ISL.csv` samples.
- **Serving**: Live inference via `POST /api/recognize-alphabet` (`server/alphabetModel.ts`).

## 2. Isolated 25-Sign Word Recognition (`ml/vocab_25.json`)
- **Task**: Isolated Indian Sign Language (ISL) word recognition from normalized 3D pose & hand landmarks (Direction B).
- **Input Tensor**: `(batch, 30, 258)` float32 sequence of MediaPipe Holistic landmarks:
  - `0..131`: 33 pose landmarks × `(x, y, z, visibility)`
  - `132..194`: 21 left-hand landmarks × `(x, y, z)`
  - `195..257`: 21 right-hand landmarks × `(x, y, z)`
- **Normalization**: Centered at shoulder midpoint `(L_shoulder + R_shoulder) / 2` and scaled by inter-shoulder Euclidean distance.
- **Supported Vocabulary (25 Classes)**: `HELLO`, `THANK-YOU`, `SORRY`, `YES`, `NO`, `I`, `YOU`, `WE`, `WHAT`, `WHERE`, `MOTHER`, `FATHER`, `FRIEND`, `SCHOOL`, `BOOK`, `DOCTOR`, `HELP`, `WATER`, `EAT`, `GO`, `COME`, `SLEEP`, `WORK`, `TODAY`, `GOOD`.
- **Training & Augmentation Pipeline**: `ml/scripts/augment_and_train.py` (Bi-GRU + temporal warp, scale/shift jitter, L/R mirror swap, ONNX export). Requires external INCLUDE / word-level video datasets.

## Known Limitations
1. The A–Z classifier is trained on cropped centered hands against controlled backgrounds; clutter or extreme lighting in a webcam frame lowers confidence unless hands are framed cleanly.
2. Continuous 25-sign word recognition requires sign start/end segmentation (implemented via hand-presence & wrist motion-energy gating in the web client) and held-out word video datasets (INCLUDE / Kaggle ISL videos) for local ONNX weight training.
3. Requires validation on held-out phone recordings with Deaf ISL signers before production deployment.
