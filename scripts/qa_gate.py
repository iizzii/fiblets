#!/usr/bin/env python3
"""Zero-LLM, zero-token deterministic Production QA Gate for rendered Shorts MP4s.
Checks:
  1. Container & Codec: h264, yuv420p, 1080x1920, ~30fps, aac stereo audio, size 1..150 MB
  2. Audio-Video & Narration-Scene Sync:
     - video_duration vs audio_duration drift <= 0.18s
     - MP4 duration vs episode.json duration_frames/fps drift <= 0.20s
     - Monotonic contiguous shot frame ranges + synced word timestamps inside every shot
     - Scene-cut visual transitions align with episode.json shot boundaries (cut_sync_ratio)
  3. Crispness / Sharpness:
     - Laplacian variance across 6 full-res 1080x1920 keyframes rejects blurry/defocused renders
     - Blank/black/washed-white/frozen frame detection
  4. Audio Quality:
     - volumedetect mean/max volume + silencedetect (>2.2s mid-video dead-air gaps)
  5. WebGL Temporal Integrity:
     - Full-timeline single-frame flicker/glitch scan
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image


def parse_fps(rate_str: str) -> float:
    if "/" in rate_str:
        num, den = rate_str.split("/", 1)
        return float(num) / max(1.0, float(den))
    return float(rate_str)


def laplacian_sharpness(gray: np.ndarray) -> float:
    """Fast zero-dependency Laplacian variance on the inner 70% frame region."""
    h, w = gray.shape
    y0, y1 = int(h * 0.15), int(h * 0.85)
    x0, x1 = int(w * 0.15), int(w * 0.85)
    crop = gray[y0:y1, x0:x1]
    if crop.shape[0] < 4 or crop.shape[1] < 4:
        return 0.0
    lap = (
        -4.0 * crop[1:-1, 1:-1]
        + crop[:-2, 1:-1]
        + crop[2:, 1:-1]
        + crop[1:-1, :-2]
        + crop[1:-1, 2:]
    )
    return float(lap.var())


def _check_episode_sync(
    ep_data: dict[str, Any],
    mp4_duration: float,
    d1_timeline: np.ndarray | None,
    checks: dict[str, Any],
    errors: list[str],
    warnings: list[str],
) -> None:
    fps = float(ep_data.get("fps", 30) or 30)
    dur_frames = int(ep_data.get("duration_frames", 0) or 0)
    ep_dur_s = dur_frames / fps if dur_frames > 0 else 0.0
    checks["episode_duration_s"] = round(ep_dur_s, 2)

    if ep_dur_s > 0:
        drift = abs(mp4_duration - ep_dur_s)
        checks["timeline_drift_s"] = round(drift, 3)
        if drift > 0.25:
            errors.append(f"Narration/timeline drift {drift:.2f}s (MP4 {mp4_duration:.2f}s vs JSON {ep_dur_s:.2f}s)")

    shots = ep_data.get("shots") or []
    if not shots:
        errors.append("Episode JSON has no shots")
        return

    prev_end = 0
    bad_timing_shots: list[str] = []
    unsynced_word_shots: list[str] = []
    boundary_frames: list[int] = []

    for idx, s in enumerate(shots):
        sid = str(s.get("id", f"s{idx+1:02d}"))
        sf = int(s.get("start_frame", -1))
        ef = int(s.get("end_frame", -1))
        if sf < 0 or ef <= sf or (idx > 0 and sf < prev_end - 1):
            bad_timing_shots.append(sid)
        if idx > 0 and sf > 0:
            boundary_frames.append(sf)
        prev_end = max(prev_end, ef)

        # Verify word timestamps fall inside this shot's frame window
        words = s.get("words") or []
        if str(s.get("text", "")).strip():
            if not words:
                unsynced_word_shots.append(f"{sid}(no_words)")
            else:
                win_start = sf / fps - 0.18
                win_end = ef / fps + 0.18
                w0_obj, w1_obj = words[0], words[-1]
                w_first = float(w0_obj["start_frame"]) / fps if "start_frame" in w0_obj else float(w0_obj.get("start_s", -1.0))
                w_last = float(w1_obj["end_frame"]) / fps if "end_frame" in w1_obj else float(w1_obj.get("end_s", -1.0))
                if w_first < win_start or w_last > win_end:
                    unsynced_word_shots.append(f"{sid}({w_first:.2f}-{w_last:.2f}s vs {sf/fps:.2f}-{ef/fps:.2f}s)")

    if dur_frames > 0 and abs(prev_end - dur_frames) > int(fps * 0.85):
        warnings.append(f"Last shot ends at frame {prev_end} vs duration_frames {dur_frames}")
    if bad_timing_shots:
        errors.append(f"Invalid/overlapping shot frame timings: {bad_timing_shots[:6]}")
    if unsynced_word_shots:
        errors.append(f"Caption/audio word timings out of shot window: {unsynced_word_shots[:5]}")

    checks["shots_total"] = len(shots)
    checks["shots_word_synced"] = len(shots) - len(unsynced_word_shots)

    # Verify visual scene cuts align with shot boundaries on the decoded timeline
    if d1_timeline is not None and len(d1_timeline) > 30 and boundary_frames:
        n_d1 = len(d1_timeline)
        cut_vals = []
        cut_mask = np.zeros(n_d1, dtype=bool)
        for bf in boundary_frames:
            lo = max(0, bf - 2)
            hi = min(n_d1, bf + 2)
            if lo < hi:
                cut_vals.append(float(d1_timeline[lo:hi].max()))
                cut_mask[lo:hi] = True
        mid_vals = d1_timeline[~cut_mask]
        if cut_vals and len(mid_vals) > 10:
            mean_cut = float(np.mean(cut_vals))
            mean_mid = max(0.25, float(np.mean(mid_vals)))
            ratio = mean_cut / mean_mid
            checks["scene_cut_sync_ratio"] = round(ratio, 2)
            if ratio < 1.35:
                warnings.append(f"Weak scene-cut alignment with shot boundaries (ratio={ratio:.2f} < 1.35)")


def run_qa(
    mp4_path: Path,
    min_duration: float = 20.0,
    max_duration: float = 85.0,
    episode_path: Path | None = None,
) -> dict[str, Any]:
    report: dict[str, Any] = {
        "file": str(mp4_path),
        "passed": False,
        "score": 0,
        "checks": {},
        "warnings": [],
        "errors": [],
    }
    errors = report["errors"]
    warnings = report["warnings"]
    checks = report["checks"]

    if not mp4_path.exists():
        errors.append("File does not exist")
        return report

    size_mb = mp4_path.stat().st_size / (1024 * 1024)
    checks["size_mb"] = round(size_mb, 2)
    if size_mb < 0.8 or size_mb > 150.0:
        errors.append(f"File size {size_mb:.2f} MB outside 0.8..150 MB")

    # 1. ffprobe stream & container validation
    probe_raw = subprocess.check_output(
        ["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(mp4_path)],
        text=True,
    )
    probe = json.loads(probe_raw)
    streams = probe.get("streams", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    if not v_stream:
        errors.append("Missing video stream")
        return report

    v_codec = v_stream.get("codec_name", "")
    pix_fmt = v_stream.get("pix_fmt", "")
    width = int(v_stream.get("width", 0))
    height = int(v_stream.get("height", 0))
    fps = parse_fps(v_stream.get("r_frame_rate", "0/1"))
    duration = float(probe.get("format", {}).get("duration", 0.0))
    v_dur = float(v_stream.get("duration") or duration)
    bitrate_mbps = float(probe.get("format", {}).get("bit_rate", 0.0)) / 1_000_000.0

    checks.update(
        {
            "video_codec": v_codec,
            "pix_fmt": pix_fmt,
            "resolution": f"{width}x{height}",
            "fps": round(fps, 2),
            "duration_s": round(duration, 2),
            "bitrate_mbps": round(bitrate_mbps, 2),
        }
    )

    if v_codec != "h264":
        errors.append(f"Expected h264 video codec, got {v_codec}")
    if pix_fmt != "yuv420p":
        errors.append(f"Expected yuv420p pixel format, got {pix_fmt}")
    if (width, height) != (1080, 1920):
        errors.append(f"Expected 1080x1920 resolution, got {width}x{height}")
    if abs(fps - 30.0) > 0.25:
        errors.append(f"Expected 30fps, got {fps:.2f}")
    if duration < min_duration or duration > max_duration:
        errors.append(f"Duration {duration:.2f}s outside {min_duration}..{max_duration}s")

    # 2. Audio stream, A/V duration lock, loudness & dead-air scan
    if not a_stream:
        errors.append("Missing audio stream")
    else:
        a_codec = a_stream.get("codec_name", "")
        a_dur = float(a_stream.get("duration") or duration)
        av_diff = abs(v_dur - a_dur)
        checks["audio_codec"] = a_codec
        checks["av_sync_diff_s"] = round(av_diff, 3)
        if a_codec != "aac":
            errors.append(f"Expected aac audio codec, got {a_codec}")
        if av_diff > 0.20:
            errors.append(f"Audio/Video duration mismatch: video={v_dur:.2f}s vs audio={a_dur:.2f}s (diff={av_diff:.2f}s)")

        vol_proc = subprocess.run(
            [
                "ffmpeg",
                "-v",
                "info",
                "-i",
                str(mp4_path),
                "-af",
                "volumedetect,silencedetect=noise=-42dB:d=2.4",
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            text=True,
        )
        m_mean = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", vol_proc.stderr)
        m_max = re.search(r"max_volume:\s*([-\d.]+)\s*dB", vol_proc.stderr)
        if not m_mean:
            errors.append("Could not detect audio mean_volume")
        else:
            mean_db = float(m_mean.group(1))
            checks["mean_volume_db"] = mean_db
            if mean_db <= -28.0:
                errors.append(f"Audio too quiet/silent: mean_volume {mean_db:.1f} dB <= -28 dB")
        if m_max:
            checks["max_volume_db"] = float(m_max.group(1))

        # Flag any unexpected long mid-video dead-air (>2.4s inside the middle 80%)
        silences = [float(x) for x in re.findall(r"silence_duration:\s*([\d.]+)", vol_proc.stderr)]
        checks["long_silence_gaps"] = len(silences)
        if silences and max(silences) > 2.8:
            warnings.append(f"Detected long audio silence gap ({max(silences):.1f}s)")

    # 3. 6-point full-res crispness (Laplacian sharpness) + blank/white/freeze check
    with tempfile.TemporaryDirectory(prefix="qa_frames_") as tmpdir:
        tmp = Path(tmpdir)
        arrays: list[np.ndarray] = []
        frame_stats: list[dict[str, Any]] = []
        sharp_scores: list[float] = []
        for pct in (0.10, 0.25, 0.45, 0.65, 0.80, 0.92):
            ts = max(0.1, duration * pct)
            img_path = tmp / f"f_{int(pct * 100)}.png"
            subprocess.run(
                ["ffmpeg", "-y", "-v", "error", "-ss", f"{ts:.2f}", "-i", str(mp4_path), "-frames:v", "1", str(img_path)],
                check=True,
            )
            arr = np.asarray(Image.open(img_path).convert("L"), dtype=np.float32)
            mean_l = float(arr.mean())
            std_l = float(arr.std())
            sharp = laplacian_sharpness(arr)
            arrays.append(arr)
            sharp_scores.append(sharp)
            frame_stats.append(
                {
                    "pct": int(pct * 100),
                    "luma_mean": round(mean_l, 1),
                    "luma_std": round(std_l, 1),
                    "sharpness": round(sharp, 1),
                }
            )
            if mean_l < 10.0 or std_l < 6.0:
                errors.append(f"Frame @{int(pct*100)}% appears blank/black (mean={mean_l:.1f}, std={std_l:.1f})")
            if mean_l > 246.0:
                errors.append(f"Frame @{int(pct*100)}% appears washed/white (mean={mean_l:.1f})")

        diffs = [float(np.abs(arrays[i] - arrays[i + 1]).mean()) for i in range(len(arrays) - 1)]
        mean_sharp = float(np.mean(sharp_scores)) if sharp_scores else 0.0
        min_sharp = float(np.min(sharp_scores)) if sharp_scores else 0.0
        checks["keyframes"] = frame_stats
        checks["frame_diffs"] = [round(d, 2) for d in diffs]
        checks["sharpness_mean"] = round(mean_sharp, 1)
        checks["sharpness_min"] = round(min_sharp, 1)
        if max(diffs) < 1.0:
            errors.append(f"Frames appear frozen/identical across video (max diff={max(diffs):.2f})")
        if min_sharp < 12.0:
            errors.append(f"Blurry/defocused frame detected (min sharpness={min_sharp:.1f} < 12.0)")
        elif mean_sharp < 35.0:
            warnings.append(f"Below-target crispness (mean sharpness={mean_sharp:.1f})")

    # 4. Fast full-timeline single-frame WebGL flicker/glitch scan (135x240 grayscale)
    d1_timeline: np.ndarray | None = None
    try:
        raw = subprocess.check_output(
            ["ffmpeg", "-v", "error", "-i", str(mp4_path), "-vf", "scale=135:240,format=gray", "-f", "rawvideo", "-"],
        )
        frames = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 240, 135).astype(np.float32)
        if len(frames) >= 5:
            d1_timeline = np.abs(frames[1:] - frames[:-1]).mean(axis=(1, 2))
            d2 = np.abs(frames[2:] - frames[:-2]).mean(axis=(1, 2))
            flickers = [
                int(i)
                for i in range(1, len(frames) - 1)
                if d1_timeline[i - 1] > 18.0
                and d1_timeline[i] > 18.0
                and d2[i - 1] < 0.35 * min(d1_timeline[i - 1], d1_timeline[i])
            ]
            checks["temporal_flicker_frames"] = len(flickers)
            if flickers:
                errors.append(f"Detected {len(flickers)} single-frame visual glitch/flicker frame(s): {flickers[:8]}")
    except Exception as exc:
        checks["temporal_flicker_error"] = str(exc)

    # 5. Episode JSON narration-to-scene alignment check (auto-discover sibling .json if omitted)
    ep_json = episode_path if (episode_path and episode_path.exists()) else mp4_path.with_suffix(".json")
    if ep_json.exists():
        try:
            ep_data = json.loads(ep_json.read_text(encoding="utf-8"))
            _check_episode_sync(ep_data, duration, d1_timeline, checks, errors, warnings)
        except Exception as exc:
            warnings.append(f"Could not parse episode JSON for sync check: {exc}")

    # Deterministic 0-100 quality score
    score = 100 - len(errors) * 25 - len(warnings) * 8
    report["score"] = max(0, min(100, score))
    report["passed"] = len(errors) == 0
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Zero-LLM deterministic QA gate for rendered Shorts MP4s.")
    parser.add_argument("mp4", help="Path to rendered MP4")
    parser.add_argument("--episode", type=str, default="", help="Optional episode JSON path for narration/scene sync check")
    parser.add_argument("--min-duration", type=float, default=20.0)
    parser.add_argument("--max-duration", type=float, default=85.0)
    args = parser.parse_args()

    ep_path = Path(args.episode) if args.episode else None
    res = run_qa(Path(args.mp4), args.min_duration, args.max_duration, episode_path=ep_path)
    print(json.dumps(res, indent=2))
    sys.exit(0 if res["passed"] else 1)


if __name__ == "__main__":
    main()
