#!/usr/bin/env python3
"""Gemini 5-Act Paradox Micro-Story Scriptwriter (Ricks Clips Viral Storytelling Mode).
Strict Pydantic parity with src/schema/episode.schema.ts plus automatic production guardrails:
  1. Role-Locked Cast Mapping (guards -> guard_uniform + guard_cap, inmates -> prison_jumpsuit, etc.)
  2. Camera-Motion Diversity Rule (bans consecutive identical shot_type on same target_id)
  3. Strict Speaker-Only Lip-Sync (speaker_id = None whenever voice == "narrator")
  4. 24-30 shots, 155-185 words, rotated content pillars (incl. comedy pillars), state/history.json deduplication
  5. Two-stage generation: comedy head-writer beat sheet (hooks scored, jokes, callback, loop line) -> director staging
  6. Comedy gates on LLM output: >=5 character lines, >=2 character voices, caption emphasis words, comic beat pauses
  7. Performance feedback: real channel stats from state/history.json (scripts/fetch_stats.py) steer prompts + seed picks
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Literal, Optional, Union
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from pydantic import BaseModel, Field, model_validator

ROOT = Path(__file__).resolve().parent.parent
HISTORY_PATH = ROOT / "state" / "history.json"
SEEDS_PATH = ROOT / "state" / "seeds.json"

STOPWORDS = {
    "a", "an", "the", "and", "or", "of", "in", "on", "to", "for", "with", "that", "this",
    "who", "why", "how", "what", "when", "into", "out", "from", "over", "under", "his", "her",
    "they", "them", "man", "men", "guy", "one", "two", "built", "made", "every", "inside", "outside",
}

PILLAR_MUSIC_MAP: dict[str, str] = {
    "loophole": "loophole_heist",
    "heist_loophole": "loophole_heist",
    "engineering": "engineering_pulse",
    "engineering_loophole": "engineering_pulse",
    "wartime": "wartime_tension",
    "historical_trick": "wartime_tension",
    "design_secret": "design_bounce",
    # Comedy-first pillars (shareable "tag a friend" stories)
    "malicious_compliance": "heist_pizzicato",
    "petty_revenge": "heist_pizzicato",
    "dumb_genius": "design_bounce",
    "absurd_law": "heist_pizzicato",
    "corporate_blunder": "design_bounce",
    "animal_mastermind": "adventure_strings",
    "accidental_invention": "adventure_strings",
    "epic_fail": "design_bounce",
}

# Comedy SFX cues and the beat they are meant to punctuate (fed to the director prompt)
COMEDY_SFX_GUIDE: dict[str, str] = {
    "record_scratch": "freeze-frame 'Yep, that's me' / 'You're probably wondering...' moment (fires at shot start)",
    "crickets": "awkward silence right after a terrible idea is announced (fires after the line)",
    "rimshot": "final pun or dad-joke payoff (fires after the line)",
    "dramatic_sting": "over-the-top seriousness / the reveal lands (fires at shot start)",
    "pop": "quick visual gag, idea lightbulb, object appearing",
    "whoosh": "fast transition / someone zooming off-screen",
    "vine_boom": "absurd fact that deserves a hard stop",
}

COMEDY_PILLARS: set[str] = {
    "malicious_compliance", "petty_revenge", "dumb_genius", "absurd_law",
    "corporate_blunder", "animal_mastermind", "accidental_invention", "epic_fail",
}

OPENING_PRESETS: list[str] = [
    "closeup_prop_action",
    "crane_cutaway",
    "dutch_twist",
    "lateral_track",
    "vertical_dive",
]

WorldName = Literal[
    "underground_cutaway",
    "canyon_bridge",
    "facility_interior",
    "battlefield_outpost",
    "city_station",
    "ocean_vessel",
]
LightingPreset = Literal["day", "golden", "indoor_warm", "office_cool", "night_moon"]
OutfitId = Literal[
    "prison_jumpsuit",
    "guard_uniform",
    "rail_engineer",
    "tycoon_suit",
    "soldier_olive",
    "soldier_grey",
    "lab_coat",
    "civilian_hoodie",
    "victorian_inventor",
    "pilot_bomber",
    "sailor_navy",
    "athlete_track",
    "chef_server",
    "white_robe",
    "white_robe_dirty",
    "cottage_dress",
    "emerald_gown",
    "navy_blazer",
    "saree_crimson",
    "saree_teal",
    "kurti_saffron",
    "pink_casual_dress",
    "lavender_evening",
    "royal_guard",
    "king_royal_robe",
    "baroque_minister",
    "pharaoh_regalia",
    "egyptian_tunic",
    "persian_general",
    "roman_toga_purple",
    "pirate_captain",
    "astronaut_spacesuit",
    "realtor_80s_suit",
    "maharaja_sherwani",
    "roman_centurion",
    "imperial_hanfu",
]
HatId = Literal[
    "none",
    "headlamp",
    "guard_cap",
    "engineer_cap",
    "top_hat",
    "bowler",
    "steel_helmet",
    "pickelhaube",
    "sniper_wrap",
    "aviator_goggles",
    "sailor_cap",
    "hard_hat",
    "chef_toque",
    "flat_cap",
    "party_hat",
    "royal_crown",
    "pharaoh_nemes",
    "roman_laurel",
    "persian_helmet",
    "pirate_tricorn",
    "astronaut_helmet",
    "outback_slouch",
    "royal_turban",
    "centurion_crest",
    "imperial_hat",
]
FacialHairId = Literal["none", "mustache", "beard"]
GlassesId = Literal["none", "round", "aviators", "robber_mask"]
VoiceRole = Literal["narrator", "character_boss", "character_skeptic", "character_guard", "character_female"]
ShotType = Literal[
    "closeup_head",
    "closeup_prop_action",
    "medium_action",
    "two_shot_connected",
    "lateral_track",
    "crane_cutaway",
    "whip_pan",
    "impact_shake",
    "prop_rig",
    "bullet_cam",
    "dutch_twist",
    "vertical_dive",
]
Expression = Literal[
    "neutral", "deadpan", "shocked", "smug", "angry", "laughing", "eye_roll", "panic", "focused", "proud",
    "sleeping", "scheming", "sweating", "crying_laughing", "skeptical",
    "disgusted", "starry_eyed", "exhausted",
]
ActionPose = Literal[
    "idle",
    "digging",
    "sawing",
    "crawling",
    "peeking_binoculars",
    "holding_newspaper",
    "holding_mug",
    "running",
    "saluting",
    "facepalm",
    "smug_wink",
    "pointing",
    "laughing_point",
    "chopping_axe",
    "hammering",
    "lifting_overhead",
    "cheering",
    "holding_briefcase",
    "eating_feast",
    "shaving_knife",
    "curled_hiding",
    "bracing_wind",
    "holding_gift",
    "holding_phone",
    "golf_swing",
    "sitting",
    "holding_scepter",
    "snoring_asleep",
    "holding_scroll",
    "drawing_bow",
    "holding_pen",
    "holding_sold_sign",
    "sweeping_broom",
    "swinging_sword",
    "eating_sandwich",
    "serving_cloche",
    "popping_champagne",
]
SceneMode = Literal[
    "default",
    "plane_sky",
    "plane_interior",
    "birthday_party",
    "submarine_periscope",
    "garage_drop",
]
MouthMood = Literal["positive", "negative", "shocked"]
SfxCue = Literal[
    "shovel_dig",
    "metal_saw",
    "wood_chop",
    "cannon_boom",
    "whoosh_fast",
    "steam_whistle",
    "train_clack",
    "gunshot_ricochet",
    "xray_beep",
    "ding",
    "vine_boom",
    "explosion_big",
    "paper_flip",
    "cash_rustle",
    "rimshot",
    "record_scratch",
    "crickets",
    "dramatic_sting",
    "pop",
    "whoosh",
]
GagFxType = Literal[
    "none", "anger_purple", "eye_glint", "bullet_time", "sweat_drop", "impact_sparks", "speech_wink", "decoy_prop"
]
PillarType = str

PROP_DYNAMIC_ANCHORS = {
    "prop_deck",
    "prop_upper_beam",
    "prop_lift_line",
    "prop_lift_1",
    "prop_lift_2",
    "prop_lift_3",
    "prop_lift_4",
    "prop_inside_crate",
    "prop_step",
}

WORLD_ANCHORS: dict[WorldName, list[str]] = {
    "underground_cutaway": [
        "surface_left", "surface_mid", "surface_right", "surface_gate",
        "tunnel_left", "tunnel_mid", "tunnel_right", "vault_front", "cutaway_center",
    ],
    "canyon_bridge": ["surface_left", "surface_mid", "surface_right", "bridge_mid", "cliff_left", "cliff_right"],
    "facility_interior": ["room_left", "room_mid", "room_right", "surface_left", "surface_mid", "surface_right"],
    "battlefield_outpost": ["surface_left", "surface_mid", "surface_right", "landmark_base", "trench_left", "trench_right"],
    "city_station": ["surface_left", "surface_mid", "surface_right", "station_mid"],
    "ocean_vessel": ["surface_left", "surface_mid", "surface_right", "deck_mid", "hull_mid", "prop_deck_l", "prop_deck", "prop_deck_r", "cockpit_seat", "sub_station"],
}

WEEKLY_ROTATION: list[tuple[WorldName, PillarType, str]] = [
    ("underground_cutaway", "heist_loophole", "A clever prison or bank underground decoy loophole"),
    ("canyon_bridge", "engineering_loophole", "A counterintuitive railway or bridge physics trick that saves lives"),
    ("battlefield_outpost", "historical_trick", "A real wartime camouflage or hollow-landmark decoy trick"),
    ("facility_interior", "design_secret", "Why a mundane vault, security scanner, or industrial device has a weird hidden flaw"),
    ("city_station", "heist_loophole", "An urban transit or ticketing loophole that outsmarts a pompous boss"),
    ("ocean_vessel", "engineering_loophole", "A strange maritime hull, ballast, or lighthouse physics trick"),
    ("underground_cutaway", "historical_trick", "An underground bunker or escape-tunnel deception from history"),
    ("facility_interior", "malicious_compliance", "A real worker who followed a ridiculous rule EXACTLY as written until the boss begged them to stop"),
    ("city_station", "petty_revenge", "A real, perfectly legal act of petty revenge so elaborate it became legendary"),
    ("ocean_vessel", "dumb_genius", "Someone whose plan sounded idiotic out loud but worked flawlessly"),
    ("facility_interior", "corporate_blunder", "A real company decision so bad it cost millions, told from the overconfident boss's side"),
    ("canyon_bridge", "accidental_invention", "A famous invention discovered by accident while someone was failing at something else"),
    ("battlefield_outpost", "animal_mastermind", "A real animal that outsmarted soldiers, scientists, or an entire army"),
    ("city_station", "absurd_law", "A real law or rule so absurd someone exploited it in the funniest way possible"),
    ("ocean_vessel", "epic_fail", "A real, harmless, spectacular failure where every safety step made it worse"),
]


class WorldConfigModel(BaseModel):
    facility_mode: Literal[
        "cellblock", "bank_vault", "war_room", "security_lane",
        "exhibition_shaft", "cargo_warehouse", "mint_workshop", "workshop",
    ] = "cellblock"
    underground_mode: Literal[
        "tunnel_vault", "vault_tunnel", "brick_chute", "hidden_bunker",
        "turf_shop_bank", "factory_rooftop",
    ] = "tunnel_vault"
    city_mode: Literal[
        "train_station", "skyscraper_core", "skyscraper_lobby", "night_decoy",
        "supermarket_aisle", "airport_lounge", "paris_plaza", "mall_escalator",
    ] = "train_station"
    ocean_mode: Literal["ship_deck", "island_cove", "open_convoy", "dam_reservoir"] = "ship_deck"
    outpost_mode: Literal["ww1_trench", "golf_fairway"] = "ww1_trench"
    landmark: Literal["armored_tree", "watchtower", "statue", "crate", "none"] = "armored_tree"
    banner_text: str = "CENTRAL TERMINAL"
    hull_cutaway: bool = True
    custom_arena: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def normalize_custom_arena_field(cls, data: Any) -> Any:
        if isinstance(data, dict):
            ca = data.get("custom_arena")
            if isinstance(ca, str):
                cleaned = ca.strip()
                if cleaned.lower() in ("", "null", "none"):
                    data["custom_arena"] = None
                else:
                    slug = re.sub(r"[^a-z0-9_]+", "_", cleaned.lower()).strip("_")
                    data["custom_arena"] = (slug if slug.startswith("arena_") else f"arena_{slug}") if slug else None
        return data


VALID_OUTFITS = {
    "prison_jumpsuit", "guard_uniform", "rail_engineer", "tycoon_suit",
    "soldier_olive", "soldier_grey", "lab_coat", "civilian_hoodie",
    "victorian_inventor", "pilot_bomber", "sailor_navy", "athlete_track", "chef_server",
    "white_robe", "white_robe_dirty", "cottage_dress", "emerald_gown",
    "navy_blazer", "saree_crimson", "saree_teal", "kurti_saffron",
    "pink_casual_dress", "lavender_evening", "royal_guard",
    "king_royal_robe", "baroque_minister", "pharaoh_regalia", "egyptian_tunic",
    "persian_general", "roman_toga_purple", "pirate_captain", "astronaut_spacesuit",
    "realtor_80s_suit",
    "maharaja_sherwani", "roman_centurion", "imperial_hanfu",
}
VALID_HATS = {
    "none", "headlamp", "guard_cap", "engineer_cap", "top_hat", "bowler",
    "steel_helmet", "pickelhaube", "sniper_wrap",
    "aviator_goggles", "sailor_cap", "hard_hat", "chef_toque", "flat_cap", "party_hat",
    "royal_crown", "pharaoh_nemes", "roman_laurel", "persian_helmet",
    "pirate_tricorn", "astronaut_helmet", "outback_slouch",
    "royal_turban", "centurion_crest", "imperial_hat",
}
VALID_FACIAL = {"none", "mustache", "beard"}
VALID_GLASSES = {"none", "round", "aviators", "robber_mask"}
VALID_EXPRS = {"neutral", "deadpan", "shocked", "smug", "angry", "laughing", "eye_roll", "panic", "focused", "proud", "sleeping", "scheming", "sweating", "crying_laughing", "skeptical", "disgusted", "starry_eyed", "exhausted"}
VALID_POSES = {
    "idle", "digging", "sawing", "crawling", "peeking_binoculars", "holding_newspaper",
    "holding_mug", "running", "saluting", "facepalm", "smug_wink", "pointing", "laughing_point",
    "chopping_axe", "hammering", "lifting_overhead", "cheering", "holding_briefcase",
    "eating_feast", "shaving_knife", "curled_hiding", "bracing_wind", "holding_gift",
    "holding_phone", "golf_swing", "sitting",
    "holding_scepter", "snoring_asleep", "holding_scroll",
    "drawing_bow", "holding_pen", "holding_sold_sign",
    "sweeping_broom", "swinging_sword", "eating_sandwich", "serving_cloche", "popping_champagne",
}
VALID_MOODS = {"positive", "negative", "shocked"}
VALID_GAGS = {"none", "anger_purple", "eye_glint", "bullet_time", "sweat_drop", "impact_sparks", "speech_wink", "decoy_prop"}
VALID_SFX = {
    "shovel_dig", "metal_saw", "wood_chop", "cannon_boom", "whoosh_fast", "steam_whistle", "train_clack",
    "gunshot_ricochet", "xray_beep", "ding", "vine_boom", "explosion_big", "paper_flip", "cash_rustle",
    "rimshot", "record_scratch", "crickets", "dramatic_sting", "pop", "whoosh",
}
VALID_SHOT_TYPES = {
    "closeup_head",
    "closeup_prop_action",
    "medium_action",
    "two_shot_connected",
    "lateral_track",
    "crane_cutaway",
    "whip_pan",
    "impact_shake",
    "prop_rig",
    "bullet_cam",
    "dutch_twist",
    "vertical_dive",
}
VALID_LIGHTS = {"day", "golden", "indoor_warm", "office_cool", "night_moon"}
VALID_VOICES = {"narrator", "character_boss", "character_skeptic", "character_guard", "character_female"}
VALID_HAIRS = {"none", "short", "bun", "long_wavy"}


class CastRoleModel(BaseModel):
    id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    outfit: OutfitId
    hat: HatId = "none"
    facial_hair: FacialHairId = "none"
    glasses: GlassesId = "none"
    skin: str = "#f6d4b2"
    seed: int = 11
    build: Literal["adult", "stout", "kid", "woman", "cat", "emu", "dog"] = "adult"
    hair: Optional[Literal["none", "short", "bun", "long_wavy"]] = None
    hair_color: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def sanitize_cast(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if data.get("outfit") not in VALID_OUTFITS:
                data["outfit"] = "civilian_hoodie"
            if data.get("hat") not in VALID_HATS:
                data["hat"] = "none"
            if data.get("facial_hair") not in VALID_FACIAL:
                data["facial_hair"] = "none"
            if data.get("glasses") not in VALID_GLASSES:
                data["glasses"] = "none"
            if data.get("build") not in ("adult", "stout", "kid", "woman", "cat", "emu", "dog"):
                data["build"] = "adult"
            if data.get("hair") is not None and data.get("hair") not in VALID_HAIRS:
                data["hair"] = None
        return data


VALID_MOTION_TYPES = {
    "idle", "walk", "run", "jump", "fall", "launch", "trip_tumble", "climb", "slide", "float",
}


class ActorMotionModel(BaseModel):
    type: Literal[
        "idle", "walk", "run", "jump", "fall", "launch", "trip_tumble", "climb", "slide", "float"
    ] = "idle"
    from_pos: Optional[list[float]] = None
    to_pos: Optional[list[float]] = None
    arc_height: Optional[float] = None
    spin: Optional[list[float]] = None
    start_prog: float = Field(default=0.0, ge=0.0, le=1.0)
    end_prog: float = Field(default=1.0, ge=0.0, le=1.0)
    detach_at_prog: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    bounce: float = Field(default=0.0, ge=0.0, le=1.0)

    @model_validator(mode="before")
    @classmethod
    def sanitize_motion(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if data.get("type") not in VALID_MOTION_TYPES:
                data["type"] = "idle"
            for vec_k in ("from_pos", "to_pos", "spin"):
                v = data.get(vec_k)
                if v is not None:
                    if isinstance(v, (list, tuple)) and len(v) == 3:
                        try:
                            data[vec_k] = [float(v[0]), float(v[1]), float(v[2])]
                        except Exception:
                            data[vec_k] = None
                    else:
                        data[vec_k] = None
            for f_k in ("start_prog", "end_prog", "detach_at_prog", "bounce"):
                if data.get(f_k) is not None:
                    try:
                        data[f_k] = max(0.0, min(1.0, float(data[f_k])))
                    except Exception:
                        data[f_k] = None if f_k == "detach_at_prog" else 0.0
            if data.get("arc_height") is not None:
                try:
                    data["arc_height"] = float(data["arc_height"])
                except Exception:
                    data["arc_height"] = None
        return data


class ActorShotStateModel(BaseModel):
    id: str = Field(min_length=1)
    anchor: str = "surface_left"
    facing: int = Field(default=1, ge=-1, le=1, description="Facing direction: -1 (left), 0 (camera), or 1 (right)")
    expression: Expression = "neutral"
    pose: ActionPose = "idle"
    mouth_mood: MouthMood = "positive"
    gag_fx: GagFxType = "none"
    count: int = Field(default=1, ge=1, le=5)
    visible: bool = True
    outfit_override: Optional[OutfitId] = None
    mount_to: Optional[str] = None
    mount_point: Optional[str] = None
    mount_offset: Optional[list[float]] = None
    motion: Optional[ActorMotionModel] = None

    @model_validator(mode="before")
    @classmethod
    def sanitize_actor(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if data.get("expression") not in VALID_EXPRS:
                data["expression"] = "neutral"
            if data.get("pose") not in VALID_POSES:
                data["pose"] = "idle"
            if data.get("mouth_mood") not in VALID_MOODS:
                data["mouth_mood"] = "positive"
            if data.get("gag_fx") not in VALID_GAGS:
                data["gag_fx"] = "none"
            if data.get("outfit_override") not in VALID_OUTFITS:
                data["outfit_override"] = None
            mo = data.get("mount_offset")
            if mo is not None:
                if isinstance(mo, (list, tuple)) and len(mo) == 3:
                    try:
                        data["mount_offset"] = [float(mo[0]), float(mo[1]), float(mo[2])]
                    except Exception:
                        data["mount_offset"] = None
                else:
                    data["mount_offset"] = None
            try:
                f = int(data.get("facing", 1))
                data["facing"] = -1 if f < 0 else (1 if f > 0 else 0)
            except Exception:
                data["facing"] = 1
            try:
                data["count"] = max(1, min(5, int(data.get("count", 1))))
            except Exception:
                data["count"] = 1
        return data


class WorldFxModel(BaseModel):
    train_move: Optional[bool] = None
    buckle_wave: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    cutaway_alpha: Optional[float] = Field(default=None, ge=0.0, le=1.0)

    @model_validator(mode="before")
    @classmethod
    def clamp_fx(cls, data: Any) -> Any:
        if isinstance(data, dict):
            for k in ("buckle_wave", "cutaway_alpha"):
                if data.get(k) is not None:
                    try:
                        data[k] = max(0.0, min(1.0, float(data[k])))
                    except Exception:
                        data[k] = None
        return data


class RigTriggerModel(BaseModel):
    type: Literal[
        "cutaway_reveal",
        "newspaper",
        "screen_monitor",
        "time_gauge",
        "thermal_glow",
        "explosion_climax",
        "bullet_time",
        "diagram_card",
    ]
    start_open: Optional[float] = None
    end_open: Optional[float] = None
    mode: Optional[str] = None
    paper_name: Optional[str] = None
    headline: Optional[str] = None
    subhead: Optional[str] = None
    illustration: Optional[
        Literal[
            "prison", "vault", "bridge", "tree", "ship",
            "elevator_snap", "elevator_safe", "skyscraper", "bomber_plane",
            "warship", "tank", "eiffel_tower", "pudding_deals", "airport_vip",
            "dam_vortex", "golf_ball", "gold_coin", "silver_coin", "blueprint",
            "escalator", "dazzle_ship", "suburb_factory",
        ]
    ] = None
    cam_label: Optional[str] = None
    readout_label: Optional[str] = None
    silhouette: Optional[
        Literal[
            "inmate", "cash_bag", "guard", "crate", "empty",
            "crate_person", "tank", "warship", "island_warship", "dazzle_ship",
            "pudding_stack", "coin", "plane",
        ]
    ] = None
    start_month: Optional[str] = None
    end_month: Optional[str] = None
    temp_start: Optional[float] = None
    temp_end: Optional[float] = None
    show_caliper: Optional[bool] = None
    start_heat: Optional[float] = None
    end_heat: Optional[float] = None
    anchor: Optional[list[float]] = None
    intensity: Optional[float] = None
    projectile: Optional[Literal["shell", "bolt", "coin", "crate", "torpedo", "flak"]] = None
    style: Optional[Literal["blueprint", "airflow", "money_loop", "comparison"]] = None
    title: Optional[str] = None
    left_label: Optional[str] = None
    right_label: Optional[str] = None
    diagram_kind: Optional[
        Literal[
            "otis_brake", "tuned_mass_damper", "vortex_wind_slots", "survivorship_bomber", "conical_wheels",
            "airflow_dimples", "stack_effect_door", "escalator_skirt", "coin_clipping",
            "dam_spillway", "ticket_loop", "pudding_miles",
        ]
    ] = None


class ExtraPropPlacementModel(BaseModel):
    asset_id: str = Field(min_length=2)
    pos: list[float] = Field(default_factory=lambda: [0.0, 0.0, -1.2], min_length=3, max_length=3)
    scale: float = Field(default=1.0, ge=0.2, le=4.0)
    rot_y: float = 0.0


class GeneratedShot(BaseModel):
    id: str
    act: int = Field(ge=1, le=5)
    voice: VoiceRole = "narrator"
    speaker_id: Optional[str] = None
    text: str = Field(min_length=4, max_length=160)
    shot_type: ShotType
    target_id: str = "world_cutaway"
    secondary_target_id: Optional[str] = None
    arena_id: Optional[str] = None
    lighting_override: Optional[LightingPreset] = None
    camera_scale: float = Field(default=1.0, ge=0.6, le=2.2)
    prop_state: Optional[str] = None
    scene_mode: Optional[SceneMode] = None
    pause_before_reveal: bool = False
    world_fx: Optional[WorldFxModel] = None
    actors: list[ActorShotStateModel] = Field(default_factory=list)
    extra_props: Optional[list[ExtraPropPlacementModel]] = None
    hide_hero_prop: Optional[bool] = None
    rig: Optional[RigTriggerModel] = None
    sfx: Optional[SfxCue] = None
    # Comic timing: silence (ms) inserted BEFORE this line so the punchline lands
    beat_pause_ms: int = Field(default=0, ge=0, le=900)
    subtitle_text: Optional[str] = None
    # 1-3 punchline words to pop in the captions (bigger, yellow, shake)
    emphasis_words: list[str] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def coerce_comedy_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            bp = data.get("beat_pause_ms")
            try:
                data["beat_pause_ms"] = max(0, min(900, int(float(bp)))) if bp not in (None, "", "null") else 0
            except (TypeError, ValueError):
                data["beat_pause_ms"] = 0
            ew = data.get("emphasis_words")
            if isinstance(ew, str):
                ew = [w for w in re.split(r"[,\s]+", ew) if w]
            if not isinstance(ew, list):
                ew = []
            data["emphasis_words"] = [p for w in ew for p in str(w).split() if p.strip()][:3]
        return data

    @model_validator(mode="before")
    @classmethod
    def coerce_null_strings(cls, data: Any) -> Any:
        if isinstance(data, dict):
            for k in ("sfx", "rig", "lighting_override", "speaker_id", "secondary_target_id", "arena_id"):
                v = data.get(k)
                if isinstance(v, str) and v.strip().lower() in ("null", "none", ""):
                    data[k] = None
            aid = data.get("arena_id")
            if isinstance(aid, str) and aid.strip():
                slug = re.sub(r"[^a-z0-9_]+", "_", aid.lower().strip()).strip("_")
                data["arena_id"] = (slug if slug.startswith("arena_") else f"arena_{slug}") if slug else None
            if not data.get("target_id") or (isinstance(data.get("target_id"), str) and data["target_id"].strip().lower() in ("null", "none", "")):
                data["target_id"] = "world_cutaway"
            if data.get("sfx") is not None and data.get("sfx") not in VALID_SFX:
                data["sfx"] = None
            if data.get("lighting_override") is not None and data.get("lighting_override") not in VALID_LIGHTS:
                data["lighting_override"] = None
            if data.get("shot_type") not in VALID_SHOT_TYPES:
                data["shot_type"] = "medium_action"
            if data.get("voice") not in VALID_VOICES:
                data["voice"] = "narrator"
        return data


class GeneratedMetadata(BaseModel):
    youtube_title: str = Field(min_length=8, max_length=95)
    youtube_description: str = Field(min_length=20)
    youtube_tags: list[str] = Field(min_length=3, max_length=15)
    youtube_comment: Optional[str] = None
    instagram_caption: str = Field(min_length=20)
    instagram_comment: Optional[str] = None
    facebook_description: Optional[str] = None
    facebook_comment: Optional[str] = None
    # "Fact or Fib?" engagement game (answer lives in the pinned comment, never in the video)
    fact_or_fib_question: Optional[str] = None
    fact_or_fib_answer: Optional[str] = None


class GeneratedEpisode(BaseModel):
    seed_id: Optional[str] = None
    title: str = Field(min_length=6, max_length=90)
    premise_summary: str = Field(min_length=10, max_length=220)
    punchline_summary: str = Field(min_length=6, max_length=180)
    pillar: PillarType
    world: WorldName
    visual_theme: str = "red_canyon_day"
    hero_prop: str = "generic_artifact"
    world_config: WorldConfigModel = Field(default_factory=WorldConfigModel)
    lighting: LightingPreset = "day"
    camera_scale: float = Field(default=1.0, ge=0.6, le=2.2)
    music_track: Literal[
        "loophole_heist",
        "engineering_pulse",
        "wartime_tension",
        "design_bounce",
        "heist_pizzicato",
        "adventure_strings",
    ] = "loophole_heist"
    language: Literal["en", "hi"] = "en"
    subtitle_mode: Literal["en", "hinglish", "hi"] = "en"
    cast: list[CastRoleModel] = Field(min_length=1, max_length=12)
    shots: list[GeneratedShot] = Field(min_length=22, max_length=30)
    metadata: GeneratedMetadata

    @model_validator(mode="after")
    def enforce_production_guardrails(self) -> "GeneratedEpisode":
        # 1. Word count & opening hook ban
        total_words = sum(len(s.text.split()) for s in self.shots)
        if total_words < 140 or total_words > 225:
            raise ValueError(f"Word count {total_words} outside 140..225 target window for 55-65s pacing")
        hook_low = self.shots[0].text.strip().lower()
        for banned in ("did you know", "have you ever", "hey guys", "hello", "welcome back"):
            if hook_low.startswith(banned):
                raise ValueError(f"Shot 1 violates instant paradox hook rule (starts with '{banned}')")

        # 2. Role-Locked Cast Mapping (ONLY auto-assign defaults when outfit is missing or "civilian_hoodie")
        cast_by_id: dict[str, CastRoleModel] = {}
        for role in self.cast:
            sig = f"{role.id} {role.name}".lower()
            if not role.outfit or role.outfit == "civilian_hoodie":
                if any(k in sig for k in ("guard", "officer", "cop", "police", "security")):
                    role.outfit = "guard_uniform"
                    if role.hat == "none":
                        role.hat = "guard_cap"
                elif any(k in sig for k in ("inmate", "prisoner", "convict")):
                    role.outfit = "prison_jumpsuit"
                elif any(k in sig for k in ("engineer", "conductor", "mechanic")):
                    role.outfit = "rail_engineer"
                    if role.hat == "none":
                        role.hat = "engineer_cap"
                elif any(k in sig for k in ("soldier", "sniper", "general", "captain")):
                    role.outfit = "soldier_olive"
                    if role.hat == "none":
                        role.hat = "steel_helmet"
                elif any(k in sig for k in ("warden", "tycoon", "boss", "banker", "ceo")):
                    role.outfit = "tycoon_suit"
            cast_by_id[role.id] = role

        valid_anchors = set(WORLD_ANCHORS[self.world]) | PROP_DYNAMIC_ANCHORS
        default_anchor = WORLD_ANCHORS[self.world][0]
        alt_types: list[ShotType] = ["medium_action", "closeup_head", "two_shot_connected", "lateral_track", "whip_pan"]

        # 3. Per-shot validation: valid actors, strict speaker-only lip-sync, camera-motion diversity
        prev_type: Optional[ShotType] = None
        prev_target: Optional[str] = None
        for idx, shot in enumerate(self.shots):
            shot.id = f"s{idx + 1:02d}"

            # Filter invalid actors and clamp invalid world anchors
            cleaned_actors: list[ActorShotStateModel] = []
            for a in shot.actors:
                if a.id not in cast_by_id:
                    continue
                if a.anchor not in valid_anchors:
                    a.anchor = default_anchor
                a.facing = -1 if a.facing < 0 else (1 if a.facing > 0 else 0)
                cleaned_actors.append(a)
            shot.actors = cleaned_actors

            # Strict Speaker-Only Lip-Sync Rule
            if shot.voice == "narrator":
                shot.speaker_id = None
            else:
                visible_ids = [a.id for a in shot.actors if a.visible]
                if not shot.speaker_id or shot.speaker_id not in visible_ids:
                    shot.speaker_id = visible_ids[0] if visible_ids else None
                    if not shot.speaker_id:
                        shot.voice = "narrator"

            # Prop rig camera consistency: NEVER use shot_type="prop_rig" unless a card rig exists!
            is_card_rig = bool(shot.rig and shot.rig.type in ("newspaper", "screen_monitor", "time_gauge", "diagram_card"))
            if is_card_rig:
                shot.shot_type = "prop_rig"
                shot.target_id = "prop_rig"
            else:
                if shot.shot_type == "prop_rig":
                    shot.shot_type = "medium_action" if shot.actors else "closeup_prop_action"
                if shot.rig and shot.rig.type == "bullet_time":
                    shot.shot_type = "bullet_cam"
                elif shot.rig and shot.rig.type == "cutaway_reveal" and not shot.actors:
                    shot.shot_type = "crane_cutaway" if shot.target_id == "world_cutaway" else "closeup_prop_action"

            # Strict "actors": [] enforcement — NEVER auto-inject hero into empty-actor prop/diagram closeups!
            if not shot.actors and shot.shot_type in ("closeup_head", "two_shot_connected", "whip_pan"):
                shot.shot_type = "closeup_prop_action"
                shot.target_id = "hero_prop"

            # Validate target_id exists in actors or anchors
            actor_ids = {a.id for a in shot.actors if a.visible}
            if shot.target_id not in actor_ids and shot.target_id not in valid_anchors and shot.target_id not in ("prop_rig", "world_cutaway", "hero_prop"):
                shot.target_id = next(iter(actor_ids), "world_cutaway")
            if shot.target_id == "world_cutaway" and actor_ids and shot.shot_type in ("closeup_head", "medium_action", "whip_pan"):
                shot.target_id = next(iter(actor_ids))

            # Camera-Motion Diversity Rule: ban consecutive same shot_type on same target_id
            if prev_type is not None and shot.shot_type == prev_type and shot.target_id == prev_target and shot.shot_type not in ("prop_rig", "crane_cutaway"):
                for cand in alt_types:
                    if cand != prev_type:
                        shot.shot_type = cand
                        break

            prev_type = shot.shot_type
            prev_target = shot.target_id

        # Staging & camera regression lint checks
        lint_warns, lint_errs = lint_episode_staging(self.model_dump())
        for w in lint_warns:
            print(f"  [STAGING WARN] {w}", file=sys.stderr)
        if lint_errs:
            raise ValueError("Staging lint failed: " + "; ".join(lint_errs))

        # Ensure #Shorts in YouTube title or description
        if "#shorts" not in self.metadata.youtube_title.lower() and "#shorts" not in self.metadata.youtube_description.lower():
            self.metadata.youtube_description = self.metadata.youtube_description.rstrip() + "\n\n#Shorts"
        return self


def lint_episode_staging(ep: dict[str, Any]) -> tuple[list[str], list[str]]:
    """Automated visual-to-narration staging linter. Returns (warnings, blocking_errors)."""
    warnings: list[str] = []
    errors: list[str] = []
    world = str(ep.get("world") or "")
    hero_prop = str(ep.get("hero_prop") or "")
    ep_id = str(ep.get("episode_id") or ep.get("title") or "episode")

    for s in ep.get("shots") or []:
        sid = str(s.get("id") or "?")
        st = str(s.get("shot_type") or "")
        tid = str(s.get("target_id") or "")
        cam_scale = float(s.get("camera_scale") or 1.0)
        anchors = {str(a.get("anchor") or "") for a in (s.get("actors") or []) if a.get("visible", True)}

        if st == "vertical_dive" and tid == "hero_prop":
            warnings.append(f"{ep_id}/{sid}: vertical_dive targets hero_prop (relying on director bounding-box clamp)")
        if st == "whip_pan" and tid == "hero_prop" and cam_scale < 1.15:
            warnings.append(f"{ep_id}/{sid}: whip_pan targets hero_prop with camera_scale={cam_scale:.2f} (<1.15 safe Z-pullback)")
        if world == "ocean_vessel" and st == "lateral_track" and tid == "hero_prop":
            errors.append(f"{ep_id}/{sid}: lateral_track targeting hero_prop in ocean_vessel risks pier occlusion")
        if world == "ocean_vessel" and {"prop_deck", "deck_mid"}.issubset(anchors):
            errors.append(f"{ep_id}/{sid}: anchor collision prop_deck + deck_mid in ocean_vessel")
        if world == "underground_cutaway" and {"vault_front", "tunnel_right"}.issubset(anchors):
            errors.append(f"{ep_id}/{sid}: anchor collision vault_front + tunnel_right in underground_cutaway")
        if hero_prop == "conical_train_wheels" and "bridge_mid" in anchors:
            errors.append(f"{ep_id}/{sid}: anchor bridge_mid forbidden when hero_prop=conical_train_wheels")
    return warnings, errors


MIN_CHARACTER_LINES = 5
MIN_EMPHASIS_SHOTS = 3


class LLMGeneratedEpisode(GeneratedEpisode):
    """GeneratedEpisode + comedy-quality gates. Only applied to LLM output (mocks stay on the base model),
    so a script that is mostly narrator gets bounced back through the router's Pydantic repair retry."""

    @model_validator(mode="after")
    def enforce_comedy_guardrails(self) -> "LLMGeneratedEpisode":
        char_lines = [s for s in self.shots if s.voice != "narrator"]
        if len(char_lines) < MIN_CHARACTER_LINES:
            raise ValueError(
                f"Only {len(char_lines)} character lines; need >= {MIN_CHARACTER_LINES} "
                "(target 30-40% of shots). Give characters real dialogue and make sure the speaking "
                "character is listed as a visible actor in that shot."
            )
        voices = {s.voice for s in char_lines}
        if len(voices) < 2:
            raise ValueError("All character lines use one voice; use at least 2 distinct character voices for banter.")
        if sum(1 for s in self.shots if s.emphasis_words) < MIN_EMPHASIS_SHOTS:
            raise ValueError(f"Mark emphasis_words (1-3 punchline words) on at least {MIN_EMPHASIS_SHOTS} joke shots.")
        if not any(s.beat_pause_ms >= 250 for s in self.shots):
            raise ValueError("No comic beat pauses; set beat_pause_ms 300-600 before at least one punchline.")
        return self


def clean_rig_dict(rig: Optional[RigTriggerModel]) -> Optional[dict]:
    """Strip irrelevant null fields so discriminated union matches src/schema/episode.schema.ts strictly."""
    if rig is None:
        return None
    t = rig.type
    if t == "cutaway_reveal":
        return {
            "type": t,
            "start_open": 0.0 if rig.start_open is None else float(rig.start_open),
            "end_open": 1.0 if rig.end_open is None else float(rig.end_open),
            "mode": rig.mode if rig.mode in ("shell_peel", "ground_slice") else "ground_slice",
        }
    if t == "newspaper":
        return {
            "type": t,
            "paper_name": rig.paper_name or "THE DAILY CHRONICLE",
            "headline": rig.headline or "BREAKING HEADLINE!",
            "subhead": rig.subhead or "EXPERTS STUNNED",
            "illustration": rig.illustration or "prison",
        }
    if t == "screen_monitor":
        return {
            "type": t,
            "mode": rig.mode if rig.mode in ("cctv", "xray", "periscope", "bomber_sight") else "cctv",
            "cam_label": rig.cam_label or "CAM 04",
            "readout_label": rig.readout_label or "MATCH 99%",
            "silhouette": rig.silhouette or "inmate",
        }
    if t == "time_gauge":
        return {
            "type": t,
            "start_month": rig.start_month or "APRIL",
            "end_month": rig.end_month or "JULY",
            "temp_start": 0.25 if rig.temp_start is None else float(rig.temp_start),
            "temp_end": 0.92 if rig.temp_end is None else float(rig.temp_end),
            "show_caliper": bool(rig.show_caliper),
        }
    if t == "thermal_glow":
        return {
            "type": t,
            "start_heat": 0.1 if rig.start_heat is None else float(rig.start_heat),
            "end_heat": 1.0 if rig.end_heat is None else float(rig.end_heat),
        }
    if t == "explosion_climax":
        anch = rig.anchor if (rig.anchor and len(rig.anchor) == 3) else [0.0, 1.0, 0.0]
        return {"type": t, "anchor": [float(anch[0]), float(anch[1]), float(anch[2])], "intensity": float(rig.intensity or 1.2)}
    if t == "bullet_time":
        return {"type": t, "projectile": rig.projectile or "shell"}
    if t == "diagram_card":
        return {
            "type": t,
            "style": rig.style or "blueprint",
            "title": rig.title or "HOW IT WORKS",
            "left_label": rig.left_label or "BEFORE",
            "right_label": rig.right_label or "AFTER",
            "diagram_kind": rig.diagram_kind or "otis_brake",
        }
    return None


def load_seeds() -> list[dict]:
    if not SEEDS_PATH.exists():
        return []
    try:
        data = json.loads(SEEDS_PATH.read_text(encoding="utf-8"))
        return data.get("seeds", []) if isinstance(data, dict) else (data if isinstance(data, list) else [])
    except Exception:
        return []


def save_seeds(seeds: list[dict]) -> None:
    SEEDS_PATH.parent.mkdir(parents=True, exist_ok=True)
    if SEEDS_PATH.exists():
        try:
            raw = json.loads(SEEDS_PATH.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                raw["seeds"] = seeds
                SEEDS_PATH.write_text(json.dumps(raw, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
                return
        except Exception:
            pass
    SEEDS_PATH.write_text(json.dumps({"version": 1, "seeds": seeds}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def update_seed_status(seed_id: str, status: str, episode_id: Optional[str] = None) -> None:
    if not seed_id:
        return
    seeds = load_seeds()
    changed = False
    for s in seeds:
        if s.get("id") == seed_id:
            s["status"] = status
            if episode_id:
                linked = list(s.get("linked_episodes") or [])
                if episode_id not in linked:
                    linked.append(episode_id)
                s["linked_episodes"] = linked
            changed = True
    if changed:
        save_seeds(seeds)


def _content_tokens(text: str) -> set[str]:
    return {
        w for w in re.findall(r"[a-z0-9]{3,}", text.lower())
        if w not in STOPWORDS
    }


def build_unified_blocklist() -> tuple[list[str], set[str]]:
    titles: list[str] = []
    tags: set[str] = set()
    for h in load_recent_history(limit=100):
        t = str(h.get("title", "")).strip()
        if t:
            titles.append(t)
    for s in load_seeds():
        if s.get("status") in ("rendered", "queued", "published", "discarded"):
            t = str(s.get("title", "")).strip()
            if t:
                titles.append(t)
            for tag in s.get("banned_concepts", []) or []:
                tags.add(str(tag).strip().lower())
    return titles, tags


def check_similarity_conflict(
    title: str,
    candidate_tags: list[str],
    blocked_titles: list[str],
    blocked_tags: set[str],
) -> Optional[str]:
    low_tags = {str(t).strip().lower() for t in candidate_tags if str(t).strip()}
    colliding_tags = low_tags & blocked_tags
    if colliding_tags:
        return f"collides with banned_concepts {sorted(colliding_tags)}"
    cand_tokens = _content_tokens(title)
    for bt in blocked_titles:
        overlap = cand_tokens & _content_tokens(bt)
        if len(overlap) >= 2:
            return f"shares {len(overlap)} keywords {sorted(overlap)} with '{bt}'"
    return None


def select_seeds_for_batch(count: int, explicit_seed_ids: Optional[list[str]] = None) -> list[Optional[dict]]:
    seeds = load_seeds()
    by_id = {s.get("id"): s for s in seeds if s.get("id")}
    chosen: list[Optional[dict]] = []
    used_ids: set[str] = set()

    for sid in (explicit_seed_ids or []):
        if len(chosen) >= count:
            break
        s = by_id.get(sid)
        if s:
            chosen.append(s)
            used_ids.add(sid)

    unused = [s for s in seeds if s.get("status") == "unused" and s.get("id") not in used_ids]
    last_world = chosen[-1].get("world") if chosen else None
    last_theme = chosen[-1].get("visual_theme") if chosen else None
    last_pillar = chosen[-1].get("pillar") if chosen else None

    while len(chosen) < count and unused:
        # Prefer rotating pillar, world, and visual_theme cleanly, then virality + real channel performance
        pillar_w = pillar_performance_weights()
        best_idx = 0
        best_score = float("-inf")
        for idx, cand in enumerate(unused):
            score = (
                (4 if cand.get("world") != last_world else 0)
                + (3 if cand.get("visual_theme") != last_theme else 0)
                + (2 if cand.get("pillar") != last_pillar else 0)
            )
            try:
                score += float(cand.get("virality_score") or 0) * 0.4  # 0-10 -> up to +4
            except (TypeError, ValueError):
                pass
            if pillar_w:
                # >1.0 = pillar beats channel average; unseen pillars get a mild exploration bonus
                score += 3.0 * (pillar_w.get(str(cand.get("pillar")), 1.1) - 1.0)
            if score > best_score:
                best_score = score
                best_idx = idx
        pick = unused.pop(best_idx)
        chosen.append(pick)
        last_world = pick.get("world")
        last_theme = pick.get("visual_theme")
        last_pillar = pick.get("pillar")

    while len(chosen) < count:
        chosen.append(None)
    return chosen


def load_recent_history(limit: int = 35) -> list[dict]:
    if not HISTORY_PATH.exists():
        return []
    data = json.loads(HISTORY_PATH.read_text(encoding="utf-8"))
    return data.get("episodes", [])[-limit:]


# --------------------------------------------------------------------------------------
# Performance feedback loop (stats written into state/history.json by scripts/fetch_stats.py)
# --------------------------------------------------------------------------------------
def _episodes_with_stats(min_age_days: int = 2) -> list[dict]:
    """History entries that have a performance score and are old enough for the numbers to settle."""
    today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    out: list[dict] = []
    for h in load_recent_history(limit=500):
        stats = h.get("stats") or {}
        if not isinstance(stats.get("score"), (int, float)):
            continue
        try:
            pub = datetime.strptime(str(h.get("publish_date", "")), "%Y-%m-%d").date()
            if (today - pub).days < min_age_days:
                continue
        except ValueError:
            pass
        out.append(h)
    return out


def build_performance_block(top_n: int = 5) -> str:
    """WHAT WORKED / AVOID lines for the prompts. Empty string until at least 6 scored episodes exist."""
    scored = sorted(_episodes_with_stats(), key=lambda h: float(h["stats"]["score"]), reverse=True)
    if len(scored) < 6:
        return ""

    def line(h: dict) -> str:
        s = h["stats"]
        return (
            f"- \"{h.get('title', '')}\" [{h.get('topic_category', '')}] "
            f"views={s.get('views', 0)} likes={s.get('likes', 0)} comments={s.get('comments', 0)}"
        )

    top = scored[:top_n]
    bottom = scored[-top_n:] if len(scored) >= top_n * 2 else scored[-max(1, len(scored) // 3):]
    return (
        "\nAUDIENCE PERFORMANCE DATA (real channel stats - learn from it):\n"
        "WHAT WORKED (copy the hook style, title shape, and comedic energy - NOT the topic):\n"
        + "\n".join(line(h) for h in top)
        + "\nUNDERPERFORMED (avoid this style of hook/title/topic):\n"
        + "\n".join(line(h) for h in bottom)
        + "\n"
    )


def pillar_performance_weights() -> dict[str, float]:
    """Relative score per pillar (1.0 = channel average). Unseen pillars get a small exploration bonus."""
    scored = _episodes_with_stats()
    if len(scored) < 6:
        return {}
    overall = sum(float(h["stats"]["score"]) for h in scored) / len(scored) or 1.0
    buckets: dict[str, list[float]] = {}
    for h in scored:
        buckets.setdefault(str(h.get("topic_category", "")), []).append(float(h["stats"]["score"]))
    return {p: (sum(v) / len(v)) / overall for p, v in buckets.items() if p}


# --------------------------------------------------------------------------------------
# Stage A: comedy head-writer beat sheet (story + jokes first, staging later)
# --------------------------------------------------------------------------------------
class HookCandidate(BaseModel):
    text: str = Field(min_length=8, max_length=140)
    curiosity: int = Field(ge=1, le=10)
    specificity: int = Field(ge=1, le=10)
    stakes: int = Field(ge=1, le=10)

    @property
    def total(self) -> int:
        bonus = 2 if re.search(r"\d", self.text) else 0
        return self.curiosity + self.specificity + self.stakes + bonus


class CharacterVoice(BaseModel):
    role: str
    voice: Literal["character_boss", "character_skeptic", "character_guard", "character_female"]
    personality: str
    signature_line: str


class BeatSheet(BaseModel):
    title: str = Field(min_length=6, max_length=90)
    premise: str = Field(min_length=10)
    comedic_engine: str = Field(min_length=8, description="What makes this story inherently funny")
    hook_candidates: list[HookCandidate] = Field(min_length=3, max_length=6)
    characters: list[CharacterVoice] = Field(min_length=2, max_length=4)
    callback_setup: str
    jokes: list[str] = Field(min_length=4, max_length=8)
    rehook_1: str
    rehook_2: str
    twist: str
    callback_payoff: str
    loop_last_line: str = Field(min_length=4, max_length=120)
    fact_or_fib_question: str
    fact_or_fib_answer: str
    score_funny: int = Field(ge=1, le=10)
    score_hook: int = Field(ge=1, le=10)
    score_clarity: int = Field(ge=1, le=10)
    critique: str = ""

    def best_hook(self) -> HookCandidate:
        return max(self.hook_candidates, key=lambda h: h.total)


def build_writer_prompt(world: WorldName, pillar: PillarType, theme: str, seed: Optional[dict], batch_premises: list[str]) -> str:
    banned_titles, blocked_tags = build_unified_blocklist()
    seed_block = ""
    if seed:
        seed_block = (
            f"ASSIGNED TRUE STORY: {seed.get('title')}\n"
            f"- Hook idea: {seed.get('hook')}\n- Reveal: {seed.get('reveal')}\n"
            f"- Director notes: {seed.get('custom_notes') or 'None'}\n"
        )
    banned = "\n".join(f"- {t}" for t in (banned_titles[-30:] + batch_premises)) or "- (none)"
    return f"""You are the head comedy writer for "Fiblets", an animated Shorts channel that tells TRUE, surprising stories as fast cartoon sketches (55-65s).
Think: Ricks Clips energy + a sitcom writers' room. Viewers should laugh at least 4 times and want to send it to a friend.

PILLAR: {pillar} ({theme})
WORLD / SETTING: {world}
{seed_block}
WRITE A BEAT SHEET (no staging, no camera talk):
1. hook_candidates: 5 different 1-sentence hooks (<= 16 words). Each needs a specific number or stake AND a contradiction. Score each honestly 1-10 on curiosity, specificity, stakes. Never start with "Did you know"/"Have you ever"/greetings.
2. characters: 2-3 characters mapped to fixed voices: character_boss (pompous, overconfident, always wrong), character_skeptic (sarcastic, best one-liners), character_guard (clueless, painfully literal), character_female (ALWAYS use for any female character — sharp, witty). Give each a signature_line they could say.
3. callback_setup: a small detail planted early that returns as the final punchline (callback_payoff).
4. jokes: 4-8 actual jokes written as spoken lines (character lines or narrator deadpan). Use rule of three, dramatic irony, understatement, escalation. Punch up at bosses/rules, never at victims.
5. rehook_1 (~15s) and rehook_2 (~35s): one-line "it gets worse" moments that stop the scroll.
6. twist: the real reveal, explained in one clear sentence.
7. loop_last_line: the final spoken line, written so it flows straight back into the best hook (seamless loop).
8. fact_or_fib_question/answer: a "Fact or Fib?" comment question about a TRUE surprising detail + the answer. Never invent false facts.
9. Self-review: score_funny, score_hook, score_clarity (1-10, be harsh) + a one-line critique.

Stay historically truthful; exaggerate reactions, never facts.

NEVER REUSE THESE PREMISES/TITLES:
{banned}
Blocked concept tags: {', '.join(sorted(blocked_tags)[:35]) or 'none'}
{build_performance_block()}
Return ONLY minified JSON with keys: title, premise, comedic_engine, hook_candidates[{{text,curiosity,specificity,stakes}}], characters[{{role,voice,personality,signature_line}}], callback_setup, jokes[], rehook_1, rehook_2, twist, callback_payoff, loop_last_line, fact_or_fib_question, fact_or_fib_answer, score_funny, score_hook, score_clarity, critique."""


def write_beat_sheet(
    world: WorldName,
    pillar: PillarType,
    theme: str,
    seed: Optional[dict],
    batch_premises: list[str],
    force_provider: str = "",
    force_model: str = "",
    extra_instruction: str = "",
    min_funny: int = 7,
) -> Optional[dict]:
    """Stage A. Returns a compact beat-sheet dict for the director prompt, or None if every provider failed
    (the pipeline then falls back to the original single-pass generation)."""
    import llm_router

    sys_p = build_writer_prompt(world, pillar, theme, seed, batch_premises)
    user_p = "Write the beat sheet now." + (f" Director note: {extra_instruction}" if extra_instruction else "")
    try:
        sheet, _ = llm_router.generate_validated_json(
            sys_p, user_p, BeatSheet, force_provider=force_provider, force_model=force_model,
            temperature=0.95, max_tokens=3000,
        )
        if sheet.score_funny < min_funny:
            print(f"  [writer] self-score funny={sheet.score_funny} < {min_funny}; punching up once ({sheet.critique[:80]})")
            punch_p = (
                user_p + f"\nYOUR PREVIOUS DRAFT SCORED funny={sheet.score_funny}. Critique: {sheet.critique}\n"
                "Rewrite with sharper, more surprising jokes, a stronger callback, and a meaner (but kind) boss character."
            )
            sheet2, _ = llm_router.generate_validated_json(
                sys_p, punch_p, BeatSheet, force_provider=force_provider, force_model=force_model,
                temperature=1.0, max_tokens=3000,
            )
            if sheet2.score_funny >= sheet.score_funny:
                sheet = sheet2
    except Exception as exc:  # noqa: BLE001 - writer stage is an enhancement, never a hard failure
        print(f"  [writer] beat sheet failed ({exc}); falling back to single-pass generation")
        return None

    best = sheet.best_hook()
    print(f"  [writer] hook (score {best.total}): {best.text}  | funny={sheet.score_funny}")
    data = sheet.model_dump(exclude={"hook_candidates", "score_funny", "score_hook", "score_clarity", "critique"})
    data["chosen_hook"] = best.text
    return data


def apply_engagement_metadata(gen: GeneratedEpisode) -> None:
    """Turn the Fact-or-Fib pair into the pinned first comment (answer included, so nothing false is left standing)."""
    q = (gen.metadata.fact_or_fib_question or "").strip()
    a = (gen.metadata.fact_or_fib_answer or "").strip()
    if not q or not a:
        return
    if not q.lower().startswith("fact or fib"):
        q = f"Fact or Fib: {q}"
    gen.metadata.youtube_comment = f"🤥 {q} Guess before you peek 👀\n\n.\n.\n.\nAnswer: {a}"
    gen.metadata.instagram_comment = gen.metadata.instagram_comment or f"🤥 {q} Comment FACT or FIB 👇"


def build_system_prompt(
    world: WorldName,
    pillar: PillarType,
    theme: str,
    history: list[dict],
    batch_premises: list[str],
    seed: Optional[dict] = None,
    opening_preset: str = "closeup_prop_action",
    beat_sheet: Optional[dict] = None,
) -> str:
    # Compact one-liners combining history + blocked seed concepts
    banned_titles, blocked_tags = build_unified_blocklist()
    banned_lines = [f"- {t}" for t in banned_titles[-35:]]
    for h in history[-20:]:
        ht = str(h.get("title", "")).strip()
        if ht and ht not in banned_titles:
            prem_words = " ".join(str(h.get("premise_summary", "")).split()[:8])
            banned_lines.append(f"- {ht} — {prem_words}")
    banned_lines.extend(f"- {p}" for p in batch_premises)
    banned_block = "\n".join(banned_lines[-40:]) if banned_lines else "- (None yet)"
    tags_block = ", ".join(sorted(blocked_tags)[:35]) if blocked_tags else "none"
    anchors = ", ".join(WORLD_ANCHORS[world])
    music_track = PILLAR_MUSIC_MAP.get(pillar, "loophole_heist")

    seed_block = ""
    if seed:
        seed_block = (
            f"\nASSIGNED STORY SEED ({seed.get('id')}):\n"
            f"- Title: {seed.get('title')}\n"
            f"- Visual Theme: {seed.get('visual_theme', 'red_canyon_day')}\n"
            f"- 3D Hero Prop: {seed.get('hero_prop', 'generic_artifact')}\n"
            f"- Act 1 Hook Idea: {seed.get('hook')}\n"
            f"- Act 5 Cutaway/Reveal Idea: {seed.get('reveal')}\n"
            f"- Director Custom Notes: {seed.get('custom_notes') or 'None'}\n"
            f"- Required Music Track: {music_track}\n"
        )

    beat_block = ""
    if beat_sheet:
        beat_block = (
            "\nAPPROVED COMEDY BEAT SHEET (from the head writer). Stage THIS story and THESE jokes. "
            "Keep the chosen hook as Shot 1 (light edits for length only), keep every joke, the callback "
            "payoff, both rehooks, the character voices/personalities, and use loop_last_line as the FINAL shot's text:\n"
            f"{json.dumps(beat_sheet, ensure_ascii=False)}\n"
        )
    sfx_guide = "\n".join(f"   - {k}: {v}" for k, v in COMEDY_SFX_GUIDE.items())

    return f"""You are a viral animated micro-story director writing 55-65 second Ricks-Clips-style paradox shorts.
Your shorts are FUNNY first and educational second: a sketch with a true story inside, not a documentary.

WORLD: {world}
VALID ANCHORS FOR THIS WORLD: {anchors}, hero_prop
CONTENT PILLAR: {pillar} ({theme})
{seed_block}{beat_block}
STRICT 5-ACT FORMULA & PACING:
- Word count: STRICTLY 155 to 185 total words across 24 to 28 shots (avg 1.9-2.5s/shot at 175 WPM).
- Act 1 (Shots 1-2, 0-4s): Instant paradox hook mid-action showcasing the 3D Hero Prop! The hook MUST contain a specific number or stake AND a contradiction ("He paid $0... for a $40,000 flight."). On Shot 1 (s01), set shot_type="{opening_preset}" and target_id="hero_prop" (with main hero actor active). NEVER open with "Did you know", "Have you ever", or greetings.
- Act 2 (Shots 3-6): Conversational bridge ("You see...", "Here's the catch...") + NewspaperPropRig or world context. Plant the CALLBACK setup here.
- Act 3 (Shots 7-14): Escalation + mockery. Characters argue/banter. At least 1 TimeGaugeRig or ScreenMonitorRig (cctv/xray). REHOOK around shot 8 ("But that's not even the crazy part.").
- Act 4 (Shots 15-19): Turning point / high-stakes raid or heat test with rapid cuts + cartoon gag FX (anger_purple, eye_glint, sweat_drop). REHOOK around shot 16 ("And then it got worse.").
- Act 5 (Shots 20-24+): pause_before_reveal=true -> cutaway_reveal or thermal_glow climax -> smash ending (explosion_climax or ironic payoff) that pays off the CALLBACK. ZERO outro, ZERO subscribe CTA!
- LOOP ENDING: the FINAL line must flow straight back into Shot 1's text so the video loops seamlessly (e.g. last line "...which is exactly why" -> first line "He mailed himself across the ocean.").

COMEDY RULES (MANDATORY - a script without real jokes is a FAILED script):
1. AT LEAST 4 distinct jokes, roughly one laugh every 6-8 seconds. Facts must be delivered AS jokes, never as dry lists ("In 1964, X happened." is banned unless a punchline follows in the next shot).
2. CHARACTER DIALOGUE: 30-40% of shots (7-10 shots) are spoken by characters (voice=character_boss|character_skeptic|character_guard|character_female), using at least 2 different character voices. ALWAYS use character_female for female characters (build="woman"). Write ONLY direct speech (NEVER "Name said:"). The speaking character MUST be a visible actor in that shot.
3. FIXED VOICE PERSONALITIES: character_boss = pompous, overconfident, always wrong; character_skeptic = sarcastic, doubts everything, gets the best one-liners; character_guard = clueless and painfully literal; character_female = sharp, expressive female voice.
4. TECHNIQUES - use at least 3: rule of three (two normal beats, absurd third); callback (Act 2 detail returns as the Act 5 punchline); dramatic irony (audience knows the trick, the boss doesn't); deadpan understatement ("It went... fine." over chaos); escalation (each attempt bigger and dumber); a character saying the audience's exact thought.
5. REACTION SHOTS: put a character reaction (facepalm, eye_roll, panic, shocked, laughing_point) right after each big narrator beat.
6. COMIC TIMING: set beat_pause_ms=300-600 on the shot that delivers a punchline (silence before it lands). Use it on 2-4 shots.
7. CAPTION EMPHASIS: set emphasis_words to the 1-3 punchline words on every joke shot (at least 4 shots). Words must appear verbatim in that shot's text.
8. COMEDY SFX (use 3-5 per episode, never two in a row):
{sfx_guide}
9. Keep it kind: punch up at pompous bosses/rules/systems, never at victims, groups, or real tragedies.

MANDATORY CINEMATOGRAPHY & STAGING RULES:
1. EXACT SUB-MODE MATCHING: Select matching world_config sub-mode (e.g. exhibition_shaft for Otis elevator, cargo_warehouse, mint_workshop, skyscraper_core, skyscraper_lobby, night_decoy, supermarket_aisle, airport_lounge, paris_plaza, mall_escalator, factory_rooftop, turf_shop_bank, dam_reservoir, island_cove, open_convoy, golf_fairway). NEVER default non-heist stories to bank_vault or vault newspapers!
2. UNIVERSAL 5-BEAT PROP STATE PROGRESSION: Set shot.prop_state cleanly across Acts 1-5:
   "hook_idle" -> "action_build" -> "tension_peak" -> "twist_reveal" -> "mechanism_closeup"
   (or Otis aliases: "intact_idle", "axe_chop", "falling_drop", "brake_locked", "mechanism_closeup").
3. PROP-MOUNTED ANCHORS & EMPTY ACTOR CLOSEUPS: When characters stand/ride on a hero prop, use dynamic anchors ("prop_deck", "prop_upper_beam", "prop_lift_1".."prop_lift_4", "prop_inside_crate", "prop_step"). On pure mechanical closeups or diagram_card/cutaway_reveal explanations, set "actors": [] so nobody blocks the prop!
4. ROLE-LOCKED CAST MAPPING:
   - Guards/officers -> outfit="guard_uniform", hat="guard_cap" (set count=3 or 4 for squads)
   - Prisoners -> outfit="prison_jumpsuit"
   - Engineers -> outfit="rail_engineer", hat="engineer_cap"
   - Inventors/1850s -> outfit="victorian_inventor", hat="top_hat" or "flat_cap"
   - Boss/tycoon -> outfit="tycoon_suit", hat="top_hat" or "bowler"
   - Soldiers -> outfit="soldier_olive" or "soldier_grey", hat="steel_helmet" or "pickelhaube"
   - Sailors/pilots/athletes/chefs -> sailor_navy/sailor_cap, pilot_bomber/aviator_goggles, athlete_track, chef_server/chef_toque
5. STRICT SPEAKER-ONLY LIP-SYNC & NO HALLUCINATED CROWDS: When voice=="narrator", speaker_id=null. Never narrate objects or crowds that aren't visibly staged.

BANNED PREVIOUS PREMISES & CONCEPTS (NEVER REPEAT):
Titles:
{banned_block}
Blocked Concept Tags: {tags_block}
{build_performance_block()}"""


def build_json_schema_instructions() -> str:
    return """RETURN COMPACT MINIFIED RAW JSON (no pretty-printing whitespace, no markdown fences, no commentary) MATCHING THIS EXACT STRUCTURE:
{
  "title": "Short punchy title",
  "premise_summary": "1-sentence summary",
  "punchline_summary": "1-sentence twist",
  "pillar": "engineering | wartime | loophole | design_secret | malicious_compliance | petty_revenge | dumb_genius | absurd_law | corporate_blunder | animal_mastermind | accidental_invention | epic_fail",
  "world": "<assigned world>",
  "visual_theme": "<assigned visual_theme>",
  "hero_prop": "<assigned hero_prop>",
  "world_config": {
    "facility_mode": "cellblock|bank_vault|war_room|security_lane|exhibition_shaft|cargo_warehouse|mint_workshop|workshop",
    "underground_mode": "vault_tunnel|brick_chute|hidden_bunker|turf_shop_bank|factory_rooftop",
    "city_mode": "train_station|skyscraper_core|skyscraper_lobby|night_decoy|supermarket_aisle|airport_lounge|paris_plaza|mall_escalator",
    "ocean_mode": "ship_deck|island_cove|open_convoy|dam_reservoir",
    "outpost_mode": "ww1_trench|golf_fairway",
    "landmark": "armored_tree|watchtower|statue|crate|none",
    "banner_text": "CENTRAL TERMINAL",
    "hull_cutaway": true
  },
  "lighting": "day | golden | indoor_warm | office_cool | night_moon",
  "camera_scale": 1.0,
  "music_track": "loophole_heist | engineering_pulse | wartime_tension | design_bounce",
  "cast": [
    { "id": "hero", "name": "Name", "outfit": "prison_jumpsuit|guard_uniform|rail_engineer|tycoon_suit|soldier_olive|soldier_grey|lab_coat|civilian_hoodie|victorian_inventor|pilot_bomber|sailor_navy|athlete_track|chef_server", "hat": "none|headlamp|guard_cap|engineer_cap|top_hat|bowler|steel_helmet|pickelhaube|sniper_wrap|aviator_goggles|sailor_cap|hard_hat|chef_toque|flat_cap|party_hat", "facial_hair": "none|mustache|beard", "glasses": "none|round|aviators|robber_mask", "skin": "#ffe2c2", "seed": 17, "build": "adult|stout|kid|woman|cat|emu|dog" }
  ],
  "shots": [
    {
      "id": "s01", "act": 1, "voice": "narrator|character_boss|character_skeptic|character_guard|character_female", "speaker_id": null,
      "text": "Spoken line (6-14 words)",
      "shot_type": "closeup_head|closeup_prop_action|medium_action|two_shot_connected|lateral_track|crane_cutaway|whip_pan|impact_shake|prop_rig|bullet_cam|dutch_twist|vertical_dive",
      "target_id": "<actor id, hero_prop, prop_rig, or world_cutaway>", "secondary_target_id": null,
      "lighting_override": null, "camera_scale": 1.0, "prop_state": "hook_idle|action_build|tension_peak|tipped_side|twist_reveal|mechanism_closeup", "scene_mode": "default|plane_sky|plane_interior|birthday_party", "pause_before_reveal": false,
      "world_fx": { "train_move": false, "buckle_wave": 0.0, "cutaway_alpha": 1.0 },
      "actors": [
        { "id": "hero", "anchor": "<valid anchor or prop_deck/prop_upper_beam>", "facing": 1, "expression": "neutral|deadpan|shocked|smug|angry|laughing|eye_roll|panic|focused|proud", "pose": "idle|digging|sawing|crawling|peeking_binoculars|holding_newspaper|holding_mug|running|saluting|facepalm|smug_wink|pointing|laughing_point|chopping_axe|hammering|lifting_overhead|cheering|holding_briefcase|eating_feast|shaving_knife|curled_hiding|bracing_wind|holding_gift", "mouth_mood": "positive|negative|shocked", "gag_fx": "none|anger_purple|eye_glint|bullet_time|sweat_drop|impact_sparks|speech_wink|decoy_prop", "count": 1, "visible": true }
      ],
      "rig": null,
      "sfx": null (or one of: shovel_dig, metal_saw, wood_chop, cannon_boom, whoosh_fast, steam_whistle, train_clack, gunshot_ricochet, xray_beep, ding, vine_boom, explosion_big, paper_flip, cash_rustle, rimshot, record_scratch, crickets, dramatic_sting, pop, whoosh),
      "beat_pause_ms": 0 (300-600 on punchline shots),
      "emphasis_words": [] (1-3 punchline words copied verbatim from text, on joke shots)
    }
  ],
  "metadata": {
    "youtube_title": "<curiosity-gap title <=90 chars + 1 natural emoji + #Shorts>",
    "youtube_description": "<2 punchy human sentences + question to spark comments + 4-6 hashtags including #Shorts>",
    "youtube_tags": ["shorts", "true story", "history", "<8-12 specific topic tags>"],
    "youtube_comment": "<argument-starting question specific to THIS story, e.g. 'Genius or criminal? 👇'>",
    "instagram_caption": "<scroll-stopping 1-line hook + blank line + relatable question + 8-12 hashtags>",
    "instagram_comment": "<'tag a friend who would do this' style line specific to the story>",
    "facebook_description": "<conversational storytelling caption + question + 4-5 clean hashtags>",
    "facebook_comment": "<warm behind-the-scenes/discussion comment written like a real creator>",
    "fact_or_fib_question": "<'Fact or Fib?' question about a TRUE surprising detail from the story, e.g. 'Fact or Fib: he survived 63 hours in that box?'>",
    "fact_or_fib_answer": "<'FACT!' or 'FIB!' + 1 short sentence with the real detail. Never put false claims in the video itself.>"
  }
}
RIG EXAMPLES (optional per shot):
- {"type":"newspaper","paper_name":"THE CHRONICLE","headline":"BIG HEADLINE","subhead":"SUBHEAD","illustration":"prison|vault|bridge|tree|ship|elevator_snap|elevator_safe|skyscraper|bomber_plane|warship|tank|eiffel_tower|pudding_deals|airport_vip|dam_vortex|golf_ball|gold_coin|silver_coin|blueprint|escalator|dazzle_ship|suburb_factory"}
- {"type":"screen_monitor","mode":"cctv|xray|periscope|bomber_sight","cam_label":"CAM 04","readout_label":"ALERT 99%","silhouette":"inmate|cash_bag|guard|crate|empty|crate_person|tank|warship|island_warship|dazzle_ship|pudding_stack|coin|plane"}
- {"type":"diagram_card","style":"blueprint|airflow|money_loop|comparison","title":"SAFETY BRAKE","left_label":"TENSIONED","right_label":"CABLE CUT","diagram_kind":"otis_brake|tuned_mass_damper|vortex_wind_slots|survivorship_bomber|conical_wheels|airflow_dimples|stack_effect_door|escalator_skirt|coin_clipping|dam_spillway|ticket_loop|pudding_miles"}
- {"type":"time_gauge","start_month":"MAY","end_month":"JULY","temp_start":0.25,"temp_end":0.95,"show_caliper":true}
- {"type":"thermal_glow","start_heat":0.1,"end_heat":1.0}
- {"type":"cutaway_reveal","start_open":0.0,"end_open":1.0,"mode":"ground_slice|shell_peel"}
- {"type":"explosion_climax","anchor":[0.0,1.0,0.0],"intensity":1.25}
- {"type":"bullet_time","projectile":"shell|bolt|coin|crate|torpedo|flak"}"""


def generate_one_episode(
    world: WorldName,
    pillar: PillarType,
    theme: str,
    history: list[dict],
    batch_premises: list[str],
    force_provider: str = "",
    force_model: str = "",
    seed: Optional[dict] = None,
    opening_preset: str = "closeup_prop_action",
    extra_instruction: str = "",
    use_writer_stage: bool = True,
) -> GeneratedEpisode:
    import llm_router

    blocked_titles, blocked_tags = build_unified_blocklist()
    beat_sheet = (
        write_beat_sheet(world, pillar, theme, seed, batch_premises, force_provider, force_model, extra_instruction)
        if use_writer_stage and os.getenv("FIBLETS_WRITER_STAGE", "1") != "0"
        else None
    )
    sys_prompt = (
        build_system_prompt(
            world, pillar, theme, history, batch_premises, seed=seed, opening_preset=opening_preset, beat_sheet=beat_sheet
        )
        + "\n\n"
        + build_json_schema_instructions()
    )
    extra_clause = f"\nADDITIONAL DIRECTOR INSTRUCTION: {extra_instruction}" if extra_instruction else ""
    seed_clause = f" Base the story strictly on assigned seed '{seed['title']}'." if seed else ""
    beat_clause = " Stage the APPROVED COMEDY BEAT SHEET exactly." if beat_sheet else ""
    user_prompt = (
        f"Generate 1 original 24-shot viral 5-Act comedy paradox story in world='{world}' for pillar='{pillar}'.{seed_clause}{beat_clause}{extra_clause} "
        "Target 165-185 total words across 24 shots, 7-10 character lines, 4+ jokes. Return ONLY valid JSON."
    )

    def _generate(prompt: str, temperature: float) -> GeneratedEpisode:
        try:
            ep, _ = llm_router.generate_validated_json(
                system_prompt=sys_prompt, user_prompt=prompt, model_cls=LLMGeneratedEpisode,
                force_provider=force_provider, force_model=force_model, temperature=temperature, max_tokens=8192,
            )
            return ep
        except Exception as exc:  # noqa: BLE001
            # Comedy gates are strict; never lose a whole batch slot over them.
            print(f"  [director] comedy gates not met by any model ({exc}); accepting best-effort script")
            ep, _ = llm_router.generate_validated_json(
                system_prompt=sys_prompt, user_prompt=prompt, model_cls=GeneratedEpisode,
                force_provider=force_provider, force_model=force_model, temperature=temperature, max_tokens=8192,
            )
            return ep

    # Staging needs valid JSON more than wild creativity once the jokes are already written.
    validated = _generate(user_prompt, 0.65 if beat_sheet else 0.82)

    if seed is None:
        conflict = check_similarity_conflict(
            validated.title,
            validated.metadata.youtube_tags + [validated.premise_summary],
            blocked_titles,
            blocked_tags,
        )
        if conflict:
            retry_prompt = (
                user_prompt
                + f"\nSIMILARITY GATE REJECTION: Your previous concept ({validated.title}) {conflict}. "
                "Pick a completely different domain/object and generate a brand-new story!"
            )
            validated = _generate(retry_prompt, 0.9)

    if seed:
        validated.seed_id = seed.get("id")
        validated.world = seed.get("world", validated.world)
        validated.pillar = seed.get("pillar", validated.pillar)
        validated.visual_theme = seed.get("visual_theme", validated.visual_theme)
        validated.hero_prop = seed.get("hero_prop", validated.hero_prop)

    # Guarantee Frame-1 Kinetic Hook targeting hero_prop with rotated opening preset
    if validated.shots:
        validated.shots[0].shot_type = opening_preset  # type: ignore[assignment]
        if opening_preset in ("closeup_prop_action", "dutch_twist", "vertical_dive"):
            validated.shots[0].target_id = "hero_prop"
    validated.music_track = PILLAR_MUSIC_MAP.get(validated.pillar, "loophole_heist")  # type: ignore[assignment]
    if beat_sheet:
        if not validated.metadata.fact_or_fib_question:
            validated.metadata.fact_or_fib_question = beat_sheet.get("fact_or_fib_question")
            validated.metadata.fact_or_fib_answer = beat_sheet.get("fact_or_fib_answer")
    apply_engagement_metadata(validated)
    _strip_invalid_emphasis(validated)
    return validated


def _strip_invalid_emphasis(gen: GeneratedEpisode) -> None:
    """Keep only emphasis words that really occur in the shot text (captions match on normalized words)."""
    norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())  # noqa: E731
    for s in gen.shots:
        text_words = {norm(w) for w in s.text.split()}
        s.emphasis_words = [w for w in s.emphasis_words if norm(w) in text_words][:3]


def generate_single_episode_from_seed(
    seed: dict,
    force_provider: str = "",
    force_model: str = "",
    extra_instruction: str = "",
    ep_id: str = "",
    mark_scripted: bool = True,
) -> dict:
    today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y%m%d")
    resolved_id = ep_id or f"ep_{today_ist}_{seed.get('id', 'custom')}"
    idx_hint = abs(hash(seed.get("id", resolved_id))) % len(OPENING_PRESETS)
    opening_preset = OPENING_PRESETS[idx_hint]
    gen = generate_one_episode(
        world=seed.get("world", "facility_interior"),
        pillar=seed.get("pillar", "engineering"),
        theme=seed.get("hook", "Original viral paradox story"),
        history=load_recent_history(limit=35),
        batch_premises=[],
        force_provider=force_provider,
        force_model=force_model,
        seed=seed,
        opening_preset=opening_preset,
        extra_instruction=extra_instruction,
    )
    ep_dict = build_episode_json(gen, resolved_id)
    ep_dict.pop("_history_meta", None)
    if mark_scripted and seed.get("id"):
        update_seed_status(str(seed["id"]), "scripted", episode_id=resolved_id)
    return ep_dict


def make_mock_underground() -> GeneratedEpisode:
    """Test A: Underground heist loophole exercising prone crawling, uniformed guard squad, sharp props & full ending."""
    return GeneratedEpisode(
        title="Why This Prisoner Dug Straight Toward the Vault",
        premise_summary="Inmate digs loudly toward the prison bank vault for months to lure all 60 guards off the front gate.",
        punchline_summary="While every guard guards the vault underground, he walks calmly out the empty front gate and triggers a decoy bang.",
        pillar="heist_loophole",
        world="underground_cutaway",
        world_config=WorldConfigModel(underground_mode="tunnel_vault"),
        lighting="day",
        music_track="heist_pizzicato",
        cast=[
            CastRoleModel(id="inmate", name="Eddie", outfit="prison_jumpsuit", hat="headlamp", skin="#ffe2c2", seed=17, build="adult"),
            CastRoleModel(id="warden", name="Warden Vance", outfit="tycoon_suit", hat="top_hat", facial_hair="mustache", skin="#f3c8a2", seed=53, build="stout"),
            CastRoleModel(id="guard", name="Prison Guard", outfit="guard_uniform", hat="guard_cap", glasses="aviators", skin="#f6d4b2", seed=31, build="adult"),
        ],
        shots=[
            GeneratedShot(
                id="s01", act=1, voice="narrator", speaker_id=None,
                text="Why did this prisoner dig straight toward the warden's vault?",
                shot_type="medium_action", target_id="inmate",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                actors=[ActorShotStateModel(id="inmate", anchor="surface_left", facing=1, expression="focused", pose="digging", gag_fx="impact_sparks")],
                sfx="shovel_dig",
            ),
            GeneratedShot(
                id="s02", act=1, voice="narrator", speaker_id=None,
                text="Instead of tunneling toward freedom, he dug deeper inside.",
                shot_type="two_shot_connected", target_id="inmate", secondary_target_id="guard",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                actors=[
                    ActorShotStateModel(id="inmate", anchor="surface_left", facing=1, expression="smug", pose="digging"),
                    ActorShotStateModel(id="guard", anchor="surface_right", facing=-1, expression="deadpan", pose="holding_mug"),
                ],
                sfx="whoosh_fast",
            ),
            GeneratedShot(
                id="s03", act=2, voice="narrator", speaker_id=None,
                text="You see, Ironwood Prison bragged it was completely unbreakable.",
                shot_type="prop_rig", target_id="prop_rig",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                rig=RigTriggerModel(type="newspaper", paper_name="THE DAILY CHRONICLE", headline="ESCAPE-PROOF PRISON OPENS!", subhead="ZERO BREACHES GUARANTEED", illustration="prison"),
                sfx="paper_flip",
            ),
            GeneratedShot(
                id="s04", act=2, voice="narrator", speaker_id=None,
                text="Sixty uniformed guards locked down the front gate.",
                shot_type="two_shot_connected", target_id="warden", secondary_target_id="guard",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                actors=[
                    ActorShotStateModel(id="warden", anchor="surface_left", facing=1, expression="smug", pose="idle"),
                    ActorShotStateModel(id="guard", anchor="surface_right", facing=-1, expression="proud", pose="saluting", count=3),
                ],
            ),
            GeneratedShot(
                id="s05", act=2, voice="narrator", speaker_id=None,
                text="Right beneath the courtyard sat an armored gold vault.",
                shot_type="crane_cutaway", target_id="world_cutaway",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[ActorShotStateModel(id="inmate", anchor="tunnel_left", facing=1, expression="focused", pose="peeking_binoculars")],
                sfx="ding",
            ),
            GeneratedShot(
                id="s06", act=2, voice="narrator", speaker_id=None,
                text="Here's the catch: Eddie didn't hide his digging at all.",
                shot_type="closeup_head", target_id="inmate",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[ActorShotStateModel(id="inmate", anchor="tunnel_mid", facing=1, expression="smug", pose="sawing", gag_fx="impact_sparks")],
                sfx="metal_saw",
            ),
            GeneratedShot(
                id="s07", act=3, voice="narrator", speaker_id=None,
                text="Every night, security cameras caught him banging on steel pipes.",
                shot_type="prop_rig", target_id="prop_rig", lighting_override="night_moon",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                rig=RigTriggerModel(type="screen_monitor", mode="cctv", cam_label="CAM 04 - YARD", readout_label="MOTION", silhouette="inmate"),
                sfx="xray_beep",
            ),
            GeneratedShot(
                id="s08", act=3, voice="narrator", speaker_id=None,
                text="The warden and guards watched the feed and laughed.",
                shot_type="two_shot_connected", target_id="warden", secondary_target_id="guard",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                actors=[
                    ActorShotStateModel(id="warden", anchor="surface_left", facing=1, expression="laughing", pose="holding_mug"),
                    ActorShotStateModel(id="guard", anchor="surface_right", facing=-1, expression="laughing", pose="laughing_point"),
                ],
            ),
            GeneratedShot(
                id="s09", act=3, voice="character_guard", speaker_id="guard",
                text="He's digging straight into solid steel!",
                shot_type="whip_pan", target_id="guard", secondary_target_id="warden",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                actors=[
                    ActorShotStateModel(id="warden", anchor="surface_left", facing=1, expression="laughing", pose="idle"),
                    ActorShotStateModel(id="guard", anchor="surface_right", facing=-1, expression="laughing", pose="laughing_point", mouth_mood="positive"),
                ],
            ),
            GeneratedShot(
                id="s10", act=3, voice="narrator", speaker_id=None,
                text="Meanwhile, Eddie crawled deeper through the dirt every night.",
                shot_type="lateral_track", target_id="inmate", lighting_override="night_moon",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[ActorShotStateModel(id="inmate", anchor="tunnel_left", facing=1, expression="focused", pose="crawling", gag_fx="sweat_drop")],
                sfx="shovel_dig",
            ),
            GeneratedShot(
                id="s11", act=3, voice="narrator", speaker_id=None,
                text="Weeks flipped into months as the tunnel crept closer.",
                shot_type="prop_rig", target_id="prop_rig",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                rig=RigTriggerModel(type="time_gauge", start_month="MAY", end_month="JULY", temp_start=0.25, temp_end=0.92, show_caliper=True),
                sfx="paper_flip",
            ),
            GeneratedShot(
                id="s12", act=3, voice="narrator", speaker_id=None,
                text="He torched the vault frame until alarms screamed red hot.",
                shot_type="medium_action", target_id="inmate", lighting_override="night_moon",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[ActorShotStateModel(id="inmate", anchor="tunnel_right", facing=1, expression="smug", pose="sawing", gag_fx="impact_sparks")],
                rig=RigTriggerModel(type="thermal_glow", start_heat=0.15, end_heat=1.0),
                sfx="metal_saw",
            ),
            GeneratedShot(
                id="s13", act=3, voice="narrator", speaker_id=None,
                text="That's when the warden turned purple with pure panic.",
                shot_type="closeup_head", target_id="warden",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                actors=[ActorShotStateModel(id="warden", anchor="surface_mid", facing=1, expression="angry", pose="pointing", gag_fx="anger_purple")],
                sfx="vine_boom",
            ),
            GeneratedShot(
                id="s14", act=4, voice="character_boss", speaker_id="warden",
                text="Pull every guard off the gate! Protect the vault!",
                shot_type="impact_shake", target_id="warden",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                actors=[
                    ActorShotStateModel(id="warden", anchor="surface_left", facing=1, expression="angry", pose="pointing", mouth_mood="negative", gag_fx="anger_purple"),
                    ActorShotStateModel(id="guard", anchor="surface_right", facing=-1, expression="panic", pose="running", count=3),
                ],
                sfx="whoosh_fast",
            ),
            GeneratedShot(
                id="s15", act=4, voice="narrator", speaker_id=None,
                text="All sixty uniformed guards sprinted underground to the vault.",
                shot_type="lateral_track", target_id="guard",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[ActorShotStateModel(id="guard", anchor="tunnel_left", facing=1, expression="panic", pose="running", count=4)],
                sfx="whoosh_fast",
            ),
            GeneratedShot(
                id="s16", act=4, voice="narrator", speaker_id=None,
                text="The warden huddled outside the vault, sweating bullets.",
                shot_type="closeup_head", target_id="warden",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[
                    ActorShotStateModel(id="warden", anchor="tunnel_right", facing=-1, expression="panic", pose="facepalm", gag_fx="sweat_drop"),
                    ActorShotStateModel(id="guard", anchor="tunnel_mid", facing=1, expression="focused", pose="idle", count=2),
                ],
            ),
            GeneratedShot(
                id="s17", act=4, voice="narrator", speaker_id=None,
                text="Not one guard remained upstairs at the exit.",
                shot_type="medium_action", target_id="inmate",
                world_fx=WorldFxModel(cutaway_alpha=0.0),
                actors=[ActorShotStateModel(id="inmate", anchor="surface_left", facing=1, expression="smug", pose="smug_wink", gag_fx="eye_glint")],
                sfx="ding",
            ),
            GeneratedShot(
                id="s18", act=4, voice="narrator", speaker_id=None,
                text="At midnight, the tunnel suddenly went dead silent.",
                shot_type="two_shot_connected", target_id="guard", secondary_target_id="warden", lighting_override="night_moon",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[
                    ActorShotStateModel(id="guard", anchor="tunnel_mid", facing=1, expression="shocked", pose="peeking_binoculars", count=2),
                    ActorShotStateModel(id="warden", anchor="tunnel_right", facing=-1, expression="shocked", pose="idle"),
                ],
            ),
            GeneratedShot(
                id="s19", act=5, voice="narrator", speaker_id=None,
                text="Wait... why was the entire tunnel completely empty?",
                shot_type="crane_cutaway", target_id="world_cutaway", pause_before_reveal=True,
                rig=RigTriggerModel(type="cutaway_reveal", start_open=0.0, end_open=1.0, mode="ground_slice"),
                actors=[
                    ActorShotStateModel(id="warden", anchor="tunnel_right", facing=-1, expression="shocked", pose="idle", gag_fx="sweat_drop"),
                    ActorShotStateModel(id="guard", anchor="tunnel_mid", facing=1, expression="shocked", pose="idle", count=2),
                ],
                sfx="vine_boom",
            ),
            GeneratedShot(
                id="s20", act=5, voice="narrator", speaker_id=None,
                text="Because Eddie never wanted the gold inside the vault!",
                shot_type="lateral_track", target_id="inmate", lighting_override="golden",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[ActorShotStateModel(id="inmate", anchor="surface_mid", facing=1, expression="smug", pose="running", gag_fx="speech_wink")],
                sfx="whoosh_fast",
            ),
            GeneratedShot(
                id="s21", act=5, voice="narrator", speaker_id=None,
                text="The loud tunnel was a decoy to empty the gate.",
                shot_type="prop_rig", target_id="prop_rig", lighting_override="golden",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                rig=RigTriggerModel(type="screen_monitor", mode="xray", cam_label="FRONT GATE", readout_label="INMATE 99%", silhouette="inmate"),
                sfx="xray_beep",
            ),
            GeneratedShot(
                id="s22", act=5, voice="narrator", speaker_id=None,
                text="While sixty guards stared at steel, Eddie strolled out the front door.",
                shot_type="medium_action", target_id="inmate", lighting_override="golden",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[ActorShotStateModel(id="inmate", anchor="surface_gate", facing=1, expression="laughing", pose="smug_wink", gag_fx="speech_wink")],
                sfx="cash_rustle",
            ),
            GeneratedShot(
                id="s23", act=5, voice="narrator", speaker_id=None,
                text="Leaving the warden one loud surprise inside the tunnel.",
                shot_type="impact_shake", target_id="warden", lighting_override="golden",
                world_fx=WorldFxModel(cutaway_alpha=1.0),
                actors=[
                    ActorShotStateModel(id="warden", anchor="tunnel_right", facing=-1, expression="panic", pose="facepalm"),
                    ActorShotStateModel(id="guard", anchor="tunnel_left", facing=1, expression="panic", pose="idle", count=2),
                ],
                rig=RigTriggerModel(type="explosion_climax", anchor=[0.1, -3.1, -0.4], intensity=1.25),
                sfx="explosion_big",
            ),
        ],
        metadata=GeneratedMetadata(
            youtube_title="Why This Prisoner Dug Straight Toward the Vault #Shorts",
            youtube_description="He dug toward the vault for six months on purpose. Watch the ending.\n\n#Shorts #AnimatedStories #PlotTwist #Heist",
            youtube_tags=["shorts", "animated story", "plot twist", "prison escape", "genius loophole"],
            instagram_caption="He dug in the WRONG direction on purpose. Watch till the end.\n\n#reels #animatedshorts #plottwist #storytime #genius",
        ),
    )


def make_mock_canyon_bridge() -> GeneratedEpisode:
    """Test B: Canyon bridge engineering physics loophole exercising crane_cutaway, lateral_track, TimeGaugeRig & rail buckling."""
    return GeneratedEpisode(
        title="Why Train Engineers Leave Gaps in Steel Rails",
        premise_summary="A rival railroad tycoon mocks an engineer for leaving tiny gaps in bridge rails and welds his own tracks completely solid.",
        punchline_summary="When July heat hits 110 degrees, the seamless rails expand and buckle into a giant snake right before the tycoon's express arrives.",
        pillar="engineering_loophole",
        world="canyon_bridge",
        world_config=WorldConfigModel(),
        lighting="day",
        music_track="adventure_strings",
        cast=[
            CastRoleModel(id="engineer", name="Chief Engineer", outfit="rail_engineer", hat="engineer_cap", facial_hair="mustache", skin="#f6d4b2", seed=21, build="adult"),
            CastRoleModel(id="tycoon", name="Baron Sterling", outfit="tycoon_suit", hat="top_hat", facial_hair="beard", skin="#f3c8a2", seed=45, build="stout"),
            CastRoleModel(id="inspector", name="Safety Inspector", outfit="lab_coat", hat="bowler", glasses="round", skin="#ffe2c2", seed=63, build="adult"),
        ],
        shots=[
            GeneratedShot(
                id="s01", act=1, voice="narrator", speaker_id=None,
                text="Why did this engineer saw gaps into brand-new bridge rails?",
                shot_type="medium_action", target_id="engineer",
                actors=[ActorShotStateModel(id="engineer", anchor="surface_left", facing=1, expression="focused", pose="sawing", gag_fx="impact_sparks")],
                sfx="metal_saw",
            ),
            GeneratedShot(
                id="s02", act=1, voice="narrator", speaker_id=None,
                text="Every single rail over this canyon stopped a half-inch short.",
                shot_type="crane_cutaway", target_id="world_cutaway",
                actors=[ActorShotStateModel(id="engineer", anchor="bridge_mid", facing=1, expression="focused", pose="idle")],
                sfx="whoosh_fast",
            ),
            GeneratedShot(
                id="s03", act=2, voice="narrator", speaker_id=None,
                text="You see, the railroad tycoon wanted the smoothest canyon line ever.",
                shot_type="prop_rig", target_id="prop_rig",
                rig=RigTriggerModel(type="newspaper", paper_name="CANYON EXPRESS", headline="FASTEST BRIDGE LINE OPENS!", subhead="ZERO BUMPS PROMISED", illustration="bridge"),
                sfx="paper_flip",
            ),
            GeneratedShot(
                id="s04", act=2, voice="narrator", speaker_id=None,
                text="Every locomotive rolling over those gaps went clack-clack.",
                shot_type="lateral_track", target_id="bridge_mid",
                world_fx=WorldFxModel(train_move=True),
                actors=[ActorShotStateModel(id="engineer", anchor="surface_left", facing=1, expression="proud", pose="idle")],
                sfx="train_clack",
            ),
            GeneratedShot(
                id="s05", act=2, voice="narrator", speaker_id=None,
                text="Baron Sterling inspected the canyon trestle and lost his mind.",
                shot_type="two_shot_connected", target_id="tycoon", secondary_target_id="engineer",
                actors=[
                    ActorShotStateModel(id="tycoon", anchor="surface_left", facing=1, expression="angry", pose="pointing"),
                    ActorShotStateModel(id="engineer", anchor="surface_right", facing=-1, expression="deadpan", pose="idle"),
                ],
                sfx="vine_boom",
            ),
            GeneratedShot(
                id="s06", act=2, voice="character_boss", speaker_id="tycoon",
                text="Sloppy gaps! Weld my rails completely seamless!",
                shot_type="whip_pan", target_id="tycoon", secondary_target_id="engineer",
                actors=[
                    ActorShotStateModel(id="tycoon", anchor="surface_left", facing=1, expression="angry", pose="pointing", mouth_mood="negative", gag_fx="anger_purple"),
                    ActorShotStateModel(id="engineer", anchor="surface_right", facing=-1, expression="deadpan", pose="idle"),
                ],
            ),
            GeneratedShot(
                id="s07", act=3, voice="narrator", speaker_id=None,
                text="The engineer warned him that steel isn't as rigid as it looks.",
                shot_type="closeup_head", target_id="engineer",
                actors=[ActorShotStateModel(id="engineer", anchor="surface_right", facing=-1, expression="focused", pose="pointing")],
            ),
            GeneratedShot(
                id="s08", act=3, voice="narrator", speaker_id=None,
                text="Sterling fired him and welded every joint completely solid.",
                shot_type="two_shot_connected", target_id="tycoon", secondary_target_id="inspector",
                actors=[
                    ActorShotStateModel(id="tycoon", anchor="surface_left", facing=1, expression="laughing", pose="laughing_point"),
                    ActorShotStateModel(id="inspector", anchor="surface_right", facing=-1, expression="smug", pose="holding_mug"),
                ],
                sfx="ding",
            ),
            GeneratedShot(
                id="s09", act=3, voice="character_skeptic", speaker_id="inspector",
                text="Smooth as glass! That guy was clueless!",
                shot_type="closeup_head", target_id="inspector",
                actors=[ActorShotStateModel(id="inspector", anchor="surface_right", facing=-1, expression="laughing", pose="laughing_point", mouth_mood="positive")],
            ),
            GeneratedShot(
                id="s10", act=3, voice="narrator", speaker_id=None,
                text="In cool spring air, Sterling's welded express glided silently.",
                shot_type="lateral_track", target_id="bridge_mid",
                world_fx=WorldFxModel(train_move=True),
                actors=[ActorShotStateModel(id="tycoon", anchor="surface_right", facing=-1, expression="proud", pose="smug_wink")],
                sfx="steam_whistle",
            ),
            GeneratedShot(
                id="s11", act=3, voice="narrator", speaker_id=None,
                text="He thought he'd outsmarted a century of bridge engineering.",
                shot_type="medium_action", target_id="tycoon",
                actors=[ActorShotStateModel(id="tycoon", anchor="surface_mid", facing=1, expression="smug", pose="holding_newspaper")],
                sfx="paper_flip",
            ),
            GeneratedShot(
                id="s12", act=3, voice="narrator", speaker_id=None,
                text="Then April rolled into a brutal July canyon heatwave.",
                shot_type="prop_rig", target_id="prop_rig", lighting_override="golden",
                rig=RigTriggerModel(type="time_gauge", start_month="APRIL", end_month="JULY", temp_start=0.22, temp_end=0.98, show_caliper=True),
                sfx="paper_flip",
            ),
            GeneratedShot(
                id="s13", act=4, voice="narrator", speaker_id=None,
                text="Under blazing sun, the steel rails baked past 130 degrees.",
                shot_type="crane_cutaway", target_id="world_cutaway", lighting_override="golden",
                rig=RigTriggerModel(type="thermal_glow", start_heat=0.1, end_heat=0.95),
                actors=[ActorShotStateModel(id="inspector", anchor="surface_right", facing=-1, expression="shocked", pose="peeking_binoculars")],
                sfx="whoosh_fast",
            ),
            GeneratedShot(
                id="s14", act=4, voice="narrator", speaker_id=None,
                text="Every meter of steel expanded with tons of trapped force.",
                shot_type="medium_action", target_id="inspector", lighting_override="golden",
                rig=RigTriggerModel(type="thermal_glow", start_heat=0.75, end_heat=1.0),
                actors=[ActorShotStateModel(id="inspector", anchor="surface_mid", facing=1, expression="panic", pose="facepalm", gag_fx="sweat_drop")],
                sfx="metal_saw",
            ),
            GeneratedShot(
                id="s15", act=4, voice="narrator", speaker_id=None,
                text="On the engineer's track, tiny gaps absorbed every millimeter safely.",
                shot_type="closeup_head", target_id="engineer", lighting_override="golden",
                actors=[ActorShotStateModel(id="engineer", anchor="surface_left", facing=1, expression="smug", pose="smug_wink", gag_fx="eye_glint")],
                sfx="ding",
            ),
            GeneratedShot(
                id="s16", act=4, voice="narrator", speaker_id=None,
                text="But Baron Sterling's seamless bridge had nowhere left to grow.",
                shot_type="two_shot_connected", target_id="tycoon", secondary_target_id="inspector", lighting_override="golden",
                actors=[
                    ActorShotStateModel(id="tycoon", anchor="surface_left", facing=1, expression="shocked", pose="idle", gag_fx="sweat_drop"),
                    ActorShotStateModel(id="inspector", anchor="surface_right", facing=-1, expression="panic", pose="pointing"),
                ],
            ),
            GeneratedShot(
                id="s17", act=4, voice="narrator", speaker_id=None,
                text="Deep inside the bolts, thermal pressure spiked past the breaking point.",
                shot_type="prop_rig", target_id="prop_rig", lighting_override="golden",
                rig=RigTriggerModel(type="screen_monitor", mode="xray", cam_label="TRACK SENSOR", readout_label="STRESS 99%", silhouette="crate"),
                sfx="xray_beep",
            ),
            GeneratedShot(
                id="s18", act=4, voice="narrator", speaker_id=None,
                text="And Sterling's express train was already roaring onto the bridge!",
                shot_type="lateral_track", target_id="bridge_mid", lighting_override="golden",
                world_fx=WorldFxModel(train_move=True, buckle_wave=0.25),
                actors=[ActorShotStateModel(id="tycoon", anchor="surface_right", facing=-1, expression="panic", pose="running")],
                sfx="steam_whistle",
            ),
            GeneratedShot(
                id="s19", act=5, voice="narrator", speaker_id=None,
                text="With zero expansion space left, physics took over instantly.",
                shot_type="crane_cutaway", target_id="world_cutaway", lighting_override="golden", pause_before_reveal=True,
                world_fx=WorldFxModel(buckle_wave=0.95),
                rig=RigTriggerModel(type="thermal_glow", start_heat=0.85, end_heat=1.0),
                actors=[ActorShotStateModel(id="tycoon", anchor="surface_right", facing=-1, expression="panic", pose="facepalm")],
                sfx="vine_boom",
            ),
            GeneratedShot(
                id="s20", act=5, voice="narrator", speaker_id=None,
                text="The welded steel snapped sideways into a giant zig-zag wave!",
                shot_type="medium_action", target_id="tycoon", lighting_override="golden",
                world_fx=WorldFxModel(buckle_wave=1.0),
                actors=[ActorShotStateModel(id="tycoon", anchor="surface_mid", facing=1, expression="angry", pose="facepalm", gag_fx="anger_purple")],
                sfx="cannon_boom",
            ),
            GeneratedShot(
                id="s21", act=5, voice="narrator", speaker_id=None,
                text="That's why engineers build tiny breathing gaps into every bridge.",
                shot_type="two_shot_connected", target_id="engineer", secondary_target_id="tycoon", lighting_override="golden",
                world_fx=WorldFxModel(buckle_wave=0.8),
                actors=[
                    ActorShotStateModel(id="engineer", anchor="surface_left", facing=1, expression="proud", pose="smug_wink", gag_fx="speech_wink"),
                    ActorShotStateModel(id="tycoon", anchor="surface_right", facing=-1, expression="shocked", pose="facepalm"),
                ],
                sfx="ding",
            ),
            GeneratedShot(
                id="s22", act=5, voice="narrator", speaker_id=None,
                text="Because a track with flaws is the only one that survives summer!",
                shot_type="impact_shake", target_id="tycoon", lighting_override="golden",
                world_fx=WorldFxModel(buckle_wave=1.0),
                actors=[ActorShotStateModel(id="tycoon", anchor="surface_mid", facing=1, expression="panic", pose="idle")],
                rig=RigTriggerModel(type="explosion_climax", anchor=[0.0, 0.9, 0.0], intensity=1.25),
                sfx="explosion_big",
            ),
        ],
        metadata=GeneratedMetadata(
            youtube_title="Why Train Engineers Leave Gaps in Steel Rails #Shorts",
            youtube_description="A billionaire welded his bridge tracks smooth—until July heat hit.\n\n#Shorts #Engineering #Physics #AnimatedStories",
            youtube_tags=["shorts", "engineering", "physics", "railroad", "animated story"],
            instagram_caption="Never remove a gap an engineer put there on purpose.\n\n#reels #engineering #physics #animatedshorts #storytime",
        ),
    )


def build_episode_json(gen: GeneratedEpisode, ep_id: str) -> dict:
    fps = 30
    cursor = 2
    shots_out = []
    for s in gen.shots:
        wcount = max(3, len(s.text.split()))
        dur_f = max(36, int(round((wcount / 2.85) * fps)))
        start_f = cursor
        end_f = start_f + dur_f
        cursor = end_f + 3
        d = {
            "id": s.id,
            "act": s.act,
            "voice": s.voice,
            "speaker_id": s.speaker_id,
            "text": s.text,
            "start_frame": start_f,
            "end_frame": end_f,
            "shot_type": s.shot_type,
            "target_id": s.target_id,
            "secondary_target_id": s.secondary_target_id,
            "camera_scale": s.camera_scale,
            "pause_before_reveal": s.pause_before_reveal,
            "actors": [a.model_dump(exclude_none=True) for a in s.actors],
            "sfx": s.sfx,
            "words": [],
        }
        if s.beat_pause_ms:
            d["beat_pause_ms"] = s.beat_pause_ms
        if s.subtitle_text:
            d["subtitle_text"] = s.subtitle_text
        if s.emphasis_words:
            d["emphasis_words"] = list(s.emphasis_words)
        if s.prop_state is not None:
            d["prop_state"] = s.prop_state
        if s.scene_mode is not None:
            d["scene_mode"] = s.scene_mode
        if s.lighting_override:
            d["lighting_override"] = s.lighting_override
        if s.arena_id:
            d["arena_id"] = s.arena_id
        if s.extra_props:
            d["extra_props"] = [ep_p.model_dump() for ep_p in s.extra_props]
        if s.hide_hero_prop:
            d["hide_hero_prop"] = True
        if s.world_fx:
            wf = {k: v for k, v in s.world_fx.model_dump().items() if v is not None}
            if wf:
                d["world_fx"] = wf
        rig_clean = clean_rig_dict(s.rig)
        if rig_clean:
            d["rig"] = rig_clean
        shots_out.append(d)

    return {
        "episode_id": ep_id,
        "seed_id": gen.seed_id,
        "title": gen.title,
        "pillar": gen.pillar,
        "world": gen.world,
        "visual_theme": gen.visual_theme,
        "hero_prop": gen.hero_prop,
        "world_config": gen.world_config.model_dump(),
        "lighting": gen.lighting,
        "camera_scale": gen.camera_scale,
        "fps": fps,
        "duration_frames": cursor + 20,
        "audio_file": "",
        "music_track": PILLAR_MUSIC_MAP.get(gen.pillar, gen.music_track),
        "cast": [c.model_dump() for c in gen.cast],
        "shots": shots_out,
        "metadata": gen.metadata.model_dump(exclude_none=True),
        "_history_meta": {
            "premise_summary": gen.premise_summary,
            "punchline_summary": gen.punchline_summary,
            "topic_category": gen.pillar,
        },
    }


def main() -> None:
    load_dotenv(ROOT / ".env", override=True)
    sys.path.insert(0, str(ROOT / "scripts"))
    import llm_router

    parser = argparse.ArgumentParser(description="Generate viral 5-Act Paradox Shorts scripts via multi-provider LLM router.")
    parser.add_argument("--count", type=int, default=7, help="Number of episodes to generate (default: 7)")
    parser.add_argument("--out-dir", type=str, default="", help="Output directory (default: tmp/batch_YYYYMMDD)")
    parser.add_argument("--worlds", nargs="*", default=[], help="Optional explicit world list override")
    parser.add_argument("--seed-ids", nargs="*", default=[], help="Optional explicit Story Vault seed IDs to generate first")
    parser.add_argument("--provider", type=str, default="", help="Force a single LLM provider (openrouter|groq|nvidia|deepseek|gemini|ollama)")
    parser.add_argument("--model", type=str, default="", help="Optional exact model override for the active provider")
    parser.add_argument("--test-providers", action="store_true", help="Ping all configured LLM providers and exit")
    parser.add_argument("--dry-run", action="store_true", help="Write test JSONs to tmp/test_batch/ without touching state/")
    parser.add_argument("--mock", action="store_true", help="Generate offline validated episodes without calling any LLM API")
    parser.add_argument("--no-writer", action="store_true", help="Skip the comedy head-writer beat-sheet stage (single-pass generation)")
    args = parser.parse_args()

    if args.test_providers:
        sys.exit(llm_router.test_providers())

    today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%Y%m%d")
    if args.dry_run and not args.out_dir:
        out_dir = ROOT / "tmp" / "test_batch"
    else:
        out_dir = Path(args.out_dir) if args.out_dir else ROOT / "tmp" / f"batch_{today_ist}"
    out_dir.mkdir(parents=True, exist_ok=True)

    history = load_recent_history(limit=35)
    rot_offset = len(history) % len(WEEKLY_ROTATION)
    llm_router.reset_batch_state()

    seed_slots = select_seeds_for_batch(args.count, explicit_seed_ids=args.seed_ids)
    manifest_items = []
    batch_premises: list[str] = []

    for i in range(args.count):
        assigned_seed = seed_slots[i] if i < len(seed_slots) else None
        if args.worlds and i < len(args.worlds) and not args.seed_ids:
            world = args.worlds[i]
            pillar = "engineering_loophole" if world == "canyon_bridge" else "heist_loophole"
            theme = f"Original viral paradox story in {world}"
            assigned_seed = None
        elif assigned_seed:
            world = assigned_seed["world"]
            pillar = assigned_seed["pillar"]
            theme = assigned_seed["hook"]
        else:
            world, pillar, theme = WEEKLY_ROTATION[(rot_offset + i) % len(WEEKLY_ROTATION)]

        opening_preset = OPENING_PRESETS[(rot_offset + i) % len(OPENING_PRESETS)]
        ep_id = f"ep_{today_ist}_{i + 1:02d}"
        seed_label = f", seed={assigned_seed['id']}" if assigned_seed else ""
        print(f"[{i + 1}/{args.count}] Generating {ep_id} (world={world}, pillar={pillar}{seed_label}, open={opening_preset})...")

        if args.mock:
            gen = make_mock_canyon_bridge() if world == "canyon_bridge" else make_mock_underground()
            if assigned_seed:
                gen.seed_id = assigned_seed.get("id")
                gen.visual_theme = assigned_seed.get("visual_theme", gen.visual_theme)
                gen.hero_prop = assigned_seed.get("hero_prop", gen.hero_prop)
        else:
            gen = generate_one_episode(
                world,
                pillar,
                theme,
                history,
                batch_premises,
                force_provider=args.provider,
                force_model=args.model,
                seed=assigned_seed,
                opening_preset=opening_preset,
                use_writer_stage=not args.no_writer,
            )

        batch_premises.append(f"{gen.title} ({world}/{pillar}) — {' '.join(gen.premise_summary.split()[:8])}")
        ep_dict = build_episode_json(gen, ep_id)
        history_meta = ep_dict.pop("_history_meta")

        if assigned_seed and not args.dry_run:
            update_seed_status(str(assigned_seed["id"]), "scripted", episode_id=ep_id)

        ep_path = out_dir / f"{ep_id}.json"
        ep_path.write_text(json.dumps(ep_dict, indent=2) + "\n", encoding="utf-8")
        wc = sum(len(s["text"].split()) for s in ep_dict["shots"])
        print(f"  -> \"{ep_dict['title']}\" ({len(ep_dict['shots'])} shots, {wc} words, world={ep_dict['world']}, theme={ep_dict['visual_theme']})")

        manifest_items.append(
            {
                "episode_id": ep_id,
                "seed_id": ep_dict.get("seed_id"),
                "json_path": str(ep_path),
                "title": ep_dict["title"],
                "world": ep_dict["world"],
                "cast": [c["id"] for c in ep_dict["cast"]],
                **history_meta,
            }
        )

    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps({"generated_at": today_ist, "episodes": manifest_items}, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {len(manifest_items)} validated episode scripts to {out_dir}")


if __name__ == "__main__":
    main()
