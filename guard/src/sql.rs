//! Fixed statements. Callers bind nothing that came from a text field.
//! A system or station id never becomes part of the SQL string.

pub const META: &str = "SELECT key, value FROM meta";
pub const SYSTEMS: &str = "SELECT id, name, security, x, y, z, region_id FROM systems";
pub const JUMPS: &str = "SELECT a, b FROM jumps";
pub const STATIONS: &str = "SELECT id, name, system_id FROM stations";
pub const GATES: &str = "SELECT system_id, x, y, z FROM gates";
pub const SHIPS: &str = "SELECT id, name, group_id, group_name FROM ships";
pub const STRUCTURES: &str = "SELECT id, name FROM structures";

pub const QUERIES: [&str; 7] = [META, SYSTEMS, JUMPS, STATIONS, GATES, SHIPS, STRUCTURES];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn queries_are_fixed_strings() {
        for query in QUERIES {
            assert!(!query.contains('{'));
            assert!(!query.contains('}'));
            assert!(!query.contains(';'));
            assert!(!query.to_ascii_lowercase().contains("where name"));
            assert!(query.starts_with("SELECT "));
        }
    }
}
