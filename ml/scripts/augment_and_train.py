"""
Person 2: Landmark augmentation, baseline Bi-GRU/LSTM training, confusion matrix, and ONNX export.
Requires: numpy, torch, scikit-learn, onnx (run locally after extracting INCLUDE .npy landmarks).
"""
import json
import os
from pathlib import Path
import numpy as np

SEQUENCE_LENGTH = 30
FEATURE_DIM = 258


def augment_sequence(seq: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Apply spatial jitter, scale, temporal speed warp, and horizontal mirror with L/R hand swap."""
    out = seq.copy()

    # 1. Temporal speed warp / crop-resample
    if rng.random() < 0.7:
        warp = rng.uniform(0.85, 1.15)
        n = out.shape[0]
        idx = np.clip(np.round(np.linspace(0, n - 1, int(round(n * warp)))).astype(int), 0, n - 1)
        warped = out[idx]
        final_idx = np.linspace(0, len(warped) - 1, SEQUENCE_LENGTH).astype(int)
        out = warped[final_idx]

    # 2. Spatial scale + translation jitter on non-zero coordinates
    scale = rng.uniform(0.92, 1.08)
    shift = rng.normal(0.0, 0.02, size=3).astype(np.float32)

    for i in range(0, 132, 4):
        mask = np.any(out[:, i : i + 3] != 0, axis=1)
        out[mask, i : i + 3] = out[mask, i : i + 3] * scale + shift
    for i in range(132, 258, 3):
        mask = np.any(out[:, i : i + 3] != 0, axis=1)
        out[mask, i : i + 3] = out[mask, i : i + 3] * scale + shift

    # 3. Gaussian landmark jitter
    noise = rng.normal(0.0, 0.006, size=out.shape).astype(np.float32)
    nonzero = out != 0
    out[nonzero] += noise[nonzero]

    # 4. Horizontal mirror + swap left/right hand blocks (132:195 <-> 195:258)
    if rng.random() < 0.5:
        for i in range(0, 132, 4):
            mask = out[:, i] != 0
            out[mask, i] = -out[mask, i]
        for i in range(132, 258, 3):
            mask = out[:, i] != 0
            out[mask, i] = -out[mask, i]
        lh = out[:, 132:195].copy()
        rh = out[:, 195:258].copy()
        out[:, 132:195] = rh
        out[:, 195:258] = lh

    return out.astype(np.float32)


def load_dataset(npy_dir: str, classes: list[str], augment_factor: int = 4):
    rng = np.random.default_rng(42)
    X, y = [], []
    for label_idx, gloss in enumerate(classes):
        gdir = Path(npy_dir) / gloss
        if not gdir.is_dir():
            continue
        for f in sorted(gdir.glob("*.npy")):
            seq = np.load(f).astype(np.float32)
            if seq.shape != (SEQUENCE_LENGTH, FEATURE_DIM):
                continue
            X.append(seq)
            y.append(label_idx)
            for _ in range(augment_factor):
                X.append(augment_sequence(seq, rng))
                y.append(label_idx)
    return np.array(X, dtype=np.float32), np.array(y, dtype=np.int64)


def train_and_export(
    npy_dir: str = "ml/data/processed_npy",
    vocab_path: str = "ml/vocab_25.json",
    model_out: str = "ml/models/isl_gru_25.onnx",
    epochs: int = 45,
):
    import torch
    import torch.nn as nn
    from sklearn.metrics import classification_report, confusion_matrix
    from sklearn.model_selection import train_test_split
    from torch.utils.data import DataLoader, TensorDataset

    with open(vocab_path, "r", encoding="utf-8") as f:
        classes = json.load(f)["classes"]

    X, y = load_dataset(npy_dir, classes)
    if len(X) == 0:
        raise RuntimeError(f"No .npy samples found in {npy_dir}. Run extract_landmarks.py first.")

    X_train, X_val, y_train, y_val = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)

    class SignGRU(nn.Module):
        def __init__(self, in_dim: int, num_classes: int):
            super().__init__()
            self.gru1 = nn.GRU(in_dim, 128, batch_first=True, bidirectional=True)
            self.drop = nn.Dropout(0.3)
            self.gru2 = nn.GRU(256, 64, batch_first=True)
            self.head = nn.Sequential(
                nn.Linear(64, 64),
                nn.ReLU(),
                nn.Dropout(0.2),
                nn.Linear(64, num_classes),
            )

        def forward(self, x):
            x, _ = self.gru1(x)
            x = self.drop(x)
            _, h = self.gru2(x)
            return self.head(h.squeeze(0))

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = SignGRU(FEATURE_DIM, len(classes)).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-4)
    crit = nn.CrossEntropyLoss()

    train_loader = DataLoader(TensorDataset(torch.from_numpy(X_train), torch.from_numpy(y_train)), batch_size=32, shuffle=True)
    for epoch in range(1, epochs + 1):
        model.train()
        for bx, by in train_loader:
            bx, by = bx.to(device), by.to(device)
            opt.zero_grad()
            loss = crit(model(bx), by)
            loss.backward()
            opt.step()

    model.eval()
    with torch.no_grad():
        logits = model(torch.from_numpy(X_val).to(device))
        preds = logits.argmax(dim=1).cpu().numpy()

    acc = float((preds == y_val).mean())
    print(f"Validation Accuracy ({len(classes)} classes): {acc:.2%}")
    print(classification_report(y_val, preds, target_names=classes, zero_division=0))
    cm = confusion_matrix(y_val, preds)
    os.makedirs(Path(model_out).parent, exist_ok=True)
    np.save(Path(model_out).with_suffix(".cm.npy"), cm)

    dummy = torch.randn(1, SEQUENCE_LENGTH, FEATURE_DIM, device=device)
    torch.onnx.export(
        model,
        dummy,
        model_out,
        input_names=["landmarks"],
        output_names=["logits"],
        dynamic_axes={"landmarks": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=14,
    )
    print(f"Exported ONNX model to {model_out}")


if __name__ == "__main__":
    train_and_export()
