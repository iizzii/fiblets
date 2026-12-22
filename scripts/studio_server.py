#!/usr/bin/env python3
"""Local Web Studio Server for fiblets (http://127.0.0.1:8765).
Features:
  - Serves studio/index.html + streams rendered MP4s from out/ with HTTP Range support
  - One-click 1, 3, or 7 video batch generation + M4 Metal GPU rendering + QA gate
  - AI Director Remake (natural-language suggestion via Gemini) OR direct shot camera/lighting patch + single-video remake
  - One-click Upload to GitHub Release & Queue (updates state/queue.json & state/history.json)
"""
from __future__ import annotations

import hashlib
import importlib
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Optional
from urllib.parse import parse_qs, unquote, urlparse
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
STUDIO_HTML = ROOT / "studio" / "index.html"
OUT_DIR = ROOT / "out"
TMP_DIR = ROOT / "tmp"
SEEDS_PATH = ROOT / "state" / "seeds.json"
QUEUE_PATH = ROOT / "state" / "queue.json"
ENV_PATH = ROOT / ".env"
REMOTION_TMP = TMP_DIR / "remotion-tmp"
PYTHON_BIN = str(ROOT / ".venv" / "bin" / "python") if (ROOT / ".venv" / "bin" / "python").exists() else sys.executable
MAC_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

sys.path.insert(0, str(ROOT / "scripts"))
import asset_builder  # noqa: E402
import generate_batch as gb  # noqa: E402

JOB_LOCK = threading.Lock()
JOB_STATE: dict[str, Any] = {
    "running": False,
    "mode": None,
    "progress": "",
    "logs": [],
    "last_error": None,
    "last_batch": None,
}


JOB_PROCS: list[subprocess.Popen] = []
JOB_CANCEL_EVENT = threading.Event()


KISSE_QUEUE_PATH = ROOT / "state" / "kisse_queue.json"
UNPUBLISHED_ARCHIVE_PATH = ROOT / "state" / "unpublished_archive.json"
KISSE_REPO = "iizzii/fiblets-kisse"


def get_publish_time_ist() -> str:
    wrangler_path = ROOT / "cloudflare" / "daily-publish-cron" / "wrangler.toml"
    if wrangler_path.exists():
        m = re.search(r'crons\s*=\s*\["(\d+)\s+(\d+)\s+\*\s+\*\s+\*"\]', wrangler_path.read_text(encoding="utf-8"))
        if m:
            utc_m, utc_h = int(m.group(1)), int(m.group(2))
            total_min = (utc_h * 60 + utc_m + 330) % (24 * 60)
            return f"{total_min // 60:02d}:{total_min % 60:02d}"
    return "18:00"


def load_kisse_queue() -> dict[str, Any]:
    if not KISSE_QUEUE_PATH.exists():
        return {"items": []}
    try:
        return json.loads(KISSE_QUEUE_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {"items": []}


def _sync_one_remote_queue(remote: str, rel_path: str, local_path: Path, env: dict[str, str] | None = None) -> None:
    """Fetch remote/<main>:<rel_path> and merge any published platform statuses into local_path."""
    subprocess.run(["git", "fetch", remote, "main", "--quiet"], cwd=str(ROOT), env=env, capture_output=True, check=False)
    res = subprocess.run(
        ["git", "show", f"{remote}/main:{rel_path}"],
        cwd=str(ROOT), env=env, capture_output=True, text=True, check=False,
    )
    if res.returncode != 0 or not res.stdout.strip():
        return
    try:
        remote_q = json.loads(res.stdout)
        local_q = json.loads(local_path.read_text(encoding="utf-8")) if local_path.exists() else {"items": []}
        remote_by_id = {it.get("episode_id"): it for it in remote_q.get("items", []) if it.get("episode_id")}
        changed = False
        for it in local_q.get("items", []):
            rit = remote_by_id.get(it.get("episode_id"))
            if not rit:
                continue
            for plat in ("youtube", "instagram", "facebook"):
                if rit.get(plat) and rit[plat] != it.get(plat):
                    it[plat] = rit[plat]
                    changed = True
        if changed:
            local_path.write_text(json.dumps(local_q, indent=2) + "\n", encoding="utf-8")
    except Exception:
        pass


_REMOTE_SYNC_LOCK = threading.Lock()
_LAST_REMOTE_SYNC_TS = 0.0
_REMOTE_SYNC_RUNNING = False


def _maybe_sync_remote_queues_async(min_interval_s: float = 30.0) -> None:
    """Periodically fetch origin/main and kisse/main in background so Published statuses auto-update in Studio."""
    global _LAST_REMOTE_SYNC_TS, _REMOTE_SYNC_RUNNING
    now = time.time()
    with _REMOTE_SYNC_LOCK:
        if _REMOTE_SYNC_RUNNING or (now - _LAST_REMOTE_SYNC_TS) < min_interval_s:
            return
        _REMOTE_SYNC_RUNNING = True
        _LAST_REMOTE_SYNC_TS = now

    def _worker() -> None:
        global _REMOTE_SYNC_RUNNING
        try:
            env = build_env()
            _sync_one_remote_queue("origin", "state/queue.json", QUEUE_PATH, env=env)
            _sync_one_remote_queue("kisse", "state/kisse_queue.json", KISSE_QUEUE_PATH, env=env)
        except Exception:
            pass
        finally:
            with _REMOTE_SYNC_LOCK:
                _REMOTE_SYNC_RUNNING = False

    threading.Thread(target=_worker, daemon=True).start()


def _sync_kisse_state(commit_msg: str, env: dict[str, str]) -> None:
    """Safely merge remote kisse_queue statuses, commit state/kisse_queue.json, and push to kisse/main."""
    _sync_one_remote_queue("kisse", "state/kisse_queue.json", KISSE_QUEUE_PATH, env=env)
    subprocess.run(["git", "add", "state/kisse_queue.json"], cwd=str(ROOT), env=env, check=False)
    diff_chk = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=str(ROOT), env=env)
    if diff_chk.returncode != 0:
        run_cmd_stream(["git", "commit", "-m", commit_msg], env, "git commit kisse_queue.json")
    push = subprocess.run(["git", "push", "kisse", "main"], cwd=str(ROOT), env=env, capture_output=True, text=True, check=False)
    if push.returncode != 0:
        subprocess.run(["git", "fetch", "kisse", "main", "--quiet"], cwd=str(ROOT), env=env, check=False)
        # Cleanly merge diverged remote commits (e.g. GitHub Actions stats/publish) without rebase conflicts
        dirty = subprocess.run(["git", "status", "--porcelain"], cwd=str(ROOT), capture_output=True, text=True).stdout.strip()
        stashed = False
        if dirty:
            st = subprocess.run(["git", "stash", "push", "-m", "kisse-sync-autostash"], cwd=str(ROOT), env=env, capture_output=True, text=True)
            stashed = (st.returncode == 0 and "No local changes" not in (st.stdout or ""))
        try:
            mrg = subprocess.run(
                ["git", "merge", "kisse/main", "-X", "ours", "--no-edit"],
                cwd=str(ROOT), env=env, capture_output=True, text=True, check=False,
            )
            if mrg.returncode != 0:
                subprocess.run(["git", "merge", "--abort"], cwd=str(ROOT), env=env, capture_output=True, check=False)
                raise RuntimeError(f"git push kisse main failed: {(mrg.stderr or push.stderr or push.stdout).strip()}")
            # Re-verify remote published statuses weren't overwritten before final push
            _sync_one_remote_queue("kisse", "state/kisse_queue.json", KISSE_QUEUE_PATH, env=env)
            subprocess.run(["git", "add", "state/kisse_queue.json"], cwd=str(ROOT), env=env, check=False)
            if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=str(ROOT), env=env).returncode != 0:
                run_cmd_stream(["git", "commit", "-m", "chore(kisse): preserve remote publish statuses"], env, "git commit kisse_queue.json")
            run_cmd_stream(["git", "push", "kisse", "main"], env, "git push kisse main")
        finally:
            if stashed:
                subprocess.run(["git", "stash", "pop"], cwd=str(ROOT), env=env, capture_output=True, text=True, check=False)


def save_kisse_queue(q: dict[str, Any]) -> None:
    KISSE_QUEUE_PATH.parent.mkdir(parents=True, exist_ok=True)
    KISSE_QUEUE_PATH.write_text(json.dumps(q, indent=2) + "\n", encoding="utf-8")


def get_kisse_git_status() -> dict[str, Any]:
    try:
        rem = subprocess.run(["git", "remote", "get-url", "kisse"], cwd=str(ROOT), capture_output=True, text=True, check=False)
        if rem.returncode != 0:
            return {"configured": False, "repo": KISSE_REPO, "status": "remote 'kisse' not configured"}
        ab = subprocess.run(["git", "rev-list", "--left-right", "--count", "HEAD...kisse/main"], cwd=str(ROOT), capture_output=True, text=True, check=False)
        ahead, behind = 0, 0
        if ab.returncode == 0 and ab.stdout.strip():
            parts = ab.stdout.strip().split()
            if len(parts) == 2:
                ahead, behind = int(parts[0]), int(parts[1])
        return {"configured": True, "repo": KISSE_REPO, "remote": rem.stdout.strip(), "ahead": ahead, "behind": behind}
    except Exception as exc:
        return {"configured": False, "repo": KISSE_REPO, "status": str(exc)}


_UNPUBLISHED_KEYS = (
    "publish_date",
    "scheduled_date",
    "uploaded_at",
    "youtube",
    "instagram",
    "facebook",
    "youtube_title",
    "youtube_description",
    "youtube_tags",
    "instagram_caption",
    "instagram_comment",
    "facebook_description",
    "facebook_comment",
)


def _save_unpublished_snapshot(item: dict[str, Any]) -> None:
    ep_id = item.get("episode_id")
    if not ep_id:
        return
    try:
        arch = json.loads(UNPUBLISHED_ARCHIVE_PATH.read_text(encoding="utf-8")) if UNPUBLISHED_ARCHIVE_PATH.exists() else {}
    except Exception:
        arch = {}
    arch[ep_id] = {k: item.get(k) for k in _UNPUBLISHED_KEYS if item.get(k) is not None}
    UNPUBLISHED_ARCHIVE_PATH.parent.mkdir(parents=True, exist_ok=True)
    UNPUBLISHED_ARCHIVE_PATH.write_text(json.dumps(arch, indent=2) + "\n", encoding="utf-8")


def _restore_unpublished_snapshot(queue_path: Path, ep_ids: list[str]) -> None:
    if not UNPUBLISHED_ARCHIVE_PATH.exists() or not queue_path.exists():
        return
    try:
        arch = json.loads(UNPUBLISHED_ARCHIVE_PATH.read_text(encoding="utf-8"))
        q = json.loads(queue_path.read_text(encoding="utf-8"))
    except Exception:
        return
    changed = False
    for it in q.get("items", []):
        eid = it.get("episode_id")
        if eid in ep_ids and eid in arch:
            snap = arch.pop(eid)
            for k in _UNPUBLISHED_KEYS:
                if snap.get(k) is not None:
                    it[k] = snap[k]
            changed = True
    if changed:
        queue_path.write_text(json.dumps(q, indent=2) + "\n", encoding="utf-8")
        UNPUBLISHED_ARCHIVE_PATH.write_text(json.dumps(arch, indent=2) + "\n", encoding="utf-8")


def log_line(msg: str) -> None:
    ts = datetime.now().strftime("%H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line, flush=True)
    with JOB_LOCK:
        JOB_STATE["logs"].append(line)
        if len(JOB_STATE["logs"]) > 250:
            JOB_STATE["logs"] = JOB_STATE["logs"][-250:]


def build_env() -> dict[str, str]:
    load_dotenv(ROOT / ".env", override=True)
    env = os.environ.copy()
    REMOTION_TMP.mkdir(parents=True, exist_ok=True)
    env["PATH"] = f"/opt/homebrew/bin:/usr/local/bin:{ROOT / '.venv' / 'bin'}:{env.get('PATH', '')}"
    env["REMOTION_TMP"] = str(REMOTION_TMP)
    env["TMPDIR"] = str(REMOTION_TMP)
    env["TEMP"] = str(REMOTION_TMP)
    env["TMP"] = str(REMOTION_TMP)
    env["GIT_TERMINAL_PROMPT"] = "0"
    if not env.get("GH_TOKEN"):
        try:
            tok = subprocess.check_output(
                ["gh", "auth", "token", "--user", "iizzii"],
                env=env, text=True, stderr=subprocess.DEVNULL, timeout=5,
            ).strip()
            if tok:
                env["GH_TOKEN"] = tok
                env["GITHUB_TOKEN"] = tok
        except Exception:
            pass
    return env


def purge_remotion_bundles() -> None:
    if not REMOTION_TMP.exists():
        return
    for p in REMOTION_TMP.glob("remotion-webpack-bundle-*"):
        shutil.rmtree(p, ignore_errors=True)


def run_cmd_stream(cmd: list[str], env: dict[str, str], label: str) -> None:
    if JOB_CANCEL_EVENT.is_set():
        raise RuntimeError(f"Cancelled by user before {label}")
    log_line(f"$ {label}")
    proc = subprocess.Popen(
        cmd,
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
        start_new_session=True,
    )
    with JOB_LOCK:
        JOB_PROCS.append(proc)
    try:
        assert proc.stdout is not None
        for raw in proc.stdout:
            if JOB_CANCEL_EVENT.is_set():
                try:
                    os.killpg(os.getpgid(proc.pid), 15)
                except Exception:
                    proc.terminate()
                raise RuntimeError(f"Stopped by user during {label}")
            s = raw.rstrip()
            if s and not s.startswith("Rendered ") or s.endswith("/100") or "Stitched" in s or "Synthesized" in s or "passed" in s or "ERROR" in s:
                log_line(s)
        rc = proc.wait()
        if JOB_CANCEL_EVENT.is_set():
            raise RuntimeError(f"Stopped by user during {label}")
        if rc != 0:
            raise RuntimeError(f"Command failed (exit {rc}): {label}")
    finally:
        with JOB_LOCK:
            if proc in JOB_PROCS:
                JOB_PROCS.remove(proc)


def _episode_audio_fingerprint(ep_data: dict[str, Any]) -> str:
    """Deterministic fingerprint of every field that affects synthesized narration, SFX, or timing."""
    shot_sigs = []
    for s in ep_data.get("shots") or []:
        speaker = s.get("speaker_id") or ""
        expr = ""
        if speaker and (s.get("voice") or "narrator") != "narrator":
            for a in s.get("actors") or []:
                if a.get("id") == speaker:
                    expr = str(a.get("expression") or "")
                    break
        rig_t = (s.get("rig") or {}).get("type") if isinstance(s.get("rig"), dict) else None
        shot_sigs.append(
            {
                "id": s.get("id"),
                "text": str(s.get("text") or "").strip(),
                "voice": s.get("voice") or "narrator",
                "speaker_id": speaker,
                "expr": expr,
                "sfx": s.get("sfx"),
                "beat_pause_ms": int(s.get("beat_pause_ms") or 0),
                "pause_after_s": round(float(s.get("pause_after_s") or 0.0), 3),
                "rig_audio": rig_t if rig_t in ("explosion_climax", "time_gauge") else None,
            }
        )
    payload = {
        "fps": int(ep_data.get("fps") or 30),
        "music_track": ep_data.get("music_track") or "",
        "language": ep_data.get("language") or "en",
        "voice_ver": "hi_v14_boss_light" if ep_data.get("language") == "hi" else "en_v1",
        "shots": shot_sigs,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()[:16]


def _has_synced_word_timings(ep_data: dict[str, Any]) -> bool:
    """Return True only when every spoken shot has valid, monotonic, in-window word timings."""
    shots = ep_data.get("shots") or []
    if not shots:
        return False
    fps = float(ep_data.get("fps") or 30)
    dur_frames = int(ep_data.get("duration_frames") or 0)
    if dur_frames <= 0:
        return False
    prev_end = 0
    for idx, s in enumerate(shots):
        sf = int(s.get("start_frame", -1))
        ef = int(s.get("end_frame", -1))
        if sf < 0 or ef <= sf or (idx > 0 and sf < prev_end - 1):
            return False
        prev_end = max(prev_end, ef)
        if str(s.get("text") or "").strip():
            words = s.get("words") or []
            if not words:
                return False
            w0_obj, w1_obj = words[0], words[-1]
            w0 = float(w0_obj["start_frame"]) / fps if "start_frame" in w0_obj else float(w0_obj.get("start_s", -1.0))
            w1 = float(w1_obj["end_frame"]) / fps if "end_frame" in w1_obj else float(w1_obj.get("end_s", -1.0))
            if w0 < sf / fps - 0.18 or w1 > ef / fps + 0.18:
                return False
    return abs(prev_end - dur_frames) <= int(fps * 1.2)


def _ffprobe_duration_s(media_path: Path) -> float:
    try:
        out = subprocess.check_output(
            [
                "ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", str(media_path),
            ],
            text=True,
        ).strip()
        return float(out)
    except Exception:
        return 0.0


def _ffprobe_video_meta(media_path: Path) -> tuple[int, int, int, float]:
    """Return (width, height, nb_frames, duration_s) for a video file."""
    try:
        raw = subprocess.check_output(
            [
                "ffprobe", "-v", "error", "-print_format", "json",
                "-show_format", "-show_streams", str(media_path),
            ],
            text=True,
        )
        data = json.loads(raw)
        v = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), None)
        if not v:
            return 0, 0, 0, 0.0
        w = int(v.get("width", 0))
        h = int(v.get("height", 0))
        dur = float(v.get("duration") or data.get("format", {}).get("duration") or 0.0)
        nb = int(v.get("nb_frames") or round(dur * 30.0))
        return w, h, nb, dur
    except Exception:
        return 0, 0, 0, 0.0


def _diff_episode_changes(old_ep: dict[str, Any], new_ep: dict[str, Any]) -> tuple[bool, list[str], list[tuple[int, int]]]:
    """Compare old_ep vs new_ep. Returns (global_changed, changed_shot_ids, merged_frame_ranges)."""
    global_keys = ("world", "world_config", "visual_theme", "lighting", "hero_prop", "camera_scale", "cast", "fps", "duration_frames")
    global_changed = any(old_ep.get(k) != new_ep.get(k) for k in global_keys)
    old_shots = {s["id"]: s for s in (old_ep.get("shots") or []) if "id" in s}
    new_shots = new_ep.get("shots") or []
    if len(old_shots) != len(new_shots):
        return True, [s["id"] for s in new_shots], []

    total_frames = int(new_ep.get("duration_frames") or 0)
    changed_ids: list[str] = []
    raw_ranges: list[tuple[int, int]] = []
    for ns in new_shots:
        sid = ns["id"]
        os_s = old_shots.get(sid)
        if os_s != ns:
            changed_ids.append(sid)
            sf = max(0, int(ns.get("start_frame", 0)))
            ef = min(max(0, total_frames - 1), max(sf, int(ns.get("end_frame", sf + 1)) - 1))
            raw_ranges.append((sf, ef))

    # Merge contiguous/adjacent frame ranges
    raw_ranges.sort()
    merged: list[tuple[int, int]] = []
    for sf, ef in raw_ranges:
        if merged and sf <= merged[-1][1] + 2:
            merged[-1] = (merged[-1][0], max(merged[-1][1], ef))
        else:
            merged.append((sf, ef))
    return global_changed, changed_ids, merged


def render_partial_shots(
    ep_json_path: Path,
    base_mp4: Path,
    out_mp4: Path,
    frame_ranges: list[tuple[int, int]],
    changed_ids: list[str],
    env: dict[str, str],
) -> dict[str, Any]:
    """Fast surgical partial re-render: renders ONLY changed shot frame ranges in Remotion
    and splices them seamlessly into base_mp4 without re-rendering untouched shots!"""
    ep_data = json.loads(ep_json_path.read_text(encoding="utf-8"))
    ep_id = ep_data["episode_id"]
    total_frames = int(ep_data.get("duration_frames") or 0)
    w, h, nb_frames, _ = _ffprobe_video_meta(base_mp4)
    if (w, h) != (1080, 1920) or total_frames <= 0 or abs(nb_frames - total_frames) > 3:
        raise RuntimeError(f"Base MP4 incompatible for partial splice (got {w}x{h}, {nb_frames}f vs {total_frames}f)")

    (ROOT / "src" / "data" / "episode.json").write_text(ep_json_path.read_text(encoding="utf-8"), encoding="utf-8")
    work_dir = ep_json_path.parent
    seg_files: list[tuple[int, int, Path]] = []

    try:
        for idx, (sf, ef) in enumerate(frame_ranges, start=1):
            seg_mp4 = work_dir / f"{ep_id}_seg_{sf}_{ef}.mp4"
            with JOB_LOCK:
                JOB_STATE["progress"] = (
                    f"Partial re-render {idx}/{len(frame_ranges)} ({ep_id} frames {sf}-{ef}, "
                    f"shots: {', '.join(changed_ids[:6])})..."
                )
            remotion_cmd = [
                "npx", "remotion", "render", "src/index.ts", "ComedyShort", str(seg_mp4),
                f"--frames={sf}-{ef}",
                "--concurrency=2", "--gl=angle", "--image-format=png",
                "--codec=h264", "--pixel-format=yuv420p", "--crf=15",
                "--x264-preset=medium", "--color-space=bt709",
            ]
            if Path(MAC_CHROME).exists():
                remotion_cmd.append(f"--browser-executable={MAC_CHROME}")
            run_cmd_stream(remotion_cmd, env, f"remotion partial {sf}-{ef} ({ep_id})")
            seg_files.append((sf, ef, seg_mp4))
    finally:
        purge_remotion_bundles()

    # Build frame-exact ffmpeg splice filtergraph preserving untouched base_mp4 frames + original audio
    with JOB_LOCK:
        JOB_STATE["progress"] = f"Splicing {len(seg_files)} updated segment(s) into {ep_id}.mp4..."
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(base_mp4)]
    for _, _, seg_p in seg_files:
        cmd += ["-i", str(seg_p)]

    filters: list[str] = []
    v_labels: list[str] = []
    cursor = 0
    seg_idx = 0
    for inp_i, (sf, ef, _) in enumerate(seg_files, start=1):
        if sf > cursor:
            lbl = f"v{seg_idx}"
            filters.append(f"[0:v]trim=start_frame={cursor}:end_frame={sf},setpts=PTS-STARTPTS[{lbl}]")
            v_labels.append(f"[{lbl}]")
            seg_idx += 1
        lbl = f"v{seg_idx}"
        seg_len = ef - sf + 1
        filters.append(f"[{inp_i}:v]trim=start_frame=0:end_frame={seg_len},setpts=PTS-STARTPTS[{lbl}]")
        v_labels.append(f"[{lbl}]")
        seg_idx += 1
        cursor = ef + 1

    if cursor < total_frames:
        lbl = f"v{seg_idx}"
        filters.append(f"[0:v]trim=start_frame={cursor}:end_frame={total_frames},setpts=PTS-STARTPTS[{lbl}]")
        v_labels.append(f"[{lbl}]")

    filters.append(f"{''.join(v_labels)}concat=n={len(v_labels)}:v=1:a=0[vout]")
    spliced_tmp = work_dir / f"{ep_id}_spliced.mp4"
    cmd += [
        "-filter_complex", ";".join(filters),
        "-map", "[vout]",
        "-map", "0:a:0",
        "-c:v", "libx264", "-crf", "15", "-preset", "medium",
        "-pix_fmt", "yuv420p", "-colorspace", "bt709",
        "-c:a", "copy", "-shortest", "-movflags", "+faststart",
        str(spliced_tmp),
    ]
    run_cmd_stream(cmd, env, f"ffmpeg partial splice ({ep_id})")

    for _, _, seg_p in seg_files:
        seg_p.unlink(missing_ok=True)

    qa_res = run_zero_token_qa(spliced_tmp, ep_json_path, env)
    if not qa_res.get("passed"):
        spliced_tmp.unlink(missing_ok=True)
        raise RuntimeError(f"Partial splice QA failed: {qa_res.get('errors')}")

    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(spliced_tmp), str(out_mp4))
    qa_path = out_mp4.parent / f"{out_mp4.stem}_qa.json"
    qa_res["file"] = str(out_mp4)
    qa_path.write_text(json.dumps(qa_res, indent=2) + "\n", encoding="utf-8")
    chk = qa_res.get("checks", {})
    log_line(
        f"PARTIAL REMAKE OK ({ep_id}, {len(changed_ids)} shots re-rendered): QA {qa_res.get('score')}/100 "
        f"| A/V drift={chk.get('av_sync_diff_s')}s, sharp={chk.get('sharpness_mean')}"
    )
    return qa_res


def run_zero_token_qa(out_mp4: Path, ep_json_path: Path | None, env: dict[str, str]) -> dict[str, Any]:
    """Run deterministic zero-LLM, zero-token QA gate and persist {episode_id}_qa.json beside MP4."""
    cmd = [PYTHON_BIN, str(ROOT / "scripts" / "qa_gate.py"), str(out_mp4)]
    if ep_json_path and ep_json_path.exists():
        cmd += ["--episode", str(ep_json_path)]
    proc = subprocess.run(cmd, cwd=str(ROOT), env=env, capture_output=True, text=True)
    try:
        qa_res = json.loads(proc.stdout)
    except Exception:
        qa_res = {
            "file": str(out_mp4),
            "passed": False,
            "score": 0,
            "checks": {},
            "warnings": [],
            "errors": [f"QA runner failed (rc={proc.returncode}): {(proc.stderr or proc.stdout)[:200]}"],
        }
    qa_path = out_mp4.parent / f"{out_mp4.stem}_qa.json"
    qa_path.write_text(json.dumps(qa_res, indent=2) + "\n", encoding="utf-8")
    return qa_res


def _extract_outer_json(raw_text: str) -> Any:
    """Robustly extract JSON from Gemini output even if wrapped in markdown fences or prose."""
    txt = str(raw_text or "").strip()
    if not txt:
        raise ValueError("Paste Gemini's Master Bundle JSON first.")
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", txt)
    if fence:
        txt = fence.group(1).strip()
    try:
        return json.loads(txt)
    except Exception:
        start = txt.find("{")
        end = txt.rfind("}")
        if start != -1 and end > start:
            return json.loads(txt[start : end + 1])
        raise


def build_gemini_master_prompt(idea: str = "", language: str = "en") -> str:
    """Generate the 1-click All-in-One Gemini Master Prompt with live engine enums + full example."""
    cat = asset_builder.get_live_asset_catalog()
    arena_reg = asset_builder.load_custom_arenas_registry()
    existing_arenas = ", ".join(sorted((arena_reg.get("arenas") or {}).keys())) or "(none yet)"
    existing_assets = ", ".join(c["id"] for c in cat.get("custom_assets") or []) or "(none yet)"
    wc_modes = " | ".join(f"{k}: [{', '.join(v)}]" for k, v in (cat.get("world_config_modes") or {}).items())
    idea_block = (
        f"STORY IDEA / REQUEST:\n{idea.strip()}\n"
        if idea.strip()
        else "STORY IDEA / REQUEST:\n[Replace this with your viral true story / paradox / crazy loophole idea]\n"
    )
    return f"""You are a Senior Three.js Technical Artist + Viral YouTube Shorts Showrunner for the Fiblets 1080x1920 animated engine.
Create EVERYTHING in ONE single valid JSON object (no commentary before or after JSON):
1) Any new `story_types`,
2) Any bespoke 3D `arenas` (raw Three.js ES6 code),
3) Any bespoke 3D `assets` (hero props & secondary props as raw Three.js ES6 code), AND
4) The complete 22-26 shot `episode` script wired to use those exact new arenas & assets!

{idea_block}
================================================================================
EXACT OUTPUT FORMAT (RETURN ONLY THIS JSON STRUCTURE)
================================================================================
{{
  "story_types": ["courtroom_drama"],
  "arenas": [
    {{
      "id": "arena_grand_courtroom",
      "name": "Grand 1920s Courtroom",
      "description": "Mahogany courtroom with raised judge bench, witness stand, brass lamps",
      "story_type": "courtroom_drama",
      "lighting": "indoor_warm",
      "sky_color": "#1e293b",
      "ground_color": "#3f2e21",
      "is_indoor": true,
      "anchors": {{
        "surface_left": [-1.45, 0, 0.35],
        "surface_right": [1.45, 0, 0.35],
        "surface_center": [0, 0, 0.25],
        "hero_prop": [0, 0, -1.35]
      }},
      "code": "// Pure Three.js JS (Globals: THREE, root). Floor is y=0. Keep x=-2.2..2.2, z=-0.4..1.5 clear for actors!\\nconst wall = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 0.3), new THREE.MeshStandardMaterial({{ color: '#5c3317', roughness: 0.7, metalness: 0.05 }}));\\nwall.position.set(0, 3.5, -4.0);\\nroot.add(wall);"
    }}
  ],
  "assets": [
    {{
      "id": "custom_golden_gavel",
      "name": "Oversized Golden Gavel",
      "description": "Polished mahogany and gold courtroom gavel on sound block",
      "category": "prop",
      "height": 1.6,
      "propWidth": 1.8,
      "focusY": 0.9,
      "code": "// Pure Three.js JS (Globals: THREE, root). Optional: root.userData.update = (t, shot, prog) => {{ ... }};\\nconst head = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 18).rotateZ(Math.PI/2), new THREE.MeshStandardMaterial({{ color: '#d97706', roughness: 0.35, metalness: 0.15 }}));\\nhead.position.set(0, 1.0, 0);\\nroot.add(head);\\nroot.userData.update = (t, shot, prog) => {{ const st = (shot && shot.prop_state) || 'hook_idle'; head.rotation.z = st === 'tension_peak' ? Math.sin(prog * Math.PI) * -0.8 : 0; }};"
    }}
  ],
  "episode": {{
    "title": "Short Viral Title",
    "premise_summary": "1-sentence ironic setup of the story",
    "punchline_summary": "1-sentence twist/payoff",
    "pillar": "courtroom_drama",
    "world": "facility_interior",
    "world_config": {{ "facility_mode": "workshop", "custom_arena": "arena_grand_courtroom" }},
    "visual_theme": "vintage_brass_1854",
    "hero_prop": "custom_golden_gavel",
    "lighting": "indoor_warm",
    "camera_scale": 1.0,
    "music_track": "loophole_heist",
    "cast": [
      {{ "id": "protag", "name": "Attorney", "outfit": "tycoon_suit", "hat": "none", "facial_hair": "mustache", "glasses": "round", "skin": "#f1c29b", "seed": 11, "build": "adult" }},
      {{ "id": "judge", "name": "Judge", "outfit": "victorian_inventor", "hat": "none", "facial_hair": "beard", "glasses": "round", "skin": "#e8b48a", "seed": 22, "build": "stout" }}
    ],
    "shots": [
      {{
        "id": "s01", "act": 1, "voice": "narrator", "speaker_id": null,
        "text": "In 1995, a man sued himself in court and actually won.",
        "shot_type": "medium_action", "target_id": "protag", "camera_scale": 1.0,
        "prop_state": "hook_idle", "hide_hero_prop": true,
        "actors": [{{ "id": "protag", "anchor": "surface_center", "facing": 1, "expression": "smug", "pose": "pointing", "mouth_mood": "positive", "gag_fx": "none", "count": 1, "visible": true }}],
        "extra_props": [], "rig": null, "sfx": "whoosh_fast", "beat_pause_ms": 0, "emphasis_words": ["sued", "himself"]
      }}
    ],
    "metadata": {{
      "youtube_title": "The Man Who Sued Himself and Won 😳 #Shorts",
      "description": "True viral story! #shorts #history",
      "hashtags": ["#Shorts", "#TrueStory", "#ViralFacts"]
    }}
  }}
}}

================================================================================
CRITICAL ENGINE RULES (OBEY 100% SO RENDER SUCCEEDS ON FIRST CLICK)
================================================================================
1. THREE.JS CODE RULES (for BOTH `arenas[].code` and `assets[].code`):
   - Globals provided: `THREE` and `root` (`THREE.Group`). Add all meshes to `root`.
   - NEVER use `import`, `export`, external URLs, or `Math.random()` (use deterministic `const rand = (s) => {{ const x = Math.sin(s * 12.9898) * 43758.5453; return x - Math.floor(x); }};` so frames never flicker!).
   - Floor is `y = 0`. Camera looks from `+Z` (`z = +4..+7`) toward `z = -2..+1`.
   - For ARENAS: keep actor stage (`x = -2.2..+2.2, z = -0.4..+1.5`) CLEAR; place detailed backdrop at `z = -2.2..-5.5` (15-35 meshes, CanvasTexture signs/posters where helpful).
   - For ASSETS: ground on `y = 0`, compact bounding box (`width 1.2..4.2, height 0.8..3.6`). Use `THREE.MeshStandardMaterial` with `metalness <= 0.15` and vivid colors.
   - For CanvasTexture documents/signs: set `tex.colorSpace = THREE.SRGBColorSpace` and attach `map: tex` (engine auto-binds `emissiveMap` so text stays crisp!).
   - Optional shot-synced animation: `root.userData.update = (t, shot, prog) => {{ ... }};` where `shot.prop_state` is `"hook_idle" | "action_build" | "tension_peak" | "twist_reveal" | "mechanism_closeup"`.

2. EPISODE SCRIPT RULES:
   - EXACTLY 22 to 26 shots (`s01`..`s24`), total narration word count STRICTLY 150 to 210 words!
   - Include BOTH `premise_summary` and `punchline_summary`.
   - Set `world_config.custom_arena` to your default `arena_*` ID (and keep `world` as one of: {', '.join(cat['worlds'])}). You may define MULTIPLE custom arenas in `arenas[]` and set `"arena_id": "arena_..."` on individual shots to switch scenes seamlessly mid-episode!
   - Set `hero_prop` to your newly created `custom_*` ID (or built-in), and use `extra_props: [{{"asset_id": "custom_...", "pos": [x, 0, -1.5], "scale": 1.0, "rot_y": 0}}]` on specific shots for secondary custom objects!
   - Set `"hide_hero_prop": true` on shots BEFORE the hero prop is mentioned in narration; switch `"hide_hero_prop": false` and progress `prop_state` (`hook_idle` -> `action_build` -> `tension_peak` -> `twist_reveal` -> `mechanism_closeup`) strictly when narration discusses it!
   - Use `"actors": []` on `diagram_card`, `newspaper`, `screen_monitor`, and pure prop closeup shots.
   - Give the final shot a complete, punchy closing line with `beat_pause_ms: 350` and a closing `sfx` (e.g. `rimshot` or `ding`) so the ending never feels abrupt.

3. LIVE VALID ENUMS:
   - `world`: {', '.join(cat['worlds'])}
   - `world_config` sub-modes: {wc_modes}
   - `visual_theme`: {', '.join(cat['visual_themes'])}
   - `lighting`: day, golden, indoor_warm, office_cool, night_moon
   - `music_track`: loophole_heist, engineering_pulse, wartime_tension, design_bounce, heist_pizzicato, adventure_strings
   - `voice`: narrator, character_boss, character_skeptic, character_guard (when voice != narrator, speaker_id MUST be an actor id in that shot!)
   - `shot_type`: closeup_head, closeup_prop_action, medium_action, two_shot_connected, lateral_track, crane_cutaway, whip_pan, impact_shake, prop_rig, bullet_cam, dutch_twist, vertical_dive
   - `outfit`: {', '.join(cat['outfits'])}
   - `hat`: {', '.join(cat['hats'])}
   - `glasses`: none, round, aviators, robber_mask | `facial_hair`: none, mustache, beard
   - `expression`: neutral, deadpan, shocked, smug, angry, laughing, eye_roll, panic, focused, proud, sleeping, scheming, sweating, crying_laughing, skeptical, disgusted, starry_eyed, exhausted
   - `pose`: {', '.join(cat['poses'])}
   - `sfx`: {', '.join(cat['sfx'])}
   - `rig`: null OR `{{"type":"newspaper","headline":"...","subhead":"...","illustration":"..."}}` OR `{{"type":"screen_monitor","mode":"cctv|xray|periscope|bomber_sight","label":"...","silhouette":"..."}}` OR `{{"type":"diagram_card","style":"blueprint|airflow|money_loop|comparison","title":"...","left_label":"...","right_label":"...","diagram_kind":"..."}}` OR `{{"type":"cutaway_reveal","style":"wall_slide|ground_peel|shell_peel"}}`
   - Existing Custom Arenas already installed: {existing_arenas}
   - Existing Custom Assets already installed: {existing_assets}""" + (
        """

4. HINDI AUDIO + HINGLISH SUBTITLE MODE (REQUIRED FOR THIS BUNDLE):
   - Set `episode.language`: `"hi"` and `episode.subtitle_mode`: `"hinglish"`.
   - Write every shot's `text` in fast, witty, conversational Indian Hinglish (Devanagari + natural English words Indians actually use like train, ticket, court, police, boss, manager, camera, hotel, plan, trap, viral, shocked — NEVER stiff pure-Hindi translations!) for funny, punchy Hindi TTS.
   - Write every shot's `subtitle_text` in clean, easy-to-read Romanized Hinglish (e.g. "1925 mein is bande ne Eiffel Tower hi bech diya!") matching the exact meaning & beat."""
        if language == "hi"
        else ""
    ) + """

Return ONLY the raw JSON object now."""


def _parse_and_validate_bundle(raw_text: str) -> dict[str, Any]:
    """Parse & validate an All-in-One Gemini Master Bundle without mutating disk yet."""
    data = _extract_outer_json(raw_text)
    if not isinstance(data, dict):
        raise ValueError("Bundle must be a JSON object with keys like 'arenas', 'assets', 'episode'.")

    story_types = [asset_builder.normalize_story_type(s) for s in (data.get("story_types") or []) if str(s).strip()]
    arenas_in = data.get("arenas") or ([] if not data.get("arena") else [data["arena"]])
    assets_in = data.get("assets") or ([] if not data.get("asset") else [data["asset"]])
    episodes_in = data.get("episodes") or ([] if not data.get("episode") else [data["episode"]])
    if not episodes_in and "shots" in data and "cast" in data:
        episodes_in = [data]

    validated_arenas: list[dict[str, Any]] = []
    for a in arenas_in:
        if not isinstance(a, dict) or not a.get("code"):
            raise ValueError("Each item in 'arenas' must be an object with a 'code' field.")
        a_copy = dict(a)
        a_copy.setdefault("id", f"arena_{len(validated_arenas)+1}")
        a_copy.setdefault("name", a_copy["id"].replace("arena_", "").replace("_", " ").title())
        m = asset_builder.CustomArenaModel.model_validate(a_copy)
        ad = m.model_dump()
        if ad.get("story_type"):
            st = asset_builder.normalize_story_type(ad["story_type"])
            if st and st not in story_types:
                story_types.append(st)
        validated_arenas.append(ad)

    validated_assets: list[dict[str, Any]] = []
    for ast in assets_in:
        if not isinstance(ast, dict):
            raise ValueError("Each item in 'assets' must be a JSON object.")
        ac = dict(ast)
        aid = str(ac.get("id") or ac.get("name") or f"custom_prop_{len(validated_assets)+1}").strip()
        slug = re.sub(r"[^a-z0-9_]+", "_", aid.lower()).strip("_") or "asset"
        if not slug.startswith("custom_"):
            slug = f"custom_{slug}"
        ac["id"] = slug
        ac.setdefault("name", slug.replace("custom_", "").replace("_", " ").title())
        ac.setdefault("description", "Custom Three.js asset from Gemini Master Bundle")
        ac.setdefault("category", "prop")
        ac.setdefault("height", 2.0)
        ac.setdefault("propWidth", 2.2)
        ac.setdefault("focusY", 1.0)
        ac.setdefault("parts", [])
        if not ac.get("code") and not ac.get("parts"):
            raise ValueError(f"Asset '{slug}' must include either 'code' (Three.js JS) or 'parts' array.")
        validated_assets.append(ac)

    validated_episodes: list[dict[str, Any]] = []
    for idx, ep in enumerate(episodes_in):
        if not isinstance(ep, dict):
            raise ValueError(f"Episode #{idx+1} must be a JSON object.")
        ec = dict(ep)
        ec.setdefault("premise_summary", ec.get("title") or "Viral animated short")
        shots_raw = ec.get("shots") or []
        ec.setdefault("punchline_summary", (shots_raw[-1].get("text") if shots_raw and isinstance(shots_raw[-1], dict) else None) or "Unexpected twist")
        # Strip runtime-only fields if present
        ec["shots"] = [
            {k: v for k, v in s.items() if k not in ("words", "start_frame", "end_frame")}
            for s in shots_raw
            if isinstance(s, dict)
        ]
        gen = gb.GeneratedEpisode.model_validate(ec)
        validated_episodes.append({"gen": gen, "raw_title": ec.get("title", f"Episode {idx+1}")})

    # Cross-check references (helpful warnings, never blocking unless truly invalid)
    warnings: list[str] = []
    existing_arenas = set((asset_builder.load_custom_arenas_registry().get("arenas") or {}).keys())
    bundle_arena_ids = {a["id"] for a in validated_arenas}
    existing_assets = set(asset_builder.load_custom_assets().keys())
    bundle_asset_ids = {a["id"] for a in validated_assets}
    for ve in validated_episodes:
        gen = ve["gen"]
        ca = getattr(gen.world_config, "custom_arena", None)
        if ca and ca not in bundle_arena_ids and ca not in existing_arenas:
            warnings.append(f"Episode '{gen.title}' references custom_arena '{ca}' not in bundle or registry.")
        seen_shot_arenas: set[str] = set()
        for sh in gen.shots:
            sa = getattr(sh, "arena_id", None)
            if sa and sa not in seen_shot_arenas:
                seen_shot_arenas.add(sa)
                if sa not in bundle_arena_ids and sa not in existing_arenas:
                    warnings.append(f"Episode '{gen.title}' shot '{sh.id}' references arena_id '{sa}' not in bundle or registry.")
        hp = str(gen.hero_prop or "")
        if hp.startswith("custom_") and hp not in bundle_asset_ids and hp not in existing_assets:
            warnings.append(f"Episode '{gen.title}' references hero_prop '{hp}' not in bundle or registry.")

    return {
        "story_types": sorted(set(story_types)),
        "arenas": validated_arenas,
        "assets": validated_assets,
        "episodes": validated_episodes,
        "warnings": warnings,
    }


_FEMALE_OUTFITS_HI = ("saree_crimson", "saree_teal", "kurti_saffron", "emerald_gown", "pink_casual_dress")
_FEMALE_OUTFITS_EN = ("emerald_gown", "navy_blazer", "pink_casual_dress", "lavender_evening", "cottage_dress")


def _shuffle_female_outfits(ep_data: dict[str, Any]) -> None:
    """Deterministically rotate female cast outfits per story so ladies don't all wear cottage_dress."""
    import hashlib
    lang = str(ep_data.get("language") or "en").lower()
    pool = _FEMALE_OUTFITS_HI if lang == "hi" else _FEMALE_OUTFITS_EN
    ep_seed = str(ep_data.get("title") or ep_data.get("episode_id") or "")
    used: set[str] = set()
    for c in ep_data.get("cast") or []:
        if not isinstance(c, dict):
            continue
        is_female = (
            str(c.get("build") or "").lower() == "woman"
            or str(c.get("outfit") or "").lower() in ("cottage_dress", "emerald_gown", "navy_blazer", "saree_crimson", "saree_teal", "kurti_saffron", "pink_casual_dress", "lavender_evening")
            or any(h in f"{c.get('id', '')} {c.get('name', '')}".lower() for h in ("wife", "woman", "girl", "lady", "mom", "sister", "bride", "priya", "neha", "ananya", "clara"))
        )
        if not is_female:
            continue
        cur_outfit = str(c.get("outfit") or "").strip().lower()
        # Preserve intentional themed/historical/explicit outfits; only shuffle missing or generic defaults
        if cur_outfit and cur_outfit not in ("civilian_hoodie", "white_robe") and not (cur_outfit == "cottage_dress" and cur_outfit in used):
            used.add(cur_outfit)
            continue
        h = int(hashlib.md5(f"{ep_seed}:{c.get('id', '')}".encode("utf-8")).hexdigest(), 16)
        choices = [o for o in pool if o not in used] or list(pool)
        picked = choices[h % len(choices)]
        c["outfit"] = picked
        used.add(picked)


def _detect_episode_language(ep_data: dict[str, Any]) -> str:
    """Auto-detect whether an episode JSON is Hindi ('hi') or English ('en')."""
    if str(ep_data.get("language") or "").strip().lower() == "hi":
        return "hi"
    if str(ep_data.get("subtitle_mode") or "").strip().lower() == "hinglish":
        return "hi"
    sample = " ".join([str(ep_data.get("title") or "")] + [str(s.get("text") or "") for s in (ep_data.get("shots") or [])[:6]])
    if re.search(r"[\u0900-\u097F]", sample):
        return "hi"
    return "en"


BUNDLE_QUEUE: list[dict[str, Any]] = []
BUNDLE_QUEUE_LOCK = threading.Lock()
BUNDLE_SEQ = 0
BUNDLE_WORKER_ACTIVE = False


def _bundle_queue_snapshot() -> list[dict[str, Any]]:
    with BUNDLE_QUEUE_LOCK:
        return [
            {
                "id": it["id"],
                "kind": it.get("kind", "bundle"),
                "name": it.get("name", ""),
                "title": it["title"],
                "language": it["language"],
                "status": it["status"],
                "error": it.get("error", ""),
            }
            for it in BUNDLE_QUEUE
        ]


def _drain_bundle_queue() -> None:
    global BUNDLE_WORKER_ACTIVE
    try:
        while True:
            if JOB_CANCEL_EVENT.is_set():
                break
            with BUNDLE_QUEUE_LOCK:
                nxt = next((it for it in BUNDLE_QUEUE if it["status"] == "queued"), None)
                if not nxt:
                    BUNDLE_WORKER_ACTIVE = False
                    break
                nxt["status"] = "processing"
                total = len(BUNDLE_QUEUE)
                done_so_far = sum(1 for it in BUNDLE_QUEUE if it["status"] in ("done", "failed"))
                item_copy = dict(nxt)

            is_hi_conv = item_copy.get("kind") == "hindi_convert"
            with JOB_LOCK:
                JOB_STATE.update({
                    "running": True,
                    "mode": "hindi_convert" if is_hi_conv else "master_bundle",
                    "progress": f"Queue [{done_so_far + 1}/{total}] ({item_copy['language'].upper()}): {item_copy['title']}...",
                    "last_error": None,
                })
            try:
                if is_hi_conv:
                    convert_episode_to_hindi_worker(
                        item_copy.get("batch", ""),
                        item_copy.get("episode_id", ""),
                        item_copy.get("provider", ""),
                        item_copy.get("model", ""),
                    )
                else:
                    run_master_bundle_worker(
                        [{"name": item_copy["name"], "raw_json": item_copy["raw_json"]}],
                        render_now=item_copy.get("render_now", True),
                        target_lang=item_copy["language"],
                        provider=item_copy.get("provider", ""),
                        model=item_copy.get("model", ""),
                    )
                with BUNDLE_QUEUE_LOCK:
                    for it in BUNDLE_QUEUE:
                        if it["id"] == item_copy["id"]:
                            it["status"] = "done"
                            break
            except Exception as exc:
                with BUNDLE_QUEUE_LOCK:
                    for it in BUNDLE_QUEUE:
                        if it["id"] == item_copy["id"]:
                            it["status"] = "failed"
                            it["error"] = str(exc)
                            break
    finally:
        with BUNDLE_QUEUE_LOCK:
            BUNDLE_WORKER_ACTIVE = False
        with JOB_LOCK:
            done_cnt = sum(1 for it in BUNDLE_QUEUE if it["status"] == "done")
            fail_cnt = sum(1 for it in BUNDLE_QUEUE if it["status"] == "failed")
            JOB_STATE["running"] = False
            JOB_STATE["progress"] = f"Queue finished: {done_cnt} done" + (f", {fail_cnt} failed" if fail_cnt else "")


def _collect_referenced_arena_ids(ep_data: dict[str, Any]) -> list[str]:
    """Return ordered unique custom arena IDs referenced by world_config.custom_arena + shot.arena_id."""
    ids: list[str] = []
    wc = ep_data.get("world_config") or {}
    if isinstance(wc, dict):
        ca = str(wc.get("custom_arena") or "").strip()
        if ca and ca not in ids:
            ids.append(ca)
    for sh in ep_data.get("shots") or []:
        if not isinstance(sh, dict):
            continue
        sa = str(sh.get("arena_id") or "").strip()
        if sa and sa not in ids:
            ids.append(sa)
    return ids


def _attach_referenced_custom_arenas(
    ep_data: dict[str, Any],
    extra_arenas: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Ensure Remotion episode JSON embeds every referenced custom arena definition (default + per-shot)."""
    ref_ids = _collect_referenced_arena_ids(ep_data)
    if not ref_ids:
        return ep_data
    reg_arenas = (asset_builder.load_custom_arenas_registry().get("arenas") or {})
    existing_inline = ep_data.get("custom_arenas") if isinstance(ep_data.get("custom_arenas"), dict) else {}
    resolved: dict[str, Any] = {}
    for aid in ref_ids:
        bp = (extra_arenas or {}).get(aid) or reg_arenas.get(aid) or existing_inline.get(aid)
        if isinstance(bp, dict):
            resolved[aid] = bp
    if resolved:
        ep_data["custom_arenas"] = resolved
    return ep_data


def run_master_bundle_worker(
    bundles: list[dict[str, str]],
    render_now: bool = True,
    target_lang: str = "en",
    provider: str = "",
    model: str = "",
) -> None:
    """Install all story_types + arenas + assets from 1 or more Gemini Master Bundles, then render all episodes sequentially."""
    try:
        env = build_env()
        parsed_list = [_parse_and_validate_bundle(b["raw_json"]) for b in bundles]

        total_arenas = 0
        total_assets = 0
        total_stypes = 0
        reg = asset_builder.load_custom_arenas_registry()
        assets = asset_builder.load_custom_assets()
        bundle_arena_map: dict[str, dict[str, Any]] = {}
        for parsed in parsed_list:
            for st in parsed["story_types"]:
                if st not in reg["story_types"]:
                    reg["story_types"].append(st)
                    total_stypes += 1
            for a in parsed["arenas"]:
                reg["arenas"][a["id"]] = a
                bundle_arena_map[a["id"]] = a
                total_arenas += 1
            for ast in parsed["assets"]:
                assets[ast["id"]] = ast
                total_assets += 1
        if total_stypes or total_arenas:
            asset_builder.save_custom_arenas_registry(reg)
        if total_assets:
            asset_builder.save_custom_assets(assets)
        if total_arenas or total_assets or total_stypes:
            log_line(f"Installed {total_arenas} arena(s), {total_assets} 3D asset(s), {total_stypes} story type(s) across {len(bundles)} bundle(s)")

        all_eps = []
        for b_idx, parsed in enumerate(parsed_list):
            b_name = bundles[b_idx].get("name") or f"bundle_{b_idx+1}"
            for ve in parsed["episodes"]:
                all_eps.append((b_name, ve))

        if not all_eps or not render_now:
            with JOB_LOCK:
                JOB_STATE["progress"] = f"Installed {total_arenas} arena(s), {total_assets} asset(s), {total_stypes} story type(s)!"
            return

        ts_slug = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y%m%d_%H%M")
        batch_name = f"bundle_{'hi_' if target_lang == 'hi' else ''}{ts_slug}"
        work_dir = TMP_DIR / batch_name
        out_dir = OUT_DIR / batch_name
        work_dir.mkdir(parents=True, exist_ok=True)
        out_dir.mkdir(parents=True, exist_ok=True)

        langs_to_render = ["en", "hi"] if target_lang == "both" else [target_lang]
        total_jobs = len(all_eps) * len(langs_to_render)
        rendered_ok = 0

        for idx, (b_name, ve) in enumerate(all_eps, start=1):
            for lang_cur in langs_to_render:
                if JOB_CANCEL_EVENT.is_set():
                    raise RuntimeError("Stopped by user")
                gen = ve["gen"]
                ep_id = f"ep_{ts_slug}_{idx:02d}{'_hi' if lang_cur == 'hi' else ''}"
                built = gb.build_episode_json(gen, ep_id)
                built.pop("_history_meta", None)
                detected_lang = _detect_episode_language(built)
                if detected_lang == "hi":
                    built["language"] = "hi"
                    built["subtitle_mode"] = built.get("subtitle_mode") or "hinglish"
                    if not ep_id.endswith("_hi"):
                        ep_id = f"{ep_id}_hi"
                        built["episode_id"] = ep_id
                _shuffle_female_outfits(built)
                if lang_cur == "hi" and built.get("language") != "hi":
                    import llm_router
                    if not llm_router.get_provider_configs():
                        built["language"] = "hi"
                        built["subtitle_mode"] = built.get("subtitle_mode") or "hinglish"
                    else:
                        with JOB_LOCK:
                            JOB_STATE["progress"] = f"Adapting {idx}/{len(all_eps)} ({b_name}) to Hindi + Hinglish..."
                        built, _ = adapt_episode_to_hindi(built, provider=provider, model=model)

                _attach_referenced_custom_arenas(built, extra_arenas=bundle_arena_map)
                ep_tmp = work_dir / f"{ep_id}.json"
                ep_out_json = out_dir / f"{ep_id}.json"
                out_mp4 = out_dir / f"{ep_id}.mp4"
                ep_tmp.write_text(json.dumps(built, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
                with JOB_LOCK:
                    JOB_STATE["progress"] = f"Rendering {rendered_ok + 1}/{total_jobs} ({b_name} · {lang_cur.upper()}): {built.get('title', gen.title)}..."
                qa = render_single_episode(ep_tmp, out_mp4, env, skip_tts=False)
                shutil.copy2(ep_tmp, ep_out_json)
                generate_director_suggestions(ep_out_json, use_ai=False)
                rendered_ok += 1
                log_line(f"Bundle episode {rendered_ok}/{total_jobs} ready: out/{batch_name}/{ep_id}.mp4 (QA {qa.get('score', 0)}/100)")

        with JOB_LOCK:
            JOB_STATE["progress"] = f"One-Shot Bundle complete! Rendered {rendered_ok}/{total_jobs} episode(s) in {batch_name}."
    except Exception as exc:
        with JOB_LOCK:
            JOB_STATE["last_error"] = str(exc)
            JOB_STATE["progress"] = f"Bundle stopped/failed: {exc}"
        log_line(f"BUNDLE ERROR: {exc}")
    finally:
        JOB_CANCEL_EVENT.clear()
        with JOB_LOCK:
            JOB_STATE["running"] = False


def render_single_episode(ep_json_path: Path, out_mp4: Path, env: dict[str, str], skip_tts: bool = False) -> dict[str, Any]:
    ep_data = json.loads(ep_json_path.read_text(encoding="utf-8"))
    ep_id = ep_data["episode_id"]
    mix_wav = ep_json_path.parent / f"{ep_id}_mix.wav"
    hash_file = ep_json_path.parent / f"{ep_id}_mix.hash"
    silent_mp4 = ep_json_path.parent / f"{ep_id}_video.mp4"

    cur_fp = _episode_audio_fingerprint(ep_data)
    cached_fp = hash_file.read_text(encoding="utf-8").strip() if hash_file.exists() else ""
    fps = float(ep_data.get("fps") or 30)
    ep_dur_s = float(ep_data.get("duration_frames") or 0) / fps

    can_reuse_audio = False
    if skip_tts and mix_wav.exists() and cached_fp == cur_fp and _has_synced_word_timings(ep_data):
        wav_dur = _ffprobe_duration_s(mix_wav)
        if wav_dur > 5.0 and abs(wav_dur - ep_dur_s) <= 0.15:
            can_reuse_audio = True
        else:
            log_line(f"Audio/timeline drift detected for {ep_id} (wav={wav_dur:.2f}s vs json={ep_dur_s:.2f}s) -> re-syncing TTS")

    if can_reuse_audio:
        log_line(f"Reusing verified synced audio mix for {ep_id} (visual-only remake)")
        synced_payload = _attach_referenced_custom_arenas(json.loads(ep_json_path.read_text(encoding="utf-8")))
        (ROOT / "src" / "data" / "episode.json").write_text(json.dumps(synced_payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    else:
        with JOB_LOCK:
            JOB_STATE["progress"] = f"Synthesizing & locking audio-scene timeline for {ep_id}..."
        run_cmd_stream(
            [
                PYTHON_BIN,
                str(ROOT / "scripts" / "synthesize_audio.py"),
                "--episode",
                str(ep_json_path),
                "--out-json",
                str(ROOT / "src" / "data" / "episode.json"),
                "--out-wav",
                str(mix_wav),
            ],
            env,
            f"synthesize_audio.py ({ep_id})",
        )
        synced_payload = _attach_referenced_custom_arenas(json.loads((ROOT / "src" / "data" / "episode.json").read_text(encoding="utf-8")))
        synced_text = json.dumps(synced_payload, indent=2, ensure_ascii=False) + "\n"
        (ROOT / "src" / "data" / "episode.json").write_text(synced_text, encoding="utf-8")
        ep_json_path.write_text(synced_text, encoding="utf-8")
        hash_file.write_text(cur_fp, encoding="utf-8")

    with JOB_LOCK:
        JOB_STATE["progress"] = f"Rendering crisp 1080x1920 MP4 (CRF 15) on M4 GPU for {ep_id}..."
    remotion_cmd = [
        "npx",
        "remotion",
        "render",
        "src/index.ts",
        "ComedyShort",
        str(silent_mp4),
        "--concurrency=2",
        "--gl=angle",
        "--image-format=png",
        "--codec=h264",
        "--pixel-format=yuv420p",
        "--crf=15",
        "--x264-preset=medium",
        "--color-space=bt709",
    ]
    if Path(MAC_CHROME).exists():
        remotion_cmd.append(f"--browser-executable={MAC_CHROME}")

    try:
        run_cmd_stream(remotion_cmd, env, f"remotion render ({ep_id})")
    finally:
        purge_remotion_bundles()

    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    run_cmd_stream(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(silent_mp4),
            "-i",
            str(mix_wav),
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-shortest",
            "-movflags",
            "+faststart",
            str(out_mp4),
        ],
        env,
        f"ffmpeg mux ({ep_id})",
    )
    silent_mp4.unlink(missing_ok=True)

    with JOB_LOCK:
        JOB_STATE["progress"] = f"Running zero-token QA gate on {ep_id}..."
    qa_res = run_zero_token_qa(out_mp4, ep_json_path, env)
    chk = qa_res.get("checks", {})
    log_line(
        f"QA {ep_id} (0 tokens): passed={qa_res['passed']} score={qa_res.get('score', 0)}/100 "
        f"| {chk.get('duration_s')}s, {chk.get('size_mb')} MB, A/V drift={chk.get('av_sync_diff_s', '?')}s, "
        f"sharpness={chk.get('sharpness_mean', '?')}, vol={chk.get('mean_volume_db', '?')}dB"
    )
    if qa_res.get("errors"):
        log_line(f"QA ERRORS ({ep_id}): {'; '.join(qa_res['errors'])}")
    elif qa_res.get("warnings"):
        log_line(f"QA WARNINGS ({ep_id}): {'; '.join(qa_res['warnings'])}")
    return qa_res


def batch_worker(
    count: int,
    mock: bool,
    auto_publish: bool,
    seed_ids: Optional[list[str]] = None,
    provider: str = "",
    model: str = "",
) -> None:
    try:
        env = build_env()
        stamp = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y%m%d_%H%M")
        batch_out = OUT_DIR / f"studio_{stamp}"
        batch_tmp = TMP_DIR / f"studio_{stamp}"
        batch_out.mkdir(parents=True, exist_ok=True)
        batch_tmp.mkdir(parents=True, exist_ok=True)

        with JOB_LOCK:
            JOB_STATE["progress"] = f"Generating {count} script(s)..."
        gen_cmd = [
            PYTHON_BIN,
            str(ROOT / "scripts" / "generate_batch.py"),
            "--count",
            str(count),
            "--out-dir",
            str(batch_tmp),
        ]
        if seed_ids:
            gen_cmd += ["--seed-ids", *[str(x) for x in seed_ids]]
        if provider:
            gen_cmd += ["--provider", provider]
        if model:
            gen_cmd += ["--model", model]
        if mock:
            gen_cmd.append("--mock")
        run_cmd_stream(gen_cmd, env, f"generate_batch.py --count {count}")

        manifest = json.loads((batch_tmp / "manifest.json").read_text(encoding="utf-8"))
        passed_ids: list[str] = []

        for idx, item in enumerate(manifest["episodes"], start=1):
            ep_id = item["episode_id"]
            ep_json_path = Path(item["json_path"])
            out_mp4 = batch_out / f"{ep_id}.mp4"
            log_line(f"=== Rendering {idx}/{len(manifest['episodes'])}: {ep_id} ===")
            try:
                qa = render_single_episode(ep_json_path, out_mp4, env, skip_tts=False)
                # Save synced JSON alongside MP4 so Studio Inspector & Remake always have exact episode state!
                saved_json = batch_out / f"{ep_id}.json"
                shutil.copy2(ep_json_path, saved_json)
                if qa.get("passed"):
                    passed_ids.append(ep_id)
                    if item.get("seed_id"):
                        gb.update_seed_status(str(item["seed_id"]), "rendered", episode_id=ep_id)
                try:
                    generate_director_suggestions(saved_json, use_ai=not mock, provider=provider, model=model)
                except Exception as sug_err:
                    log_line(f"Suggestions warning for {ep_id}: {sug_err}")
            except Exception as exc:
                log_line(f"ERROR rendering {ep_id}: {exc}")

        if auto_publish and passed_ids:
            publish_batch_to_github(batch_out.name, env)

        with JOB_LOCK:
            JOB_STATE["last_batch"] = batch_out.name
            JOB_STATE["progress"] = f"Done! Rendered {len(passed_ids)}/{count} passed videos in out/{batch_out.name}"
        log_line(JOB_STATE["progress"])
    except Exception as exc:
        with JOB_LOCK:
            JOB_STATE["last_error"] = str(exc)
            JOB_STATE["progress"] = f"Failed: {exc}"
        log_line(f"BATCH ERROR: {exc}")
    finally:
        with JOB_LOCK:
            JOB_STATE["running"] = False


def apply_offline_remake(ep_dict: dict[str, Any], suggestion: str) -> dict[str, Any]:
    """Deterministic zero-LLM Smart Remake using the Live Asset Catalog + rule-based English parser."""
    import copy
    ep = copy.deepcopy(ep_dict)
    low = (suggestion or "").lower()
    cat = asset_builder.get_live_asset_catalog()
    shots = ep.get("shots", [])

    # 1. Target specific shots if mentioned (e.g. s04, s12), otherwise apply globally where relevant
    mentioned_sids = set(re.findall(r"\bs\d{2}\b", low))
    target_shots = [s for s in shots if not mentioned_sids or s.get("id") in mentioned_sids]

    # 2. Camera distance & framing tweaks
    if any(k in low for k in ("zoom out", "farther", "further", "back", "cut off", "too close", "wide")):
        ep["camera_scale"] = min(2.2, max(1.3, float(ep.get("camera_scale", 1.0)) + 0.25))
        for s in target_shots:
            if s.get("shot_type") == "closeup_head":
                s["shot_type"] = "medium_action"
    elif any(k in low for k in ("zoom in", "closer", "tighter")):
        ep["camera_scale"] = max(0.75, float(ep.get("camera_scale", 1.0)) - 0.15)

    # 3. Remove unwanted rigs / FX
    if any(k in low for k in ("thermometer", "calender", "calendar", "time_gauge")):
        for s in target_shots:
            if (s.get("rig") or {}).get("type") == "time_gauge":
                s["rig"] = None
                s["shot_type"] = "dutch_twist" if s.get("actors") else "medium_action"
                s["target_id"] = s["actors"][0]["id"] if s.get("actors") else "hero_prop"
    if any(k in low for k in ("blast", "explosion", "boom")):
        for s in target_shots:
            if (s.get("rig") or {}).get("type") == "explosion_climax":
                s["rig"] = None
            if s.get("sfx") == "explosion_big":
                s["sfx"] = "whoosh_fast"
    if "no newspaper" in low or "remove newspaper" in low:
        for s in target_shots:
            if (s.get("rig") or {}).get("type") == "newspaper":
                s["rig"] = None
                s["shot_type"] = "medium_action"

    # 4. Lighting & scene_mode overrides
    for kw, light in (("night", "night_moon"), ("dark", "night_moon"), ("golden", "golden"), ("sunset", "golden"), ("bright", "day"), ("office", "office_cool")):
        if kw in low:
            for s in target_shots:
                s["lighting_override"] = light
            break
    for sm in ("plane_sky", "plane_interior", "submarine_periscope", "birthday_party"):
        if sm in low or sm.replace("_", " ") in low:
            for s in target_shots:
                s["scene_mode"] = sm

    # 5. Match & inject custom 3D assets from Live Catalog (limo, car, taxi, oak, palm, truck, helicopter, etc.)
    custom_assets = asset_builder.load_custom_assets()
    matched_custom: list[str] = []
    for cid, bp in custom_assets.items():
        tokens = [t for t in re.split(r"[^a-z0-9]+", f"{cid} {bp.get('name', '')}".lower()) if len(t) >= 3 and t != "custom"]
        if any(t in low for t in tokens):
            matched_custom.append(cid)
    if matched_custom:
        for idx, aid in enumerate(matched_custom[:2]):
            for s in target_shots:
                ep_props = list(s.get("extra_props") or [])
                if not any(p.get("asset_id") == aid for p in ep_props):
                    ep_props.append({"asset_id": aid, "pos": [-1.8 + idx * 3.6, 0.0, -1.6], "scale": 1.0, "rot_y": 0.0})
                    s["extra_props"] = ep_props

    # 6. General resource optimization: ensure clean 5-act prop_state progression & remove staging collisions
    n = max(1, len(shots))
    for i, s in enumerate(shots):
        if not s.get("prop_state"):
            u = i / n
            s["prop_state"] = (
                "hook_idle" if u < 0.15 else
                "action_build" if u < 0.42 else
                "tension_peak" if u < 0.68 else
                "twist_reveal" if u < 0.84 else
                "mechanism_closeup"
            )
    log_line(f"Offline Smart Remake applied (0 LLM tokens, catalog={len(cat['hero_props'])} props, custom_injected={matched_custom})")
    return ep


_SHOT_TYPE_ALIASES: dict[str, str] = {
    "dolly_in": "closeup_prop_action",
    "push_in": "closeup_prop_action",
    "zoom_in": "closeup_prop_action",
    "closeup": "closeup_head",
    "dolly_out": "medium_action",
    "pull_out": "medium_action",
    "zoom_out": "medium_action",
    "wide": "medium_action",
    "wide_shot": "medium_action",
    "establishing": "medium_action",
    "tracking": "lateral_track",
    "pan": "whip_pan",
    "cutaway": "crane_cutaway",
    "dive": "vertical_dive",
    "twist": "dutch_twist",
    "shake": "impact_shake",
}
_VALID_SHOT_TYPES = {
    "medium_action", "closeup_head", "two_shot_connected", "lateral_track",
    "crane_cutaway", "whip_pan", "impact_shake", "prop_rig", "bullet_cam",
    "closeup_prop_action", "dutch_twist", "vertical_dive",
}


def _coerce_shot_type(val: str | None) -> str | None:
    if not val:
        return None
    v = str(val).strip().lower()
    if v in _VALID_SHOT_TYPES:
        return v
    return _SHOT_TYPE_ALIASES.get(v, "closeup_prop_action" if "in" in v or "close" in v else "medium_action")


def _suggestion_needs_asset_forge(suggestion: str, custom_assets: dict[str, Any]) -> bool:
    """Skip expensive LLM asset-forge planner when all referenced custom_* assets already exist
    or the request is purely camera/shot/sfx/rig/lighting tweaks."""
    low = (suggestion or "").lower()
    mentioned_custom = re.findall(r"\bcustom_[a-z0-9_]+\b", low)
    if mentioned_custom and all(cid in custom_assets for cid in mentioned_custom):
        # User explicitly named existing custom assets — no forging needed
        return False
    if mentioned_custom and any(cid not in custom_assets for cid in mentioned_custom):
        return True
    # Only run auto-forge when user asks to add/create/show a physical object
    add_verbs = ("add ", "create ", "build ", "spawn ", "put a ", "place a ", "replace ", "with a ", "show a ")
    return any(v in low for v in add_verbs)


def apply_ai_remake(
    ep_dict: dict[str, Any],
    suggestion: str,
    provider: str = "",
    model: str = "",
    auto_forge: bool = True,
) -> dict[str, Any]:
    """Compact Patch-Only AI Remake: sends ~1,200 tokens instead of full episode JSON,
    avoiding Groq 413 Request Too Large and running fast on Groq or local Ollama."""
    if provider == "none":
        return apply_offline_remake(ep_dict, suggestion)
    import copy
    from pydantic import BaseModel, Field

    load_dotenv(ROOT / ".env", override=True)
    import llm_router

    custom_assets = asset_builder.load_custom_assets()
    forged_notes = ""
    if auto_forge and suggestion.strip() and _suggestion_needs_asset_forge(suggestion, custom_assets):
        try:
            with JOB_LOCK:
                JOB_STATE["progress"] = f"Checking missing 3D assets for {ep_dict.get('episode_id')}..."
            plan, forged = asset_builder.ensure_missing_assets_for_request(
                suggestion,
                current_episode=ep_dict,
                provider=provider,
                model=model,
                log_fn=log_line,
            )
            custom_assets = asset_builder.load_custom_assets()
            if forged:
                ids = ", ".join(b["id"] for b in forged)
                forged_notes = f"\nNEWLY FORGED 3D ASSETS: {ids}."
            elif plan.get("use_existing_assets"):
                forged_notes = f"\nMATCHING ASSETS: {', '.join(plan['use_existing_assets'])}."
        except Exception as exc:
            log_line(f"[Asset Forge WARN] Skipped auto-forge ({exc}); continuing with existing catalog.")

    class ShotPatch(BaseModel):
        id: str
        shot_type: Optional[str] = None
        target_id: Optional[str] = None
        camera_scale: Optional[float] = None
        arena_id: Optional[str] = None
        lighting_override: Optional[str] = None
        prop_state: Optional[str] = None
        hide_hero_prop: Optional[bool] = None
        scene_mode: Optional[str] = None
        sfx: Optional[str] = None
        beat_pause_ms: Optional[int] = None
        voice: Optional[str] = None
        speaker_id: Optional[str] = None
        text: Optional[str] = None
        clear_rig: bool = False
        rig: Optional[dict[str, Any]] = None
        extra_props: Optional[list[dict[str, Any]]] = None
        actors: Optional[list[dict[str, Any]]] = None

    class EpisodePatch(BaseModel):
        hero_prop: Optional[str] = None
        camera_scale: Optional[float] = None
        visual_theme: Optional[str] = None
        lighting: Optional[str] = None
        world_config: Optional[dict[str, Any]] = None
        shot_patches: list[ShotPatch] = Field(default_factory=list)

    world = ep_dict["world"]
    anchors = ", ".join(gb.WORLD_ANCHORS[world])
    custom_ids = ", ".join(sorted(custom_assets.keys())) if custom_assets else "(none)"
    shot_lines = []
    for s in ep_dict.get("shots", []):
        rig_t = (s.get("rig") or {}).get("type", "none")
        act_desc = [f"{a.get('id','')}({a.get('pose','')}/{a.get('expression','')})" for a in (s.get("actors") or [])]
        ep_ids = [p.get("asset_id", "") for p in (s.get("extra_props") or [])]
        hid = " hidden_prop" if s.get("hide_hero_prop") else ""
        shot_lines.append(
            f"{s['id']}|act{s.get('act',1)}|{s.get('shot_type')}|tgt={s.get('target_id')}|"
            f"state={s.get('prop_state')}{hid}|rig={rig_t}|sfx={s.get('sfx')}|extra={ep_ids}|"
            f"actors={act_desc}|TEXT=\"{str(s.get('text',''))}\""
        )

    sys_prompt = (
        f"You are a precision JSON patch director for a Three.js animated short in world='{world}' (hero_prop='{ep_dict.get('hero_prop')}').\n"
        f"Valid shot_type ONLY: {', '.join(sorted(_VALID_SHOT_TYPES))}.\n"
        f"Valid anchors: {anchors}, hero_prop, prop_deck, prop_roof, prop_side.\n"
        f"Custom 3D assets available: {custom_ids}.{forged_notes}\n"
        "Return ONLY a JSON EpisodePatch modifying ONLY the exact shots needed to satisfy EVERY part of the user's request:\n"
        '{"hero_prop": null, "camera_scale": null, "visual_theme": null, "lighting": null, "world_config": null, '
        '"shot_patches": [{"id": "s01", "hide_hero_prop": true, "prop_state": "hook_idle"}]}\n'
        "CRITICAL DIRECTING RULES:\n"
        "1. STRICT SURGICAL SCOPE: Touch ONLY the shots directly affected by the user's request. Leave all other shots completely omitted from `shot_patches`!\n"
        "2. HIDING / STAGING HERO PROPS BY NARRATION:\n"
        "   - Set `hide_hero_prop: true` on any shot where the hero_prop should NOT appear on screen yet.\n"
        "   - Set `hide_hero_prop: false` once the narration introduces it.\n"
        "   - Prop state progression controls visible sub-parts (e.g. for `eiffel_scrap_contract`: `hook_idle`=empty table, `action_build`=forged document+wax seal ONLY, `tension_peak`=adds closed briefcase, `twist_reveal`/`mechanism_closeup`=opens briefcase + cash + BRIBE reveal!).\n"
        "   - Match EVERY shot's `hide_hero_prop` and `prop_state` strictly to what that shot's `TEXT` is actually talking about!\n"
        "3. NON-ABRUPT ENDINGS: If user says the ending feels abrupt, polish the final 1-2 shots' `text` (give a punchy, complete closing line), add `beat_pause_ms: 400`, strong closing `shot_type`/`sfx` (e.g. `rimshot` or `ding_idea`), and keep total episode words between 145 and 220.\n"
        "4. CUSTOM 3D ASSETS: To add/place a custom asset on specific shots, set `extra_props: [{\"asset_id\": \"custom_...\", \"pos\": [x,0,-1.5], \"scale\": 1.0, \"rot_y\": 0}]` (and `hide_hero_prop: true` if replacing the hero_prop on that shot).\n"
        "5. REMOVING RIGS: Set `clear_rig: true` on that shot.\n"
        "6. CAMERA ALIASES: Map dolly_in/zoom_in -> `closeup_prop_action`, zoom_out -> `medium_action`."
    )
    user_prompt = (
        f"EPISODE: {ep_dict.get('title','')} | hero_prop={ep_dict.get('hero_prop')} | camera_scale={ep_dict.get('camera_scale',1.0)}\n"
        f"ALL SHOTS (full narration text):\n" + "\n".join(shot_lines) + "\n\n"
        f"USER FEEDBACK (obey EVERY detail faithfully):\n{suggestion}"
    )

    patch, meta = llm_router.generate_validated_json(
        system_prompt=sys_prompt,
        user_prompt=user_prompt,
        model_cls=EpisodePatch,
        force_provider=provider,
        force_model=model,
        temperature=0.25,
        max_tokens=3072,
    )

    merged = copy.deepcopy(ep_dict)
    if patch.hero_prop:
        merged["hero_prop"] = patch.hero_prop
    if patch.camera_scale is not None:
        merged["camera_scale"] = max(0.6, min(2.4, float(patch.camera_scale)))
    if patch.visual_theme:
        merged["visual_theme"] = patch.visual_theme
    if patch.lighting:
        merged["lighting"] = patch.lighting
    if patch.world_config:
        wc = dict(merged.get("world_config") or {})
        wc.update({k: v for k, v in patch.world_config.items() if v is not None})
        merged["world_config"] = wc

    shot_map = {s["id"]: s for s in merged.get("shots", [])}
    diff_notes: list[str] = []
    for sp in patch.shot_patches:
        s = shot_map.get(sp.id)
        if not s:
            continue
        changed_fields: list[str] = []
        if sp.shot_type:
            s["shot_type"] = _coerce_shot_type(sp.shot_type)
            changed_fields.append(f"shot_type={s['shot_type']}")
        if sp.target_id:
            s["target_id"] = sp.target_id
            changed_fields.append(f"tgt={sp.target_id}")
        if sp.camera_scale is not None:
            s["camera_scale"] = max(0.6, min(2.4, float(sp.camera_scale)))
            changed_fields.append(f"cam={s['camera_scale']}")
        if sp.lighting_override is not None:
            s["lighting_override"] = sp.lighting_override
            changed_fields.append(f"light={sp.lighting_override}")
        if sp.arena_id is not None:
            if sp.arena_id.strip():
                s["arena_id"] = sp.arena_id.strip()
                changed_fields.append(f"arena={s['arena_id']}")
            else:
                s.pop("arena_id", None)
        if sp.prop_state is not None:
            s["prop_state"] = sp.prop_state
            changed_fields.append(f"prop_state={sp.prop_state}")
        if sp.hide_hero_prop is not None:
            if sp.hide_hero_prop:
                s["hide_hero_prop"] = True
            else:
                s.pop("hide_hero_prop", None)
            changed_fields.append(f"hide_hero_prop={sp.hide_hero_prop}")
        if sp.scene_mode is not None:
            s["scene_mode"] = sp.scene_mode
            changed_fields.append(f"scene_mode={sp.scene_mode}")
        if sp.sfx is not None:
            s["sfx"] = sp.sfx
            changed_fields.append(f"sfx={sp.sfx}")
        if sp.beat_pause_ms is not None:
            s["beat_pause_ms"] = max(0, min(900, int(sp.beat_pause_ms)))
            changed_fields.append(f"pause={s['beat_pause_ms']}ms")
        if sp.voice is not None:
            s["voice"] = sp.voice
            changed_fields.append(f"voice={sp.voice}")
        if sp.speaker_id is not None:
            s["speaker_id"] = sp.speaker_id
        if sp.text is not None:
            s["text"] = sp.text
            changed_fields.append("text_updated")
        if sp.clear_rig:
            s["rig"] = None
            changed_fields.append("rig=None")
        elif sp.rig is not None:
            s["rig"] = sp.rig
            changed_fields.append(f"rig={sp.rig.get('type')}")
        if sp.extra_props is not None:
            cleaned_ep = []
            for p in sp.extra_props:
                aid = str(p.get("asset_id") or "").strip()
                if not aid:
                    continue
                pos = p.get("pos") or [0.0, 0.0, -1.5]
                if not isinstance(pos, list) or len(pos) != 3:
                    pos = [0.0, 0.0, -1.5]
                cleaned_ep.append({
                    "asset_id": aid,
                    "pos": [float(pos[0]), float(pos[1]), float(pos[2])],
                    "scale": float(p.get("scale", 1.0)),
                    "rot_y": float(p.get("rot_y", 0.0)),
                })
            s["extra_props"] = cleaned_ep
            changed_fields.append(f"extra_props={[p['asset_id'] for p in cleaned_ep]}")
        if sp.actors is not None:
            s["actors"] = sp.actors
            changed_fields.append("actors_updated")
        if changed_fields:
            diff_notes.append(f"{sp.id}({', '.join(changed_fields)})")
    if diff_notes:
        log_line("Remake diff: " + " | ".join(diff_notes[:12]))

    # Re-validate through Pydantic + guardrails so output is 100% schema-safe
    gen_input = {
        "seed_id": merged.get("seed_id"),
        "title": merged.get("title", ""),
        "premise_summary": merged.get("premise_summary") or merged.get("title", "Viral animated short"),
        "punchline_summary": merged.get("punchline_summary") or merged.get("shots", [{}])[-1].get("text", "Unexpected twist"),
        "pillar": merged.get("pillar", "loophole"),
        "world": merged["world"],
        "visual_theme": merged.get("visual_theme", "red_canyon_day"),
        "hero_prop": merged.get("hero_prop", "generic_artifact"),
        "world_config": merged.get("world_config", {}),
        "lighting": merged.get("lighting", "day"),
        "camera_scale": merged.get("camera_scale", 1.0),
        "music_track": merged.get("music_track", "loophole_heist"),
        "language": merged.get("language", "en"),
        "subtitle_mode": merged.get("subtitle_mode", "hinglish" if merged.get("language") == "hi" else "en"),
        "cast": merged.get("cast", []),
        "shots": [
            {k: v for k, v in s.items() if k not in ("words", "start_frame", "end_frame")}
            for s in merged.get("shots", [])
        ],
        "metadata": merged.get("metadata", {}),
    }
    gen = gb.GeneratedEpisode.model_validate(gen_input)
    rebuilt = gb.build_episode_json(gen, ep_dict["episode_id"])
    rebuilt.pop("_history_meta", None)

    # CRITICAL: Preserve real audio-locked TTS timings from ep_dict whenever shot texts didn't change,
    # so build_episode_json()'s placeholder frame estimates never desync visuals from audio!
    old_shots_by_id = {s["id"]: s for s in ep_dict.get("shots") or [] if "id" in s}
    all_texts_unchanged = (
        len(rebuilt.get("shots") or []) == len(ep_dict.get("shots") or [])
        and all(
            s["id"] in old_shots_by_id
            and str(s.get("text", "")).strip() == str(old_shots_by_id[s["id"]].get("text", "")).strip()
            for s in rebuilt.get("shots") or []
        )
    )
    if all_texts_unchanged and _has_synced_word_timings(ep_dict):
        rebuilt["duration_frames"] = ep_dict["duration_frames"]
        if ep_dict.get("audio_file"):
            rebuilt["audio_file"] = ep_dict["audio_file"]
        for s in rebuilt.get("shots") or []:
            old_s = old_shots_by_id[s["id"]]
            s["start_frame"] = old_s["start_frame"]
            s["end_frame"] = old_s["end_frame"]
            if old_s.get("words"):
                s["words"] = copy.deepcopy(old_s["words"])

    log_line(f"AI patch remake succeeded via {meta['provider']} ({meta['model']}, {meta.get('tokens', 0)} tok, {len(patch.shot_patches)} shots patched)")
    return rebuilt


def smart_create_story_worker(
    prompt_text: str,
    auto_forge: bool = True,
    render_now: bool = True,
    provider: str = "",
    model: str = "",
    language: str = "en",
    subtitle_mode: str = "en",
) -> None:
    """Create a complete new story from any plain-English prompt using .env LLM + Live Catalog + Auto-Forge 3D Assets."""
    try:
        load_dotenv(ROOT / ".env", override=True)
        import llm_router

        env = build_env()
        ts_slug = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y%m%d_%H%M")
        batch_name = f"smart_{ts_slug}"
        ep_id = f"ep_{ts_slug}_01"
        work_dir = TMP_DIR / batch_name
        out_dir = OUT_DIR / batch_name
        work_dir.mkdir(parents=True, exist_ok=True)
        out_dir.mkdir(parents=True, exist_ok=True)

        forged_hint = ""
        plan: dict[str, Any] = {}
        if auto_forge:
            with JOB_LOCK:
                JOB_STATE["progress"] = "Planning assets & forging any missing 3D props..."
            log_line(f"[Smart Director] Analyzing prompt for existing & missing 3D assets...")
            plan, forged = asset_builder.ensure_missing_assets_for_request(
                prompt_text,
                current_episode=None,
                provider=provider,
                model=model,
                log_fn=log_line,
            )
            if forged:
                forged_hint = f"\nNEWLY FORGED 3D ASSETS AVAILABLE NOW: {', '.join(b['id'] for b in forged)} — feature them as `hero_prop` or per-shot `extra_props`!"
            if plan.get("recommended_world"):
                forged_hint += f"\nRECOMMENDED WORLD: {plan['recommended_world']} | submode: {plan.get('recommended_submode')} | hero_prop: {plan.get('recommended_hero_prop')}"

        with JOB_LOCK:
            JOB_STATE["progress"] = "Writing full 22–26 shot viral script with Live Asset Catalog..."
        live_catalog = asset_builder.format_catalog_for_llm()
        lang_hint = ""
        if language == "hi":
            lang_hint = (
                "\n\nLANGUAGE & SUBTITLE MODE (HINDI + HINGLISH):\n"
                "- Set episode `language: \"hi\"` and `subtitle_mode: \"hinglish\"`.\n"
                "- Write every shot's spoken `text` in funny, punchy conversational Indian Hinglish (Devanagari + natural English words Indians actually use like train, ticket, court, police, boss, hotel, plan, trap, viral — NEVER stiff pure-Hindi, 155–210 words total) for Hindi TTS.\n"
                "- Write every shot's `subtitle_text` in clean, easy-to-read Romanized Hinglish (e.g. \"1925 mein is bande ne Eiffel Tower hi bech diya!\") matching the exact meaning & word count of `text`!"
            )
        sys_prompt = (
            "You are the Smart Viral Shorts Writer & 3D Director for Fiblets.\n"
            "Turn the user's story prompt into a hilarious, fast-paced 22–26 shot (155–210 words) animated 9:16 vertical Short JSON.\n"
            "Make MAXIMUM use of the exact matching world, world_config sub-mode, visual_theme, built-in or forged `custom_*` hero_prop, "
            "and per-shot `extra_props` (`[{\"asset_id\": \"custom_...\", \"pos\": [x, 0, -1.6], \"scale\": 1.0, \"rot_y\": 0}]`) so EVERY visual matches the narration!\n\n"
            + live_catalog
            + forged_hint
            + lang_hint
            + "\n\n"
            + gb.build_json_schema_instructions()
        )
        user_prompt = f"CREATE THIS STORY:\n{prompt_text}"
        gen, meta = llm_router.generate_validated_json(
            system_prompt=sys_prompt,
            user_prompt=user_prompt,
            model_cls=gb.GeneratedEpisode,
            force_provider=provider,
            force_model=model,
            temperature=0.65,
            max_tokens=6000,
        )
        ep_json = gb.build_episode_json(gen, ep_id)
        ep_json.pop("_history_meta", None)
        log_line(f"[Smart Director] Script generated via {meta['provider']} ({meta['model']}): '{ep_json['title']}' ({len(ep_json['shots'])} shots, hero_prop={ep_json.get('hero_prop')})")

        work_json = work_dir / f"{ep_id}.json"
        out_json = out_dir / f"{ep_id}.json"
        work_json.write_text(json.dumps(ep_json, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        out_json.write_text(json.dumps(ep_json, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

        if render_now:
            out_mp4 = out_dir / f"{ep_id}.mp4"
            render_single_episode(work_json, out_mp4, env, skip_tts=False)
            out_json.write_text(work_json.read_text(encoding="utf-8"), encoding="utf-8")
            with JOB_LOCK:
                JOB_STATE["progress"] = f"Done! Created & rendered '{ep_json['title']}' in {batch_name}"
        else:
            with JOB_LOCK:
                JOB_STATE["progress"] = f"Done! Script created in {batch_name} (ready to preview/render)"
    except Exception as exc:
        log_line(f"SMART CREATE ERROR: {exc}")
        with JOB_LOCK:
            JOB_STATE["last_error"] = str(exc)
            JOB_STATE["progress"] = f"Smart Create failed: {exc}"
    finally:
        with JOB_LOCK:
            JOB_STATE["running"] = False


def convert_episode_to_hindi_worker(
    batch_name: str,
    episode_id: str,
    provider: str = "",
    model: str = "",
) -> None:
    """Translate an existing English episode's narration & metadata into Hindi + Hinglish subtitles,
    keeping all 3D worlds, arenas, props, actors, camera moves, and SFX 100% intact, then render MP4."""
    try:
        import copy
        from pydantic import BaseModel, Field

        load_dotenv(ROOT / ".env", override=True)
        import llm_router

        env = build_env()
        src_json = (OUT_DIR / batch_name / f"{episode_id}.json") if batch_name else None
        if not src_json or not src_json.exists():
            for search_root in (OUT_DIR, TMP_DIR, ROOT / "state"):
                found = sorted(search_root.rglob(f"{episode_id}.json"), reverse=True)
                if found:
                    src_json = found[0]
                    break
        if not src_json or not src_json.exists():
            raise FileNotFoundError(f"Episode JSON not found locally for {episode_id} in out/, tmp/, or state/.")

        ep = json.loads(src_json.read_text(encoding="utf-8"))
        shots = ep.get("shots") or []

        class HindiShot(BaseModel):
            id: str
            text: str
            subtitle_text: str

        class HindiPack(BaseModel):
            title: str
            youtube_title: str
            description: str
            shots: list[HindiShot] = Field(default_factory=list)

        shot_lines = "\n".join(f"{s['id']}: {s.get('text', '')}" for s in shots)
        sys_prompt = (
            "You are a witty, fast-paced viral Indian Hindi Shorts comedy writer (Fiblets Kisse).\n"
            "Rewrite/adapt every shot's line into hilarious, punchy conversational Indian Hinglish:\n"
            "1) `text`: Funny, energetic Devanagari Hindi for Hindi TTS — KEEP common English words Indians naturally say (e.g. train, ticket, court, police, boss, manager, camera, hotel, plan, trap, shocked, viral, engineer) instead of stiff shuddh-Hindi words!\n"
            "2) `subtitle_text`: Clean, easy-to-read Romanized Hinglish (e.g. '1925 mein is bande ne Eiffel Tower hi bech diya!') matching the exact beat.\n"
            "Keep word counts tight so pacing stays fast and funny. Also adapt `title`, `youtube_title` (#Shorts), and `description`.\n"
            "Return ONLY valid JSON matching: {title, youtube_title, description, shots: [{id, text, subtitle_text}]}."
        )
        user_prompt = f"TITLE: {ep.get('title', '')}\nYOUTUBE_TITLE: {(ep.get('metadata') or {}).get('youtube_title', '')}\n\nSHOTS:\n{shot_lines}"

        with JOB_LOCK:
            JOB_STATE["progress"] = f"Adapting {episode_id} into funny Hindi + Hinglish..."
        pack, meta = llm_router.generate_validated_json(
            system_prompt=sys_prompt,
            user_prompt=user_prompt,
            model_cls=HindiPack,
            force_provider=provider,
            force_model=model,
            temperature=0.45,
            max_tokens=4096,
        )

        hi_ep = copy.deepcopy(ep)
        hi_ep_id = episode_id if (episode_id.endswith("_hi") or ep.get("language") == "hi") else f"{episode_id}_hi"
        hi_ep["episode_id"] = hi_ep_id
        hi_ep["language"] = "hi"
        hi_ep["subtitle_mode"] = "hinglish"
        hi_ep["title"] = pack.title
        _shuffle_female_outfits(hi_ep)
        hi_meta = dict(hi_ep.get("metadata") or {})
        hi_meta["youtube_title"] = pack.youtube_title
        hi_meta["description"] = pack.description
        hi_ep["metadata"] = hi_meta

        by_id = {hs.id: hs for hs in pack.shots}
        for s in hi_ep.get("shots") or []:
            hs = by_id.get(s["id"])
            if hs:
                s["text"] = hs.text
                s["subtitle_text"] = hs.subtitle_text
                s["words"] = []

        ts_slug = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y%m%d_%H%M")
        hi_batch = f"hindi_{ts_slug}"
        work_dir = TMP_DIR / hi_batch
        out_dir = OUT_DIR / hi_batch
        work_dir.mkdir(parents=True, exist_ok=True)
        out_dir.mkdir(parents=True, exist_ok=True)

        work_json = work_dir / f"{hi_ep_id}.json"
        out_json = out_dir / f"{hi_ep_id}.json"
        out_mp4 = out_dir / f"{hi_ep_id}.mp4"
        work_json.write_text(json.dumps(hi_ep, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

        log_line(f"Hindi adaptation ready via {meta['provider']} ({meta['model']}) -> rendering {hi_batch}/{hi_ep_id}.mp4")
        qa = render_single_episode(work_json, out_mp4, env, skip_tts=False)
        shutil.copy2(work_json, out_json)
        generate_director_suggestions(out_json, use_ai=False)

        with JOB_LOCK:
            JOB_STATE["progress"] = f"Hindi video ready: {hi_batch}/{hi_ep_id}.mp4 (QA {qa.get('score', 0)}/100)"
        log_line(f"1-Click Hindi Video complete: out/{hi_batch}/{hi_ep_id}.mp4")
    except Exception as exc:
        with JOB_LOCK:
            JOB_STATE["last_error"] = str(exc)
            JOB_STATE["progress"] = f"Hindi conversion failed: {exc}"
        log_line(f"HINDI ERROR: {exc}")
    finally:
        JOB_CANCEL_EVENT.clear()
        with JOB_LOCK:
            JOB_STATE["running"] = False


def remake_worker(
    batch_name: str,
    episode_id: str,
    suggestion: str,
    shots_patch: Optional[list[dict[str, Any]]],
    provider: str = "",
    model: str = "",
    mode: str = "rewrite",
    camera_scale: Optional[float] = None,
) -> None:
    try:
        env = build_env()
        batch_out = OUT_DIR / batch_name
        ep_json_path = batch_out / f"{episode_id}.json"
        if not ep_json_path.exists():
            raise FileNotFoundError(f"Episode JSON not found: {ep_json_path}")

        import copy
        old_ep = json.loads(ep_json_path.read_text(encoding="utf-8"))
        orig_ep = copy.deepcopy(old_ep)
        old_audio_fp = _episode_audio_fingerprint(old_ep)
        old_seed_id = old_ep.get("seed_id")

        if camera_scale is not None and not suggestion.strip() and not shots_patch and mode != "swap":
            with JOB_LOCK:
                JOB_STATE["progress"] = f"Setting camera scale to {camera_scale}x for {episode_id}..."
            old_ep["camera_scale"] = max(0.6, min(2.2, float(camera_scale)))
            new_ep = old_ep
        elif mode == "swap":
            with JOB_LOCK:
                JOB_STATE["progress"] = f"Swapping {episode_id} to a fresh unused Story Vault idea..."
            seeds = load_seeds()
            unused = [s for s in seeds if s.get("status") == "unused" and s.get("id") != old_seed_id]
            if not unused:
                raise RuntimeError("No unused seeds left in state/seeds.json. Brainstorm +10 Fresh Ideas first!")
            next_seed = unused[0]
            new_ep = gb.generate_single_episode_from_seed(
                next_seed,
                force_provider=provider,
                force_model=model,
                extra_instruction=suggestion.strip(),
                ep_id=episode_id,
                mark_scripted=True,
            )
            if old_seed_id:
                gb.update_seed_status(str(old_seed_id), "unused")
        elif shots_patch:
            with JOB_LOCK:
                JOB_STATE["progress"] = f"Applying direct shot edits to {episode_id}..."
            for patch in shots_patch:
                sid = patch.get("id")
                for s in old_ep["shots"]:
                    if s["id"] == sid:
                        for k in ("shot_type", "target_id", "secondary_target_id", "arena_id", "lighting_override", "text"):
                            if k in patch:
                                if patch[k] in ("", None) and k in ("secondary_target_id", "arena_id", "lighting_override"):
                                    s.pop(k, None)
                                else:
                                    s[k] = patch[k]
            new_ep = old_ep
        elif suggestion.strip():
            with JOB_LOCK:
                JOB_STATE["progress"] = f"Applying AI Director feedback to {episode_id}..."
            log_line(f"AI Remake suggestion for {episode_id}: {suggestion.strip()}")
            new_ep = apply_ai_remake(old_ep, suggestion.strip(), provider=provider, model=model)
        else:
            raise ValueError("Provide either a suggestion or shot edits to remake.")

        ep_json_path.write_text(json.dumps(new_ep, indent=2) + "\n", encoding="utf-8")
        new_audio_fp = _episode_audio_fingerprint(new_ep)
        remake_hash_file = TMP_DIR / f"remake_{episode_id}" / f"{episode_id}_mix.hash"
        cached_fp = remake_hash_file.read_text(encoding="utf-8").strip() if remake_hash_file.exists() else ""
        needs_tts = (
            (mode == "swap")
            or (old_audio_fp != new_audio_fp)
            or (cached_fp != new_audio_fp)
            or (not _has_synced_word_timings(new_ep))
        )

        work_dir = TMP_DIR / f"remake_{episode_id}"
        work_dir.mkdir(parents=True, exist_ok=True)
        work_json = work_dir / f"{episode_id}.json"
        work_json.write_text(json.dumps(new_ep, indent=2) + "\n", encoding="utf-8")

        out_mp4 = batch_out / f"{episode_id}.mp4"
        global_changed, changed_ids, frame_ranges = _diff_episode_changes(orig_ep, new_ep)
        total_frames = int(new_ep.get("duration_frames") or 0)
        changed_frames = sum((ef - sf + 1) for sf, ef in frame_ranges)
        use_partial = (
            (not needs_tts)
            and (not global_changed)
            and out_mp4.exists()
            and bool(frame_ranges)
            and total_frames > 0
            and changed_frames <= int(total_frames * 0.65)
        )

        qa: dict[str, Any]
        if use_partial:
            log_line(
                f"Surgical partial re-render for {episode_id}: {len(changed_ids)} shot(s) "
                f"({changed_frames}/{total_frames} frames = {round(100*changed_frames/total_frames)}%), keeping untouched shots intact!"
            )
            try:
                qa = render_partial_shots(work_json, out_mp4, out_mp4, frame_ranges, changed_ids, env)
            except Exception as part_err:
                log_line(f"Partial splice fallback to full render ({part_err})")
                qa = render_single_episode(work_json, out_mp4, env, skip_tts=not needs_tts)
        else:
            qa = render_single_episode(work_json, out_mp4, env, skip_tts=not needs_tts)
        shutil.copy2(work_json, ep_json_path)
        if qa.get("passed") and new_ep.get("seed_id"):
            gb.update_seed_status(str(new_ep["seed_id"]), "rendered", episode_id=episode_id)
        try:
            generate_director_suggestions(ep_json_path, use_ai=False)
        except Exception as sug_err:
            log_line(f"Suggestions refresh warning for {episode_id}: {sug_err}")

        with JOB_LOCK:
            JOB_STATE["progress"] = f"Remake complete for {episode_id}!"
        log_line(f"Remake finished: out/{batch_name}/{episode_id}.mp4")
    except Exception as exc:
        with JOB_LOCK:
            JOB_STATE["last_error"] = str(exc)
            JOB_STATE["progress"] = f"Remake failed: {exc}"
        log_line(f"REMAKE ERROR: {exc}")
    finally:
        with JOB_LOCK:
            JOB_STATE["running"] = False


def _merge_queue_dicts(remote_q: dict[str, Any], local_q: dict[str, Any]) -> dict[str, Any]:
    """Merge remote and local queue.json items without losing remote 'published' statuses or local queued items."""
    by_id: dict[str, dict[str, Any]] = {}
    for it in remote_q.get("items", []):
        eid = it.get("episode_id")
        if eid:
            by_id[eid] = dict(it)
    for it in local_q.get("items", []):
        eid = it.get("episode_id")
        if not eid:
            continue
        if eid in by_id:
            rem_it = by_id[eid]
            merged = dict(it)
            for plat in ("youtube", "instagram", "facebook"):
                rem_p = rem_it.get(plat) or {}
                loc_p = merged.get(plat) or {}
                if rem_p.get("status") == "published" or loc_p.get("status") == "published":
                    merged[plat] = rem_p if rem_p.get("status") == "published" else loc_p
            by_id[eid] = merged
        else:
            by_id[eid] = dict(it)
    items = sorted(by_id.values(), key=lambda x: (str(x.get("publish_date", "")), str(x.get("episode_id", ""))))
    return {"items": items}


def pull_remote_main_safe(env: dict[str, str]) -> None:
    """Pull latest origin/main cleanly while preserving uncommitted code edits and merging state/queue.json."""
    run_cmd_stream(["git", "fetch", "origin", "main"], env, "git fetch origin main")
    behind = int(subprocess.check_output(["git", "rev-list", "--count", "HEAD..origin/main"], cwd=str(ROOT), text=True).strip() or "0")
    if behind == 0:
        return

    state_backups: dict[str, bytes] = {}
    for rel in ("state/queue.json", "state/history.json", "state/seeds.json"):
        fp = ROOT / rel
        if fp.exists():
            state_backups[rel] = fp.read_bytes()

    rem_files = subprocess.check_output(["git", "diff", "--name-only", "HEAD..origin/main"], cwd=str(ROOT), text=True).splitlines()
    reb = subprocess.run(["git", "pull", "--rebase", "--autostash", "origin", "main"], cwd=str(ROOT), env=env, capture_output=True, text=True)
    if reb.returncode != 0:
        subprocess.run(["git", "rebase", "--abort"], cwd=str(ROOT), env=env, capture_output=True, text=True)
        subprocess.run(["git", "reset", "--mixed", "origin/main"], cwd=str(ROOT), env=env, check=True, capture_output=True, text=True)
        for rf in rem_files:
            if not rf.startswith("state/"):
                subprocess.run(["git", "checkout", "HEAD", "--", rf], cwd=str(ROOT), env=env, check=False, capture_output=True, text=True)

    if "state/queue.json" in state_backups:
        try:
            rem_q = json.loads(subprocess.check_output(["git", "show", "origin/main:state/queue.json"], cwd=str(ROOT), text=True))
            loc_q = json.loads(state_backups["state/queue.json"].decode("utf-8"))
            (ROOT / "state" / "queue.json").write_text(json.dumps(_merge_queue_dicts(rem_q, loc_q), indent=2) + "\n", encoding="utf-8")
        except Exception:
            (ROOT / "state" / "queue.json").write_bytes(state_backups["state/queue.json"])
    for rel in ("state/history.json", "state/seeds.json"):
        if rel in state_backups:
            (ROOT / rel).write_bytes(state_backups[rel])


def sync_and_push_state(state_files: list[str], commit_msg: str, env: dict[str, str]) -> None:
    """Stage only state JSON files, sync with origin/main safely, commit if changed, and push cleanly."""
    pull_remote_main_safe(env)
    existing = [f for f in state_files if (ROOT / f).exists()]
    if existing:
        run_cmd_stream(["git", "add", *existing], env, "git add state/")
    diff_chk = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=str(ROOT), env=env)
    if diff_chk.returncode != 0:
        run_cmd_stream(["git", "commit", "-m", commit_msg], env, "git commit state/")
    ahead = int(subprocess.check_output(["git", "rev-list", "--count", "origin/main..HEAD"], cwd=str(ROOT), text=True).strip() or "0")
    if ahead > 0:
        run_cmd_stream(["git", "push", "origin", "main"], env, "git push origin main")


def _is_hindi_ep(ep_id: str, jpath: Path | None = None) -> bool:
    if ep_id.endswith("_hi") or ep_id.endswith("_hindi"):
        return True
    if jpath and jpath.is_file():
        try:
            data = json.loads(jpath.read_text(encoding="utf-8"))
            if str(data.get("language") or "").lower().startswith("hi"):
                return True
            if str(data.get("subtitle_mode") or "").lower() == "hinglish":
                return True
        except Exception:
            pass
    return False


def publish_batch_to_github(batch_name: str, env: dict[str, str]) -> str:
    batch_out = OUT_DIR / batch_name
    mp4s = sorted(batch_out.glob("*.mp4"))
    if not mp4s:
        raise RuntimeError(f"No MP4s found in out/{batch_name}")
    hindi_eps = [m.stem for m in mp4s if _is_hindi_ep(m.stem, batch_out / f"{m.stem}.json")]
    if hindi_eps:
        raise RuntimeError(f"Fiblets only accepts English videos. Hindi reel(s) blocked: {', '.join(hindi_eps)}. Use 'Upload to Kisse' instead.")

    tag = f"batch-{datetime.now(ZoneInfo('Asia/Kolkata')).strftime('%Y-%m-%d-%H%M')}"
    with JOB_LOCK:
        JOB_STATE["progress"] = f"Uploading {len(mp4s)} MP4(s) to GitHub Release {tag}..."

    run_cmd_stream(
        ["gh", "release", "create", tag, *[str(p) for p in mp4s], "--title", f"Batch {tag}", "--notes", "Uploaded from fiblets Studio"],
        env,
        f"gh release create {tag}",
    )
    assets_json = TMP_DIR / f"assets_{tag}.json"
    assets_raw = subprocess.check_output(["gh", "release", "view", tag, "--json", "assets"], cwd=str(ROOT), env=env, text=True)
    assets_json.write_text(assets_raw, encoding="utf-8")

    # Build manifest from batch JSONs
    ep_entries = []
    passed_ids = []
    for mp4 in mp4s:
        ep_id = mp4.stem
        jpath = batch_out / f"{ep_id}.json"
        if jpath.exists():
            jdata = json.loads(jpath.read_text(encoding="utf-8"))
            ep_entries.append({
                "episode_id": ep_id,
                "json_path": str(jpath),
                "title": jdata.get("title", ep_id),
                "world": jdata.get("world", ""),
                "cast": [c["id"] for c in jdata.get("cast", [])],
                "premise_summary": jdata.get("title", ""),
                "punchline_summary": jdata.get("shots", [{}])[-1].get("text", ""),
                "topic_category": jdata.get("pillar", "heist_loophole"),
            })
            passed_ids.append(ep_id)

    manifest_path = TMP_DIR / f"manifest_{tag}.json"
    manifest_path.write_text(json.dumps({"episodes": ep_entries}, indent=2), encoding="utf-8")
    pull_remote_main_safe(env)

    run_cmd_stream(
        [
            PYTHON_BIN,
            str(ROOT / "scripts" / "update_queue_state.py"),
            "--manifest",
            str(manifest_path),
            "--release-tag",
            tag,
            "--assets-json",
            str(assets_json),
            "--passed-ids",
            *passed_ids,
        ],
        env,
        "update_queue_state.py",
    )
    sync_and_push_state(["state/queue.json", "state/history.json", "state/seeds.json"], f"chore: queue {len(passed_ids)} episodes ({tag})", env)
    assets_json.unlink(missing_ok=True)
    manifest_path.unlink(missing_ok=True)
    return tag


def build_heuristic_suggestions(ep: dict[str, Any]) -> list[dict[str, str]]:
    """Fast deterministic Director analysis checking pacing, camera variety, rigs, lighting & gags."""
    shots = ep.get("shots", [])
    fps = int(ep.get("fps", 30))
    out: list[dict[str, str]] = []
    if not shots:
        return out

    # 1. Long hold check (> 3.2s)
    long_shots = [s for s in shots if (s.get("end_frame", 0) - s.get("start_frame", 0)) / fps > 3.2]
    if long_shots:
        s = long_shots[0]
        dur = round((s["end_frame"] - s["start_frame"]) / fps, 1)
        out.append({
            "category": "Pacing",
            "title": f"Tighten {s['id']} ({dur}s hold)",
            "reason": f"{s['id']} holds for {dur}s (above 3.0s Ricks Clips target). Trimming or switching to lateral_track keeps momentum sharp.",
            "prompt": f"Tighten the narration on {s['id']} by 3-4 words and switch its camera shot_type to lateral_track or whip_pan for faster pacing.",
        })

    # 2. Camera diversity check
    used_cams = {s.get("shot_type") for s in shots}
    if "whip_pan" not in used_cams and len(shots) >= 6:
        out.append({
            "category": "Camera",
            "title": "Add a connected Whip-Pan transition",
            "reason": "No whip_pan is used yet. Adding one between two reacting characters connects the scene spatially.",
            "prompt": f"Change {shots[min(5, len(shots)-1)]['id']} to shot_type='whip_pan' panning smoothly between the two active characters.",
        })
    if "crane_cutaway" not in used_cams:
        out.append({
            "category": "Camera",
            "title": "Add a sweeping Crane Cutaway reveal",
            "reason": "A crane_cutaway arc in Act 2 or Act 5 dramatically elevates production scale.",
            "prompt": f"Upgrade {shots[min(4, len(shots)-1)]['id']} to shot_type='crane_cutaway' targeting world_cutaway for a sweeping reveal.",
        })

    # 3. Cartoon Gag FX check
    used_gags = {a.get("gag_fx", "none") for s in shots for a in s.get("actors", [])}
    if "anger_purple" not in used_gags and "eye_glint" not in used_gags:
        act4 = next((s for s in shots if s.get("act") == 4 and s.get("actors")), shots[-2])
        out.append({
            "category": "Visual FX",
            "title": f"Boost comedic reaction in {act4['id']}",
            "reason": "Adding anger_purple (purple face + twin steam clouds) or eye_glint creates a viral pause-worthy reaction beat.",
            "prompt": f"On {act4['id']}, add gag_fx='anger_purple' on the frustrated character and switch to closeup_head for maximum comedic impact.",
        })

    # 4. Lighting contrast check
    used_lights = {s.get("lighting_override") for s in shots if s.get("lighting_override")}
    if "golden" not in used_lights:
        out.append({
            "category": "Lighting",
            "title": "Warm Golden-Hour Climax in Act 5",
            "reason": "Shifting Act 5 to golden lighting makes the payoff visually pop from earlier setup shots.",
            "prompt": "Set lighting_override='golden' on all Act 5 shots so the reveal and ending climax have warm cinematic contrast.",
        })

    # 4.5 Prop-state progression or diagram_card reveal check
    if not any(s.get("prop_state") for s in shots):
        out.append({
            "category": "Hero Prop",
            "title": "Sync Hero Prop states across Acts 1–5",
            "reason": "Shots omit prop_state, so the hero prop stays in a default loop instead of evolving with the story.",
            "prompt": "Assign prop_state across shots (hook_idle -> action_build -> tension_peak -> twist_reveal -> mechanism_closeup) so the hero prop animates in sync with each act.",
        })
    elif not any((s.get("rig") or {}).get("type") == "diagram_card" for s in shots):
        out.append({
            "category": "Visual FX",
            "title": "Add an Act 5 Diagram Card schematic",
            "reason": "A diagram_card rig in Act 5 gives viewers a crisp blueprint/airflow/comparison breakdown of the trick.",
            "prompt": "In Act 5, convert one explanation shot into a prop_rig shot with a matching diagram_card rig and actors=[].",
        })

    # 5. Always offer a punchy ending & hook polish option
    out.append({
        "category": "Story",
        "title": "Punch up Act 1 Hook & Final Line",
        "reason": "Sharpening the opening 3 seconds and final twist line boosts 3-second hold and rewatch rate.",
        "prompt": "Rewrite s01 to be an even punchier 10-word curiosity hook and sharpen the final shot's twist wording without lengthening duration.",
    })
    return out[:4]


def generate_director_suggestions(
    ep_json_path: Path,
    use_ai: bool = True,
    provider: str = "",
    model: str = "",
) -> list[dict[str, str]]:
    """Generate structured improvement suggestions for an episode and cache in <episode_id>.review.json."""
    ep = json.loads(ep_json_path.read_text(encoding="utf-8"))
    suggestions = build_heuristic_suggestions(ep)

    load_dotenv(ROOT / ".env", override=True)
    import llm_router

    if use_ai and llm_router.get_provider_configs():
        try:
            from pydantic import BaseModel, Field

            class SuggestionItem(BaseModel):
                category: str = Field(description="One of: Camera, Pacing, Visual FX, Lighting, Story")
                title: str = Field(max_length=64)
                reason: str = Field(max_length=180)
                prompt: str = Field(description="Exact concrete instruction to pass to the remake director", max_length=240)

            class ReviewList(BaseModel):
                suggestions: list[SuggestionItem] = Field(min_length=3, max_length=5)

            compact_shots = [
                {
                    "id": s["id"],
                    "act": s.get("act"),
                    "shot_type": s.get("shot_type"),
                    "target_id": s.get("target_id"),
                    "lighting": s.get("lighting_override"),
                    "rig": s.get("rig", {}).get("type") if s.get("rig") else None,
                    "sfx": s.get("sfx"),
                    "dur_s": round((s.get("end_frame", 0) - s.get("start_frame", 0)) / max(1, ep.get("fps", 30)), 2),
                    "text": s.get("text"),
                }
                for s in ep.get("shots", [])
            ]
            parsed, meta = llm_router.generate_validated_json(
                system_prompt=(
                    'Return STRICT JSON: {"suggestions":[{"category":"Camera|Pacing|Visual FX|Lighting|Story","title":"...","reason":"...","prompt":"..."}]} (3 to 5 items).\n'
                    + asset_builder.format_catalog_for_llm()
                ),
                user_prompt=(
                    f"Review this animated vertical Short (world={ep.get('world')}, hero_prop={ep.get('hero_prop')}, title={ep.get('title')}) "
                    "and return 4 high-impact, specific, actionable suggestions referencing exact shot IDs (s01..s24) and real engine assets/custom props:\n"
                    + json.dumps(compact_shots)
                ),
                model_cls=ReviewList,
                force_provider=provider,
                force_model=model,
                temperature=0.6,
                max_tokens=1600,
            )
            suggestions = [x.model_dump() for x in parsed.suggestions]
            log_line(f"Generated {len(suggestions)} AI Director suggestions via {meta['provider']} ({meta['model']}) for {ep.get('episode_id')}")
        except Exception as exc:
            log_line(f"AI suggestions fallback to heuristics ({exc})")

    review_path = ep_json_path.with_suffix(".review.json")
    review_path.write_text(json.dumps({"suggestions": suggestions}, indent=2) + "\n", encoding="utf-8")
    return suggestions


def cleanup_empty_batch_dirs() -> int:
    """Remove empty batch folders (no MP4s remaining) in out/ and empty dirs in tmp/."""
    removed = 0
    if OUT_DIR.exists():
        for d in list(OUT_DIR.iterdir()):
            if d.is_dir() and not any(d.glob("*.mp4")):
                shutil.rmtree(d, ignore_errors=True)
                removed += 1
    if TMP_DIR.exists():
        for d in list(TMP_DIR.iterdir()):
            if d.is_dir() and not any(p.name != ".DS_Store" for p in d.iterdir()):
                shutil.rmtree(d, ignore_errors=True)
                removed += 1
    return removed


def collect_batches(exclude_ids: set[str] | None = None) -> list[dict[str, Any]]:
    if not OUT_DIR.exists():
        return []
    skip = exclude_ids or set()
    batches = []
    for d in sorted(OUT_DIR.iterdir(), reverse=True):
        if not d.is_dir():
            continue
        videos = []
        for mp4 in sorted(d.glob("*.mp4")):
            ep_id = mp4.stem
            if ep_id in skip:
                continue
            jpath = d / f"{ep_id}.json"
            rpath = d / f"{ep_id}.review.json"
            qpath = d / f"{ep_id}_qa.json"
            ep_meta = json.loads(jpath.read_text(encoding="utf-8")) if jpath.exists() else None
            qa_meta = json.loads(qpath.read_text(encoding="utf-8")) if qpath.exists() else None
            if rpath.exists():
                sug = json.loads(rpath.read_text(encoding="utf-8")).get("suggestions", [])
            elif ep_meta:
                sug = build_heuristic_suggestions(ep_meta)
            else:
                sug = []
            videos.append({
                "episode_id": ep_id,
                "url": f"/videos/{d.name}/{mp4.name}?t={int(mp4.stat().st_mtime)}",
                "size_mb": round(mp4.stat().st_size / (1024 * 1024), 2),
                "has_json": jpath.exists(),
                "episode": ep_meta,
                "qa": qa_meta,
                "suggestions": sug,
            })
        if videos:
            batches.append({"batch": d.name, "videos": videos})
    return batches


CURATED_MODELS: dict[str, list[str]] = {
    "openrouter": [
        "openrouter/free",
        "google/gemma-4-31b-it:free",
        "google/gemma-4-26b-a4b-it:free",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "nvidia/nemotron-3.5-lightning:free",
    ],
    "groq": [
        "openai/gpt-oss-120b",
        "openai/gpt-oss-20b",
        "qwen/qwen3.8-27b",
    ],
    "nvidia": [
        "qwen/qwen4-35b-a3b",
    ],
    "deepseek": [
        "deepseek-chat",
        "deepseek-reasoner",
    ],
    "gemini": [
        "gemini-2.5-flash",
        "gemini-2.5-pro",
    ],
    "none": [
        "offline-engine",
    ],
    "ollama": [
        "gemma4:12b-mlx",
        "llama3.2",
        "qwen2.5:14b",
    ],
}

ENV_KEY_MAP: dict[str, str] = {
    "openrouter": "OPENROUTER_API_KEY",
    "groq": "GROQ_API_KEY",
    "nvidia": "NVIDIA_API_KEY",
    "deepseek": "DEEPSEEK_API_KEY",
    "gemini": "GEMINI_API_KEY",
    "ollama": "OLLAMA_MODEL",
}


def safe_resolve_under(base: Path, *parts: str) -> Path | None:
    base_resolved = base.resolve()
    target = base_resolved
    for part in parts:
        if not part or "/" in part or "\\" in part or part in (".", ".."):
            return None
        target = target / part
    resolved = target.resolve()
    if resolved == base_resolved or not str(resolved).startswith(str(base_resolved) + os.sep):
        return None
    return resolved


def load_seeds() -> list[dict[str, Any]]:
    return gb.load_seeds()


def save_seeds(seeds: list[dict[str, Any]]) -> None:
    gb.save_seeds(seeds)


_LAST_QUEUE_FETCH_TS = 0.0


def _sync_remote_queue_if_stale() -> None:
    global _LAST_QUEUE_FETCH_TS
    now = time.time()
    if now - _LAST_QUEUE_FETCH_TS < 30.0:
        return
    _LAST_QUEUE_FETCH_TS = now
    try:
        env = build_env()
        subprocess.run(["git", "fetch", "origin", "main", "--quiet"], cwd=str(ROOT), env=env, capture_output=True, timeout=6)
        rem_raw = subprocess.check_output(["git", "show", "origin/main:state/queue.json"], cwd=str(ROOT), env=env, text=True, timeout=2)
        rem_q = json.loads(rem_raw)
        loc_q = json.loads(QUEUE_PATH.read_text(encoding="utf-8")) if QUEUE_PATH.exists() else {"items": []}
        merged = _merge_queue_dicts(rem_q, loc_q)
        if merged != loc_q:
            QUEUE_PATH.parent.mkdir(parents=True, exist_ok=True)
            QUEUE_PATH.write_text(json.dumps(merged, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    except Exception:
        pass


def load_queue() -> dict[str, Any]:
    _sync_remote_queue_if_stale()
    if not QUEUE_PATH.exists():
        return {"items": []}
    try:
        data = json.loads(QUEUE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {"items": []}
    except Exception:
        return {"items": []}


def save_queue(queue: dict[str, Any]) -> None:
    QUEUE_PATH.parent.mkdir(parents=True, exist_ok=True)
    QUEUE_PATH.write_text(json.dumps(queue, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def update_env_keys(updates: dict[str, str]) -> None:
    lines = ENV_PATH.read_text(encoding="utf-8").splitlines() if ENV_PATH.exists() else []
    remaining = {k: v.strip() for k, v in updates.items() if k in ENV_KEY_MAP.values() and isinstance(v, str)}
    new_lines: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            new_lines.append(line)
            continue
        k = stripped.split("=", 1)[0].strip()
        if k in remaining:
            val = remaining.pop(k)
            if val:
                new_lines.append(f"{k}={val}")
        else:
            new_lines.append(line)
    for k, val in remaining.items():
        if val:
            new_lines.append(f"{k}={val}")
    ENV_PATH.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    load_dotenv(ENV_PATH, override=True)


class StudioHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args: Any) -> None:
        return  # Silence noisy HTTP access logs

    def send_json(self, data: Any, status: int = 200) -> None:
        raw = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path == "/" or path == "/index.html":
            html = STUDIO_HTML.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return

        if path.startswith("/voice_samples/"):
            fname = Path(path).name
            target = ROOT / "public" / "voice_samples" / fname
            if target.is_file():
                data = target.read_bytes()
                ctype = "text/html; charset=utf-8" if fname.endswith(".html") else "audio/mpeg"
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Accept-Ranges", "bytes")
                self.end_headers()
                self.wfile.write(data)
                return
            self.send_error(404, "Sample not found")
            return

        if path == "/api/state":
            load_dotenv(ROOT / ".env", override=True)
            import llm_router

            active_providers = list(llm_router.get_provider_configs().keys())
            _maybe_sync_remote_queues_async(30.0)
            queue = load_queue()
            q_items = queue.get("items", [])
            kisse_items = load_kisse_queue().get("items", [])
            uploaded_ids = {x.get("episode_id") for x in q_items if x.get("episode_id")} | {
                x.get("episode_id") for x in kisse_items if x.get("episode_id")
            }
            with JOB_LOCK:
                job_copy = dict(JOB_STATE)
                job_copy["logs"] = list(JOB_STATE["logs"])
            self.send_json({
                "has_gemini": len(active_providers) > 0,
                "active_providers": active_providers,
                "job": job_copy,
                "batches": collect_batches(uploaded_ids),
                "finalized": q_items,
                "queue_count": sum(1 for x in q_items if x.get("youtube", {}).get("status") == "queued"),
                "kisse_queue": kisse_items,
                "kisse_git": get_kisse_git_status(),
                "bundle_queue": _bundle_queue_snapshot(),
                "publish_time_ist": get_publish_time_ist(),
            })
            return

        if path == "/api/llm/config":
            load_dotenv(ENV_PATH, override=True)
            import llm_router

            configs = llm_router.get_provider_configs()
            providers_out = []
            for p_name, env_var in ENV_KEY_MAP.items():
                cfg = configs.get(p_name)
                raw_val = os.getenv(env_var, "").strip()
                providers_out.append({
                    "id": p_name,
                    "env_var": env_var,
                    "configured": bool(cfg is not None or raw_val),
                    "models": list(dict.fromkeys((cfg.models if cfg else []) + CURATED_MODELS.get(p_name, []))),
                    "default_model": (cfg.models[0] if cfg and cfg.models else CURATED_MODELS.get(p_name, [""])[0]),
                })
            providers_out.append({
                "id": "none",
                "env_var": "",
                "configured": True,
                "models": ["offline-engine"],
                "default_model": "offline-engine",
            })
            self.send_json({"providers": providers_out})
            return

        if path == "/api/seeds":
            qs = parse_qs(parsed.query)
            status_filter = qs.get("status", ["all"])[0]
            seeds = load_seeds()
            if status_filter == "used":
                filtered = [s for s in seeds if s.get("status") in ("scripted", "rendered", "queued", "published")]
            elif status_filter != "all":
                filtered = [s for s in seeds if s.get("status") == status_filter]
            else:
                filtered = seeds
            counts = {
                "all": len(seeds),
                "unused": sum(1 for s in seeds if s.get("status") == "unused"),
                "used": sum(1 for s in seeds if s.get("status") in ("scripted", "rendered", "queued", "published")),
                "discarded": sum(1 for s in seeds if s.get("status") == "discarded"),
            }
            self.send_json({"seeds": filtered, "counts": counts})
            return

        if path == "/api/queue":
            self.send_json(load_queue())
            return

        if path == "/api/assets":
            self.send_json(asset_builder.get_live_asset_catalog())
            return

        if path == "/api/bundle/master-prompt":
            qs = parse_qs(parsed.query)
            idea = (qs.get("idea") or [""])[0]
            lang = (qs.get("lang") or ["en"])[0]
            self.send_json({"ok": True, "prompt": build_gemini_master_prompt(idea, language=lang)})
            return

        if path == "/api/arenas":
            self.send_json(asset_builder.load_custom_arenas_registry())
            return

        if path.startswith("/api/arenas/"):
            aid = unquote(path[len("/api/arenas/"):]).strip("/")
            reg = asset_builder.load_custom_arenas_registry()
            bp = (reg.get("arenas") or {}).get(aid)
            if not bp:
                self.send_json({"error": f"Custom arena '{aid}' not found"}, status=404)
                return
            self.send_json({"ok": True, "arena": bp})
            return

        if path.startswith("/api/assets/custom/"):
            aid = unquote(path[len("/api/assets/custom/"):]).strip("/")
            assets = asset_builder.load_custom_assets()
            bp = assets.get(aid)
            if not bp:
                self.send_json({"error": f"Custom asset '{aid}' not found"}, status=404)
                return
            self.send_json({"ok": True, "asset": bp})
            return

        if path.startswith("/vendor/"):
            fname = path[len("/vendor/"):].strip("/")
            vendor_file = safe_resolve_under(ROOT / "node_modules" / "three" / "build", fname)
            if not vendor_file or not vendor_file.is_file() or vendor_file.suffix != ".js":
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            data = vendor_file.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/javascript; charset=utf-8")
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        if path == "/api/episodes/prompt-template":
            importlib.reload(gb)
            prompt_text = (
                "Generate 1 original 24-shot viral 5-Act paradox story (155-185 words total) as raw minified JSON.\n"
                "Pick any world from: underground_cutaway | canyon_bridge | facility_interior | battlefield_outpost | city_station | ocean_vessel.\n\n"
                + gb.build_json_schema_instructions()
            )
            self.send_json({"ok": True, "prompt": prompt_text})
            return

        if path.startswith("/videos/"):
            rel = path[len("/videos/"):]
            target = (OUT_DIR / rel).resolve()
            if not str(target).startswith(str(OUT_DIR.resolve())) or not target.is_file():
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            size = target.stat().st_size
            rng = self.headers.get("Range")
            ctype = mimetypes.guess_type(str(target))[0] or "video/mp4"
            if rng:
                m = re.match(r"bytes=(\d+)-(\d*)", rng)
                if m:
                    start = int(m.group(1))
                    end = int(m.group(2)) if m.group(2) else size - 1
                    end = min(end, size - 1)
                    length = end - start + 1
                    self.send_response(206)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
                    self.send_header("Content-Length", str(length))
                    self.end_headers()
                    try:
                        with target.open("rb") as f:
                            f.seek(start)
                            self.wfile.write(f.read(length))
                    except (BrokenPipeError, ConnectionResetError):
                        pass
                    return
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(size))
            self.end_headers()
            try:
                self.wfile.write(target.read_bytes())
            except (BrokenPipeError, ConnectionResetError):
                pass
            return

        self.send_error(HTTPStatus.NOT_FOUND)

    def do_POST(self) -> None:
        global BUNDLE_SEQ, BUNDLE_WORKER_ACTIVE
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length) or b"{}")

        if self.path == "/api/job/stop":
            JOB_CANCEL_EVENT.set()
            killed = 0
            with JOB_LOCK:
                for p in list(JOB_PROCS):
                    try:
                        os.killpg(os.getpgid(p.pid), 15)
                        killed += 1
                    except Exception:
                        try:
                            p.terminate()
                            killed += 1
                        except Exception:
                            pass
                JOB_STATE["progress"] = "Stopping current job..."
            log_line(f"STOP requested by user (signaled {killed} active process(es))")
            self.send_json({"ok": True, "signaled": killed})
            return

        if self.path == "/api/bundle/validate":
            bundles_in = body.get("bundles")
            if not bundles_in:
                raw_json = str(body.get("raw_json", "")).strip()
                bundles_in = [{"name": "pasted.json", "raw_json": raw_json}] if raw_json else []
            if not bundles_in:
                self.send_json({"ok": False, "error": "Paste or upload at least 1 Gemini Master Bundle JSON."}, status=400)
                return
            all_st, all_ar, all_as, eps_summary, all_warn, results = [], [], [], [], [], []
            for b in bundles_in:
                bname = str(b.get("name") or "file.json")
                try:
                    parsed = _parse_and_validate_bundle(b.get("raw_json", ""))
                    all_st.extend(parsed["story_types"])
                    all_ar.extend(a["id"] for a in parsed["arenas"])
                    all_as.extend(a["id"] for a in parsed["assets"])
                    all_warn.extend(parsed["warnings"])
                    for ve in parsed["episodes"]:
                        g = ve["gen"]
                        words = sum(len(str(s.text).split()) for s in g.shots)
                        eps_summary.append({
                            "title": f"[{bname}] {g.title}" if len(bundles_in) > 1 else g.title,
                            "pillar": g.pillar,
                            "world": g.world,
                            "custom_arena": getattr(g.world_config, "custom_arena", None),
                            "hero_prop": g.hero_prop,
                            "shots": len(g.shots),
                            "words": words,
                        })
                    results.append({"name": bname, "ok": True, "error": "", "warnings": parsed["warnings"]})
                except Exception as exc:
                    results.append({"name": bname, "ok": False, "error": str(exc), "warnings": []})
            passed_cnt = sum(1 for r in results if r["ok"])
            failed_cnt = len(results) - passed_cnt
            self.send_json({
                "ok": failed_cnt == 0,
                "passed_count": passed_cnt,
                "failed_count": failed_cnt,
                "results": results,
                "story_types": sorted(set(all_st)),
                "arenas": list(dict.fromkeys(all_ar)),
                "assets": list(dict.fromkeys(all_as)),
                "episodes": eps_summary,
                "warnings": all_warn,
            })
            return

        if self.path == "/api/tts/preview":
            text = str(body.get("text", "")).strip()
            voice_role = str(body.get("role", "narrator")).strip() or "narrator"
            lang = str(body.get("language", "hi")).strip() or "hi"
            expression = str(body.get("expression", "")).strip()
            rate = str(body.get("rate", "")).strip()
            pitch = str(body.get("pitch", "")).strip()
            if not text:
                self.send_json({"ok": False, "error": "Enter some text first."}, status=400)
                return
            try:
                import asyncio, tempfile
                sys.path.insert(0, str(ROOT / "scripts"))
                import synthesize_audio as sa
                voice_map = sa.EDGE_VOICES_HI if lang == "hi" else sa.EDGE_VOICES
                cfg = dict(voice_map.get(voice_role, voice_map["narrator"]))
                eff_rate = rate or cfg["rate"]
                eff_pitch = pitch or cfg["pitch"]
                eff_rate, eff_pitch = sa.emotional_prosody(eff_rate, eff_pitch, expression)
                out_dir = ROOT / "public" / "voice_samples"
                out_dir.mkdir(parents=True, exist_ok=True)
                out_mp3 = out_dir / "tts_preview_last.mp3"
                with tempfile.TemporaryDirectory() as td:
                    raw_mp3 = Path(td) / "raw.mp3"
                    wav_path = Path(td) / "clean.wav"
                    import edge_tts
                    asyncio.run(edge_tts.Communicate(text, voice=cfg["voice"], rate=eff_rate, pitch=eff_pitch).save(str(raw_mp3)))
                    role_af = sa.HI_ROLE_DSP.get(voice_role, "") if lang == "hi" else ""
                    dur, _ = sa.convert_and_trim_wav48(raw_mp3, wav_path, role_af=role_af)
                    subprocess.run(
                        [
                            "ffmpeg", "-y", "-v", "error", "-i", str(wav_path),
                            "-af", "highpass=f=85,equalizer=f=220:t=q:w=1.2:g=1.8,equalizer=f=5200:t=q:w=2.0:g=-1.5,acompressor=threshold=-17dB:ratio=3.0:attack=6:release=70,loudnorm=I=-14:TP=-1.5",
                            "-b:a", "192k", str(out_mp3),
                        ],
                        check=True,
                    )
                self.send_json({
                    "ok": True,
                    "url": f"/voice_samples/tts_preview_last.mp3?t={int(time.time()*1000)}",
                    "voice": cfg["voice"],
                    "rate": eff_rate,
                    "pitch": eff_pitch,
                    "duration_s": round(dur, 2),
                })
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if self.path == "/api/bundle/queue/clear":
            clear_all = bool(body.get("all", False))
            with BUNDLE_QUEUE_LOCK:
                if clear_all:
                    BUNDLE_QUEUE[:] = [it for it in BUNDLE_QUEUE if it["status"] == "processing"]
                else:
                    BUNDLE_QUEUE[:] = [it for it in BUNDLE_QUEUE if it["status"] in ("queued", "processing")]
            self.send_json({"ok": True, "bundle_queue": _bundle_queue_snapshot()})
            return

        if self.path == "/api/bundle/run":
            bundles_in = body.get("bundles")
            if not bundles_in:
                raw_json = str(body.get("raw_json", "")).strip()
                bundles_in = [{"name": "pasted.json", "raw_json": raw_json}] if raw_json else []
            render_now = bool(body.get("render_now", True))
            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            if not bundles_in:
                self.send_json({"error": "Paste or upload at least 1 Gemini Master Bundle JSON first."}, status=400)
                return
            validated_items: list[dict[str, Any]] = []
            try:
                for b in bundles_in:
                    raw = b.get("raw_json", "")
                    parsed = _parse_and_validate_bundle(raw)
                    eps = parsed.get("episodes") or []
                    ep_sample = eps[0]["gen"].model_dump() if eps else {}
                    lang = _detect_episode_language(ep_sample) if eps else "en"
                    title = (ep_sample.get("title") or b.get("name") or "Bundle").strip()
                    validated_items.append({
                        "name": str(b.get("name") or "bundle.json"),
                        "raw_json": raw,
                        "title": title,
                        "language": lang,
                        "render_now": render_now,
                        "provider": provider,
                        "model": model,
                        "status": "queued",
                        "error": "",
                    })
            except Exception as exc:
                self.send_json({"error": f"Bundle validation error: {exc}"}, status=400)
                return

            start_worker = False
            with BUNDLE_QUEUE_LOCK:
                for vi in validated_items:
                    BUNDLE_SEQ += 1
                    vi["id"] = f"bq_{BUNDLE_SEQ}"
                    BUNDLE_QUEUE.append(vi)
                if not BUNDLE_WORKER_ACTIVE:
                    BUNDLE_WORKER_ACTIVE = True
                    start_worker = True

            if start_worker:
                with JOB_LOCK:
                    JOB_CANCEL_EVENT.clear()
                    JOB_STATE.update({
                        "running": True,
                        "mode": "master_bundle",
                        "progress": f"Queued {len(validated_items)} Gemini bundle(s)...",
                        "logs": [],
                        "last_error": None,
                    })
                threading.Thread(target=_drain_bundle_queue, daemon=True).start()
            self.send_json({
                "ok": True,
                "count": len(validated_items),
                "already_running": not start_worker,
                "bundle_queue": _bundle_queue_snapshot(),
            })
            return

        if self.path == "/api/arenas/forge":
            desc = str(body.get("description", "")).strip()
            story_type = str(body.get("story_type", "")).strip()
            arena_id = str(body.get("arena_id", "")).strip()
            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            if not desc:
                self.send_json({"error": "Describe the arena in plain English first."}, status=400)
                return
            try:
                arena, meta = asset_builder.forge_custom_arena(
                    desc, story_type=story_type, arena_id=arena_id, provider=provider, model=model
                )
                log_line(f"Forged custom 3D arena '{arena['id']}' via {meta.get('provider')} ({meta.get('model')})")
                self.send_json({"ok": True, "arena": arena, "provider": meta.get("provider"), "model": meta.get("model")})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/arenas/import":
            raw_code = str(body.get("code", "")).strip()
            arena_id = str(body.get("arena_id", "")).strip()
            story_type = str(body.get("story_type", "")).strip()
            name = str(body.get("name", "")).strip()
            desc = str(body.get("description", "")).strip()
            try:
                arena = asset_builder.import_custom_arena(
                    raw_code, arena_id=arena_id, story_type=story_type, name=name, description=desc
                )
                log_line(f"Constructed custom 3D arena '{arena['id']}' (0 tokens)")
                self.send_json({"ok": True, "arena": arena})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=400)
            return

        if self.path == "/api/arenas/story-type":
            st = str(body.get("story_type", "")).strip()
            action = str(body.get("action", "add")).strip()
            try:
                if action == "delete":
                    asset_builder.delete_custom_story_type(st)
                    self.send_json({"ok": True, "deleted": st})
                else:
                    slug = asset_builder.add_custom_story_type(st)
                    self.send_json({"ok": True, "story_type": slug})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=400)
            return

        if self.path == "/api/arenas/delete":
            aid = str(body.get("arena_id", "")).strip()
            reg = asset_builder.load_custom_arenas_registry()
            if aid not in reg.get("arenas", {}):
                self.send_json({"error": f"Custom arena '{aid}' not found"}, status=404)
                return
            del reg["arenas"][aid]
            asset_builder.save_custom_arenas_registry(reg)
            self.send_json({"ok": True, "deleted": aid})
            return

        if self.path == "/api/arenas/push":
            try:
                sync_and_push_state(["src/data/custom_arenas.json"], "feat: sync custom 3D arenas & story types from Studio", build_env())
                self.send_json({"ok": True})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/assets/import-code":
            raw_code = str(body.get("code", "")).strip()
            raw_id = str(body.get("id", "")).strip()
            raw_name = str(body.get("name", "")).strip()
            raw_desc = str(body.get("description", "")).strip()
            raw_cat = str(body.get("category", "prop")).strip() or "prop"
            if not raw_code:
                self.send_json({"error": "Paste or drop Three.js JS code or Custom Asset JSON first."}, status=400)
                return
            try:
                assets = asset_builder.load_custom_assets()
                bp: dict[str, Any]
                if raw_code.startswith("{"):
                    parsed = json.loads(raw_code)
                    if not isinstance(parsed, dict) or not isinstance(parsed.get("parts"), list):
                        raise ValueError("JSON must be a CustomAssetBlueprint object with a 'parts' array.")
                    bp = parsed
                    aid = str(bp.get("id") or raw_id or raw_name or "dropped_asset").strip()
                else:
                    aid = raw_id or raw_name or f"code_{int(time.time()) % 100000}"
                    bp = {
                        "id": aid,
                        "name": raw_name or aid,
                        "description": raw_desc or "Custom Three.js code asset",
                        "category": raw_cat,
                        "height": float(body.get("height") or 2.0),
                        "propWidth": float(body.get("propWidth") or 2.2),
                        "focusY": float(body.get("focusY") or 1.0),
                        "parts": [],
                        "code": raw_code,
                    }
                slug = re.sub(r"[^a-z0-9_]+", "_", aid.lower()).strip("_") or "asset"
                if not slug.startswith("custom_"):
                    slug = f"custom_{slug}"
                bp["id"] = slug
                bp.setdefault("name", raw_name or slug.replace("custom_", "").replace("_", " ").title())
                bp.setdefault("description", raw_desc or "Custom Three.js asset")
                bp.setdefault("category", raw_cat)
                bp.setdefault("parts", [])
                assets[slug] = bp
                asset_builder.save_custom_assets(assets)
                log_line(f"Saved custom 3D code asset '{slug}' (0 tokens)")
                self.send_json({"ok": True, "asset": bp})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=400)
            return

        if self.path == "/api/assets/forge":
            desc = str(body.get("description", "")).strip()
            asset_id = str(body.get("asset_id", "")).strip()
            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            if not desc:
                self.send_json({"error": "Provide a 3D asset description (e.g. 'black stretch limo')."}, status=400)
                return
            try:
                bp, meta = asset_builder.forge_custom_asset(desc, asset_id=asset_id, provider=provider, model=model)
                self.send_json({"ok": True, "asset": bp, "provider": meta.get("provider"), "model": meta.get("model")})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/assets/delete":
            aid = str(body.get("asset_id", "")).strip()
            assets = asset_builder.load_custom_assets()
            if aid not in assets:
                self.send_json({"error": f"Custom asset '{aid}' not found"}, status=404)
                return
            del assets[aid]
            asset_builder.save_custom_assets(assets)
            self.send_json({"ok": True, "deleted": aid})
            return

        if self.path == "/api/assets/push":
            try:
                sync_and_push_state(["src/data/custom_assets.json"], "feat: sync custom 3D assets from Fiblets Studio Forge", build_env())
                self.send_json({"ok": True})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/smart/create-story":
            prompt_text = str(body.get("prompt", "")).strip()
            if not prompt_text:
                self.send_json({"error": "Provide a story prompt or task."}, status=400)
                return
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "A render job is already running."}, status=409)
                    return
                auto_forge = bool(body.get("auto_forge", True))
                render_now = bool(body.get("render_now", True))
                provider = str(body.get("provider", "")).strip()
                model = str(body.get("model", "")).strip()
                language = str(body.get("language", "en")).strip() or "en"
                subtitle_mode = str(body.get("subtitle_mode", "hinglish" if language == "hi" else "en")).strip()
                JOB_STATE.update({"running": True, "mode": "smart_create", "progress": "Starting Smart Director...", "logs": [], "last_error": None})
            threading.Thread(
                target=smart_create_story_worker,
                args=(prompt_text, auto_forge, render_now, provider, model, language, subtitle_mode),
                daemon=True,
            ).start()
            self.send_json({"ok": True})
            return

        if self.path == "/api/generate":
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "A render job is already running."}, status=409)
                    return
                seed_ids = body.get("seed_ids") if isinstance(body.get("seed_ids"), list) else None
                count = int(body.get("count", len(seed_ids) if seed_ids else 1))
                if count < 1 or count > 15:
                    self.send_json({"error": "count must be between 1 and 15"}, status=400)
                    return
                mock = bool(body.get("mock", False))
                auto_pub = bool(body.get("auto_publish", False))
                provider = str(body.get("provider", "")).strip()
                model = str(body.get("model", "")).strip()
                JOB_STATE.update({"running": True, "mode": "generate", "progress": "Starting...", "logs": [], "last_error": None})
            threading.Thread(
                target=batch_worker,
                args=(count, mock, auto_pub, seed_ids, provider, model),
                daemon=True,
            ).start()
            self.send_json({"ok": True})
            return

        if self.path == "/api/remake":
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "A render job is already running."}, status=409)
                    return
                batch = str(body.get("batch", ""))
                ep_id = str(body.get("episode_id", ""))
                suggestion = str(body.get("suggestion", ""))
                shots_patch = body.get("shots_patch")
                provider = str(body.get("provider", "")).strip()
                model = str(body.get("model", "")).strip()
                mode = str(body.get("mode", "rewrite")).strip() or "rewrite"
                cam_scale = body.get("camera_scale")
                JOB_STATE.update({"running": True, "mode": "remake", "progress": f"Remaking {ep_id}...", "logs": [], "last_error": None})
            threading.Thread(
                target=remake_worker,
                args=(batch, ep_id, suggestion, shots_patch, provider, model, mode, float(cam_scale) if cam_scale is not None else None),
                daemon=True,
            ).start()
            self.send_json({"ok": True})
            return

        if self.path == "/api/suggest":
            batch = str(body.get("batch", ""))
            ep_id = str(body.get("episode_id", ""))
            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            ep_json_path = safe_resolve_under(OUT_DIR, batch, f"{ep_id}.json")
            if not ep_json_path or not ep_json_path.exists():
                self.send_json({"error": "Episode JSON not found"}, status=404)
                return
            try:
                sugs = generate_director_suggestions(ep_json_path, use_ai=True, provider=provider, model=model)
                self.send_json({"ok": True, "suggestions": sugs})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/publish":
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "Wait for current render job to finish."}, status=409)
                    return
                batch = str(body.get("batch", ""))
                JOB_STATE.update({"running": True, "mode": "publish", "progress": "Uploading to GitHub...", "logs": [], "last_error": None})

            def _pub():
                try:
                    tag = publish_batch_to_github(batch, build_env())
                    with JOB_LOCK:
                        JOB_STATE["progress"] = f"Published batch to GitHub Release {tag} & queued in state/queue.json!"
                except Exception as exc:
                    with JOB_LOCK:
                        JOB_STATE["last_error"] = str(exc)
                        JOB_STATE["progress"] = f"Publish failed: {exc}"
                    log_line(f"PUBLISH ERROR: {exc}")
                finally:
                    with JOB_LOCK:
                        JOB_STATE["running"] = False

            threading.Thread(target=_pub, daemon=True).start()
            self.send_json({"ok": True})
            return

        if self.path == "/api/llm/keys":
            updates = body.get("keys", {})
            if not isinstance(updates, dict):
                self.send_json({"error": "Invalid keys payload"}, status=400)
                return
            update_env_keys(updates)
            self.send_json({"ok": True})
            return

        if self.path == "/api/llm/test":
            load_dotenv(ENV_PATH, override=True)
            import llm_router
            from openai import OpenAI

            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            configs = llm_router.get_provider_configs()
            cfg = configs.get(provider)
            if not cfg:
                self.send_json({"ok": False, "error": f"Provider '{provider}' is not configured in .env"}, status=400)
                return
            target_model = model or (cfg.models[0] if cfg.models else "")
            if not target_model:
                self.send_json({"ok": False, "error": "No model specified"}, status=400)
                return
            t0 = time.time()
            try:
                client = OpenAI(base_url=cfg.base_url, api_key=cfg.api_key, timeout=20.0, default_headers=cfg.headers or None)
                resp = client.chat.completions.create(
                    model=target_model,
                    messages=[{"role": "user", "content": 'Return JSON: {"ok": true}'}],
                    max_tokens=250,
                )
                latency_ms = int((time.time() - t0) * 1000)
                self.send_json({"ok": True, "provider": provider, "model": target_model, "latency_ms": latency_ms, "reply": (resp.choices[0].message.content or "").strip()})
            except Exception as exc:
                self.send_json({"ok": False, "provider": provider, "model": target_model, "error": str(exc)}, status=500)
            return

        if self.path == "/api/seeds":
            seeds = load_seeds()
            next_num = len(seeds) + 1
            seed_id = str(body.get("id") or f"seed_{next_num:02d}")
            while any(s.get("id") == seed_id for s in seeds):
                next_num += 1
                seed_id = f"seed_{next_num:02d}"
            new_seed = {
                "id": seed_id,
                "title": str(body.get("title", "Untitled Idea")).strip(),
                "pillar": str(body.get("pillar", "engineering")),
                "world": str(body.get("world", "facility_interior")),
                "visual_theme": str(body.get("visual_theme", "vintage_brass_1854")),
                "hero_prop": str(body.get("hero_prop", "elevator_shaft_cable")),
                "rigs": body.get("rigs") if isinstance(body.get("rigs"), list) else ["CutawayRevealRig"],
                "hook": str(body.get("hook", "")).strip(),
                "reveal": str(body.get("reveal", "")).strip(),
                "banned_concepts": body.get("banned_concepts") if isinstance(body.get("banned_concepts"), list) else [],
                "status": str(body.get("status", "unused")),
                "custom_notes": str(body.get("custom_notes", "")),
                "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "linked_episodes": [],
            }
            seeds.insert(0, new_seed)
            save_seeds(seeds)
            self.send_json({"ok": True, "seed": new_seed})
            return

        if self.path == "/api/seeds/autofill":
            load_dotenv(ENV_PATH, override=True)
            import llm_router
            from pydantic import BaseModel

            class SeedAutofill(BaseModel):
                title: str
                pillar: str
                world: str
                visual_theme: str
                hero_prop: str
                rigs: list[str]
                hook: str
                reveal: str
                banned_concepts: list[str]

            idea_text = str(body.get("idea", "")).strip()
            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            if not idea_text:
                self.send_json({"error": "Idea text is required"}, status=400)
                return
            sys_p = (
                "Convert the user's short story idea into a structured Fiblets seed JSON.\n"
                "Allowed pillar: engineering | wartime | loophole | design_secret | malicious_compliance | petty_revenge | dumb_genius | absurd_law | corporate_blunder | animal_mastermind | accidental_invention | epic_fail\n"
                "Allowed world: underground_cutaway | canyon_bridge | facility_interior | battlefield_outpost | city_station | ocean_vessel\n"
                "Allowed visual_theme: noir_night_heist | noir_night_raid | red_canyon_day | muddy_trench_amber | vintage_brass_1854 | modern_steel_storm | ocean_storm_teal | tropical_dusk_sea | war_room_blueprints | bright_pop_day | mall_neon_crisp | sunny_suburb_vs_factory | luxury_lounge_gold | cargo_industrial_blue | cobalt_lake_cutaway | emerald_morning_park\n"
                "Allowed hero_prop: elevator_shaft_cable | giant_golden_pendulum | bomber_blueprint_board | hollow_skyscraper_wind | conical_train_wheels | rooftop_fake_houses | palm_tree_warship | inflatable_rubber_tank | dazzle_zebra_ship | wooden_eiffel_decoy | turf_shop_tunnel_vault | mountain_of_pudding | vip_buffet_ticket_loop | wooden_human_crate | eiffel_scrap_contract | dam_glory_hole_funnel | dimpled_golf_airflow | revolving_door_windtunnel | escalator_brush_gears | ridged_gold_coin_press | generic_artifact\n"
                "Allowed rigs: CutawayRevealRig, NewspaperPropRig, ScreenMonitorRig, TimeGaugeRig, DiagramCardRig, CartoonGagFX, ExplosionClimaxRig\n"
                "Include 3-5 lowercase banned_concepts tags."
            )
            try:
                parsed_obj, meta = llm_router.generate_validated_json(
                    sys_p, f"Idea: {idea_text}", SeedAutofill, force_provider=provider, force_model=model
                )
                self.send_json({"ok": True, "seed": parsed_obj.model_dump(), "meta": meta})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/seeds/brainstorm":
            load_dotenv(ENV_PATH, override=True)
            import llm_router
            from pydantic import BaseModel

            class SeedItem(BaseModel):
                title: str
                pillar: str
                world: str
                visual_theme: str
                hero_prop: str
                rigs: list[str]
                hook: str
                reveal: str
                banned_concepts: list[str]

            class SeedList(BaseModel):
                seeds: list[SeedItem]

            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            existing = load_seeds()
            blocked_titles_list, blocked_tags = gb.build_unified_blocklist()
            all_titles = list(dict.fromkeys([s.get("title", "") for s in existing] + blocked_titles_list))
            all_tags = sorted(blocked_tags | {str(t).strip().lower() for s in existing for t in (s.get("banned_concepts") or [])})
            sys_p = (
                "Generate 10 fresh, bizarre, true-to-life 55s viral animated story seeds.\n"
                "Allowed pillar: engineering | wartime | loophole | design_secret | malicious_compliance | petty_revenge | dumb_genius | absurd_law | corporate_blunder | animal_mastermind | accidental_invention | epic_fail\n"
                "Allowed world: underground_cutaway | canyon_bridge | facility_interior | battlefield_outpost | city_station | ocean_vessel\n"
                "Allowed visual_theme: noir_night_heist | noir_night_raid | red_canyon_day | muddy_trench_amber | vintage_brass_1854 | modern_steel_storm | ocean_storm_teal | tropical_dusk_sea | war_room_blueprints | bright_pop_day | mall_neon_crisp | sunny_suburb_vs_factory | luxury_lounge_gold | cargo_industrial_blue | cobalt_lake_cutaway | emerald_morning_park\n"
                "Allowed hero_prop: elevator_shaft_cable | giant_golden_pendulum | bomber_blueprint_board | hollow_skyscraper_wind | conical_train_wheels | rooftop_fake_houses | palm_tree_warship | inflatable_rubber_tank | dazzle_zebra_ship | wooden_eiffel_decoy | turf_shop_tunnel_vault | mountain_of_pudding | vip_buffet_ticket_loop | wooden_human_crate | eiffel_scrap_contract | dam_glory_hole_funnel | dimpled_golf_airflow | revolving_door_windtunnel | escalator_brush_gears | ridged_gold_coin_press | generic_artifact\n"
                "Allowed rigs: CutawayRevealRig, NewspaperPropRig, ScreenMonitorRig, TimeGaugeRig, DiagramCardRig, CartoonGagFX, ExplosionClimaxRig\n"
                "HARD BLOCKLIST — NEVER repeat or resemble these titles or tags:\n"
                f"Titles: {all_titles}\nTags: {all_tags}\n"
                "Return JSON: {\"seeds\": [...]}"
            )
            try:
                parsed_obj, meta = llm_router.generate_validated_json(
                    sys_p, "Generate 10 unique seeds.", SeedList, force_provider=provider, force_model=model
                )
                seeds = load_seeds()
                added = []
                next_num = len(seeds) + 1
                tag_set = set(all_tags)
                cur_titles = list(all_titles)
                for item in parsed_obj.seeds:
                    if gb.check_similarity_conflict(item.title, item.banned_concepts, cur_titles, tag_set):
                        continue
                    seed_id = f"seed_{next_num:02d}"
                    while any(s.get("id") == seed_id for s in seeds):
                        next_num += 1
                        seed_id = f"seed_{next_num:02d}"
                    entry = item.model_dump()
                    entry.update({
                        "id": seed_id,
                        "status": "unused",
                        "custom_notes": "",
                        "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                        "linked_episodes": [],
                    })
                    seeds.insert(0, entry)
                    added.append(entry)
                    cur_titles.append(item.title)
                    tag_set.update(t.strip().lower() for t in item.banned_concepts)
                    next_num += 1
                save_seeds(seeds)
                self.send_json({"ok": True, "added": len(added), "seeds": added, "meta": meta})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/episodes/import-batch":
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "A render job is already running."}, status=409)
                    return
                raw_json = body.get("episodes_json")
                if not raw_json:
                    self.send_json({"error": "episodes_json is required"}, status=400)
                    return
                try:
                    parsed = json.loads(raw_json) if isinstance(raw_json, str) else raw_json
                    items_raw = parsed.get("episodes") if isinstance(parsed, dict) and isinstance(parsed.get("episodes"), list) else (parsed if isinstance(parsed, list) else [parsed])
                    if not items_raw:
                        raise ValueError("No episode objects found in JSON")
                    importlib.reload(gb)
                    stamp = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y%m%d_%H%M%S")
                    prepared: list[tuple[str, dict[str, Any]]] = []
                    for idx, item in enumerate(items_raw, start=1):
                        if not isinstance(item, dict):
                            raise ValueError(f"Item #{idx} is not a JSON object")
                        if not item.get("premise_summary"):
                            item["premise_summary"] = str(item.get("title") or f"Imported story {idx}")[:200]
                        if not item.get("punchline_summary"):
                            shots_list = item.get("shots") or []
                            last_txt = shots_list[-1].get("text", "") if shots_list and isinstance(shots_list[-1], dict) else ""
                            item["punchline_summary"] = str(last_txt or item.get("title") or "Unexpected twist")[:175]
                        gen = gb.GeneratedEpisode.model_validate(item)
                        ep_id = str(item.get("episode_id") or f"ep_import_{stamp}_{idx:02d}")
                        ep_dict = gb.build_episode_json(gen, ep_id)
                        ep_dict.pop("_history_meta", None)
                        prepared.append((ep_id, ep_dict))
                except Exception as exc:
                    self.send_json({"error": f"Invalid batch JSON: {exc}"}, status=400)
                    return

                batch_name = f"imported_{datetime.now(ZoneInfo('Asia/Kolkata')).strftime('%Y%m%d_%H%M')}"
                JOB_STATE.update({"running": True, "mode": "import", "progress": f"Rendering {len(prepared)} imported script(s)...", "logs": [], "last_error": None})

            def _import_batch_worker() -> None:
                try:
                    env = build_env()
                    batch_out = OUT_DIR / batch_name
                    batch_tmp = TMP_DIR / batch_name
                    batch_out.mkdir(parents=True, exist_ok=True)
                    batch_tmp.mkdir(parents=True, exist_ok=True)
                    passed = 0
                    for idx, (ep_id, ep_dict) in enumerate(prepared, start=1):
                        log_line(f"=== Importing & Rendering {idx}/{len(prepared)}: {ep_id} ===")
                        ep_tmp = batch_tmp / f"{ep_id}.json"
                        ep_tmp.write_text(json.dumps(ep_dict, indent=2) + "\n", encoding="utf-8")
                        out_mp4 = batch_out / f"{ep_id}.mp4"
                        try:
                            qa = render_single_episode(ep_tmp, out_mp4, env, skip_tts=False)
                            shutil.copy2(ep_tmp, batch_out / f"{ep_id}.json")
                            if qa.get("passed"):
                                passed += 1
                        except Exception as ep_err:
                            log_line(f"ERROR rendering {ep_id}: {ep_err}")
                    with JOB_LOCK:
                        JOB_STATE["last_batch"] = batch_name
                        JOB_STATE["progress"] = f"Done! Rendered {passed}/{len(prepared)} imported videos in out/{batch_name}"
                    log_line(JOB_STATE["progress"])
                except Exception as exc:
                    with JOB_LOCK:
                        JOB_STATE["last_error"] = str(exc)
                        JOB_STATE["progress"] = f"Import batch failed: {exc}"
                    log_line(f"IMPORT BATCH ERROR: {exc}")
                finally:
                    with JOB_LOCK:
                        JOB_STATE["running"] = False

            threading.Thread(target=_import_batch_worker, daemon=True).start()
            self.send_json({"ok": True, "count": len(prepared), "batch": batch_name})
            return

        if self.path == "/api/episodes/import-render":
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "A render job is already running."}, status=409)
                    return
                raw_json = body.get("episode_json")
                if not raw_json:
                    self.send_json({"error": "episode_json is required"}, status=400)
                    return
                try:
                    parsed = json.loads(raw_json) if isinstance(raw_json, str) else raw_json
                    if not isinstance(parsed, dict):
                        raise ValueError("JSON root must be an object")
                    # Allow importing already-built episode.json files (which omit premise_summary / punchline_summary)
                    if not parsed.get("premise_summary"):
                        parsed["premise_summary"] = str(parsed.get("title") or "Imported viral animated short")[:200]
                    if not parsed.get("punchline_summary"):
                        shots_list = parsed.get("shots") or []
                        last_txt = shots_list[-1].get("text", "") if shots_list and isinstance(shots_list[-1], dict) else ""
                        parsed["punchline_summary"] = str(last_txt or parsed.get("title") or "Unexpected twist")[:175]
                    # Validate via GeneratedEpisode and normalize into full episode.json
                    importlib.reload(gb)
                    gen = gb.GeneratedEpisode.model_validate(parsed)
                    stamp = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y%m%d_%H%M%S")
                    ep_id = str(parsed.get("episode_id") or f"ep_import_{stamp}")
                    ep_dict = gb.build_episode_json(gen, ep_id)
                    ep_dict.pop("_history_meta", None)
                except Exception as exc:
                    self.send_json({"error": f"Invalid script JSON: {exc}"}, status=400)
                    return

                batch_name = f"imported_{datetime.now(ZoneInfo('Asia/Kolkata')).strftime('%Y%m%d_%H%M')}"
                JOB_STATE.update({"running": True, "mode": "import", "progress": f"Rendering imported script {ep_id}...", "logs": [], "last_error": None})

            def _import_worker() -> None:
                try:
                    env = build_env()
                    batch_out = OUT_DIR / batch_name
                    batch_tmp = TMP_DIR / batch_name
                    batch_out.mkdir(parents=True, exist_ok=True)
                    batch_tmp.mkdir(parents=True, exist_ok=True)
                    ep_tmp = batch_tmp / f"{ep_id}.json"
                    ep_tmp.write_text(json.dumps(ep_dict, indent=2) + "\n", encoding="utf-8")
                    out_mp4 = batch_out / f"{ep_id}.mp4"
                    qa = render_single_episode(ep_tmp, out_mp4, env, skip_tts=False)
                    saved_json = batch_out / f"{ep_id}.json"
                    shutil.copy2(ep_tmp, saved_json)
                    with JOB_LOCK:
                        JOB_STATE["last_batch"] = batch_name
                        JOB_STATE["progress"] = f"Done! Rendered {ep_id} (passed={qa.get('passed')}) in out/{batch_name}"
                    log_line(JOB_STATE["progress"])
                except Exception as exc:
                    with JOB_LOCK:
                        JOB_STATE["last_error"] = str(exc)
                        JOB_STATE["progress"] = f"Import render failed: {exc}"
                    log_line(f"IMPORT RENDER ERROR: {exc}")
                finally:
                    with JOB_LOCK:
                        JOB_STATE["running"] = False

            threading.Thread(target=_import_worker, daemon=True).start()
            self.send_json({"ok": True, "episode_id": ep_id, "batch": batch_name})
            return

        if self.path == "/api/episodes/preview-script":
            seed_id = str(body.get("seed_id", "")).strip()
            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            custom_notes = str(body.get("custom_notes", "")).strip()
            seeds = load_seeds()
            seed = next((s for s in seeds if s.get("id") == seed_id), None)
            if not seed:
                self.send_json({"error": f"Seed '{seed_id}' not found"}, status=404)
                return
            try:
                importlib.reload(gb)
                ep_dict = gb.generate_single_episode_from_seed(
                    seed,
                    force_provider=provider,
                    force_model=model,
                    extra_instruction=custom_notes,
                    mark_scripted=True,
                )
                preview_dir = ROOT / "tmp" / "script_previews"
                preview_dir.mkdir(parents=True, exist_ok=True)
                preview_path = preview_dir / f"{seed_id}.json"
                preview_path.write_text(json.dumps(ep_dict, indent=2, ensure_ascii=False), encoding="utf-8")
                self.send_json({"ok": True, "episode": ep_dict})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/episodes/director-suggest":
            batch = str(body.get("batch", ""))
            ep_id = str(body.get("episode_id", ""))
            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            ep_json_path = safe_resolve_under(OUT_DIR, batch, f"{ep_id}.json")
            if not ep_json_path or not ep_json_path.exists():
                self.send_json({"error": "Episode JSON not found"}, status=404)
                return
            try:
                sugs = generate_director_suggestions(ep_json_path, use_ai=True, provider=provider, model=model)
                self.send_json({"ok": True, "suggestions": sugs})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=500)
            return

        if self.path == "/api/episodes/regenerate":
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "A render job is already running."}, status=409)
                    return
                batch = str(body.get("batch", ""))
                ep_id = str(body.get("episode_id", ""))
                note = str(body.get("note", "Rewrite with a stronger hook and faster pacing."))
                mode = str(body.get("mode", "rewrite")).strip() or "rewrite"
                provider = str(body.get("provider", "")).strip()
                model = str(body.get("model", "")).strip()
                JOB_STATE.update({"running": True, "mode": "remake", "progress": f"Regenerating {ep_id} ({mode})...", "logs": [], "last_error": None})
            threading.Thread(
                target=remake_worker,
                args=(batch, ep_id, note, None, provider, model, mode),
                daemon=True,
            ).start()
            self.send_json({"ok": True})
            return

        if self.path == "/api/episodes/rerender-selected":
            items = body.get("items", [])
            if not isinstance(items, list) or not items:
                self.send_json({"error": "Select at least 1 episode to regenerate."}, status=400)
                return
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "Wait for current render job to finish."}, status=409)
                    return
                JOB_CANCEL_EVENT.clear()
                JOB_STATE.update({"running": True, "mode": "remake", "progress": f"Regenerating {len(items)} selected episode(s)...", "logs": [], "last_error": None})

            def _rerender_batch_worker() -> None:
                try:
                    env = build_env()
                    done = 0
                    for idx, it in enumerate(items, 1):
                        if JOB_CANCEL_EVENT.is_set():
                            break
                        b = str(it.get("batch", "")).strip()
                        eid = str(it.get("episode_id", "")).strip()
                        src_json = safe_resolve_under(OUT_DIR, b, f"{eid}.json")
                        out_mp4 = safe_resolve_under(OUT_DIR, b, f"{eid}.mp4")
                        if not src_json or not src_json.exists() or not out_mp4:
                            log_line(f"SKIP {b}/{eid}: episode JSON not found")
                            continue
                        with JOB_LOCK:
                            JOB_STATE["progress"] = f"Regenerating {idx}/{len(items)}: {eid}..."
                        tmp_dir = TMP_DIR / b
                        tmp_dir.mkdir(parents=True, exist_ok=True)
                        work_json = tmp_dir / f"{eid}.json"
                        shutil.copy2(src_json, work_json)
                        qa = render_single_episode(work_json, out_mp4, env, skip_tts=False)
                        shutil.copy2(work_json, src_json)
                        (src_json.parent / f"{eid}_qa.json").write_text(json.dumps(qa, indent=2), encoding="utf-8")
                        (tmp_dir / f"{eid}_video.mp4").unlink(missing_ok=True)
                        for f in (TMP_DIR / "remotion-tmp").glob("*"):
                            shutil.rmtree(f, ignore_errors=True) if f.is_dir() else f.unlink(missing_ok=True)
                        done += 1
                    with JOB_LOCK:
                        JOB_STATE["progress"] = f"Regenerated {done}/{len(items)} episode(s)!"
                except Exception as exc:
                    log_line(f"BULK REGENERATE ERROR: {exc}")
                    with JOB_LOCK:
                        JOB_STATE["last_error"] = str(exc)
                        JOB_STATE["progress"] = f"Regenerate failed: {exc}"
                finally:
                    with JOB_LOCK:
                        JOB_STATE["running"] = False

            threading.Thread(target=_rerender_batch_worker, daemon=True).start()
            self.send_json({"ok": True, "count": len(items)})
            return

        if self.path == "/api/github/upload-selected":
            items = body.get("items", [])
            if not isinstance(items, list) or not items:
                self.send_json({"error": "No videos selected"}, status=400)
                return
            bad_hi = [
                str(it.get("episode_id", ""))
                for it in items
                if _is_hindi_ep(
                    str(it.get("episode_id", "")),
                    safe_resolve_under(OUT_DIR, str(it.get("batch", "")), f"{it.get('episode_id', '')}.json"),
                )
            ]
            if bad_hi:
                self.send_json({"error": f"Fiblets only accepts English videos. Hindi reel(s) blocked: {', '.join(bad_hi)}. Use 'Upload to Kisse' instead."}, status=400)
                return
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "Wait for current render job to finish."}, status=409)
                    return
                JOB_STATE.update({"running": True, "mode": "publish", "progress": f"Uploading {len(items)} selected video(s) to GitHub...", "logs": [], "last_error": None})

            def _pub_selected() -> None:
                try:
                    env = build_env()
                    mp4_paths: list[str] = []
                    ep_entries: list[dict[str, Any]] = []
                    passed_ids: list[str] = []
                    for item in items:
                        batch = str(item.get("batch", ""))
                        ep_id = str(item.get("episode_id", ""))
                        p = safe_resolve_under(OUT_DIR, batch, f"{ep_id}.mp4")
                        jp = safe_resolve_under(OUT_DIR, batch, f"{ep_id}.json")
                        if p and p.is_file():
                            mp4_paths.append(str(p))
                            passed_ids.append(ep_id)
                            if jp and jp.is_file():
                                jdata = json.loads(jp.read_text(encoding="utf-8"))
                                ep_entries.append({
                                    "episode_id": ep_id,
                                    "seed_id": jdata.get("seed_id"),
                                    "json_path": str(jp),
                                    "title": jdata.get("title", ep_id),
                                    "world": jdata.get("world", ""),
                                    "cast": [c["id"] for c in jdata.get("cast", [])],
                                    "premise_summary": jdata.get("title", ""),
                                    "punchline_summary": jdata.get("shots", [{}])[-1].get("text", ""),
                                    "topic_category": jdata.get("pillar", "loophole"),
                                })
                    if not mp4_paths:
                        raise RuntimeError("Selected MP4 files not found on disk")

                    tag = f"batch-{datetime.now(ZoneInfo('Asia/Kolkata')).strftime('%Y-%m-%d-%H%M%S')}"
                    run_cmd_stream(
                        ["gh", "release", "create", tag, *mp4_paths, "--title", f"Fiblets {tag}", "--notes", "Uploaded from Fiblets Studio v2"],
                        env,
                        f"gh release create {tag}",
                    )
                    assets_json = TMP_DIR / f"assets_{tag}.json"
                    assets_raw = subprocess.check_output(["gh", "release", "view", tag, "--json", "assets"], cwd=str(ROOT), env=env, text=True)
                    assets_json.write_text(assets_raw, encoding="utf-8")

                    manifest_path = TMP_DIR / f"manifest_{tag}.json"
                    manifest_path.write_text(json.dumps({"episodes": ep_entries}, indent=2), encoding="utf-8")
                    pull_remote_main_safe(env)
                    run_cmd_stream(
                        [
                            PYTHON_BIN,
                            str(ROOT / "scripts" / "update_queue_state.py"),
                            "--manifest",
                            str(manifest_path),
                            "--release-tag",
                            tag,
                            "--assets-json",
                            str(assets_json),
                            "--passed-ids",
                            *passed_ids,
                        ],
                        env,
                        "update_queue_state.py",
                    )
                    _restore_unpublished_snapshot(QUEUE_PATH, passed_ids)
                    sync_and_push_state(
                        ["state/queue.json", "state/history.json", "state/seeds.json"],
                        f"chore: queue {len(passed_ids)} selected episodes ({tag})",
                        env,
                    )
                    assets_json.unlink(missing_ok=True)
                    manifest_path.unlink(missing_ok=True)
                    with JOB_LOCK:
                        JOB_STATE["progress"] = f"Uploaded & queued {len(passed_ids)} video(s) in {tag}!"
                except Exception as exc:
                    with JOB_LOCK:
                        JOB_STATE["last_error"] = str(exc)
                        JOB_STATE["progress"] = f"Upload failed: {exc}"
                    log_line(f"UPLOAD ERROR: {exc}")
                finally:
                    with JOB_LOCK:
                        JOB_STATE["running"] = False

            threading.Thread(target=_pub_selected, daemon=True).start()
            self.send_json({"ok": True})
            return

        if self.path == "/api/episodes/to-hindi":
            batch = str(body.get("batch", "")).strip()
            ep_id = str(body.get("episode_id", "")).strip()
            provider = str(body.get("provider", "")).strip()
            model = str(body.get("model", "")).strip()
            ep_json = safe_resolve_under(OUT_DIR, batch, f"{ep_id}.json") if batch else None
            if not ep_json or not ep_json.exists():
                for search_root in (OUT_DIR, TMP_DIR, ROOT / "state"):
                    found = sorted(search_root.rglob(f"{ep_id}.json"), reverse=True)
                    if found:
                        ep_json = found[0]
                        break
            if not ep_json or not ep_json.exists():
                self.send_json({"error": f"Episode JSON not found for {batch}/{ep_id}"}, status=404)
                return
            try:
                ep_title = json.loads(ep_json.read_text(encoding="utf-8")).get("title") or ep_id
            except Exception:
                ep_title = ep_id
            start_worker = False
            with BUNDLE_QUEUE_LOCK:
                BUNDLE_SEQ += 1
                BUNDLE_QUEUE.append({
                    "id": f"bq_{BUNDLE_SEQ}",
                    "kind": "hindi_convert",
                    "name": f"{ep_id}.json",
                    "batch": batch,
                    "episode_id": ep_id,
                    "title": f"Hindi: {ep_title}",
                    "language": "hi",
                    "provider": provider,
                    "model": model,
                    "status": "queued",
                    "error": "",
                })
                if not BUNDLE_WORKER_ACTIVE:
                    BUNDLE_WORKER_ACTIVE = True
                    start_worker = True
            if start_worker:
                with JOB_LOCK:
                    JOB_CANCEL_EVENT.clear()
                    JOB_STATE.update({
                        "running": True,
                        "mode": "hindi_convert",
                        "progress": f"Converting {ep_id} to Hindi + Hinglish...",
                        "logs": [],
                        "last_error": None,
                    })
                threading.Thread(target=_drain_bundle_queue, daemon=True).start()
            self.send_json({"ok": True, "already_running": not start_worker, "bundle_queue": _bundle_queue_snapshot()})
            return

        if self.path == "/api/qa/run":
            batch = str(body.get("batch", "")).strip()
            ep_id = str(body.get("episode_id", "")).strip()
            mp4_path = safe_resolve_under(OUT_DIR, batch, f"{ep_id}.mp4")
            ep_json = safe_resolve_under(OUT_DIR, batch, f"{ep_id}.json")
            if not mp4_path or not mp4_path.exists():
                self.send_json({"error": "MP4 not found"}, status=404)
                return
            qa_res = run_zero_token_qa(mp4_path, ep_json, build_env())
            self.send_json({"ok": True, "qa": qa_res})
            return

        if self.path == "/api/queue/sync":
            try:
                sync_and_push_state(["state/queue.json", "state/history.json", "state/seeds.json"], "chore: sync queue and seeds from Studio v2", build_env())
                self.send_json({"ok": True, "stdout": "Synced & pushed state/ to origin/main", "stderr": ""})
            except Exception as exc:
                self.send_json({"ok": False, "stdout": "", "stderr": str(exc)}, status=500)
            return

        if self.path == "/api/kisse/publish":
            items_req = body.get("items") or []
            if not items_req:
                self.send_json({"error": "Select at least 1 video to upload to Fiblets Kisse."}, status=400)
                return
            bad_en = [
                str(req.get("episode_id", ""))
                for req in items_req
                if not _is_hindi_ep(
                    str(req.get("episode_id", "")),
                    safe_resolve_under(OUT_DIR, str(req.get("batch", "")), f"{req.get('episode_id', '')}.json"),
                )
            ]
            if bad_en:
                self.send_json({"error": f"Fiblets Kisse only accepts Hindi reels. English video(s) blocked: {', '.join(bad_en)}. Use 'Upload Selected to Fiblets' instead."}, status=400)
                return
            with JOB_LOCK:
                if JOB_STATE["running"]:
                    self.send_json({"error": "A render/upload job is already running."}, status=409)
                    return
                JOB_CANCEL_EVENT.clear()
                JOB_STATE.update({"running": True, "mode": "kisse_upload", "progress": "Uploading to Fiblets Kisse...", "logs": [], "last_error": None})

            def _pub_kisse() -> None:
                try:
                    env = build_env()
                    ts_tag = f"kisse-{datetime.now(ZoneInfo('Asia/Kolkata')).strftime('%Y%m%d-%H%M%S')}"
                    mp4s: list[Path] = []
                    _sync_one_remote_queue("kisse", "state/kisse_queue.json", KISSE_QUEUE_PATH, env=env)
                    kq = load_kisse_queue()
                    existing_items = list(kq.get("items", []))
                    existing_ids = {it.get("episode_id") for it in existing_items}
                    today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date()
                    queued_dates = []
                    for it in existing_items:
                        if any((it.get(p) or {}).get("status", "queued") == "queued" for p in ("youtube", "instagram", "facebook")):
                            try:
                                queued_dates.append(datetime.strptime(it["publish_date"], "%Y-%m-%d").date())
                            except Exception:
                                pass
                    next_date = max(today_ist, max(queued_dates) + timedelta(days=1)) if queued_dates else today_ist

                    new_items = []
                    for req in items_req:
                        b = str(req.get("batch", "")).strip()
                        eid = str(req.get("episode_id", "")).strip()
                        mp4 = safe_resolve_under(OUT_DIR, b, f"{eid}.mp4")
                        jpath = safe_resolve_under(OUT_DIR, b, f"{eid}.json")
                        if mp4 and mp4.exists():
                            mp4s.append(mp4)
                            ep_data = json.loads(jpath.read_text(encoding="utf-8")) if (jpath and jpath.exists()) else {}
                            ep_meta = ep_data.get("metadata") or {}
                            if eid not in existing_ids:
                                yt_title = ep_meta.get("youtube_title") or ep_data.get("title") or eid
                                desc = ep_meta.get("description") or ep_data.get("title") or ""
                                tags = ep_meta.get("tags") or ["shorts", "hindi", "hinglish", "story", "fibletskisse"]
                                ig_cap = f"{yt_title}\n\n{desc}\n\n#shorts #hindishorts #hindistory #viral #fibletskisse"[:2200]
                                first_cmt = ep_meta.get("first_comment") or "Aapko kya lagta hai — sahi hua ya galat? Comment mein batao! 👇"
                                new_items.append({
                                    "episode_id": eid,
                                    "title": ep_data.get("title", eid),
                                    "youtube_title": yt_title,
                                    "youtube_description": desc,
                                    "youtube_tags": tags,
                                    "instagram_caption": ig_cap,
                                    "instagram_comment": first_cmt,
                                    "facebook_description": ig_cap,
                                    "facebook_comment": first_cmt,
                                    "release_tag": ts_tag,
                                    "asset_name": f"{eid}.mp4",
                                    "asset_download_url": f"https://github.com/{KISSE_REPO}/releases/download/{ts_tag}/{eid}.mp4",
                                    "publish_date": next_date.isoformat(),
                                    "uploaded_at": datetime.now(ZoneInfo("Asia/Kolkata")).isoformat(timespec="seconds"),
                                    "youtube": {"status": "queued"},
                                    "instagram": {"status": "queued"},
                                    "facebook": {"status": "queued"},
                                })
                                next_date += timedelta(days=1)
                    if not mp4s:
                        raise RuntimeError("No valid MP4 files found for Fiblets Kisse upload.")
                    run_cmd_stream(
                        ["gh", "release", "create", ts_tag, "--repo", KISSE_REPO, "--title", f"Fiblets Kisse ({ts_tag})", "--notes", "Hindi + Hinglish Shorts", *[str(p) for p in mp4s]],
                        env,
                        f"gh release create ({KISSE_REPO})",
                    )
                    kq["items"] = existing_items + new_items
                    save_kisse_queue(kq)
                    _sync_kisse_state(f"chore(kisse): queue {len(new_items)} Hindi episode(s) ({ts_tag})", env)
                    with JOB_LOCK:
                        JOB_STATE["progress"] = f"Uploaded {len(mp4s)} Hindi video(s) to {KISSE_REPO} ({ts_tag})!"
                except Exception as exc:
                    with JOB_LOCK:
                        JOB_STATE["last_error"] = str(exc)
                        JOB_STATE["progress"] = f"Fiblets Kisse upload failed: {exc}"
                    log_line(f"KISSE UPLOAD ERROR: {exc}")
                finally:
                    JOB_CANCEL_EVENT.clear()
                    with JOB_LOCK:
                        JOB_STATE["running"] = False

            threading.Thread(target=_pub_kisse, daemon=True).start()
            self.send_json({"ok": True})
            return

        if self.path == "/api/queue/unpublish":
            ep_id = str(body.get("episode_id", "")).strip()
            if not ep_id:
                self.send_json({"error": "episode_id is required"}, status=400)
                return
            try:
                env = build_env()
                pull_remote_main_safe(env)
                queue = load_queue()
                target = next((it for it in queue.get("items", []) if it.get("episode_id") == ep_id), None)
                if not target:
                    self.send_json({"error": f"{ep_id} not found in queue.json"}, status=404)
                    return
                _save_unpublished_snapshot(target)
                tag = target.get("release_tag", "")
                asset_name = target.get("asset_name", f"{ep_id}.mp4")
                if tag and asset_name:
                    subprocess.run(
                        ["gh", "release", "delete-asset", tag, asset_name, "--yes"],
                        cwd=str(ROOT), env=env, capture_output=True, text=True, check=False,
                    )
                    rel_chk = subprocess.run(
                        ["gh", "release", "view", tag, "--json", "assets"],
                        cwd=str(ROOT), env=env, capture_output=True, text=True, check=False,
                    )
                    if rel_chk.returncode == 0:
                        rem_assets = json.loads(rel_chk.stdout or "{}").get("assets", [])
                        if not rem_assets:
                            subprocess.run(
                                ["gh", "release", "delete", tag, "--cleanup-tag", "--yes"],
                                cwd=str(ROOT), env=env, capture_output=True, text=True, check=False,
                            )
                queue["items"] = [it for it in queue.get("items", []) if it.get("episode_id") != ep_id]
                save_queue(queue)
                sync_and_push_state(["state/queue.json"], f"chore: return {ep_id} to local studio", env)
                self.send_json({"ok": True, "episode_id": ep_id})
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if self.path in ("/api/queue/reorder", "/api/kisse/reorder"):
            order = body.get("order") or []
            if not isinstance(order, list) or not order:
                self.send_json({"error": "order list is required"}, status=400)
                return
            is_kisse = self.path == "/api/kisse/reorder"
            try:
                env = build_env()
                if not is_kisse:
                    pull_remote_main_safe(env)
                data = load_kisse_queue() if is_kisse else load_queue()
                items = list(data.get("items", []))
                by_id = {it.get("episode_id"): it for it in items if it.get("episode_id")}
                reordered = []
                seen = set()
                for eid in order:
                    if eid in by_id and eid not in seen:
                        reordered.append(by_id[eid])
                        seen.add(eid)
                for it in items:
                    eid = it.get("episode_id")
                    if eid and eid not in seen:
                        reordered.append(it)
                        seen.add(eid)

                # Reassign publish_date slots across queued items in the new priority order
                queued = [it for it in reordered if (it.get("youtube") or {}).get("status", "queued") == "queued"]
                dates = sorted([it.get("publish_date", "") for it in queued if it.get("publish_date")])
                for idx, it in enumerate(queued):
                    if idx < len(dates):
                        it["publish_date"] = dates[idx]

                data["items"] = reordered
                if is_kisse:
                    save_kisse_queue(data)
                    _sync_kisse_state("chore(kisse): reorder publish priority", env)
                else:
                    save_queue(data)
                    sync_and_push_state(["state/queue.json"], "chore: reorder publish priority", env)
                self.send_json({"ok": True})
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if self.path == "/api/publish-time":
            time_ist = str(body.get("time_ist", "")).strip()
            if not re.match(r"^\d{2}:\d{2}$", time_ist):
                self.send_json({"error": "time_ist must be HH:MM (24h)"}, status=400)
                return
            try:
                hh, mm = map(int, time_ist.split(":"))
                total_min = (hh * 60 + mm - 330) % (24 * 60)
                utc_h, utc_m = divmod(total_min, 60)
                cron_expr = f"{utc_m} {utc_h} * * *"
                wrangler_path = ROOT / "cloudflare" / "daily-publish-cron" / "wrangler.toml"
                if wrangler_path.exists():
                    txt = wrangler_path.read_text(encoding="utf-8")
                    txt = re.sub(r'crons\s*=\s*\["[^"]+"\]', f'crons = ["{cron_expr}"]', txt)
                    wrangler_path.write_text(txt, encoding="utf-8")
                    cf_res = subprocess.run(
                        ["npx", "wrangler", "deploy"],
                        cwd=str(wrangler_path.parent),
                        env=build_env(),
                        capture_output=True,
                        text=True,
                        check=False,
                    )
                    cf_ok = cf_res.returncode == 0
                    cf_msg = "Deployed to Cloudflare!" if cf_ok else f"Updated wrangler.toml (CF deploy: {(cf_res.stderr or cf_res.stdout or '').strip()[:160]})"
                else:
                    cf_ok = False
                    cf_msg = "wrangler.toml not found"
                self.send_json({"ok": True, "time_ist": time_ist, "cron": cron_expr, "cf_deployed": cf_ok, "message": cf_msg})
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if self.path in ("/api/queue/publish-now", "/api/kisse/publish-now"):
            is_kisse = self.path.startswith("/api/kisse/")
            repo = KISSE_REPO if is_kisse else "iizzii/fiblets"
            ep_id = str(body.get("episode_id", "")).strip()
            if ep_id:
                if is_kisse and not ep_id.endswith("_hi"):
                    self.send_json({"ok": False, "error": f"Blocked: '{ep_id}' is not a Hindi reel for Fiblets Kisse."}, status=400)
                    return
                if not is_kisse and ep_id.endswith("_hi"):
                    self.send_json({"ok": False, "error": f"Blocked: '{ep_id}' is a Hindi reel and cannot be published to Fiblets."}, status=400)
                    return
                q_items = (load_kisse_queue() if is_kisse else load_queue()).get("items", [])
                if not any(it.get("episode_id") == ep_id for it in q_items):
                    self.send_json({"ok": False, "error": f"'{ep_id}' not found in {'kisse_queue.json' if is_kisse else 'queue.json'}."}, status=404)
                    return
            try:
                env = build_env()
                if is_kisse:
                    _sync_kisse_state("chore(kisse): sync queue before publish-now", env)
                else:
                    sync_and_push_state(["state/queue.json"], "chore: sync queue before publish-now", env)
                cmd = ["gh", "workflow", "run", "daily-publish.yml", "--repo", repo]
                if ep_id:
                    cmd += ["-f", f"force_episode_id={ep_id}"]
                proc = subprocess.run(cmd, cwd=str(ROOT), env=env, capture_output=True, text=True, check=False)
                if proc.returncode != 0:
                    err = (proc.stderr or proc.stdout or "gh workflow run failed").strip()
                    self.send_json({"ok": False, "error": err}, status=500)
                    return
                log_line(f"Triggered immediate publish workflow on {repo}" + (f" ({ep_id})" if ep_id else ""))
                self.send_json({"ok": True, "repo": repo, "episode_id": ep_id})
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if self.path == "/api/kisse/unpublish":
            ep_id = str(body.get("episode_id", "")).strip()
            if not ep_id:
                self.send_json({"error": "episode_id is required"}, status=400)
                return
            try:
                env = build_env()
                kq = load_kisse_queue()
                target = next((it for it in kq.get("items", []) if it.get("episode_id") == ep_id), None)
                if not target:
                    self.send_json({"error": f"{ep_id} not found in kisse_queue.json"}, status=404)
                    return
                tag = target.get("release_tag", "")
                asset_name = target.get("asset_name", f"{ep_id}.mp4")
                if tag and asset_name:
                    subprocess.run(
                        ["gh", "release", "delete-asset", tag, asset_name, "--repo", KISSE_REPO, "--yes"],
                        cwd=str(ROOT), env=env, capture_output=True, text=True, check=False,
                    )
                    rel_chk = subprocess.run(
                        ["gh", "release", "view", tag, "--repo", KISSE_REPO, "--json", "assets"],
                        cwd=str(ROOT), env=env, capture_output=True, text=True, check=False,
                    )
                    if rel_chk.returncode == 0:
                        rem_assets = json.loads(rel_chk.stdout or "{}").get("assets", [])
                        if not rem_assets:
                            subprocess.run(
                                ["gh", "release", "delete", tag, "--repo", KISSE_REPO, "--cleanup-tag", "--yes"],
                                cwd=str(ROOT), env=env, capture_output=True, text=True, check=False,
                            )
                kq["items"] = [it for it in kq.get("items", []) if it.get("episode_id") != ep_id]
                save_kisse_queue(kq)
                _sync_kisse_state(f"chore(kisse): return {ep_id} to local studio", env)
                self.send_json({"ok": True, "episode_id": ep_id})
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if self.path in ("/api/queue/reorder", "/api/kisse/reorder"):
            order = body.get("order") or []
            if not isinstance(order, list) or not order:
                self.send_json({"error": "order list is required"}, status=400)
                return
            is_kisse = self.path == "/api/kisse/reorder"
            try:
                env = build_env()
                if not is_kisse:
                    pull_remote_main_safe(env)
                data = load_kisse_queue() if is_kisse else load_queue()
                items = list(data.get("items", []))
                by_id = {it.get("episode_id"): it for it in items if it.get("episode_id")}
                reordered = []
                seen = set()
                for eid in order:
                    if eid in by_id and eid not in seen:
                        reordered.append(by_id[eid])
                        seen.add(eid)
                for it in items:
                    eid = it.get("episode_id")
                    if eid and eid not in seen:
                        reordered.append(it)
                        seen.add(eid)

                # Reassign publish_date slots across queued items in the new priority order
                queued = [it for it in reordered if (it.get("youtube") or {}).get("status", "queued") == "queued"]
                dates = sorted([it.get("publish_date", "") for it in queued if it.get("publish_date")])
                for idx, it in enumerate(queued):
                    if idx < len(dates):
                        it["publish_date"] = dates[idx]

                data["items"] = reordered
                if is_kisse:
                    save_kisse_queue(data)
                    _sync_kisse_state("chore(kisse): reorder publish priority", env)
                else:
                    save_queue(data)
                    sync_and_push_state(["state/queue.json"], "chore: reorder publish priority", env)
                self.send_json({"ok": True})
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc)}, status=500)
            return

        if self.path == "/api/publish-time":
            time_ist = str(body.get("time_ist", "")).strip()
            if not re.match(r"^\d{2}:\d{2}$", time_ist):
                self.send_json({"error": "time_ist must be HH:MM (24h)"}, status=400)
                return
            try:
                hh, mm = map(int, time_ist.split(":"))
                total_min = (hh * 60 + mm - 330) % (24 * 60)
                utc_h, utc_m = divmod(total_min, 60)
                cron_expr = f"{utc_m} {utc_h} * * *"
                wrangler_path = ROOT / "cloudflare" / "daily-publish-cron" / "wrangler.toml"
                if wrangler_path.exists():
                    txt = wrangler_path.read_text(encoding="utf-8")
                    txt = re.sub(r'crons\s*=\s*\["[^"]+"\]', f'crons = ["{cron_expr}"]', txt)
                    wrangler_path.write_text(txt, encoding="utf-8")
                    cf_res = subprocess.run(
                        ["npx", "wrangler", "deploy"],
                        cwd=str(wrangler_path.parent),
                        env=build_env(),
                        capture_output=True,
                        text=True,
                        check=False,
                    )
                    cf_ok = cf_res.returncode == 0
                    cf_msg = "Deployed to Cloudflare!" if cf_ok else f"Updated wrangler.toml (CF deploy: {(cf_res.stderr or cf_res.stdout or '').strip()[:160]})"
                else:
                    cf_ok = False
                    cf_msg = "wrangler.toml not found"
                self.send_json({"ok": True, "time_ist": time_ist, "cron": cron_expr, "cf_deployed": cf_ok, "message": cf_msg})
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc)}, status=500)
            return

        self.send_error(HTTPStatus.NOT_FOUND)

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length) or b"{}")

        if path.startswith("/api/seeds/"):
            seed_id = path[len("/api/seeds/"):].strip("/")
            seeds = load_seeds()
            for s in seeds:
                if s.get("id") == seed_id:
                    for field in ("title", "pillar", "world", "visual_theme", "hero_prop", "rigs", "hook", "reveal", "banned_concepts", "status", "custom_notes"):
                        if field in body:
                            s[field] = body[field]
                    save_seeds(seeds)
                    self.send_json({"ok": True, "seed": s})
                    return
            self.send_json({"error": "Seed not found"}, status=404)
            return

        if path.startswith("/api/queue/"):
            ep_id = path[len("/api/queue/"):].strip("/")
            queue = load_queue()
            for item in queue.get("items", []):
                if item.get("episode_id") == ep_id:
                    if "publish_date" in body:
                        item["publish_date"] = str(body["publish_date"])
                    if "scheduled_date" in body:
                        item["publish_date"] = str(body["scheduled_date"])
                    if "status" in body:
                        item.setdefault("youtube", {})["status"] = str(body["status"])
                    save_queue(queue)
                    self.send_json({"ok": True, "item": item})
                    return
            self.send_json({"error": "Queue item not found"}, status=404)
            return

        self.send_error(HTTPStatus.NOT_FOUND)

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        qs = parse_qs(parsed.query)

        if path.startswith("/api/seeds/"):
            seed_id = path[len("/api/seeds/"):].strip("/")
            seeds = load_seeds()
            new_seeds = [s for s in seeds if s.get("id") != seed_id]
            if len(new_seeds) == len(seeds):
                self.send_json({"error": "Seed not found"}, status=404)
                return
            save_seeds(new_seeds)
            self.send_json({"ok": True})
            return

        if path.startswith("/api/videos/"):
            parts = path[len("/api/videos/"):].strip("/").split("/")
            if len(parts) != 2:
                self.send_json({"error": "Invalid video path"}, status=400)
                return
            batch, ep_id = parts
            batch_dir = safe_resolve_under(OUT_DIR, batch)
            if not batch_dir or not batch_dir.is_dir():
                self.send_json({"error": "Batch not found"}, status=404)
                return
            deleted = []
            for ext in (".mp4", ".json", ".review.json", "_qa.png", "_qa.json", "_mix.wav"):
                f = safe_resolve_under(batch_dir, f"{ep_id}{ext}")
                if f and f.exists():
                    f.unlink()
                    deleted.append(f.name)
            discard_flag = qs.get("discard_seed", ["0"])[0] in ("1", "true", "yes")
            seeds = load_seeds()
            seeds_changed = False
            for s in seeds:
                linked = list(s.get("linked_episodes") or [])
                if ep_id in linked:
                    linked = [x for x in linked if x != ep_id]
                    s["linked_episodes"] = linked
                    if discard_flag:
                        s["status"] = "discarded"
                    elif s.get("status") not in ("queued", "published") and not linked:
                        s["status"] = "unused"
                    seeds_changed = True
            if seeds_changed:
                save_seeds(seeds)
            self.send_json({"ok": True, "deleted": deleted})
            return

        if path.startswith("/api/batches/"):
            batch = path[len("/api/batches/"):].strip("/")
            batch_dir = safe_resolve_under(OUT_DIR, batch)
            if not batch_dir or not batch_dir.is_dir():
                self.send_json({"error": "Batch not found"}, status=404)
                return
            shutil.rmtree(batch_dir)
            self.send_json({"ok": True})
            return

        if path.startswith("/api/queue/"):
            ep_id = path[len("/api/queue/"):].strip("/")
            queue = load_queue()
            items = queue.get("items", [])
            new_items = [i for i in items if i.get("episode_id") != ep_id]
            if len(new_items) == len(items):
                self.send_json({"error": "Queue item not found"}, status=404)
                return
            queue["items"] = new_items
            save_queue(queue)
            self.send_json({"ok": True})
            return

        self.send_error(HTTPStatus.NOT_FOUND)


def main() -> None:
    removed = cleanup_empty_batch_dirs()
    if removed:
        print(f"Cleaned up {removed} empty batch folder(s) in out/ and tmp/", flush=True)
    port = int(os.getenv("STUDIO_PORT", "8765"))
    server = ThreadingHTTPServer(("127.0.0.1", port), StudioHandler)
    print(f"fiblets Studio running at http://127.0.0.1:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
