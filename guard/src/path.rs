/// Relative log path. Rejects anything that could leave the chosen folder.
pub fn relative_log_path(requested: &str) -> Option<String> {
    if requested.is_empty() || requested.len() > 240 {
        return None;
    }
    let normalized = requested.replace('\\', "/");
    if normalized.starts_with('/') || normalized.contains(':') {
        return None;
    }
    let parts: Vec<&str> = normalized.split('/').collect();
    if parts.iter().any(|part| part.is_empty() || *part == "." || *part == "..") {
        return None;
    }
    if !normalized.to_ascii_lowercase().ends_with(".txt") {
        return None;
    }
    Some(parts.join("/"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_log_reads_inside_the_chosen_folder() {
        assert_eq!(
            relative_log_path("Gamelogs/20261218_000000.txt").as_deref(),
            Some("Gamelogs/20261218_000000.txt")
        );
        assert!(relative_log_path("..\\..\\secret.txt").is_none());
        assert!(relative_log_path("/etc/passwd").is_none());
        assert!(relative_log_path("C:/Users/me/secret.txt").is_none());
        assert!(relative_log_path("Gamelogs/notes.md").is_none());
        assert!(relative_log_path("Gamelogs//note.txt").is_none());
    }
}
