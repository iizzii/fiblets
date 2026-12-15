#!/usr/bin/env python3
"""
Normalize & enrich Fiblets episode JSON scripts so they strictly match EpisodeSchema
(src/schema/episode.schema.ts) and wire all upgraded engine features (metadata nesting,
scene_mode sub-scenes, corrected rig illustrations/diagrams/silhouettes/projectiles,
world_fx triggers, upgraded poses, emphasis_words, beat_pause_ms, and comedy SFX).
"""
from __future__ import annotations

import argparse
import copy
import json
import re
from pathlib import Path
from typing import Any


ENGAGEMENT_BY_SEED: dict[str, dict[str, str]] = {
    "ep_20261215_seed_01": {
        "youtube_comment": "Would you have noticed the missing bullet holes, or armored the wings? 👇",
        "instagram_comment": "Tag someone who always spots the flaw nobody else sees 🧠",
        "facebook_description": "In 1943, mathematician Abraham Wald saved thousands of pilots by armoring the exact spots where returning bombers had ZERO bullet holes. What's your favorite survivorship bias example? #history #math #ww2 #engineering",
        "facebook_comment": "The wildest part: the military almost threw his report out until he asked where the missing planes were.",
        "fact_or_fib_question": "Fact or Fib: Abraham Wald recommended putting ZERO extra armor on the areas with the most bullet holes?",
        "fact_or_fib_answer": "FACT! The bullet-riddled wings proved planes could survive hits there—the unmarked engines were fatal.",
    },
    "ep_20261215_seed_02": {
        "youtube_comment": "Would you live on the 88th floor of a pencil skyscraper with empty wind holes? 👇",
        "instagram_comment": "Tag a friend who would get seasick on the penthouse floor 🏙️",
        "facebook_description": "Why does a billion-dollar New York skyscraper leave entire multimillion-dollar floors completely empty and open to the wind? Vortex shedding physics! #architecture #engineering #skyscraper #nyc",
        "facebook_comment": "Leaving prime Manhattan square footage completely empty sounds insane—until the wind tunnel math comes in.",
        "fact_or_fib_question": "Fact or Fib: Empty wind-slot floors cut wind sway by breaking up swirling vortices behind the tower?",
        "fact_or_fib_answer": "FACT! Letting air bleed straight through breaks rhythmic Karman vortex shedding before it rocks the tower.",
    },
    "ep_20261215_seed_03": {
        "youtube_comment": "Did you know train wheels are actually cones, not flat cylinders? 👇",
        "instagram_comment": "Tag an engineering nerd who loves hidden physics hacks 🚂",
        "facebook_description": "A 10,000-ton train has no steering wheel and solid steel axles—yet it glides smoothly around sharp canyon curves using pure geometry! #engineering #trains #physics #didyouknow",
        "facebook_comment": "Richard Feynman has a legendary interview explaining this exact cone trick in under a minute.",
        "fact_or_fib_question": "Fact or Fib: Train wheel flanges are what normally steer trains around every curve?",
        "fact_or_fib_answer": "FIB! The sloped conical wheel tread self-steers the axle; flanges are mainly an emergency guardrail.",
    },
    "ep_20261215_seed_04": {
        "youtube_comment": "Greatest stealth disguise in naval history—genius or pure luck? 👇",
        "instagram_comment": "Tag someone who could pull off disguising a warship as a bush 🌴🚢",
        "facebook_description": "Trapped behind enemy lines in 1942, 45 Dutch sailors covered their steel minesweeper in jungle trees and sailed 8 days to Australia disguised as a floating island! #ww2 #history #navy #stealth",
        "facebook_comment": "They had to cut fresh leaves every morning because wilted brown foliage would blow their cover!",
        "fact_or_fib_question": "Fact or Fib: HNLMS Abraham Crijnssen only moved at night and sat frozen like an island by day?",
        "fact_or_fib_answer": "FACT! Moving by day would leave a white foam wake that scout pilots could spot instantly from the air.",
    },
    "ep_20261215_seed_05": {
        "youtube_comment": "Would those wild zebra stripes fool your eyes through a periscope? 👇",
        "instagram_comment": "Tag a friend who loves optical illusions 🦓⚓",
        "facebook_description": "During WWI, the Allies painted giant warships like screaming zebras—not to hide them, but to scramble submarine torpedo math! #history #ww1 #opticalillusion #navy",
        "facebook_comment": "British artist Norman Wilkinson invented Dazzle Camouflage, and over 4,000 ships sailed in unique geometric patterns.",
        "fact_or_fib_question": "Fact or Fib: Dazzle camouflage was designed to make ships completely invisible at sea?",
        "fact_or_fib_answer": "FIB! It wasn't for hiding—it broke up the silhouette so U-boat gunners misjudged speed and heading.",
    },
    "ep_20261215_seed_06": {
        "youtube_comment": "Opening a fake grass shop next to a bank just to haul tunnel dirt—genius or crazy? 👇",
        "instagram_comment": "Tag someone who overthinks every detail of a plan 🌱🏦",
        "facebook_description": "In 2005, thieves opened a fake landscaping shop in Fortaleza, Brazil—not to sell turf, but to disguise 30 tons of dirt dug from a 250-foot tunnel into the Central Bank! #heist #truestory #history #brazil",
        "facebook_comment": "They even wired electric lights and air conditioning inside the tunnel over three months of digging.",
        "fact_or_fib_question": "Fact or Fib: The Fortaleza bank heist tunnel had both electric lighting and air conditioning?",
        "fact_or_fib_answer": "FACT! The crew lined the 250-foot tunnel with wood, lights, and ventilation to work undetected for 90 days.",
    },
    "ep_20261215_seed_07": {
        "youtube_comment": "Would you raid 10 grocery stores for 12,150 cups of pudding to fly free for life? 👇",
        "instagram_comment": "Tag your cheapest travel buddy who would 100% try this 🍮✈️",
        "facebook_description": "In 1999, engineer David Phillips spotted a 25-cent pudding loophole, bought 12,150 cups, donated them to charity, and flew free for life! #loophole #travelhack #truestory #genius",
        "facebook_comment": "Donating the pudding to the Salvation Army got volunteers to peel the barcodes AND gave him a tax deduction!",
        "fact_or_fib_question": "Fact or Fib: The Pudding Guy earned over 1.25 million frequent flyer miles from 25-cent cups?",
        "fact_or_fib_answer": "FACT! Healthy Choice honored the promotion and awarded David Phillips 1,253,000 miles.",
    },
    "ep_20261215_seed_08": {
        "youtube_comment": "300 free VIP airport buffets on one refundable ticket—brilliant loophole or shameless? 👇",
        "instagram_comment": "Tag a friend who would eat at the airport lounge every single day 🍽️✈️",
        "facebook_description": "One clever traveler bought a single fully refundable first-class ticket, ate gourmet VIP airport buffets 300 times in a year, then refunded it for 100% cash back! #travelhack #loophole #aviation #truestory",
        "facebook_comment": "He never broke a single law—every rebooking and final refund followed the airline's exact fare rules.",
        "fact_or_fib_question": "Fact or Fib: The airline could legally arrest him for rebooking his ticket 300 times?",
        "fact_or_fib_answer": "FIB! Because the first-class fare allowed unlimited free changes and refunds, he didn't break any law.",
    },
    "ep_20261215_seed_09": {
        "youtube_comment": "How did Victor Lustig convince a millionaire to buy the Eiffel Tower—and ask for a bribe?! 👇",
        "instagram_comment": "Tag a friend smooth enough to sell a national monument 🗼💼",
        "facebook_description": "In 1925, conman Victor Lustig forged government stationery, invited scrap dealers to a luxury hotel, and sold the Eiffel Tower for 7,000 tons of scrap metal! #history #conman #paris #eiffeltower",
        "facebook_comment": "Asking for a bribe was the masterstroke—it convinced the victim Lustig was a 'real' corrupt politician!",
        "fact_or_fib_question": "Fact or Fib: Victor Lustig actually returned to Paris later and tried to sell the Eiffel Tower a SECOND time?",
        "fact_or_fib_answer": "FACT! Because his first victim was too embarrassed to call police, Lustig came back and tried it again.",
    },
    "ep_20261215_seed_10": {
        "youtube_comment": "Does the giant Monticello Dam Glory Hole amaze you or totally freak you out? 👇",
        "instagram_comment": "Tag someone who is terrified of giant drain holes 🌊🕳️",
        "facebook_description": "Built right into California's Lake Berryessa is a 72-foot concrete drain funnel that swallows 360,000 gallons of floodwater every second—with zero pumps or motors! #engineering #dam #california #physics",
        "facebook_comment": "In dry summers the concrete bell-mouth sits completely exposed like a giant stone tower sticking out of the lake.",
        "fact_or_fib_question": "Fact or Fib: The Monticello Dam Glory Hole uses giant electric pumps to drain floodwater?",
        "fact_or_fib_answer": "FIB! It's a pure gravity-fed Morning Glory spillway with zero moving parts or motors.",
    },
    "ep_20261215_seed_11": {
        "youtube_comment": "Did you know golf balls originally got dimples because players noticed beaten-up old balls flew farther? 👇",
        "instagram_comment": "Tag a golfer who blames their slices on physics ⛳🔨",
        "facebook_description": "In the 1850s, golfers started beating brand-new smooth golf balls with hammers—because aerodynamic dimples cut air drag in half and double flight distance! #physics #golf #engineering #science",
        "facebook_comment": "Rougher skin beating a glossy sphere is one of fluid dynamics' best counterintuitive truths.",
        "fact_or_fib_question": "Fact or Fib: Smooth golf balls fly roughly half as far as dimpled golf balls?",
        "fact_or_fib_answer": "FACT! Dimples keep a thin turbulent boundary layer hugged to the ball, slashing the wake drag in half.",
    },
    "ep_20261215_seed_12": {
        "youtube_comment": "Ever walked into a skyscraper lobby and wondered why there's always a revolving door? 👇",
        "instagram_comment": "Tag someone who always gets nervous timing revolving doors 🚪💨",
        "facebook_description": "Skyscrapers act like giant vertical chimneys—and normal hinged doors would blast lobby winds like a jet engine without revolving airlocks! #architecture #engineering #design #physics",
        "facebook_comment": "They're literally always open for people and always closed to outside air—cutting building heating loss by ~30%.",
        "fact_or_fib_question": "Fact or Fib: Revolving doors were invented mainly to keep skyscraper lobbies from acting like wind tunnels?",
        "fact_or_fib_answer": "FACT! They act as a continuous airlock blocking the building's stack-effect pressure blast.",
    },
    "ep_20261215_seed_13": {
        "youtube_comment": "Be honest—have you ever used escalator brushes to shine your sneakers? 👇",
        "instagram_comment": "Tag someone who totally thought those brushes were shoe polishers 👟⚡",
        "facebook_description": "Those stiff black brushes along the sides of escalators aren't for cleaning your shoes—they're a clever psychological safety hack protecting your laces from hidden gears! #design #engineering #safety #didyouknow",
        "facebook_comment": "When nylon bristles tickle your ankle, your foot reflexively pulls back toward the center of the step.",
        "fact_or_fib_question": "Fact or Fib: Escalator skirt brushes are designed to polish dust off passengers' shoes?",
        "fact_or_fib_answer": "FIB! They deflect loose laces and trigger a subconscious foot reflex away from the side gear gap.",
    },
    "ep_20261215_seed_14": {
        "youtube_comment": "Did you know the tiny ridges on quarters are a 300-year-old anti-theft hack by Isaac Newton? 👇",
        "instagram_comment": "Tag a friend who loves hidden everyday history 🪙👑",
        "facebook_description": "In 1696, Royal Mint Warden Isaac Newton stopped silver coin clippers cold by stamping uniform vertical ridges onto every coin edge! #history #newton #design #coins",
        "facebook_comment": "Even after coins stopped using pure silver, mints kept the reeding so visually impaired people can tell denominations apart by touch.",
        "fact_or_fib_question": "Fact or Fib: Coin edge ridges were kept on modern coins to help blind people identify denominations by touch?",
        "fact_or_fib_answer": "FACT! Originally invented to expose silver clipping, reeding now serves as an accessibility feature too.",
    },
}

STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "into", "over", "onto",
    "they", "them", "their", "then", "than", "when", "what", "where", "which",
    "every", "about", "after", "before", "while", "just", "only", "very", "were",
    "have", "been", "being", "would", "could", "should", "there", "here", "your",
}


def pick_emphasis_words(text: str, act: int, shot_idx: int, total_shots: int) -> list[str]:
    """Pick 1-2 crisp punchline/impact words for viral yellow-pop captions on key beats."""
    # Emphasize hooks (s01-s02), Act 4 twists/dialogue, Act 5 payoff/final punchline
    tokens = re.findall(r"[A-Za-z0-9']+", text)
    if not tokens:
        return []

    is_key_beat = (
        shot_idx in (0, 1)
        or act == 4
        or shot_idx >= total_shots - 2
        or "?" in text
        or "!" in text
    )
    if not is_key_beat:
        return []

    # Prefer numbers / high-impact words
    scored: list[tuple[int, str]] = []
    impact = {
        "zero", "never", "wrong", "impossible", "missing", "seabed", "survivorship",
        "thousand", "million", "billion", "seventy", "three", "twelve", "hundred",
        "empty", "hollow", "vortex", "island", "jungle", "zebra", "dazzle", "torpedoes",
        "bribe", "eiffel", "pudding", "refund", "free", "dimples", "parachute",
        "airlock", "chimney", "bristles", "reflex", "newton", "ridges", "reeding",
        "vanished", "crashed", "melted", "trapped", "blind", "silent", "motionless",
        "twice", "doubling", "slashing", "secretly", "hacked", "loophole",
    }
    for pos, tok in enumerate(tokens):
        low = tok.lower().strip("'")
        if len(low) < 4 or low in STOP_WORDS:
            continue
        score = len(low)
        if low in impact:
            score += 20
        if any(ch.isdigit() for ch in tok):
            score += 18
        if pos >= len(tokens) - 3:
            score += 6
        scored.append((score, tok))

    scored.sort(key=lambda x: -x[0])
    out: list[str] = []
    for _, tok in scored:
        if tok not in out:
            out.append(tok)
        if len(out) >= 2:
            break
    return out


def normalize_episode(raw: dict[str, Any]) -> dict[str, Any]:
    ep = copy.deepcopy(raw)
    ep_id = ep.get("episode_id", "")

    # 1. Nest top-level metadata keys into `metadata` object (hard schema requirement)
    meta = dict(ep.get("metadata") or {})
    for key in ("youtube_title", "youtube_description", "youtube_tags", "instagram_caption"):
        if key in ep:
            meta.setdefault(key, ep.pop(key))
    meta.setdefault("youtube_title", ep.get("title", "Fiblets Short"))
    meta.setdefault("youtube_description", ep.get("title", "True story short"))
    meta.setdefault("youtube_tags", ["shorts", "true story", "history"])
    meta.setdefault("instagram_caption", ep.get("title", "True story short"))

    # Populate story-specific engagement fields
    eng = ENGAGEMENT_BY_SEED.get(ep_id, {})
    for ek, ev in eng.items():
        meta.setdefault(ek, ev)
    ep["metadata"] = meta

    shots = ep.get("shots", [])
    total = len(shots)

    for idx, shot in enumerate(shots):
        sid = shot.get("id", "")
        act = int(shot.get("act", 1))
        text = shot.get("text", "")
        rig = shot.get("rig")
        actors = shot.get("actors", [])

        # ---- Comedy & retention polish across all 14 stories ----
        if not shot.get("emphasis_words"):
            shot["emphasis_words"] = pick_emphasis_words(text, act, idx, total)

        # Crisp beat pauses before Act 4 twist reveals & final punchline
        if shot.get("beat_pause_ms") is None:
            if (act == 4 and shot.get("prop_state") == "twist_reveal" and idx > 0 and shots[idx - 1].get("prop_state") != "twist_reveal"):
                shot["beat_pause_ms"] = 240
            elif idx == total - 1:
                shot["beat_pause_ms"] = 200
            elif shot.get("pause_before_reveal"):
                shot["beat_pause_ms"] = 220
            else:
                shot["beat_pause_ms"] = 0

        # Tasteful comedy SFX accents on twist/punchline beats that currently have sfx: None
        if not shot.get("sfx"):
            if idx == total - 1:
                shot["sfx"] = "rimshot"
            elif act == 4 and shot.get("voice") != "narrator" and "?" in text:
                shot["sfx"] = "record_scratch"
            elif act == 4 and shot.get("prop_state") == "twist_reveal" and idx > 0 and shots[idx - 1].get("prop_state") != "twist_reveal":
                shot["sfx"] = "dramatic_sting"
            elif rig and rig.get("type") == "diagram_card":
                shot["sfx"] = "pop"
            elif rig and rig.get("type") == "time_gauge":
                shot["sfx"] = "whoosh"

        # ---- Per-story asset, scene_mode, world_fx, rig & pose upgrades ----
        if ep_id == "ep_20261215_seed_01":
            # Story 1: Wald survivorship bias
            if sid == "s04":
                shot["scene_mode"] = "plane_sky"
            if rig and rig.get("type") == "bullet_time":
                rig["projectile"] = "flak"

        elif ep_id == "ep_20261215_seed_02":
            # Story 2: Hollow skyscraper wind slots (fix Taipei pendulum diagram!)
            if rig and rig.get("type") == "diagram_card":
                rig["diagram_kind"] = "vortex_wind_slots"

        elif ep_id == "ep_20261215_seed_03":
            # Story 3: Conical train wheels (enable 3D moving locomotive on bridge!)
            if sid in ("s04", "s13", "s16"):
                wf = dict(shot.get("world_fx") or {})
                wf["train_move"] = True
                shot["world_fx"] = wf

        elif ep_id == "ep_20261215_seed_04":
            # Story 4: Palm tree warship (aerial recon viewfinder + plane_sky for enemy pilot!)
            if rig and rig.get("type") == "screen_monitor":
                rig["silhouette"] = "island_warship"
            if sid in ("s14", "s16"):
                shot["scene_mode"] = "plane_sky"

        elif ep_id == "ep_20261215_seed_05":
            # Story 5: Dazzle zebra ships (dazzle newspaper, split-image periscope, torpedo bullet_time, U-boat cabin!)
            if rig and rig.get("type") == "newspaper":
                rig["illustration"] = "dazzle_ship"
            if rig and rig.get("type") == "screen_monitor":
                rig["silhouette"] = "dazzle_ship"
            if rig and rig.get("type") == "bullet_time":
                rig["projectile"] = "torpedo"
            actor_ids = [a.get("id") for a in actors if a.get("visible", True)]
            if actor_ids == ["uboat"]:
                shot["scene_mode"] = "submarine_periscope"

        elif ep_id == "ep_20261215_seed_06":
            # Story 6: Fortaleza turf shop heist (clean surface vs underground cutaway_alpha!)
            if not (rig and rig.get("type") == "cutaway_reveal"):
                has_ug_actor = any(
                    str(a.get("anchor", "")).startswith(("tunnel_", "vault_"))
                    for a in actors
                )
                is_ug_shot = has_ug_actor or sid in ("s07", "s11", "s13", "s20", "s21", "s22")
                wf = dict(shot.get("world_fx") or {})
                wf["cutaway_alpha"] = 1.0 if is_ug_shot else 0.0
                shot["world_fx"] = wf

        elif ep_id == "ep_20261215_seed_07":
            # Story 7: Pudding Guy (garage / Salvation Army backdrop swap)
            if sid in ("s12", "s16"):
                shot["scene_mode"] = "garage_drop"

        elif ep_id == "ep_20261215_seed_11":
            # Story 11: Dimpled golf balls (golf_swing pose on tee-off!)
            if sid == "s13":
                for a in actors:
                    if a.get("id") == "golfer":
                        a["pose"] = "golf_swing"

        elif ep_id == "ep_20261215_seed_13":
            # Story 13: Escalator brushes (fix bomber newspaper + holding_phone pose!)
            if rig and rig.get("type") == "newspaper":
                rig["illustration"] = "escalator"
            if sid == "s11":
                for a in actors:
                    if a.get("id") == "shopper":
                        a["pose"] = "holding_phone"

        elif ep_id == "ep_20261215_seed_14":
            # Story 14: Isaac Newton ridged coins (1696 British silver shilling newspaper!)
            if rig and rig.get("type") == "newspaper":
                rig["illustration"] = "silver_coin"

    return ep


def main() -> None:
    ap = argparse.ArgumentParser(description="Normalize & upgrade Fiblets episode JSON scripts.")
    ap.add_argument("input", type=Path, help="Input JSON file (single episode object or array of episodes)")
    ap.add_argument("-o", "--output", type=Path, required=True, help="Output normalized JSON file")
    args = ap.parse_args()

    data = json.loads(args.input.read_text(encoding="utf-8"))
    if isinstance(data, list):
        out = [normalize_episode(ep) for ep in data]
    else:
        out = normalize_episode(data)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    count = len(out) if isinstance(out, list) else 1

    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from generate_batch import lint_episode_staging

    eps_list = out if isinstance(out, list) else [out]
    all_errors: list[str] = []
    for ep in eps_list:
        warns, errs = lint_episode_staging(ep)
        for w in warns:
            print(f"[STAGING WARN] {w}", file=sys.stderr)
        all_errors.extend(errs)
    if all_errors:
        for e in all_errors:
            print(f"[STAGING ERROR] {e}", file=sys.stderr)
        raise SystemExit(1)

    print(f"Normalized {count} episode(s) -> {args.output} (staging lint PASS)")


if __name__ == "__main__":
    main()
