#!/usr/bin/env python3
"""Mine fresh, virality-scored story seeds into state/seeds.json.

Two LLM passes through the existing multi-provider router:
  1. Brainstorm: N candidate TRUE stories with comedy potential, spread across all pillars.
  2. Score:      a separate harsh "viral editor" pass rates each candidate 1-10 on
                 surprise, relatability, visual_potential, comedy_potential, share_urge.
Candidates are de-duplicated against history/seeds (same gate generate_batch.py uses), and only those
scoring >= --min-score are appended as `unused` seeds with a `virality_score` field. select_seeds_for_batch()
already prefers higher virality_score seeds.

Usage:
  python scripts/mine_seeds.py --count 12 --min-score 7.0
  python scripts/mine_seeds.py --pillars petty_revenge malicious_compliance --dry-run
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import generate_batch as gb  # noqa: E402

VISUAL_THEMES = [
    "noir_night_heist", "noir_night_raid", "red_canyon_day", "muddy_trench_amber", "vintage_brass_1854",
    "modern_steel_storm", "ocean_storm_teal", "tropical_dusk_sea", "war_room_blueprints", "bright_pop_day",
    "mall_neon_crisp", "sunny_suburb_vs_factory", "luxury_lounge_gold", "cargo_industrial_blue",
    "cobalt_lake_cutaway", "emerald_morning_park",
]
HERO_PROPS = [
    "elevator_shaft_cable", "giant_golden_pendulum", "bomber_blueprint_board", "hollow_skyscraper_wind",
    "conical_train_wheels", "rooftop_fake_houses", "palm_tree_warship", "inflatable_rubber_tank", "dazzle_zebra_ship",
    "wooden_eiffel_decoy", "turf_shop_tunnel_vault", "mountain_of_pudding", "vip_buffet_ticket_loop",
    "wooden_human_crate", "eiffel_scrap_contract", "dam_glory_hole_funnel", "dimpled_golf_airflow",
    "revolving_door_windtunnel", "escalator_brush_gears", "ridged_gold_coin_press", "generic_artifact",
]
RIGS = ["CutawayRevealRig", "NewspaperPropRig", "ScreenMonitorRig", "TimeGaugeRig", "DiagramCardRig", "CartoonGagFX", "ExplosionClimaxRig"]
WORLDS = list(gb.WORLD_ANCHORS.keys())
PILLARS = list(gb.PILLAR_MUSIC_MAP.keys())


class CandidateSeed(BaseModel):
    title: str = Field(min_length=8, max_length=90)
    pillar: str
    world: str
    visual_theme: str
    hero_prop: str
    rigs: list[str] = Field(default_factory=list)
    hook: str = Field(min_length=10)
    reveal: str = Field(min_length=10)
    why_funny: str = ""
    banned_concepts: list[str] = Field(default_factory=list)


class CandidateList(BaseModel):
    seeds: list[CandidateSeed] = Field(min_length=1)


class SeedScore(BaseModel):
    index: int
    surprise: int = Field(ge=1, le=10)
    relatability: int = Field(ge=1, le=10)
    visual_potential: int = Field(ge=1, le=10)
    comedy_potential: int = Field(ge=1, le=10)
    share_urge: int = Field(ge=1, le=10)
    verdict: Literal["keep", "drop"] = "keep"

    @property
    def total(self) -> float:
        # Comedy + share urge weigh double: those drive comments, shares and rewatches
        return round(
            (self.surprise + self.relatability + self.visual_potential + 2 * self.comedy_potential + 2 * self.share_urge) / 7.0,
            2,
        )


class ScoreList(BaseModel):
    scores: list[SeedScore]


def _brainstorm(count: int, pillars: list[str], provider: str, model: str) -> list[CandidateSeed]:
    import llm_router

    titles, tags = gb.build_unified_blocklist()
    sys_p = (
        "You find TRUE stories that make perfect 60-second animated comedy Shorts for the channel 'Fiblets'.\n"
        "Great picks: real people outsmarting pompous bosses or silly rules, legendary petty revenge, malicious compliance, "
        "accidental inventions, animals outwitting humans, absurd laws exploited, spectacular harmless fails, corporate blunders, "
        "wartime decoys and engineering paradoxes. The story must be verifiable, surprising, kind (punch up, never at victims), "
        "and explainable in one visual twist.\n"
        f"Spread picks across these pillars: {', '.join(pillars)}\n"
        f"Allowed world: {' | '.join(WORLDS)}\n"
        f"Allowed visual_theme: {' | '.join(VISUAL_THEMES)}\n"
        f"Allowed hero_prop (use generic_artifact if nothing fits): {' | '.join(HERO_PROPS)}\n"
        f"Allowed rigs: {', '.join(RIGS)}\n"
        "hook = one-sentence paradox with a number/stake and a contradiction. reveal = the visual twist. "
        "why_funny = the comedic engine in one line. banned_concepts = 3-5 lowercase tags.\n"
        "NEVER repeat or resemble:\n"
        f"Titles: {titles[-60:]}\nTags: {sorted(tags)[:60]}\n"
        'Return JSON: {"seeds": [...]}'
    )
    res, _ = llm_router.generate_validated_json(
        sys_p, f"Find {count} fresh story seeds.", CandidateList,
        force_provider=provider, force_model=model, temperature=0.95, max_tokens=6000,
    )
    return res.seeds


def _score(cands: list[CandidateSeed], provider: str, model: str) -> dict[int, SeedScore]:
    import llm_router

    listing = "\n".join(f"{i}. {c.title} | hook: {c.hook} | twist: {c.reveal} | funny: {c.why_funny}" for i, c in enumerate(cands))
    sys_p = (
        "You are a ruthless Shorts/Reels editor who has watched 10,000 viral clips. Score each story idea 1-10 on: "
        "surprise, relatability, visual_potential (can a cartoon show it?), comedy_potential, share_urge "
        "('I need to send this to someone'). Be harsh: average ideas get 5. verdict='drop' if it is not true, "
        "mean-spirited, too complex for 60s, or boring.\n"
        'Return JSON: {"scores":[{"index":0,"surprise":7,"relatability":6,"visual_potential":8,"comedy_potential":7,"share_urge":6,"verdict":"keep"}]}'
    )
    res, _ = llm_router.generate_validated_json(
        sys_p, listing, ScoreList, force_provider=provider, force_model=model, temperature=0.2, max_tokens=3000,
    )
    return {s.index: s for s in res.scores}


def _normalize(c: CandidateSeed) -> CandidateSeed:
    c.pillar = c.pillar if c.pillar in PILLARS else "loophole"
    c.world = c.world if c.world in WORLDS else "facility_interior"
    c.visual_theme = c.visual_theme if c.visual_theme in VISUAL_THEMES else "bright_pop_day"
    c.hero_prop = c.hero_prop if c.hero_prop in HERO_PROPS else "generic_artifact"
    c.rigs = [r for r in c.rigs if r in RIGS] or ["CutawayRevealRig", "NewspaperPropRig"]
    c.banned_concepts = [str(t).strip().lower() for t in c.banned_concepts if str(t).strip()][:5]
    return c


def main() -> None:
    load_dotenv(ROOT / ".env", override=True)
    ap = argparse.ArgumentParser(description="Mine virality-scored story seeds into state/seeds.json")
    ap.add_argument("--count", type=int, default=12, help="Candidates to brainstorm (default 12)")
    ap.add_argument("--min-score", type=float, default=7.0, help="Minimum weighted virality score to keep (1-10)")
    ap.add_argument("--pillars", nargs="*", default=[], help="Restrict to these pillars (default: all, comedy-weighted)")
    ap.add_argument("--provider", default="")
    ap.add_argument("--model", default="")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    pillars = [p for p in args.pillars if p in PILLARS] or (sorted(gb.COMEDY_PILLARS) + ["loophole", "design_secret", "engineering", "wartime"])
    cands = [_normalize(c) for c in _brainstorm(args.count, pillars, args.provider, args.model)]
    scores = _score(cands, args.provider, args.model)

    blocked_titles, blocked_tags = gb.build_unified_blocklist()
    seeds = gb.load_seeds()
    existing_ids = {s.get("id") for s in seeds}
    next_num = len(seeds) + 1
    kept = []
    for i, c in enumerate(cands):
        sc = scores.get(i)
        total = sc.total if sc else 0.0
        conflict = gb.check_similarity_conflict(c.title, c.banned_concepts, blocked_titles, blocked_tags)
        status = "KEEP"
        if not sc or sc.verdict == "drop":
            status = "DROP (editor)"
        elif total < args.min_score:
            status = f"DROP (<{args.min_score})"
        elif conflict:
            status = f"DROP (dup: {conflict[:40]})"
        print(f"{total:>5.2f}  {status:<28} [{c.pillar}] {c.title}")
        if status != "KEEP":
            continue
        while f"seed_{next_num:02d}" in existing_ids:
            next_num += 1
        sid = f"seed_{next_num:02d}"
        existing_ids.add(sid)
        blocked_titles.append(c.title)
        blocked_tags |= set(c.banned_concepts)
        kept.append({
            "id": sid,
            "title": c.title,
            "pillar": c.pillar,
            "world": c.world,
            "visual_theme": c.visual_theme,
            "hero_prop": c.hero_prop,
            "rigs": c.rigs,
            "hook": c.hook,
            "reveal": c.reveal,
            "banned_concepts": c.banned_concepts,
            "status": "unused",
            "custom_notes": f"Comedic engine: {c.why_funny}" if c.why_funny else "",
            "virality_score": total,
            "virality_breakdown": sc.model_dump(exclude={"index", "verdict"}) if sc else {},
            "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "linked_episodes": [],
        })

    print(f"\nKept {len(kept)}/{len(cands)} candidates.")
    if args.dry_run or not kept:
        return
    gb.save_seeds(seeds + kept)
    print(f"Appended {len(kept)} seeds to state/seeds.json")


if __name__ == "__main__":
    main()
