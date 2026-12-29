use crate::riven::models::RivenWeapon;

const RM_TO_WFM: &[(&str, &str)] = &[
    ("Damage", "base_damage_/_melee_damage"),
    ("Multi", "multishot"),
    ("Speed", "fire_rate_/_attack_speed"),
    ("Corpus", "damage_vs_corpus"),
    ("Grineer", "damage_vs_grineer"),
    ("Infested", "damage_vs_infested"),
    ("Impact", "impact_damage"),
    ("Puncture", "puncture_damage"),
    ("Slash", "slash_damage"),
    ("Cold", "cold_damage"),
    ("Electric", "electric_damage"),
    ("Heat", "heat_damage"),
    ("Toxin", "toxin_damage"),
    ("Combo", "combo_duration"),
    ("CritChance", "critical_chance"),
    ("Slide", "critical_chance_on_slide_attack"),
    ("CritDmg", "critical_damage"),
    ("Finisher", "finisher_damage"),
    ("Flight", "projectile_speed"),
    ("Ammo", "ammo_maximum"),
    ("Magazine", "magazine_capacity"),
    ("Punch", "punch_through"),
    ("Reload", "reload_speed"),
    ("Range", "range"),
    ("StatusC", "status_chance"),
    ("StatusD", "status_duration"),
    ("Recoil", "recoil"),
    ("Zoom", "zoom"),
    ("InitC", "channeling_damage"),
    ("ChannelDmg", "channeling_damage"),
    ("ComboEfficiency", "channeling_efficiency"),
    ("ChannelEff", "channeling_efficiency"),
    ("ComboGainExtra", "chance_to_gain_extra_combo_count"),
    ("ComboGainLost", "chance_to_gain_combo_count"),
];

pub fn rm_stat_to_wfm_slug(rm_key: &str) -> Option<&'static str> {
    let trimmed = rm_key.trim();
    RM_TO_WFM
        .iter()
        .find(|(rm, _)| rm.eq_ignore_ascii_case(trimmed))
        .map(|(_, wfm)| *wfm)
}

pub fn wfm_slug_to_rm_stat(wfm_slug: &str) -> Option<&'static str> {
    let trimmed = wfm_slug.trim();
    match trimmed {
        "channeling_damage" => return Some("InitC"),
        "channeling_efficiency" => return Some("ComboEfficiency"),
        _ => {}
    }
    RM_TO_WFM
        .iter()
        .find(|(_, wfm)| wfm.eq_ignore_ascii_case(trimmed))
        .map(|(rm, _)| *rm)
}

/// Resolves a weapon name or slug (case-insensitive) against the WFM weapon catalog.
/// Returns `(slug, display_name, thumb)`.
pub fn weapon_name_to_slug(
    name: &str,
    weapons: &[RivenWeapon],
) -> (String, String, Option<String>) {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return (String::new(), String::new(), None);
    }

    let spaced = trimmed.replace('_', " ");
    if let Some(w) = weapons.iter().find(|w| {
        w.name.eq_ignore_ascii_case(trimmed)
            || w.name.eq_ignore_ascii_case(&spaced)
            || w.slug.eq_ignore_ascii_case(trimmed)
    }) {
        return (w.slug.clone(), w.name.clone(), w.thumb.clone());
    }

    let fallback_slug = trimmed
        .to_ascii_lowercase()
        .replace('&', "and")
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect::<String>()
        .split('_')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("_");

    (fallback_slug, trimmed.to_string(), None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_all_canonical_stats() {
        let canonical = [
            ("Damage", "base_damage_/_melee_damage"),
            ("Multi", "multishot"),
            ("Speed", "fire_rate_/_attack_speed"),
            ("Corpus", "damage_vs_corpus"),
            ("Grineer", "damage_vs_grineer"),
            ("Infested", "damage_vs_infested"),
            ("Impact", "impact_damage"),
            ("Puncture", "puncture_damage"),
            ("Slash", "slash_damage"),
            ("Cold", "cold_damage"),
            ("Electric", "electric_damage"),
            ("Heat", "heat_damage"),
            ("Toxin", "toxin_damage"),
            ("Combo", "combo_duration"),
            ("CritChance", "critical_chance"),
            ("Slide", "critical_chance_on_slide_attack"),
            ("CritDmg", "critical_damage"),
            ("Finisher", "finisher_damage"),
            ("Flight", "projectile_speed"),
            ("Ammo", "ammo_maximum"),
            ("Magazine", "magazine_capacity"),
            ("Punch", "punch_through"),
            ("Reload", "reload_speed"),
            ("Range", "range"),
            ("StatusC", "status_chance"),
            ("StatusD", "status_duration"),
            ("Recoil", "recoil"),
            ("Zoom", "zoom"),
            ("InitC", "channeling_damage"),
            ("ComboEfficiency", "channeling_efficiency"),
            ("ComboGainExtra", "chance_to_gain_extra_combo_count"),
            ("ComboGainLost", "chance_to_gain_combo_count"),
        ];

        for (rm, wfm) in canonical {
            assert_eq!(rm_stat_to_wfm_slug(rm), Some(wfm), "RM -> WFM failed for {rm}");
            assert_eq!(wfm_slug_to_rm_stat(wfm), Some(rm), "WFM -> RM failed for {wfm}");
        }

        // Legacy aliases
        assert_eq!(rm_stat_to_wfm_slug("ChannelDmg"), Some("channeling_damage"));
        assert_eq!(rm_stat_to_wfm_slug("ChannelEff"), Some("channeling_efficiency"));
        assert_eq!(rm_stat_to_wfm_slug("NonExistent"), None);
        assert_eq!(wfm_slug_to_rm_stat("unknown_slug"), None);
    }

    #[test]
    fn resolves_weapon_name_or_slug_with_fallback() {
        let weapons = vec![RivenWeapon {
            id: "1".to_string(),
            slug: "torid".to_string(),
            name: "Torid".to_string(),
            group: None,
            riven_type: None,
            disposition: Some(1.3),
            req_mastery_rank: None,
            icon: None,
            thumb: Some("items/images/en/thumbs/torid.webp".to_string()),
        }];

        assert_eq!(
            weapon_name_to_slug("torid", &weapons),
            (
                "torid".to_string(),
                "Torid".to_string(),
                Some("items/images/en/thumbs/torid.webp".to_string())
            )
        );
        assert_eq!(
            weapon_name_to_slug("TORID", &weapons).0,
            "torid"
        );
        assert_eq!(
            weapon_name_to_slug("Sword & Shield", &weapons),
            ("sword_and_shield".to_string(), "Sword & Shield".to_string(), None)
        );

        let ack_weapons = vec![RivenWeapon {
            id: "2".to_string(),
            slug: "ack_and_brunt".to_string(),
            name: "Ack & Brunt".to_string(),
            group: None,
            riven_type: Some("melee".to_string()),
            disposition: Some(1.1),
            req_mastery_rank: None,
            icon: None,
            thumb: None,
        }];
        assert_eq!(
            weapon_name_to_slug("Ack_&_Brunt", &ack_weapons),
            ("ack_and_brunt".to_string(), "Ack & Brunt".to_string(), None)
        );
    }
}
