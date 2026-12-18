//! ESI addresses built from numbers and a length-capped name.
//! The webview never supplies the URL.

pub const NAMES_URL: &str = "https://esi.evetech.net/latest/universe/names/";
pub const TOKEN_URL: &str = "https://login.eveonline.com/v2/oauth/token";
pub const VERIFY_URL: &str = "https://login.eveonline.com/oauth/verify";
pub const REDIRECT: &str = "http://127.0.0.1:33421/callback";
pub const SCOPES: &str = "esi-search.search_structures.v1 esi-universe.read_structures.v1 esi-ui.write_waypoint.v1";

pub fn ids_ok(ids: &[i64]) -> bool {
    !ids.is_empty() && ids.len() <= 1000 && ids.iter().all(|id| *id > 0)
}

pub fn structure_url(id: i64) -> Result<String, &'static str> {
    if id <= 0 {
        return Err("bad structure id");
    }
    Ok(format!("https://esi.evetech.net/latest/universe/structures/{id}/"))
}

pub fn search_url(character_id: i64, name: &str) -> Result<String, &'static str> {
    if character_id <= 0 {
        return Err("bad character id");
    }
    let name = name.trim();
    if name.len() < 2 || name.len() > 80 || name.chars().any(|ch| ch.is_control() || ch == '/' || ch == '\\' || ch == '?') {
        return Err("bad structure name");
    }
    Ok(format!(
        "https://esi.evetech.net/latest/characters/{character_id}/search/?categories=structure&search={}",
        encode(name)
    ))
}

pub fn waypoint_url(destination_id: i64) -> Result<String, &'static str> {
    if !(30_000_000..=2_147_483_647).contains(&destination_id) {
        return Err("bad destination");
    }
    Ok(format!(
        "https://esi.evetech.net/latest/ui/autopilot/waypoint/?destination_id={destination_id}&add_to_beginning=false&clear_other_waypoints=true"
    ))
}

fn encode(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for byte in text.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(byte as char);
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn structure_urls_are_integers_only() {
        assert_eq!(
            structure_url(1000000000001).unwrap(),
            "https://esi.evetech.net/latest/universe/structures/1000000000001/"
        );
        assert!(structure_url(0).is_err());
        assert!(structure_url(-1).is_err());
    }

    #[test]
    fn search_rejects_path_tricks() {
        assert!(search_url(1, "Fortizar").unwrap().contains("search=Fortizar"));
        assert!(search_url(1, "../admin").is_err());
        assert!(search_url(1, "a").is_err());
        assert!(search_url(0, "Fortizar").is_err());
    }

    #[test]
    fn waypoint_is_a_system_or_station_id() {
        assert!(waypoint_url(30000142).unwrap().contains("destination_id=30000142"));
        assert!(waypoint_url(1).is_err());
    }
}
