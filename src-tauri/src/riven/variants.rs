use std::collections::HashMap;

use serde::Deserialize;

use crate::logger::AppLogger;
use crate::riven::models::{
    RivenWeapon, RivenWeaponCombatProfile, RivenWeaponDetailsEntry, RivenWeaponVariant,
};
use crate::wfm::http::WfmHttpClient;

pub const WFCD_WEAPON_URLS: &[&str] = &[
    "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Primary.json",
    "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Secondary.json",
    "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Melee.json",
    "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Arch-Gun.json",
];

const VARIANT_PREFIXES: &[&str] = &[
    "kuva ",
    "tenet ",
    "coda ",
    "prisma ",
    "dex ",
    "mara ",
    "mk1-",
    "synoid ",
    "secura ",
    "rakta ",
    "sancti ",
    "telos ",
    "vaykor ",
    "carmine ",
];

const VARIANT_SUFFIXES: &[&str] = &[" prime", " wraith", " vandal", " umbra"];

#[derive(Debug, Deserialize)]
struct WfcdDamageMap {
    #[serde(default)]
    impact: Option<f64>,
    #[serde(default)]
    puncture: Option<f64>,
    #[serde(default)]
    slash: Option<f64>,
    #[serde(default)]
    total: Option<f64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WfcdWeaponRaw {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    omega_attenuation: Option<f64>,
    #[serde(default)]
    critical_chance: Option<f64>,
    #[serde(default)]
    critical_multiplier: Option<f64>,
    #[serde(default)]
    proc_chance: Option<f64>,
    #[serde(default)]
    damage: Option<WfcdDamageMap>,
    #[serde(default)]
    damage_per_shot: Option<Vec<f64>>,
}

fn finite_non_neg(v: Option<f64>) -> Option<f64> {
    v.filter(|n| n.is_finite() && *n >= 0.0)
}

fn extract_combat_profile(raw: &WfcdWeaponRaw) -> Option<RivenWeaponCombatProfile> {
    let critical_chance = finite_non_neg(raw.critical_chance);
    let critical_multiplier = finite_non_neg(raw.critical_multiplier);
    let status_chance = finite_non_neg(raw.proc_chance);

    let (impact_share, puncture_share, slash_share) = if let Some(dmg) = raw.damage.as_ref() {
        let imp = finite_non_neg(dmg.impact).unwrap_or(0.0);
        let pun = finite_non_neg(dmg.puncture).unwrap_or(0.0);
        let sla = finite_non_neg(dmg.slash).unwrap_or(0.0);
        let total = finite_non_neg(dmg.total)
            .filter(|t| *t > 0.0)
            .unwrap_or(imp + pun + sla);
        if total > 0.0 {
            (Some(imp / total), Some(pun / total), Some(sla / total))
        } else {
            (None, None, None)
        }
    } else if let Some(dps) = raw.damage_per_shot.as_ref() {
        let total: f64 = dps.iter().copied().filter(|n| n.is_finite() && *n > 0.0).sum();
        if total > 0.0 && dps.len() >= 3 {
            let imp = dps[0].max(0.0);
            let pun = dps[1].max(0.0);
            let sla = dps[2].max(0.0);
            (Some(imp / total), Some(pun / total), Some(sla / total))
        } else {
            (None, None, None)
        }
    } else {
        (None, None, None)
    };

    if critical_chance.is_none()
        && critical_multiplier.is_none()
        && status_chance.is_none()
        && impact_share.is_none()
        && puncture_share.is_none()
        && slash_share.is_none()
    {
        return None;
    }

    Some(RivenWeaponCombatProfile {
        critical_chance,
        critical_multiplier,
        status_chance,
        impact_share,
        puncture_share,
        slash_share,
    })
}

fn match_catalog_weapon<'a>(
    lower_name: &str,
    by_lower_name: &HashMap<String, &'a RivenWeapon>,
) -> Option<(&'a RivenWeapon, bool)> {
    // Exact match first preserves standalone Rivens (e.g., Kuva Bramma, Mutalist Cernos, Dex Dakra).
    if let Some(weapon) = by_lower_name.get(lower_name) {
        return Some((*weapon, true));
    }

    for prefix in VARIANT_PREFIXES {
        if let Some(stripped) = lower_name.strip_prefix(prefix) {
            let key = stripped.trim();
            if let Some(weapon) = by_lower_name.get(key) {
                return Some((*weapon, false));
            }
        }
    }

    for suffix in VARIANT_SUFFIXES {
        if let Some(stripped) = lower_name.strip_suffix(suffix) {
            let key = stripped.trim();
            if let Some(weapon) = by_lower_name.get(key) {
                return Some((*weapon, false));
            }
        }
    }

    None
}

pub fn parse_wfcd_weapons_json(
    json_bodies: &[&str],
    catalog_weapons: &[RivenWeapon],
) -> (HashMap<String, RivenWeaponDetailsEntry>, Vec<String>) {
    let mut by_lower_name: HashMap<String, &RivenWeapon> = HashMap::new();
    for weapon in catalog_weapons {
        by_lower_name.insert(weapon.name.trim().to_ascii_lowercase(), weapon);
    }

    let mut result: HashMap<String, RivenWeaponDetailsEntry> = HashMap::new();
    let mut has_base_profile: HashMap<String, bool> = HashMap::new();
    let mut warnings: Vec<String> = Vec::new();

    for (idx, body) in json_bodies.iter().enumerate() {
        let items: Vec<WfcdWeaponRaw> = match serde_json::from_str(body) {
            Ok(parsed) => parsed,
            Err(err) => {
                warnings.push(format!("Failed to parse WFCD weapon dataset #{idx}: {err}"));
                continue;
            }
        };

        for raw in items {
            let Some(name) = raw
                .name
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                continue;
            };

            let Some(dispo) = raw
                .omega_attenuation
                .filter(|d| d.is_finite() && *d > 0.0)
            else {
                continue;
            };

            let lower_name = name.to_ascii_lowercase();
            let Some((catalog_weapon, is_base)) = match_catalog_weapon(&lower_name, &by_lower_name)
            else {
                continue;
            };

            let slug = catalog_weapon.slug.to_ascii_lowercase();
            let entry = result
                .entry(slug.clone())
                .or_insert_with(|| RivenWeaponDetailsEntry {
                    weapon_slug: catalog_weapon.slug.clone(),
                    variants: Vec::new(),
                    combat_profile: None,
                });

            if !entry
                .variants
                .iter()
                .any(|v| v.name.eq_ignore_ascii_case(name))
            {
                entry.variants.push(RivenWeaponVariant {
                    name: name.to_string(),
                    disposition: dispo,
                    is_base,
                });
            }

            if let Some(profile) = extract_combat_profile(&raw) {
                let already_base = has_base_profile.get(&slug).copied().unwrap_or(false);
                if entry.combat_profile.is_none() || (is_base && !already_base) {
                    entry.combat_profile = Some(profile);
                    has_base_profile.insert(slug, is_base);
                }
            }
        }
    }

    for entry in result.values_mut() {
        entry.variants.sort_by(|a, b| {
            b.is_base
                .cmp(&a.is_base)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });
    }

    (result, warnings)
}

pub async fn fetch_wfcd_weapon_details(
    http: &WfmHttpClient,
    catalog_weapons: &[RivenWeapon],
    logger: &AppLogger,
) -> (HashMap<String, RivenWeaponDetailsEntry>, Option<String>) {
    let (r0, r1, r2, r3) = tokio::join!(
        http.get_external_json_text(WFCD_WEAPON_URLS[0]),
        http.get_external_json_text(WFCD_WEAPON_URLS[1]),
        http.get_external_json_text(WFCD_WEAPON_URLS[2]),
        http.get_external_json_text(WFCD_WEAPON_URLS[3]),
    );

    let mut bodies: Vec<String> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();

    for (url, res) in WFCD_WEAPON_URLS.iter().zip([r0, r1, r2, r3]) {
        match res {
            Ok(text) => bodies.push(text),
            Err(err) => {
                let msg = format!("WFCD fetch failed ({url}): {err}");
                logger.warn("riven", &msg);
                warnings.push(msg);
            }
        }
    }

    let body_refs: Vec<&str> = bodies.iter().map(String::as_str).collect();
    let (weapons, parse_warnings) = parse_wfcd_weapons_json(&body_refs, catalog_weapons);
    warnings.extend(parse_warnings);

    let warning = if warnings.is_empty() {
        None
    } else {
        Some(warnings.join("; "))
    };

    (weapons, warning)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::riven::models::RivenWeapon;

    fn sample_catalog() -> Vec<RivenWeapon> {
        vec![
            RivenWeapon {
                id: "w_phantasma".to_string(),
                slug: "phantasma".to_string(),
                name: "Phantasma".to_string(),
                group: Some("primary".to_string()),
                riven_type: Some("shotgun".to_string()),
                disposition: Some(1.2),
                req_mastery_rank: Some(9),
                icon: None,
                thumb: None,
            },
            RivenWeapon {
                id: "w_acceltra".to_string(),
                slug: "acceltra".to_string(),
                name: "Acceltra".to_string(),
                group: Some("primary".to_string()),
                riven_type: Some("rifle".to_string()),
                disposition: Some(1.2),
                req_mastery_rank: Some(8),
                icon: None,
                thumb: None,
            },
            RivenWeapon {
                id: "w_karak".to_string(),
                slug: "karak".to_string(),
                name: "Karak".to_string(),
                group: Some("primary".to_string()),
                riven_type: Some("rifle".to_string()),
                disposition: Some(1.25),
                req_mastery_rank: Some(1),
                icon: None,
                thumb: None,
            },
            RivenWeapon {
                id: "w_kuva_bramma".to_string(),
                slug: "kuva_bramma".to_string(),
                name: "Kuva Bramma".to_string(),
                group: Some("primary".to_string()),
                riven_type: Some("rifle".to_string()),
                disposition: Some(0.65),
                req_mastery_rank: Some(15),
                icon: None,
                thumb: None,
            },
            RivenWeapon {
                id: "w_mutalist_cernos".to_string(),
                slug: "mutalist_cernos".to_string(),
                name: "Mutalist Cernos".to_string(),
                group: Some("primary".to_string()),
                riven_type: Some("rifle".to_string()),
                disposition: Some(1.15),
                req_mastery_rank: Some(7),
                icon: None,
                thumb: None,
            },
        ]
    }

    #[test]
    fn groups_variants_and_preserves_standalone_weapons() {
        let primary_json = r#"[
            { "name": "Phantasma Prime", "omegaAttenuation": 0.7 },
            { "name": "Phantasma", "omegaAttenuation": 1.2 },
            { "name": "Acceltra", "omegaAttenuation": 1.2 },
            { "name": "Acceltra Prime", "omegaAttenuation": 0.65 },
            { "name": "Karak", "omegaAttenuation": 1.25 },
            { "name": "Kuva Karak", "omegaAttenuation": 1.0 },
            { "name": "Kuva Bramma", "omegaAttenuation": 0.65 },
            { "name": "Mutalist Cernos", "omegaAttenuation": 1.15 },
            { "name": "Not A Riven Weapon" },
            { "name": "Zero Dispo", "omegaAttenuation": 0.0 }
        ]"#;

        let catalog = sample_catalog();
        let (map, warnings) = parse_wfcd_weapons_json(&[primary_json], &catalog);
        assert!(warnings.is_empty(), "unexpected warnings: {warnings:?}");

        let phantasma = map.get("phantasma").expect("phantasma entry");
        assert_eq!(phantasma.variants.len(), 2);
        assert_eq!(phantasma.variants[0].name, "Phantasma");
        assert!(phantasma.variants[0].is_base);
        assert!((phantasma.variants[0].disposition - 1.2).abs() < 1e-6);
        assert_eq!(phantasma.variants[1].name, "Phantasma Prime");
        assert!(!phantasma.variants[1].is_base);
        assert!((phantasma.variants[1].disposition - 0.7).abs() < 1e-6);

        let karak = map.get("karak").expect("karak entry");
        assert_eq!(karak.variants.len(), 2);
        assert_eq!(karak.variants[0].name, "Karak");
        assert!(karak.variants[0].is_base);
        assert_eq!(karak.variants[1].name, "Kuva Karak");
        assert!(!karak.variants[1].is_base);

        let bramma = map.get("kuva_bramma").expect("kuva_bramma standalone");
        assert_eq!(bramma.variants.len(), 1);
        assert_eq!(bramma.variants[0].name, "Kuva Bramma");
        assert!(bramma.variants[0].is_base);

        let cernos = map
            .get("mutalist_cernos")
            .expect("mutalist_cernos standalone");
        assert_eq!(cernos.variants.len(), 1);
        assert_eq!(cernos.variants[0].name, "Mutalist Cernos");
        assert!(cernos.variants[0].is_base);

        assert!(!map.contains_key("not_a_riven_weapon"));
        assert!(!map.contains_key("zero_dispo"));
    }

    #[test]
    fn extracts_combat_profile_and_ips_shares() {
        let primary_json = r#"[
            {
                "name": "Acceltra",
                "omegaAttenuation": 1.2,
                "criticalChance": 0.32,
                "criticalMultiplier": 2.8,
                "procChance": 0.14,
                "damage": {
                    "impact": 10.0,
                    "puncture": 20.0,
                    "slash": 70.0,
                    "total": 100.0
                }
            }
        ]"#;

        let catalog = sample_catalog();
        let (map, warnings) = parse_wfcd_weapons_json(&[primary_json], &catalog);
        assert!(warnings.is_empty());

        let profile = map
            .get("acceltra")
            .expect("acceltra entry")
            .combat_profile
            .as_ref()
            .expect("combat profile");
        assert!((profile.critical_chance.unwrap() - 0.32).abs() < 1e-6);
        assert!((profile.critical_multiplier.unwrap() - 2.8).abs() < 1e-6);
        assert!((profile.status_chance.unwrap() - 0.14).abs() < 1e-6);
        assert!((profile.impact_share.unwrap() - 0.10).abs() < 1e-6);
        assert!((profile.puncture_share.unwrap() - 0.20).abs() < 1e-6);
        assert!((profile.slash_share.unwrap() - 0.70).abs() < 1e-6);
    }

    #[test]
    fn handles_malformed_and_partial_json_gracefully() {
        let valid_json = r#"[
            { "name": "Phantasma", "omegaAttenuation": 1.2 }
        ]"#;
        let malformed_json = r#"{ not a valid array "#;

        let catalog = sample_catalog();
        let (map, warnings) = parse_wfcd_weapons_json(&[valid_json, malformed_json], &catalog);

        assert!(map.contains_key("phantasma"));
        assert_eq!(warnings.len(), 1);
    }
}
