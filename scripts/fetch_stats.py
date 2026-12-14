#!/usr/bin/env python3
"""Pull real performance numbers for published episodes into state/history.json.

generate_batch.py reads `history[*].stats.score` to:
  - show the model WHAT WORKED / UNDERPERFORMED hooks and titles, and
  - weight seed selection toward pillars that beat the channel average.

Sources (each optional, skipped when credentials are missing):
  - YouTube Data API v3 `videos.list(part=statistics)`:
      * YT_API_KEY (simplest: public stats only), or
      * YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN minted with the youtube.readonly scope
        (re-run scripts/setup_youtube_oauth.py once after this upgrade).
  - Instagram Graph API media fields: IG_ACCESS_TOKEN (like_count, comments_count, plus insights when allowed).

Usage:
  python scripts/fetch_stats.py            # update state/history.json
  python scripts/fetch_stats.py --dry-run  # print the table only
"""
from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
QUEUE_PATH = ROOT / "state" / "queue.json"
HISTORY_PATH = ROOT / "state" / "history.json"
GRAPH_API = "https://graph.facebook.com/v21.0"
YT_API = "https://www.googleapis.com/youtube/v3/videos"


def engagement_score(views: int, likes: int, comments: int, shares: int = 0, saves: int = 0) -> float:
    """Channel-relative ranking score. Comments/shares/saves are weighted heavily because they
    are the strongest signals that a story was funny or share-worthy, not just watched."""
    return float(views + 25 * likes + 60 * comments + 80 * shares + 50 * saves)


def _yt_access_token() -> str:
    cid = os.getenv("YT_CLIENT_ID", "").strip()
    secret = os.getenv("YT_CLIENT_SECRET", "").strip()
    refresh = os.getenv("YT_REFRESH_TOKEN", "").strip()
    if not (cid and secret and refresh):
        return ""
    resp = requests.post(
        "https://oauth2.googleapis.com/token",
        data={"client_id": cid, "client_secret": secret, "refresh_token": refresh, "grant_type": "refresh_token"},
        timeout=20,
    )
    if not resp.ok:
        print(f"[YouTube] token refresh failed: {resp.status_code} {resp.text[:120]}")
        return ""
    return str(resp.json().get("access_token", ""))


def fetch_youtube(video_ids: list[str]) -> dict[str, dict[str, int]]:
    if not video_ids:
        return {}
    api_key = os.getenv("YT_API_KEY", "").strip()
    headers: dict[str, str] = {}
    params: dict[str, Any] = {"part": "statistics"}
    if api_key:
        params["key"] = api_key
    else:
        token = _yt_access_token()
        if not token:
            print("[YouTube] No YT_API_KEY or OAuth credentials; skipping YouTube stats.")
            return {}
        headers["Authorization"] = f"Bearer {token}"

    out: dict[str, dict[str, int]] = {}
    for i in range(0, len(video_ids), 50):
        params["id"] = ",".join(video_ids[i : i + 50])
        resp = requests.get(YT_API, params=params, headers=headers, timeout=20)
        if not resp.ok:
            print(
                f"[YouTube] stats request failed ({resp.status_code}). If this is a 403 insufficient scope, set "
                "YT_API_KEY or re-mint YT_REFRESH_TOKEN with scripts/setup_youtube_oauth.py. "
                f"{resp.text[:160]}"
            )
            return out
        for item in resp.json().get("items", []):
            st = item.get("statistics", {})
            out[item["id"]] = {
                "views": int(st.get("viewCount", 0) or 0),
                "likes": int(st.get("likeCount", 0) or 0),
                "comments": int(st.get("commentCount", 0) or 0),
            }
    return out


def fetch_instagram(media_id: str) -> dict[str, int]:
    token = os.getenv("IG_ACCESS_TOKEN", "").strip()
    if not token or not media_id:
        return {}
    stats: dict[str, int] = {}
    try:
        r = requests.get(
            f"{GRAPH_API}/{media_id}", params={"fields": "like_count,comments_count", "access_token": token}, timeout=20
        )
        if r.ok:
            j = r.json()
            stats["likes"] = int(j.get("like_count", 0) or 0)
            stats["comments"] = int(j.get("comments_count", 0) or 0)
        # Insights metric names change between Graph versions; treat every one as optional.
        r2 = requests.get(
            f"{GRAPH_API}/{media_id}/insights",
            params={"metric": "views,shares,saved", "access_token": token},
            timeout=20,
        )
        if r2.ok:
            for m in r2.json().get("data", []):
                vals = m.get("values") or [{}]
                stats[{"saved": "saves"}.get(m.get("name"), m.get("name"))] = int(vals[0].get("value", 0) or 0)
    except requests.RequestException as exc:
        print(f"[Instagram] {media_id}: {exc}")
    return stats


def main() -> None:
    load_dotenv(ROOT / ".env")
    ap = argparse.ArgumentParser(description="Fetch YouTube/Instagram stats into state/history.json")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    queue = json.loads(QUEUE_PATH.read_text(encoding="utf-8")) if QUEUE_PATH.exists() else {"items": []}
    history = json.loads(HISTORY_PATH.read_text(encoding="utf-8")) if HISTORY_PATH.exists() else {"episodes": []}
    hist_by_id = {h.get("episode_id"): h for h in history.get("episodes", [])}

    published = [it for it in queue.get("items", []) if (it.get("youtube") or {}).get("video_id") or (it.get("instagram") or {}).get("media_id")]
    yt_ids = [it["youtube"]["video_id"] for it in published if (it.get("youtube") or {}).get("video_id")]
    yt_stats = fetch_youtube(yt_ids)

    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    rows = []
    for it in published:
        ep_id = it["episode_id"]
        yt = yt_stats.get((it.get("youtube") or {}).get("video_id") or "", {})
        ig = fetch_instagram((it.get("instagram") or {}).get("media_id") or "")
        views = yt.get("views", 0) + ig.get("views", 0)
        likes = yt.get("likes", 0) + ig.get("likes", 0)
        comments = yt.get("comments", 0) + ig.get("comments", 0)
        shares, saves = ig.get("shares", 0), ig.get("saves", 0)
        if not (yt or ig):
            continue
        stats = {
            "views": views, "likes": likes, "comments": comments, "shares": shares, "saves": saves,
            "youtube": yt, "instagram": ig,
            "score": engagement_score(views, likes, comments, shares, saves),
            "fetched_at": now,
        }
        h = hist_by_id.get(ep_id)
        if h is None:
            h = {"episode_id": ep_id, "title": it.get("youtube_title", ep_id), "publish_date": it.get("publish_date", "")}
            history.setdefault("episodes", []).append(h)
            hist_by_id[ep_id] = h
        h["stats"] = stats
        rows.append((stats["score"], ep_id, views, likes, comments, h.get("title", "")))

    rows.sort(reverse=True)
    print(f"{'score':>10} {'views':>8} {'likes':>6} {'cmts':>5}  episode / title")
    for score, ep_id, v, l, c, title in rows:
        print(f"{score:>10.0f} {v:>8} {l:>6} {c:>5}  {ep_id} / {title[:60]}")

    if args.dry_run:
        print("Dry run: state/history.json not modified.")
        return
    HISTORY_PATH.write_text(json.dumps(history, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Updated stats for {len(rows)} episodes in {HISTORY_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
