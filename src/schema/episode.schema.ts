import { z } from "zod";

export const WorldNameSchema = z.enum([
  "underground_cutaway",
  "canyon_bridge",
  "facility_interior",
  "battlefield_outpost",
  "city_station",
  "ocean_vessel",
]);
export type WorldName = z.infer<typeof WorldNameSchema>;

export const LightingPresetSchema = z.enum(["day", "golden", "indoor_warm", "office_cool", "night_moon"]);
export type LightingPreset = z.infer<typeof LightingPresetSchema>;

export const VisualThemeSchema = z.enum([
  "noir_night_heist",
  "noir_night_raid",
  "red_canyon_day",
  "muddy_trench_amber",
  "vintage_brass_1854",
  "modern_steel_storm",
  "ocean_storm_teal",
  "tropical_dusk_sea",
  "war_room_blueprints",
  "bright_pop_day",
  "mall_neon_crisp",
  "sunny_suburb_vs_factory",
  "luxury_lounge_gold",
  "cargo_industrial_blue",
  "cobalt_lake_cutaway",
  "emerald_morning_park",
]);
export type VisualThemeId = z.infer<typeof VisualThemeSchema>;

export const HeroPropSchema = z.enum([
  "elevator_shaft_cable",
  "giant_golden_pendulum",
  "bomber_blueprint_board",
  "hollow_skyscraper_wind",
  "conical_train_wheels",
  "rooftop_fake_houses",
  "palm_tree_warship",
  "inflatable_rubber_tank",
  "dazzle_zebra_ship",
  "wooden_eiffel_decoy",
  "turf_shop_tunnel_vault",
  "mountain_of_pudding",
  "vip_buffet_ticket_loop",
  "wooden_human_crate",
  "eiffel_scrap_contract",
  "dam_glory_hole_funnel",
  "dimpled_golf_airflow",
  "revolving_door_windtunnel",
  "escalator_brush_gears",
  "ridged_gold_coin_press",
  "generic_artifact",
]);
export type HeroPropId = z.infer<typeof HeroPropSchema>;

export const BuiltinPillarSchema = z.enum([
  "engineering",
  "wartime",
  "loophole",
  "design_secret",
  "engineering_loophole",
  "historical_trick",
  "heist_loophole",
  "malicious_compliance",
  "petty_revenge",
  "dumb_genius",
  "absurd_law",
  "corporate_blunder",
  "animal_mastermind",
  "accidental_invention",
  "epic_fail",
]);
export const PillarSchema = z.union([BuiltinPillarSchema, z.string().min(1)]);
export type PillarId = z.infer<typeof PillarSchema>;

export const MusicTrackSchema = z.enum([
  "loophole_heist",
  "engineering_pulse",
  "wartime_tension",
  "design_bounce",
  "heist_pizzicato",
  "adventure_strings",
]);
export type MusicTrackId = z.infer<typeof MusicTrackSchema>;

export const OutfitSchema = z.enum([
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
]);
export type OutfitId = z.infer<typeof OutfitSchema>;

export const HatSchema = z.enum([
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
]);
export type HatId = z.infer<typeof HatSchema>;

export const FacialHairSchema = z.enum(["none", "mustache", "beard"]);
export type FacialHairId = z.infer<typeof FacialHairSchema>;

export const GlassesSchema = z.enum(["none", "round", "aviators", "robber_mask"]);
export type GlassesId = z.infer<typeof GlassesSchema>;

export const VoiceRoleSchema = z.enum([
  "narrator",
  "character_boss",
  "character_skeptic",
  "character_guard",
  "character_female",
]);
export type VoiceRole = z.infer<typeof VoiceRoleSchema>;

/** Subject-locked dynamic camera presets (Ricks Clips Cinematography) */
export const ShotTypeSchema = z.enum([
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
]);
export type ShotType = z.infer<typeof ShotTypeSchema>;

export const ExpressionSchema = z.enum([
  "neutral",
  "deadpan",
  "shocked",
  "smug",
  "angry",
  "laughing",
  "eye_roll",
  "panic",
  "focused",
  "proud",
  "sleeping",
  "scheming",
  "sweating",
  "crying_laughing",
  "skeptical",
  "disgusted",
  "starry_eyed",
  "exhausted",
]);
export type Expression = z.infer<typeof ExpressionSchema>;

export const ActionPoseSchema = z.enum([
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
]);
export type ActionPose = z.infer<typeof ActionPoseSchema>;

export const SceneModeSchema = z.enum([
  "default",
  "plane_sky",
  "plane_interior",
  "birthday_party",
  "submarine_periscope",
  "garage_drop",
]);
export type SceneMode = z.infer<typeof SceneModeSchema>;

export const MouthMoodSchema = z.enum(["positive", "negative", "shocked"]);
export type MouthMood = z.infer<typeof MouthMoodSchema>;

export const SfxCueSchema = z.enum([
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
]);
export type SfxCue = z.infer<typeof SfxCueSchema>;

export const GagFxTypeSchema = z.enum([
  "none",
  "anger_purple",
  "eye_glint",
  "bullet_time",
  "sweat_drop",
  "impact_sparks",
  "speech_wink",
  "decoy_prop",
]);
export type GagFxType = z.infer<typeof GagFxTypeSchema>;

export const WorldConfigSchema = z
  .object({
    facility_mode: z
      .enum([
        "cellblock",
        "bank_vault",
        "war_room",
        "security_lane",
        "exhibition_shaft",
        "cargo_warehouse",
        "mint_workshop",
        "workshop",
      ])
      .default("cellblock"),
    underground_mode: z
      .enum(["tunnel_vault", "vault_tunnel", "brick_chute", "hidden_bunker", "turf_shop_bank", "factory_rooftop"])
      .default("tunnel_vault"),
    city_mode: z
      .enum([
        "train_station",
        "skyscraper_core",
        "skyscraper_lobby",
        "night_decoy",
        "supermarket_aisle",
        "airport_lounge",
        "paris_plaza",
        "mall_escalator",
      ])
      .default("train_station"),
    ocean_mode: z.enum(["ship_deck", "island_cove", "open_convoy", "dam_reservoir"]).default("ship_deck"),
    outpost_mode: z.enum(["ww1_trench", "golf_fairway"]).default("ww1_trench"),
    landmark: z.enum(["armored_tree", "watchtower", "statue", "crate", "none"]).default("armored_tree"),
    banner_text: z.string().default("CENTRAL TERMINAL"),
    hull_cutaway: z.boolean().default(true),
    custom_arena: z.string().nullable().optional(),
  })
  .default({});
export type WorldConfig = z.infer<typeof WorldConfigSchema>;

export const CastRoleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  outfit: OutfitSchema,
  hat: HatSchema.default("none"),
  facial_hair: FacialHairSchema.default("none"),
  glasses: GlassesSchema.default("none"),
  skin: z.string().default("#f6d4b2"),
  seed: z.number().int().default(11),
  build: z.enum(["adult", "stout", "kid", "woman", "cat", "emu", "dog"]).default("adult"),
  hair: z.enum(["none", "short", "bun", "long_wavy"]).nullable().optional(),
  hair_color: z.string().nullable().optional(),
});
export type CastRole = z.infer<typeof CastRoleSchema>;

export const ActorMotionTypeSchema = z.enum([
  "idle",
  "walk",
  "run",
  "jump",
  "fall",
  "launch",
  "trip_tumble",
  "climb",
  "slide",
  "float",
]);
export type ActorMotionType = z.infer<typeof ActorMotionTypeSchema>;

export const ActorMotionSchema = z.object({
  type: ActorMotionTypeSchema.default("idle"),
  from_pos: z.tuple([z.number(), z.number(), z.number()]).nullable().optional(),
  to_pos: z.tuple([z.number(), z.number(), z.number()]).nullable().optional(),
  arc_height: z.number().nullable().optional(),
  spin: z.tuple([z.number(), z.number(), z.number()]).nullable().optional(),
  start_prog: z.number().min(0).max(1).default(0.0),
  end_prog: z.number().min(0).max(1).default(1.0),
  detach_at_prog: z.number().min(0).max(1).nullable().optional(),
  bounce: z.number().min(0).max(1).default(0.0),
});
export type ActorMotion = z.infer<typeof ActorMotionSchema>;

export const ActorShotStateSchema = z.object({
  id: z.string().min(1),
  anchor: z.union([z.string(), z.tuple([z.number(), z.number(), z.number()])]).default("surface_left"),
  facing: z.union([z.literal(-1), z.literal(0), z.literal(1)]).default(1),
  expression: ExpressionSchema.default("neutral"),
  pose: ActionPoseSchema.default("idle"),
  mouth_mood: MouthMoodSchema.default("positive"),
  gag_fx: GagFxTypeSchema.default("none"),
  /** Spawn 1..5 synchronized characters (e.g., squad of guards sprinting together) */
  count: z.number().int().min(1).max(5).default(1),
  visible: z.boolean().default(true),
  /** Optional per-shot outfit override (e.g. switch from white_robe to white_robe_dirty mid-episode) */
  outfit_override: OutfitSchema.nullable().optional(),
  /** Mount actor inside/onto a moving prop ("hero_prop" or an extra_prop asset_id) */
  mount_to: z.string().nullable().optional(),
  /** Optional named mount inside propRoot.userData.mounts (e.g. "seat") */
  mount_point: z.string().nullable().optional(),
  /** Optional local/world offset [x, y, z] applied at the mount point */
  mount_offset: z.tuple([z.number(), z.number(), z.number()]).nullable().optional(),
  /** Optional reusable locomotion / physics motion (walk, run, jump, fall, launch, trip_tumble, climb, slide, float) */
  motion: ActorMotionSchema.nullable().optional(),
});
export type ActorShotState = z.infer<typeof ActorShotStateSchema>;

export const NewspaperIllustrationSchema = z.enum([
  "prison",
  "vault",
  "bridge",
  "tree",
  "ship",
  "elevator_snap",
  "elevator_safe",
  "skyscraper",
  "bomber_plane",
  "warship",
  "tank",
  "eiffel_tower",
  "pudding_deals",
  "airport_vip",
  "dam_vortex",
  "golf_ball",
  "gold_coin",
  "silver_coin",
  "blueprint",
  "escalator",
  "dazzle_ship",
  "suburb_factory",
]);
export type NewspaperIllustration = z.infer<typeof NewspaperIllustrationSchema>;

export const ScreenMonitorModeSchema = z.enum(["cctv", "xray", "periscope", "bomber_sight"]);
export type ScreenMonitorMode = z.infer<typeof ScreenMonitorModeSchema>;

export const ScreenMonitorSilhouetteSchema = z.enum([
  "inmate",
  "cash_bag",
  "guard",
  "crate",
  "empty",
  "crate_person",
  "tank",
  "warship",
  "island_warship",
  "dazzle_ship",
  "pudding_stack",
  "coin",
  "plane",
]);
export type ScreenMonitorSilhouette = z.infer<typeof ScreenMonitorSilhouetteSchema>;

export const DiagramKindSchema = z.enum([
  "otis_brake",
  "tuned_mass_damper",
  "vortex_wind_slots",
  "survivorship_bomber",
  "conical_wheels",
  "airflow_dimples",
  "stack_effect_door",
  "escalator_skirt",
  "coin_clipping",
  "dam_spillway",
  "ticket_loop",
  "pudding_miles",
]);
export type DiagramKind = z.infer<typeof DiagramKindSchema>;

export const RigTriggerSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("cutaway_reveal"),
    start_open: z.number().min(0).max(1).default(0),
    end_open: z.number().min(0).max(1).default(1),
    mode: z.enum(["shell_peel", "ground_slice"]).default("ground_slice"),
  }),
  z.object({
    type: z.literal("newspaper"),
    paper_name: z.string().default("THE DAILY CHRONICLE"),
    headline: z.string().default("BREAKING STORY!"),
    subhead: z.string().default("EXPERTS STUNNED"),
    illustration: NewspaperIllustrationSchema.default("prison"),
  }),
  z.object({
    type: z.literal("screen_monitor"),
    mode: ScreenMonitorModeSchema,
    cam_label: z.string().default("CAM 04"),
    readout_label: z.string().default("MATCH 99%"),
    silhouette: ScreenMonitorSilhouetteSchema.default("inmate"),
  }),
  z.object({
    type: z.literal("time_gauge"),
    start_month: z.string().default("MAY"),
    end_month: z.string().default("JULY"),
    temp_start: z.number().min(0).max(1).default(0.25),
    temp_end: z.number().min(0).max(1).default(0.92),
    show_caliper: z.boolean().default(false),
  }),
  z.object({
    type: z.literal("thermal_glow"),
    start_heat: z.number().min(0).max(1).default(0.0),
    end_heat: z.number().min(0).max(1).default(1.0),
  }),
  z.object({
    type: z.literal("explosion_climax"),
    anchor: z.tuple([z.number(), z.number(), z.number()]).default([0, 1.2, 0]),
    intensity: z.number().min(0.2).max(2.0).default(1.1),
  }),
  z.object({
    type: z.literal("bullet_time"),
    projectile: z.enum(["shell", "bolt", "coin", "crate", "torpedo", "flak"]).default("shell"),
  }),
  z.object({
    type: z.literal("diagram_card"),
    style: z.enum(["blueprint", "airflow", "money_loop", "comparison"]).default("blueprint"),
    title: z.string().default("HOW IT WORKS"),
    left_label: z.string().default("BEFORE"),
    right_label: z.string().default("AFTER"),
    diagram_kind: DiagramKindSchema.default("otis_brake"),
  }),
]);
export type RigTrigger = z.infer<typeof RigTriggerSchema>;

export const WordTimingSchema = z.object({
  word: z.string().min(1),
  start_frame: z.number().int().nonnegative(),
  end_frame: z.number().int().nonnegative(),
});
export type WordTiming = z.infer<typeof WordTimingSchema>;

export const ExtraPropPlacementSchema = z.object({
  asset_id: z.string().min(1),
  pos: z.tuple([z.number(), z.number(), z.number()]).default([0, 0, -1.2]),
  scale: z.number().min(0.2).max(4.0).default(1.0),
  rot_y: z.number().default(0),
});
export type ExtraPropPlacement = z.infer<typeof ExtraPropPlacementSchema>;

export const ShotSchema = z.object({
  id: z.string().min(1),
  act: z.number().int().min(1).max(5).default(1),
  voice: VoiceRoleSchema.default("narrator"),
  /** Exact cast member ID allowed to animate lip-sync; null/undefined during narrator shots */
  speaker_id: z.string().nullable().optional(),
  text: z.string().min(1),
  start_frame: z.number().int().nonnegative(),
  end_frame: z.number().int().positive(),
  shot_type: ShotTypeSchema,
  /** Primary target: actor ID, "prop_rig", "world_cutaway", or world anchor name */
  target_id: z.string().min(1).default("world_cutaway"),
  /** Optional second actor ID (for two_shot_connected midpoint framing or whip_pan origin) */
  secondary_target_id: z.string().nullable().optional(),
  /** Optional per-shot custom arena ID (overrides episode.world_config.custom_arena for this shot) */
  arena_id: z.string().nullable().optional(),
  lighting_override: LightingPresetSchema.optional(),
  camera_scale: z.number().min(0.6).max(2.2).default(1.0),
  camera_offset: z.tuple([z.number(), z.number(), z.number()]).optional(),
  prop_state: z.string().nullable().optional(),
  scene_mode: SceneModeSchema.nullable().optional(),
  pause_before_reveal: z.boolean().default(false),
  world_fx: z
    .object({
      train_move: z.boolean().optional(),
      buckle_wave: z.number().min(0).max(1).optional(),
      cutaway_alpha: z.number().min(0).max(1).optional(),
    })
    .optional(),
  actors: z.array(ActorShotStateSchema).default([]),
  extra_props: z.array(ExtraPropPlacementSchema).optional(),
  hide_hero_prop: z.boolean().optional(),
  rig: RigTriggerSchema.nullable().optional(),
  sfx: SfxCueSchema.nullable().optional(),
  /** Comic-timing silence (ms) inserted before this line by synthesize_audio.py */
  beat_pause_ms: z.number().int().min(0).max(900).default(0),
  /** Optional Hinglish/translated caption text when audio is in Hindi */
  subtitle_text: z.string().nullable().optional(),
  /** 1-3 punchline words that pop (bigger, yellow, shake) in CaptionsOverlay */
  emphasis_words: z.array(z.string()).default([]),
  words: z.array(WordTimingSchema).default([]),
});
export type Shot = z.infer<typeof ShotSchema>;

export const EpisodeMetadataSchema = z.object({
  youtube_title: z.string().min(1),
  youtube_description: z.string().min(1),
  youtube_tags: z.array(z.string()).default([]),
  youtube_comment: z.string().optional(),
  instagram_caption: z.string().min(1),
  instagram_comment: z.string().optional(),
  facebook_description: z.string().optional(),
  facebook_comment: z.string().optional(),
  fact_or_fib_question: z.string().nullable().optional(),
  fact_or_fib_answer: z.string().nullable().optional(),
});
export type EpisodeMetadata = z.infer<typeof EpisodeMetadataSchema>;

export const CustomArenaDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().default(""),
  description: z.string().optional(),
  story_type: z.string().optional(),
  lighting: z.string().optional(),
  sky_color: z.string().optional(),
  ground_color: z.string().optional(),
  is_indoor: z.boolean().optional(),
  anchors: z.record(z.string(), z.tuple([z.number(), z.number(), z.number()])).optional(),
  code: z.string().default(""),
});
export type CustomArenaDef = z.infer<typeof CustomArenaDefSchema>;

export const EpisodeSchema = z.object({
  episode_id: z.string().min(1),
  seed_id: z.string().nullable().optional(),
  title: z.string().min(1),
  pillar: PillarSchema.default("loophole"),
  world: WorldNameSchema,
  visual_theme: z.union([VisualThemeSchema, z.string()]).default("red_canyon_day"),
  hero_prop: z.union([HeroPropSchema, z.string()]).default("generic_artifact"),
  /** Optional inline custom arena definitions referenced by world_config.custom_arena and shot.arena_id */
  custom_arenas: z.record(z.string(), CustomArenaDefSchema).optional(),
  world_config: WorldConfigSchema.default({}),
  lighting: LightingPresetSchema.default("day"),
  camera_scale: z.number().min(0.6).max(2.2).default(1.0),
  fps: z.number().int().positive().default(30),
  duration_frames: z.number().int().positive(),
  audio_file: z.string().default(""),
  music_track: MusicTrackSchema.default("loophole_heist"),
  language: z.enum(["en", "hi"]).default("en"),
  subtitle_mode: z.enum(["en", "hinglish", "hi"]).default("en"),
  cast: z.array(CastRoleSchema).min(1).max(12),
  shots: z.array(ShotSchema).min(1),
  metadata: EpisodeMetadataSchema,
});
export type Episode = z.infer<typeof EpisodeSchema>;
