import type { RivenWeaponCombatProfile } from "../types/wfm";

export interface RivenRecommendationProfile {
  source: "curated" | "estimated";
  corePositives: string[];
  otherPositives: string[];
  preferredNegatives: string[];
}

type CuratedDef = {
  core?: string[];
  pos: string[];
  neg: string[];
};

const DMG = "base_damage_/_melee_damage";
const MS = "multishot";
const CC = "critical_chance";
const CD = "critical_damage";
const FR = "fire_rate_/_attack_speed";
const SC = "status_chance";
const SD = "status_damage";
const SDUR = "status_duration";
const RNG = "range";
const TOX = "toxin_damage";
const ELEC = "electric_damage";
const HEAT = "heat_damage";
const COLD = "cold_damage";
const IMP = "impact_damage";
const PUN = "puncture_damage";
const SLA = "slash_damage";
const ZOOM = "zoom";
const REC = "recoil";
const MAG = "magazine_capacity";
const AMMO = "ammo_maximum";
const REL = "reload_speed";
const PT = "punch_through";
const PROJ = "projectile_speed";
const FIN = "finisher_damage";
const SLIDE = "critical_chance_on_slide_attack";
const INIT = "channeling_damage";
const GRN = "damage_vs_grineer";
const CRP = "damage_vs_corpus";
const INF = "damage_vs_infested";

const GUN_CRIT_POS = [CD, MS, CC, DMG, FR, TOX, HEAT];
const GUN_CRIT_NEG = [ZOOM, IMP, PUN, INF];
const GUN_STATUS_POS = [MS, SC, SD, FR, DMG, HEAT, ELEC];
const GUN_STATUS_NEG = [IMP, PUN, ZOOM, REC];
const MELEE_CRIT_POS = [CD, RNG, FR, CC, DMG, ELEC, TOX];
const MELEE_HEAVY_POS = [CD, CC, INIT, DMG, ELEC, TOX];
const MELEE_NEG = [FIN, SLIDE, PUN, IMP, INF];

const CURATED_RECOMMENDATIONS: Record<string, CuratedDef> = {
  // Screenshot-aligned references
  phantasma: {
    core: [SD],
    pos: [MS, FR, SC, DMG, HEAT, ELEC],
    neg: [IMP, REC, PUN, SLA, ZOOM],
  },
  acceltra: {
    pos: [CD, MS, DMG, CC, FR, TOX, COLD],
    neg: [IMP, ZOOM],
  },

  // Top Incarnon / Meta Primaries
  torid: {
    core: [CD, MS],
    pos: [CC, DMG, FR, TOX, HEAT, ELEC],
    neg: [ZOOM, IMP, PUN, INF, CRP, REC],
  },
  burston: {
    pos: [CD, MS, CC, DMG, FR, TOX, HEAT],
    neg: [ZOOM, IMP, PUN, INF],
  },
  strun: {
    pos: [CD, MS, CC, DMG, SC, FR, TOX],
    neg: [ZOOM, IMP, PUN, REC],
  },
  latron: {
    pos: [CD, MS, CC, DMG, FR, TOX, HEAT],
    neg: [ZOOM, IMP, PUN, INF],
  },
  boar: {
    pos: [CD, MS, CC, DMG, SC, FR, HEAT],
    neg: [ZOOM, IMP, PUN, INF],
  },
  braton: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  boltor: { pos: [CD, MS, CC, DMG, FR, TOX, PT], neg: GUN_CRIT_NEG },
  soma: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  miter: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, REC] },
  gorgon: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  dera: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  dread: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  paris: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  nataruk: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  rubico: {
    core: [CD, MS],
    pos: [CC, DMG, ELEC, HEAT, FR, REL],
    neg: [ZOOM, IMP, PUN, INF, CRP, MAG],
  },
  vectis: {
    core: [CD, MS],
    pos: [CC, DMG, ELEC, TOX, REL, MAG],
    neg: [ZOOM, IMP, PUN, INF, MAG],
  },
  lanka: { pos: [CD, MS, CC, DMG, ELEC, FR], neg: [ZOOM, IMP, PUN, INF] },
  phenmor: {
    core: [MS, FR],
    pos: [DMG, PT, TOX, HEAT, REL, SD],
    neg: [CC, ZOOM, IMP, PUN],
  },
  felarx: {
    core: [MS, DMG],
    pos: [FR, REL, PT, TOX, HEAT, ELEC],
    neg: [CC, ZOOM, IMP, PUN, REC],
  },
  laetum: {
    core: [MS, FR],
    pos: [DMG, TOX, HEAT, ELEC, SD, REL],
    neg: [CC, ZOOM, IMP, PUN, REC],
  },
  ignis: { pos: [CD, MS, CC, DMG, FR, TOX, SC], neg: [ZOOM, REC, INF] },
  fulmin: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  cedo: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, REC] },
  bubonico: { pos: [CD, MS, CC, DMG, FR, HEAT, ELEC], neg: [ZOOM, IMP, PUN, REC] },
  sobek: {
    core: [MS],
    pos: [CD, CC, DMG, SC, SD, FR, TOX, ELEC],
    neg: [ZOOM, IMP, PUN, INF],
  },
  hek: { pos: [CD, MS, CC, DMG, FR, TOX, REL], neg: [ZOOM, IMP, PUN, INF] },
  corinth: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  tigris: { pos: [MS, DMG, SC, SD, SLA, REL, TOX], neg: [ZOOM, IMP, PUN, REC] },
  sporothrix: { pos: [CD, MS, CC, DMG, FR, TOX, SC], neg: [ZOOM, IMP, PUN, INF] },
  trumna: { pos: [CD, MS, CC, DMG, FR, REL, TOX], neg: [ZOOM, IMP, PUN, INF] },
  amprex: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, REC, INF] },
  synapse: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, REC, INF] },
  tenora: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  stahlta: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  gotva: { pos: [CD, MS, SC, FR, DMG, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  kuva_bramma: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  kuva_zarr: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  kuva_ogris: { pos: [MS, DMG, FR, HEAT, SD, SC, MAG], neg: [ZOOM, CC, IMP, PUN] },
  kuva_tonkor: { pos: [CD, MS, CC, DMG, REL, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  kuva_chakkhurr: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  kuva_kohm: { pos: [MS, SC, FR, DMG, CD, CC, TOX], neg: [ZOOM, IMP, PUN, INF] },
  kuva_hek: { pos: [CD, MS, CC, DMG, FR, TOX, REL], neg: [ZOOM, IMP, PUN, INF] },
  kuva_sobek: {
    core: [MS],
    pos: [CD, CC, DMG, SC, SD, FR, TOX, ELEC],
    neg: [ZOOM, IMP, PUN, INF],
  },
  kuva_karak: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  tenet_arca_plasmor: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, REC, INF] },
  tenet_envoy: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  tenet_glaxion: { pos: [CD, MS, CC, DMG, FR, TOX, COLD], neg: [ZOOM, REC, INF] },
  verglas: {
    core: [MS],
    pos: [CD, CC, FR, DMG, SC, SD, HEAT, COLD],
    neg: [ZOOM, REC, IMP, PUN, INF],
  },
  helstrum: { pos: [MS, FR, SC, SD, REL, HEAT], neg: [ZOOM, CC, IMP, PUN] },
  tazicor: { pos: [MS, FR, SC, SD, ELEC, HEAT], neg: [ZOOM, CC, IMP, PUN] },
  shedu: { pos: GUN_CRIT_POS, neg: [ZOOM, IMP, PUN, INF, AMMO] },
  proboscis_cernos: { pos: [MS, FR, SC, SD, DMG, HEAT, ELEC], neg: [ZOOM, CC, IMP, PUN] },
  basmu: { pos: GUN_CRIT_POS, neg: [ZOOM, IMP, PUN, INF, AMMO] },
  scourge: { pos: GUN_STATUS_POS, neg: GUN_STATUS_NEG },
  opticor: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  quellor: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  baza: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  tiberon: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  sybaris: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  soma_prime: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },

  // Top Secondaries
  dual_toxocyst: {
    core: [CD, MS],
    pos: [CC, DMG, FR, TOX, HEAT, ELEC, PT],
    neg: [ZOOM, IMP, PUN, INF, REC],
  },
  ocucor: {
    core: [CD, MS],
    pos: [CC, DMG, FR, SC, SD, HEAT, TOX, MAG],
    neg: [ZOOM, REC, IMP, PUN, INF],
  },
  furis: {
    core: [MS],
    pos: [CD, CC, DMG, FR, SC, SD, HEAT, TOX],
    neg: [ZOOM, IMP, PUN, INF, REC],
  },
  lex: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  sicarus: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  angstrum: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  kuva_nukor: {
    core: [CD, MS],
    pos: [FR, DMG, SC, SD, HEAT, TOX, ELEC],
    neg: [ZOOM, REC, IMP, PUN, INF, CC],
  },
  nukor: { pos: [CD, MS, FR, DMG, SC, SD, HEAT], neg: [ZOOM, REC, IMP, PUN] },
  tenet_cycron: { pos: [CD, MS, FR, DMG, SC, HEAT, TOX], neg: [ZOOM, REC, IMP, PUN, AMMO] },
  atomos: { pos: [CD, MS, CC, DMG, FR, HEAT, TOX], neg: [ZOOM, REC, IMP, PUN] },
  epitaph: { pos: [CD, MS, CC, DMG, FR, SC, PROJ], neg: [ZOOM, IMP, PUN, INF] },
  kompressa: { pos: [MS, FR, SC, SD, DMG, HEAT, REL], neg: [ZOOM, CC, IMP, PUN] },
  sporelacer: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  vermisplicer: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  catchmoon: { pos: [CD, MS, CC, DMG, FR, PROJ, TOX], neg: [ZOOM, IMP, PUN, INF] },
  tombfinger: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  pyrana: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  knell: { pos: [CD, MS, CC, DMG, FR, TOX, HEAT], neg: [ZOOM, IMP, PUN, INF, MAG] },
  pandero: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  aksomati: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  zylok: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  kunai: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  despair: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  akarius: { pos: [CD, MS, CC, DMG, FR, REL, TOX], neg: [ZOOM, IMP, PUN, INF] },
  grimoire: { pos: [MS, FR, SC, SD, DMG, ELEC, HEAT], neg: [ZOOM, IMP, PUN, INF] },
  tenet_detron: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  kuva_seer: { pos: GUN_STATUS_POS, neg: GUN_STATUS_NEG },
  cestra: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },
  onos: { pos: GUN_CRIT_POS, neg: GUN_CRIT_NEG },

  // Top Melees
  glaive: {
    core: [CD, CC],
    pos: [INIT, DMG, ELEC, TOX, FR],
    neg: [FIN, SLIDE, PUN, IMP, INF, RNG],
  },
  xoris: {
    core: [CD, CC],
    pos: [INIT, DMG, ELEC, TOX, SC],
    neg: [FIN, SLIDE, PUN, IMP, INF, RNG],
  },
  falcor: {
    core: [CD, CC],
    pos: [INIT, DMG, ELEC, TOX, SC],
    neg: [FIN, SLIDE, PUN, IMP, INF, RNG],
  },
  magistar: {
    core: [CD, CC],
    pos: [INIT, DMG, RNG, FR, ELEC, TOX],
    neg: [FIN, SLIDE, PUN, IMP, INF],
  },
  ceramic_dagger: {
    core: [CD, CC],
    pos: [INIT, DMG, RNG, FR, ELEC, TOX],
    neg: [FIN, SLIDE, PUN, IMP, INF],
  },
  okina: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  dual_ichor: { pos: [CD, RNG, FR, CC, DMG, ELEC, SC], neg: MELEE_NEG },
  nami_solo: { pos: [CD, RNG, FR, CC, DMG, ELEC, SC], neg: MELEE_NEG },
  kronen: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  nikana: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  reaper: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  praedos: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  innodem: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  hate: { pos: [CD, CC, RNG, FR, DMG, ELEC, TOX], neg: MELEE_NEG },
  harmony: { pos: MELEE_HEAVY_POS, neg: MELEE_NEG },
  stropha: { pos: MELEE_HEAVY_POS, neg: [FIN, SLIDE, PUN, IMP, RNG] },
  redeemer: { pos: MELEE_HEAVY_POS, neg: [FIN, SLIDE, PUN, IMP, RNG] },
  vastilok: { pos: [FR, SC, DMG, CD, CC, ELEC], neg: [FIN, SLIDE, PUN, IMP, RNG] },
  guandao: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  orthos: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  syam: { pos: MELEE_HEAVY_POS, neg: MELEE_NEG },
  sampotes: { pos: MELEE_HEAVY_POS, neg: MELEE_NEG },
  dual_keres: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  dual_cleavers: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  skana: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  ruvox: { pos: MELEE_CRIT_POS, neg: MELEE_NEG },
  // Faction-safe unused references guard
  _none: { pos: [GRN, CRP, SDUR], neg: [INF] },
};
delete CURATED_RECOMMENDATIONS._none;

function unique(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (!seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function getRivenRecommendations(
  weaponSlug: string,
  rivenType?: string,
  combatProfile?: RivenWeaponCombatProfile | null,
): RivenRecommendationProfile {
  const key = weaponSlug.trim().toLowerCase();
  const curated = CURATED_RECOMMENDATIONS[key];
  if (curated) {
    return {
      source: "curated",
      corePositives: curated.core ? [...curated.core] : [],
      otherPositives: [...curated.pos],
      preferredNegatives: [...curated.neg],
    };
  }

  const normalizedType = (rivenType ?? "rifle").trim().toLowerCase();
  const isMelee = normalizedType === "melee" || normalizedType === "zaw";
  const cc = combatProfile?.criticalChance;
  const sc = combatProfile?.statusChance;

  const weakIpsNegs: string[] = [];
  if (combatProfile) {
    if (
      typeof combatProfile.impactShare === "number" &&
      combatProfile.impactShare < 0.15
    ) {
      weakIpsNegs.push(IMP);
    }
    if (
      typeof combatProfile.punctureShare === "number" &&
      combatProfile.punctureShare < 0.15
    ) {
      weakIpsNegs.push(PUN);
    }
    if (
      typeof combatProfile.slashShare === "number" &&
      combatProfile.slashShare < 0.15
    ) {
      weakIpsNegs.push(SLA);
    }
  }

  if (isMelee) {
    const statusLeaning =
      typeof sc === "number" && sc >= 0.25 && typeof cc === "number" && cc < 0.16;
    return {
      source: "estimated",
      corePositives: [],
      otherPositives: statusLeaning
        ? [SC, SD, RNG, FR, DMG, ELEC, HEAT]
        : [CD, RNG, FR, CC, DMG, TOX, ELEC],
      preferredNegatives: unique([...weakIpsNegs, FIN, SLIDE, PUN, IMP]),
    };
  }

  const critLeaning = typeof cc === "number" && cc >= 0.2;
  const statusLeaning =
    typeof sc === "number" && sc >= 0.25 && typeof cc === "number" && cc < 0.16;

  const otherPositives = critLeaning
    ? [CD, CC, MS, DMG, FR, TOX, HEAT]
    : statusLeaning
      ? [MS, SC, SD, FR, DMG, HEAT, ELEC]
      : [MS, CD, CC, DMG, FR, TOX, SC];

  return {
    source: "estimated",
    corePositives: [],
    otherPositives,
    preferredNegatives: unique([...weakIpsNegs, ZOOM, REC, IMP, PUN]),
  };
}
