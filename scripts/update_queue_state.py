#!/usr/bin/env python3
"""Updates state/queue.json (next consecutive IST calendar days without overwriting existing queued days)
and state/history.json (anti-repeat ledger), then prints an ASCII summary table.
"""
from __future__ import annotations

import argparse
import json
import random
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
QUEUE_PATH = ROOT / "state" / "queue.json"
HISTORY_PATH = ROOT / "state" / "history.json"
IST = ZoneInfo("Asia/Kolkata")


def next_start_date(existing_items: list[dict], today_ist: date) -> date:
    """If queue already has scheduled items >= today, start on latest_date + 1; otherwise start today."""
    latest: date | None = None
    for item in existing_items:
        raw = item.get("publish_date")
        if not raw:
            continue
        try:
            d = date.fromisoformat(raw)
        except ValueError:
            continue
        if d >= today_ist and (latest is None or d > latest):
            latest = d
    return (latest + timedelta(days=1)) if latest is not None else today_ist


def main() -> None:
    parser = argparse.ArgumentParser(description="Append passed batch episodes to state/queue.json and state/history.json.")
    parser.add_argument("--manifest", required=True, help="Path to tmp/batch_YYYYMMDD/manifest.json")
    parser.add_argument("--release-tag", required=True, help="GitHub Release tag")
    parser.add_argument("--assets-json", required=True, help="JSON file from `gh release view --json assets`")
    parser.add_argument("--passed-ids", nargs="+", required=True, help="List of episode_ids that passed QA and were uploaded")
    args = parser.parse_args()

    manifest = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    manifest_by_id = {e["episode_id"]: e for e in manifest.get("episodes", [])}

    assets_payload = json.loads(Path(args.assets_json).read_text(encoding="utf-8"))
    url_by_asset: dict[str, str] = {}
    for a in assets_payload.get("assets", []):
        name = a.get("name")
        url = a.get("url") or a.get("browser_download_url")
        if name and url:
            url_by_asset[name] = url

    queue_data = (
        json.loads(QUEUE_PATH.read_text(encoding="utf-8"))
        if QUEUE_PATH.exists()
        else {"version": 1, "timezone": "Asia/Kolkata", "items": []}
    )
    history_data = (
        json.loads(HISTORY_PATH.read_text(encoding="utf-8"))
        if HISTORY_PATH.exists()
        else {"version": 1, "episodes": []}
    )

    today_ist = datetime.now(IST).date()
    start_d = next_start_date(queue_data.get("items", []), today_ist)
    existing_ids = {item.get("episode_id") for item in queue_data.get("items", [])}
    existing_hist_ids = {h.get("episode_id") for h in history_data.get("episodes", [])}

    added_rows: list[tuple[str, str, str, str]] = []
    day_offset = 0

    for ep_id in args.passed_ids:
        if ep_id in existing_ids:
            continue
        m_entry = manifest_by_id.get(ep_id)
        if not m_entry:
            continue
        ep_json = json.loads(Path(m_entry["json_path"]).read_text(encoding="utf-8"))
        asset_name = f"{ep_id}.mp4"
        download_url = url_by_asset.get(asset_name)
        if not download_url:
            raise RuntimeError(f"Uploaded asset URL not found in release {args.release_tag} for {asset_name}")

        pub_date = (start_d + timedelta(days=day_offset)).isoformat()
        day_offset += 1
        meta = ep_json.get("metadata", {})
        pillar = str(ep_json.get("pillar") or ep_json.get("_history_meta", {}).get("topic_category") or "loophole")
        raw_tags = list(meta.get("youtube_tags") or [])
        base_tags = ["shorts", "true story", "animated story", "did you know", "mind blown", "fiblets", pillar.replace("_", " ")]
        yt_tags = list(dict.fromkeys([str(t).strip() for t in [*raw_tags, *base_tags] if str(t).strip()]))[:14]
        hash_str = " ".join(f"#{t.lstrip('#').replace(' ', '')}" for t in yt_tags[:9])

        yt_comment_pool = {
            "engineering": [
                "Would you actually trust the math enough to test this yourself? 😅👇",
                "Engineers back then really had zero chill 😂 Would you step up to test it?",
                "Wait till you notice how simple the fix actually was — did you catch it? 👀",
            ],
            "wartime": [
                "History reads like a movie script sometimes 😂 Which part surprised you most?",
                "Imagine the enemy commander trying to explain this report later 💀👇",
                "Real talk: genius strategy or pure luck? What do you think? 🤔",
            ],
            "loophole": [
                "Wait until you realize this was 100% legal at the time 😭 Would you try it?",
                "Zero rules broken, maximum chaos 😂 Rate this loophole 1–10👇",
                "Be honest — if you found this loophole tomorrow, are you using it or walking away? 👀",
            ],
            "design_secret": [
                "You’ve probably walked past this a hundred times without noticing 😂 Did you know why?",
                "Once someone points this out, you literally can't unsee it 👀👇",
                "Simple design detail, huge physics reason — did you guess it before the reveal? 🤔",
            ],
        }
        ig_comment_pool = [
            "Okay real talk — did you see that ending coming? 😅👇",
            "Tell me I’m not the only one who just learned this today 🤯",
            "Tag that one friend who always knows random genius facts 😂👇",
        ]
        fb_comment_pool = [
            "Still wild that this actually happened in real life 😂 What would you have done?",
            "Honestly one of my favorite weird true stories — did you guess the twist early? 👇",
            "Share this with someone who loves wild true stories! 😅",
        ]

        ep_title = str(ep_json.get("title") or ep_id).strip()
        yt_desc = (meta.get("youtube_description") or "").strip()
        if "#shorts" not in yt_desc.lower():
            yt_desc = f"{yt_desc}\n\n#Shorts #TrueStory #Fiblets".strip()

        ig_base = (meta.get("instagram_caption") or ep_title).strip()
        if "#" not in ig_base and hash_str:
            ig_base = f"{ig_base}\n\nDrop your thoughts below 👇\n\n{hash_str} #reels #reelsinstagram #storytime"

        fb_desc = (meta.get("facebook_description") or "").strip()
        if not fb_desc:
            fb_core = (meta.get("instagram_caption") or ep_title).split("#")[0].strip()
            fb_short_tags = " ".join(f"#{t.lstrip('#').replace(' ', '')}" for t in yt_tags[:5])
            fb_desc = f"{fb_core}\n\nWould you have seen this coming? Let me know below 👇\n\n{fb_short_tags} #Reels"

        queue_item = {
            "episode_id": ep_id,
            "publish_date": pub_date,
            "uploaded_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
            "release_tag": args.release_tag,
            "asset_name": asset_name,
            "asset_download_url": download_url,
            "youtube_title": meta.get("youtube_title", ep_title),
            "youtube_description": yt_desc,
            "youtube_tags": yt_tags,
            "youtube_comment": meta.get("youtube_comment") or random.choice(yt_comment_pool.get(pillar, yt_comment_pool["loophole"])),
            "instagram_caption": ig_base,
            "instagram_comment": meta.get("instagram_comment") or random.choice(ig_comment_pool),
            "facebook_description": fb_desc,
            "facebook_comment": meta.get("facebook_comment") or random.choice(fb_comment_pool),
            "youtube": {"status": "queued", "video_id": None, "published_at": None, "error": None},
            "instagram": {"status": "queued", "media_id": None, "published_at": None, "error": None},
            "facebook": {"status": "queued", "video_id": None, "published_at": None, "error": None},
        }
        queue_data["items"].append(queue_item)
        added_rows.append((pub_date, ep_id, ep_json.get("world", ep_json.get("set", "")), ep_json.get("title", "")))

        if ep_id not in existing_hist_ids:
            history_data["episodes"].append(
                {
                    "episode_id": ep_id,
                    "created_date": today_ist.isoformat(),
                    "publish_date": pub_date,
                    "world": ep_json.get("world", ep_json.get("set", "")),
                    "cast": m_entry.get("cast", []),
                    "title": ep_json.get("title", ""),
                    "premise_summary": m_entry.get("premise_summary", ""),
                    "punchline_summary": m_entry.get("punchline_summary", ""),
                    "topic_category": m_entry.get("topic_category", ""),
                }
            )

    QUEUE_PATH.write_text(json.dumps(queue_data, indent=2) + "\n", encoding="utf-8")
    HISTORY_PATH.write_text(json.dumps(history_data, indent=2) + "\n", encoding="utf-8")

    # Mark matching Story Vault seeds as "queued"
    seeds_path = ROOT / "state" / "seeds.json"
    if seeds_path.exists():
        try:
            raw_seeds = json.loads(seeds_path.read_text(encoding="utf-8"))
            seed_list = raw_seeds.get("seeds", []) if isinstance(raw_seeds, dict) else raw_seeds
            queued_eps = set(args.passed_ids)
            changed = False
            for s in seed_list:
                linked = set(s.get("linked_episodes") or [])
                if linked & queued_eps or s.get("id") in {m.get("seed_id") for m in manifest_by_id.values() if m.get("episode_id") in queued_eps}:
                    s["status"] = "queued"
                    changed = True
            if changed:
                if isinstance(raw_seeds, dict):
                    raw_seeds["seeds"] = seed_list
                    seeds_path.write_text(json.dumps(raw_seeds, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
                else:
                    seeds_path.write_text(json.dumps({"version": 1, "seeds": seed_list}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        except Exception as exc:
            print(f"Warning: could not update seed statuses: {exc}")

    # Clean ASCII summary table
    print("\n+--------------+------------------+---------------------+------------------------------------------------+")
    print("| Publish IST  | Episode ID       | World               | Title                                          |")
    print("+--------------+------------------+---------------------+------------------------------------------------+")
    for pub_date, ep_id, world_name, title in added_rows:
        t_clip = (title[:44] + "..") if len(title) > 46 else title
        print(f"| {pub_date:<12} | {ep_id:<16} | {world_name:<19} | {t_clip:<46} |")
    print("+--------------+------------------+---------------------+------------------------------------------------+\n")


if __name__ == "__main__":
    main()
