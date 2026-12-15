#!/usr/bin/env python3
"""Live Asset Catalog Discovery + Self-Upgrading 3D Procedural Asset Forge for Fiblets Studio Portal.
Runs 100% locally via the user's configured .env LLM providers (llm_router.py: OpenRouter/Groq/Gemini/etc.)
with ZERO external coding agent tokens required.

Capabilities:
  1. Dynamically reads src/schema/episode.schema.ts + src/data/custom_assets.json so every portal LLM call
     knows EVERY built-in world, sub-mode, theme, hero prop, custom 3D prop, outfit, hat, pose, rig, and anchor.
  2. Forges brand-new validated 3D asset blueprints (limo, car, tree, helicopter, coffee cart, rocket, etc.)
     into src/data/custom_assets.json so Remotion/Three.js renders them immediately without breaking TypeScript.
  3. Resource Gap Planner: inspects any user story prompt or video modification request and automatically
     forges only genuinely missing 3D assets before generating or revising an episode.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Literal, Optional

from dotenv import load_dotenv
from pydantic import BaseModel, Field, field_validator

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_TS_PATH = ROOT / "src" / "schema" / "episode.schema.ts"
CUSTOM_ASSETS_PATH = ROOT / "src" / "data" / "custom_assets.json"


# -------------------- Pydantic Blueprint Schema --------------------
PartKind = Literal[
    "box", "cylinder", "cone", "sphere", "hemisphere", "torus",
    "plane_label", "wheel", "tree", "building", "glow",
]
PartTex = Literal["none", "steel", "brick", "glass_tower", "wood", "concrete", "label"]
PartAnim = Literal["none", "bob", "spin_y", "spin_x", "sway_z", "drive_x", "drive_x_fast", "lift_y", "pulse"]


class CustomAssetPartModel(BaseModel):
    kind: PartKind
    pos: list[float] = Field(min_length=3, max_length=3)
    size: list[float] = Field(min_length=3, max_length=3)
    rot: Optional[list[float]] = None
    color: str = "#64748b"
    accent: Optional[str] = None
    tex: PartTex = "none"
    label: Optional[str] = None
    sublabel: Optional[str] = None
    anim: PartAnim = "none"
    visible_states: Optional[list[str]] = None
    cutaway: bool = False

    @field_validator("color")
    @classmethod
    def clean_hex(cls, v: str) -> str:
        s = str(v or "#64748b").strip()
        if not re.match(r"^#[0-9a-fA-F]{3,6}$", s):
            return "#64748b"
        return s

    @field_validator("rot")
    @classmethod
    def clean_rot(cls, v: Optional[list[float]]) -> Optional[list[float]]:
        if v is None:
            return None
        if len(v) != 3:
            return None
        return [float(x) for x in v]


class CustomAssetBlueprintModel(BaseModel):
    id: str = Field(min_length=3, max_length=48)
    name: str = Field(min_length=2, max_length=60)
    description: str = Field(min_length=6, max_length=220)
    category: Literal["vehicle", "nature", "building", "aircraft", "prop", "character_prop", "scene"] = "prop"
    height: float = Field(default=2.0, ge=0.4, le=8.0)
    propWidth: float = Field(default=2.6, ge=0.4, le=8.0)
    focusY: float = Field(default=1.0, ge=0.1, le=6.0)
    anchors: dict[str, list[float]] = Field(default_factory=dict)
    parts: list[CustomAssetPartModel] = Field(min_length=1, max_length=28)

    @field_validator("id")
    @classmethod
    def normalize_id(cls, v: str) -> str:
        slug = re.sub(r"[^a-z0-9_]+", "_", v.lower().strip()).strip("_")
        if not slug.startswith("custom_"):
            slug = f"custom_{slug}"
        return slug[:48]


class MissingAssetSpec(BaseModel):
    asset_id: str = Field(min_length=3, max_length=48)
    description: str = Field(min_length=6, max_length=180)


class ResourceGapPlan(BaseModel):
    recommended_world: str = "city_station"
    recommended_submode: str = ""
    recommended_hero_prop: str = ""
    use_existing_assets: list[str] = Field(default_factory=list)
    missing_assets_to_forge: list[MissingAssetSpec] = Field(default_factory=list, max_length=3)
    notes: str = ""


# -------------------- Live Catalog Reader --------------------
def _extract_ts_enum(ts_text: str, schema_name: str) -> list[str]:
    m = re.search(rf"export const {re.escape(schema_name)}\s*=\s*z\.enum\(\[(.*?)\]\)", ts_text, re.S)
    if not m:
        return []
    return re.findall(r'"([^"]+)"', m.group(1))


def load_custom_assets() -> dict[str, dict[str, Any]]:
    if not CUSTOM_ASSETS_PATH.exists():
        return {}
    try:
        raw = json.loads(CUSTOM_ASSETS_PATH.read_text(encoding="utf-8"))
        assets = raw.get("assets", {}) if isinstance(raw, dict) else {}
        return assets if isinstance(assets, dict) else {}
    except Exception:
        return {}


def save_custom_assets(assets: dict[str, dict[str, Any]]) -> None:
    CUSTOM_ASSETS_PATH.parent.mkdir(parents=True, exist_ok=True)
    CUSTOM_ASSETS_PATH.write_text(
        json.dumps({"version": 1, "assets": assets}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def get_live_asset_catalog() -> dict[str, Any]:
    """Read live enums directly from episode.schema.ts + saved custom_assets.json."""
    ts_text = SCHEMA_TS_PATH.read_text(encoding="utf-8") if SCHEMA_TS_PATH.exists() else ""
    custom = load_custom_assets()

    worlds = _extract_ts_enum(ts_text, "WorldNameSchema") or [
        "underground_cutaway", "canyon_bridge", "facility_interior",
        "battlefield_outpost", "city_station", "ocean_vessel",
    ]
    visual_themes = _extract_ts_enum(ts_text, "VisualThemeSchema")
    builtin_props = _extract_ts_enum(ts_text, "HeroPropSchema")
    outfits = _extract_ts_enum(ts_text, "OutfitIdSchema")
    hats = _extract_ts_enum(ts_text, "HatIdSchema")
    poses = _extract_ts_enum(ts_text, "ActionPoseSchema")
    scene_modes = _extract_ts_enum(ts_text, "SceneModeSchema")
    sfx = _extract_ts_enum(ts_text, "SfxCueSchema")
    shot_types = _extract_ts_enum(ts_text, "ShotTypeSchema")
    lighting = _extract_ts_enum(ts_text, "LightingPresetSchema")

    # Extract sub-mode enums inside WorldConfigSchema
    wc_modes: dict[str, list[str]] = {}
    for key in ("facility_mode", "underground_mode", "city_mode", "ocean_mode", "outpost_mode"):
        m = re.search(rf"{key}\s*:\s*z\.enum\(\[(.*?)\]\)", ts_text, re.S)
        if m:
            wc_modes[key] = re.findall(r'"([^"]+)"', m.group(1))

    # Extract newspaper illustrations & diagram kinds
    m_news = re.search(r"illustration\s*:\s*z\.enum\(\[(.*?)\]\)", ts_text, re.S)
    newspaper_illustrations = re.findall(r'"([^"]+)"', m_news.group(1)) if m_news else []
    m_diag = re.search(r"diagram_kind\s*:\s*z\.enum\(\[(.*?)\]\)", ts_text, re.S)
    diagram_kinds = re.findall(r'"([^"]+)"', m_diag.group(1)) if m_diag else []
    m_scr_m = re.search(r'type:\s*z\.literal\("screen_monitor"\).*?mode:\s*z\.enum\(\[(.*?)\]\)', ts_text, re.S)
    screen_modes = re.findall(r'"([^"]+)"', m_scr_m.group(1)) if m_scr_m else ["cctv", "xray", "periscope", "bomber_sight"]
    m_scr_s = re.search(r'type:\s*z\.literal\("screen_monitor"\).*?silhouette:\s*z\.enum\(\[(.*?)\]\)', ts_text, re.S)
    screen_silhouettes = re.findall(r'"([^"]+)"', m_scr_s.group(1)) if m_scr_s else []

    custom_list = [
        {
            "id": aid,
            "name": a.get("name", aid),
            "description": a.get("description", ""),
            "category": a.get("category", "prop"),
            "parts_count": len(a.get("parts") or []),
            "anchors": list((a.get("anchors") or {}).keys()),
        }
        for aid, a in custom.items()
    ]

    return {
        "ok": True,
        "worlds": worlds,
        "world_config_modes": wc_modes,
        "visual_themes": visual_themes,
        "builtin_hero_props": builtin_props,
        "custom_assets": custom_list,
        "hero_props": [*builtin_props, *list(custom.keys())],
        "prop_states": ["hook_idle", "action_build", "tension_peak", "twist_reveal", "mechanism_closeup"],
        "outfits": outfits,
        "hats": hats,
        "poses": poses,
        "scene_modes": scene_modes,
        "shot_types": shot_types,
        "lighting": lighting,
        "sfx": sfx,
        "rigs": ["cutaway_reveal", "newspaper", "screen_monitor", "time_gauge", "thermal_glow", "explosion_climax", "bullet_time", "diagram_card"],
        "screen_monitor_modes": screen_modes,
        "screen_monitor_silhouettes": screen_silhouettes,
        "diagram_kinds": diagram_kinds,
        "newspaper_illustrations": newspaper_illustrations,
    }


def format_catalog_for_llm() -> str:
    """Compact live resource summary injected into every Portal LLM call."""
    cat = get_live_asset_catalog()
    custom_lines = [
        f"  - {c['id']} ({c['category']}): {c['name']} — {c['description']}"
        for c in cat["custom_assets"]
    ]
    custom_block = "\n".join(custom_lines) if custom_lines else "  (none yet)"
    wc_lines = [f"  - {k}: {', '.join(v)}" for k, v in cat["world_config_modes"].items()]
    return (
        "LIVE ENGINE ASSET CATALOG (use the BEST matching existing world, sub-mode, built-in prop, or custom 3D prop):\n"
        f"- Worlds: {', '.join(cat['worlds'])}\n"
        + "\n".join(wc_lines) + "\n"
        f"- Visual Themes: {', '.join(cat['visual_themes'])}\n"
        f"- Built-in 3D Hero Props: {', '.join(cat['builtin_hero_props'])}\n"
        "- Reusable Forged Custom 3D Assets (can be used as episode `hero_prop` OR inside any shot's `extra_props`: [{\"asset_id\": \"custom_...\", \"pos\": [x, y, z], \"scale\": 1.0, \"rot_y\": 0}]):\n"
        f"{custom_block}\n"
        f"- Scene Modes: {', '.join(cat['scene_modes'])}\n"
        f"- Outfits: {', '.join(cat['outfits'])}\n"
        f"- Hats: {', '.join(cat['hats'])}\n"
        f"- Poses: {', '.join(cat['poses'])}\n"
        f"- Newspaper Illustrations: {', '.join(cat['newspaper_illustrations'])}\n"
        f"- Diagram Kinds: {', '.join(cat['diagram_kinds'])}\n"
        f"- SFX: {', '.join(cat['sfx'])}\n"
        "- STAGING RULES (strictly enforced):\n"
        "  * NEVER put both `prop_deck` and `deck_mid` in the same `ocean_vessel` shot; use `prop_deck_l` + `prop_deck_r` on ship decks.\n"
        "  * NEVER use `lateral_track` targeting `hero_prop` in `ocean_vessel`.\n"
        "  * NEVER put both `vault_front` and `tunnel_right` in the same `underground_cutaway` shot.\n"
        "  * NEVER use `bridge_mid` when `hero_prop` is `conical_train_wheels`.\n"
        "  * On `extra_props` placements, keep y=0 for grounded vehicles/trees and place at z=-1.0..-2.5, x=-2.2..+2.2 so actors aren't occluded.\n"
    )


# -------------------- LLM 3D Asset Forge --------------------
def forge_custom_asset(
    description: str,
    asset_id: str = "",
    provider: str = "",
    model: str = "",
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Use the user's .env LLM (via llm_router) to design a validated 3D procedural asset and save it to custom_assets.json."""
    load_dotenv(ROOT / ".env", override=True)
    import llm_router

    slug_hint = asset_id.strip() or ("custom_" + re.sub(r"[^a-z0-9]+", "_", description.lower()).strip("_")[:32])
    sys_prompt = (
        "You are a 3D Stylized Low-Poly Technical Artist designing a JSON 3D Asset Blueprint for our Three.js cartoon engine.\n"
        "Return ONLY valid JSON matching this schema:\n"
        "{\n"
        '  "id": "custom_<snake_case>",\n'
        '  "name": "Human Readable Name",\n'
        '  "description": "1-sentence visual description",\n'
        '  "category": "vehicle|nature|building|aircraft|prop|character_prop|scene",\n'
        '  "height": 2.0,\n'
        '  "propWidth": 2.8,\n'
        '  "focusY": 1.0,\n'
        '  "anchors": { "prop_side": [0.5, 0, 0.8] },\n'
        '  "parts": [\n'
        '    {\n'
        '      "kind": "box|cylinder|cone|sphere|hemisphere|torus|plane_label|wheel|tree|building|glow",\n'
        '      "pos": [x, y, z],\n'
        '      "size": [sx, sy, sz],\n'
        '      "rot": [rx, ry, rz] (optional radians),\n'
        '      "color": "#hex",\n'
        '      "accent": "#hex" (optional rim/trunk/text color),\n'
        '      "tex": "none|steel|brick|glass_tower|wood|concrete|label",\n'
        '      "label": "SHORT SIGN TEXT" (for plane_label),\n'
        '      "anim": "none|bob|spin_y|spin_x|sway_z|drive_x|drive_x_fast|lift_y|pulse",\n'
        '      "cutaway": false\n'
        "    }\n"
        "  ]\n"
        "}\n"
        "CRAFT RULES:\n"
        "1. Coordinate system: y=0 is ground floor! Build grounded objects sitting cleanly on y=0 (e.g., wheel radius 0.26 at y=0.26, body at y=0.55).\n"
        "2. Use 5–18 well-proportioned multi-part pieces (wheels, windows, glowing lights, labels, trim) so silhouettes look unmistakably rich and recognizable — NEVER a single bare cube.\n"
        "3. For vehicles: add 4 `wheel` parts (`size: [radius, width, radius]`), chassis `box`, cabin `box`, blue glass windshield, glowing `glow` headlights (`#fef08a`) & taillights (`#ef4444`), and optional `plane_label` badge. Set `anim: \"drive_x\"` on all moving vehicle parts together.\n"
        "4. For trees: use `tree` compound part or layered `cylinder` trunk + `sphere`/`cone` foliage with `anim: \"sway_z\"`.\n"
        "5. Keep total bounding box compact: width 1.5..4.5, height 1.0..4.0 so it frames cleanly in 9:16 vertical video."
    )
    user_prompt = f"Forge a detailed 3D cartoon asset for:\nRequested ID hint: {slug_hint}\nDescription: {description}"
    bp_model, meta = llm_router.generate_validated_json(
        system_prompt=sys_prompt,
        user_prompt=user_prompt,
        model_cls=CustomAssetBlueprintModel,
        force_provider=provider,
        force_model=model,
        temperature=0.45,
        max_tokens=2600,
    )
    bp_dict = bp_model.model_dump(exclude_none=True)
    if asset_id.strip():
        bp_dict["id"] = CustomAssetBlueprintModel.normalize_id(asset_id)

    assets = load_custom_assets()
    assets[bp_dict["id"]] = bp_dict
    save_custom_assets(assets)
    return bp_dict, meta


def ensure_missing_assets_for_request(
    request_text: str,
    current_episode: Optional[dict[str, Any]] = None,
    provider: str = "",
    model: str = "",
    log_fn=None,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Inspect a user story or modification request against the Live Asset Catalog and auto-forge missing 3D assets."""
    load_dotenv(ROOT / ".env", override=True)
    import llm_router

    catalog_text = format_catalog_for_llm()
    ep_ctx = ""
    if current_episode:
        ep_ctx = (
            f"\nCURRENT EPISODE CONTEXT:\n"
            f"- title: {current_episode.get('title')}\n"
            f"- world: {current_episode.get('world')} | world_config: {current_episode.get('world_config')}\n"
            f"- hero_prop: {current_episode.get('hero_prop')}\n"
        )

    sys_prompt = (
        "You are the Resource Planner for the Fiblets 3D animated shorts studio.\n"
        "Given a user's story prompt or video modification request and the LIVE ENGINE ASSET CATALOG:\n"
        "1. ALWAYS prefer existing high-craft built-in worlds, sub-modes, built-in hero props, or existing `custom_*` assets when they already match!\n"
        "2. ONLY list items in `missing_assets_to_forge` (0 to 3 items max) when the user clearly asks for a specific physical 3D object/prop/scene "
        "(like a stretch limo, vintage car, oak tree, yacht, rocket, coffee cart, castle, statue, etc.) that is NOT already in built-in props or custom assets.\n"
        "3. If the user is only asking for camera/lighting/dialogue/rig/pose/actor tweaks, return `missing_assets_to_forge: []`.\n"
        "Return JSON matching: {recommended_world, recommended_submode, recommended_hero_prop, use_existing_assets: [], missing_assets_to_forge: [{asset_id, description}], notes}.\n\n"
        + catalog_text
    )
    user_prompt = f"USER REQUEST:\n{request_text}{ep_ctx}"

    plan_model, _ = llm_router.generate_validated_json(
        system_prompt=sys_prompt,
        user_prompt=user_prompt,
        model_cls=ResourceGapPlan,
        force_provider=provider,
        force_model=model,
        temperature=0.25,
        max_tokens=1000,
    )
    plan = plan_model.model_dump()
    existing_custom = load_custom_assets()
    forged: list[dict[str, Any]] = []

    for item in plan.get("missing_assets_to_forge") or []:
        cid = CustomAssetBlueprintModel.normalize_id(item["asset_id"])
        if cid in existing_custom:
            continue
        if log_fn:
            log_fn(f"[Asset Forge] Creating missing 3D asset '{cid}': {item['description']}")
        bp, meta = forge_custom_asset(
            description=item["description"],
            asset_id=cid,
            provider=provider,
            model=model,
        )
        forged.append(bp)
        if log_fn:
            log_fn(f"[Asset Forge] Saved '{bp['id']}' ({len(bp.get('parts', []))} 3D parts) via {meta['provider']} ({meta['model']})")

    return plan, forged
