"""Offline preparation of the real-world UCSD Ped2 CCTV dataset for the website.

Usage:
    python3 scripts/prepare_ped2.py /path/to/UCSD_Anomaly_Dataset.v1p2/UCSDped2

Requires (offline only, not on Vercel): numpy, pillow, scipy and the ffmpeg binary.

Every clip is first encoded to the H.264 video the website plays, then decoded back to
120 × 80 grayscale frames. Features for training, testing and the browser engine are
therefore all computed from the same video stream ("existing CCTV video streams").

Outputs
  api/_data/ped2.npz                       segment features + labels (server-side analysis)
  public/datasets/ped2/<clip>.mp4          playback video of each test clip (dashboard cameras)
  public/datasets/ped2/<clip>.jpg          poster frame
  public/datasets/ped2/<clip>.boxes.json   per-frame ground-truth anomaly boxes (pixel masks)
  public/pca_weights.json                  StandardScaler + PCA + HDBSCAN baseline for the browser
  lib/data/ped2-catalog.json               clip catalogue
  lib/data/ped2-benchmark.json             default-parameter benchmark (real metrics)
"""

from __future__ import annotations

import glob
import json
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "api"))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from _lib import features, metrics, pipeline  # noqa: E402
from export_pca_weights import export_ped2  # noqa: E402

FPS = 10.0  # UCSD Ped2 frame rate
WIDTH, HEIGHT = 120, 80  # analysis resolution (native 360 × 240, same 3:2 aspect)
WINDOW, STRIDE = 8, 2
MIN_BOX_AREA = 40  # pixels at native resolution

DATA_DIR = os.path.join(ROOT, "api", "_data")
PUBLIC_DIR = os.path.join(ROOT, "public", "datasets", "ped2")
LIB_DATA_DIR = os.path.join(ROOT, "lib", "data")


def encode_video(frame_folder: str, target: str) -> None:
    subprocess.run(
        [
            "ffmpeg", "-loglevel", "error", "-y",
            "-framerate", str(int(FPS)),
            "-i", os.path.join(frame_folder, "%03d.tif"),
            "-vf", "scale=720:480:flags=lanczos,format=yuv420p",
            "-c:v", "libx264", "-preset", "slow", "-crf", "24",
            "-movflags", "+faststart", "-an",
            target,
        ],
        check=True,
    )


def decode_video(path: str) -> np.ndarray:
    """Decode a video to (T, 80, 120) float32 grayscale in [0, 1] with area downscaling."""
    raw = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", path, "-vf", f"scale={WIDTH}:{HEIGHT}:flags=area", "-pix_fmt", "gray", "-f", "rawvideo", "-"],
        check=True,
        capture_output=True,
    ).stdout
    frames = np.frombuffer(raw, dtype=np.uint8).reshape(-1, HEIGHT, WIDTH)
    return frames.astype(np.float32) / 255.0


def clip_features(frames: np.ndarray) -> np.ndarray:
    segments = features.make_segments(len(frames), WINDOW, STRIDE)
    matrix, _ = features.extract_features(frames, segments)
    return matrix.astype(np.float32)


def parse_labels(m_file: str, frame_counts: list[int]) -> list[np.ndarray]:
    ranges = [tuple(map(int, re.findall(r"\[(\d+):(\d+)\]", line)[0])) for line in open(m_file) if "gt_frame" in line]
    if len(ranges) != len(frame_counts):
        raise ValueError("Label file does not match the number of test clips.")
    labels = []
    for (start, end), count in zip(ranges, frame_counts):
        mask = np.zeros(count, dtype=np.uint8)
        mask[start - 1 : end] = 1  # MATLAB 1-based inclusive
        labels.append(mask)
    return labels


def ground_truth_boxes(mask_folder: str) -> list[list[list[float]]]:
    boxes_per_frame: list[list[list[float]]] = []
    for path in sorted(glob.glob(os.path.join(mask_folder, "*.bmp"))):
        mask = np.asarray(Image.open(path)) > 127
        h, w = mask.shape
        labelled, _ = ndimage.label(mask)
        boxes = []
        for region in ndimage.find_objects(labelled):
            if region is None:
                continue
            ys, xs = region
            if (ys.stop - ys.start) * (xs.stop - xs.start) < MIN_BOX_AREA:
                continue
            boxes.append([round(xs.start / w, 4), round(ys.start / h, 4), round((xs.stop - xs.start) / w, 4), round((ys.stop - ys.start) / h, 4)])
        boxes_per_frame.append(boxes)
    return boxes_per_frame


def save_poster(frame_path: str, target: str) -> None:
    Image.open(frame_path).convert("L").resize((720, 480), Image.LANCZOS).save(target, quality=86, optimize=True)


def main(dataset_root: str) -> None:
    for folder in (DATA_DIR, PUBLIC_DIR, LIB_DATA_DIR):
        os.makedirs(folder, exist_ok=True)

    train_dirs = sorted(d for d in glob.glob(os.path.join(dataset_root, "Train", "Train*")) if os.path.isdir(d))
    test_dirs = sorted(d for d in glob.glob(os.path.join(dataset_root, "Test", "Test???")) if os.path.isdir(d))
    print(f"Train clips: {len(train_dirs)}  Test clips: {len(test_dirs)}")

    train_matrices, train_groups, train_frames = [], [], 0
    with tempfile.TemporaryDirectory() as tmp:
        for index, folder in enumerate(train_dirs):
            video = os.path.join(tmp, f"train{index:03d}.mp4")
            encode_video(folder, video)
            frames = decode_video(video)
            train_frames += len(frames)
            matrix = clip_features(frames)
            train_matrices.append(matrix)
            train_groups.append(np.full(len(matrix), index, dtype=np.int16))

    test_ids, test_matrices, test_counts = [], [], []
    for folder in test_dirs:
        clip_id = os.path.basename(folder)
        video = os.path.join(PUBLIC_DIR, f"{clip_id.lower()}.mp4")
        encode_video(folder, video)
        frames = decode_video(video)
        test_ids.append(clip_id)
        test_counts.append(len(frames))
        test_matrices.append(clip_features(frames))
    labels = parse_labels(os.path.join(dataset_root, "Test", "UCSDped2.m"), test_counts)

    train_features = np.concatenate(train_matrices)
    np.savez_compressed(
        os.path.join(DATA_DIR, "ped2.npz"),
        fps=FPS,
        window=WINDOW,
        stride=STRIDE,
        width=WIDTH,
        height=HEIGHT,
        train_features=train_features,
        train_segment_clip=np.concatenate(train_groups),
        train_clip_count=len(train_dirs),
        train_frame_count=train_frames,
        test_clip_ids=np.array(test_ids),
        test_features=np.concatenate(test_matrices),
        test_segment_offsets=np.cumsum([0] + [len(m) for m in test_matrices]),
        test_labels=np.concatenate(labels),
        test_label_offsets=np.cumsum([0] + test_counts),
    )
    print(f"Feature store: train {train_features.shape}, test segments {sum(len(m) for m in test_matrices)}")

    catalog = []
    for camera, (folder, clip_id, count, label) in enumerate(zip(test_dirs, test_ids, test_counts, labels), start=1):
        slug = clip_id.lower()
        anomalous = np.nonzero(label)[0]
        poster_frame = int(anomalous[len(anomalous) // 2]) if len(anomalous) else 0
        save_poster(os.path.join(folder, f"{poster_frame + 1:03d}.tif"), os.path.join(PUBLIC_DIR, f"{slug}.jpg"))
        boxes = ground_truth_boxes(os.path.join(dataset_root, "Test", f"{clip_id}_gt"))
        with open(os.path.join(PUBLIC_DIR, f"{slug}.boxes.json"), "w") as fh:
            json.dump(boxes, fh, separators=(",", ":"))
        catalog.append(
            {
                "id": clip_id,
                "slug": slug,
                "camera": f"CAM {camera:02d}",
                "frames": count,
                "fps": FPS,
                "durationSec": count / FPS,
                "anomalousFrames": int(label.sum()),
                "posterFrame": poster_frame,
                "posterBoxes": boxes[poster_frame] if poster_frame < len(boxes) else [],
                "truthRanges": metrics.ranges(label),
                "video": f"/datasets/ped2/{slug}.mp4",
                "poster": f"/datasets/ped2/{slug}.jpg",
                "boxes": f"/datasets/ped2/{slug}.boxes.json",
            }
        )
        print(f"  {clip_id} → {catalog[-1]['camera']}: {count} frames, {int(label.sum())} anomalous")

    save_poster(os.path.join(train_dirs[0], "060.tif"), os.path.join(PUBLIC_DIR, "train-routine.jpg"))
    with open(os.path.join(LIB_DATA_DIR, "ped2-catalog.json"), "w") as fh:
        json.dump(
            {
                "dataset": "UCSD Ped2",
                "fps": FPS,
                "nativeWidth": 360,
                "nativeHeight": 240,
                "trainClips": len(train_dirs),
                "trainFrames": train_frames,
                "testClips": len(test_ids),
                "testFrames": int(sum(test_counts)),
                "clips": catalog,
            },
            fh,
            indent=2,
        )

    export_ped2()

    benchmark = pipeline.run_benchmark(pipeline.Params())
    benchmark.pop("processingMs", None)
    with open(os.path.join(LIB_DATA_DIR, "ped2-benchmark.json"), "w") as fh:
        json.dump(benchmark, fh, indent=2)
    print(
        f"Benchmark ({benchmark['method']}): frame AUC {benchmark['frameAuc']:.3f}, precision {benchmark['precision']:.3f}, "
        f"recall {benchmark['recall']:.3f}, F1 {benchmark['f1']:.3f}, false-alarm rate {benchmark['falsePositiveRate']:.3f}"
    )


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 scripts/prepare_ped2.py /path/to/UCSDped2")
    main(sys.argv[1])
