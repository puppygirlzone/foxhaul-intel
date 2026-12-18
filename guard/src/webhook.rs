/// A Discord incoming webhook. Anything else is refused before a report is sent.
pub fn is_valid(value: &str) -> bool {
    if value.len() < 40 || value.len() > 180 || value.chars().any(|ch| ch.is_whitespace()) {
        return false;
    }
    let Some(rest) = value.strip_prefix("https://") else {
        return false;
    };
    if rest.contains('@') || rest.contains('?') || rest.contains('#') || rest.contains('\\') {
        return false;
    }
    let Some((host, path)) = rest.split_once('/') else {
        return false;
    };
    if host.contains(':') {
        return false;
    }
    if !(host.eq_ignore_ascii_case("discord.com") || host.eq_ignore_ascii_case("discordapp.com")) {
        return false;
    }
    let Some(token) = path.strip_prefix("api/webhooks/") else {
        return false;
    };
    let Some((id, secret)) = token.split_once('/') else {
        return false;
    };
    if secret.contains('/') || id.len() < 5 || secret.len() < 10 {
        return false;
    }
    id.bytes().all(|byte| byte.is_ascii_digit())
        && secret.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-' | b'.'))
}

pub fn is_configured(value: &str) -> bool {
    !value.is_empty() && is_valid(value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_discord_webhook_urls() {
        assert!(is_valid("https://discord.com/api/webhooks/123456789/abcdefghij_klmnop"));
        assert!(is_valid("https://discordapp.com/api/webhooks/123456789/abcdefghij-klmnop"));
        assert!(!is_valid(""));
        assert!(!is_valid("https://evil.com/api/webhooks/123456789/abcdefghij"));
        assert!(!is_valid("http://discord.com/api/webhooks/123456789/abcdefghij"));
        assert!(!is_valid("https://user:pass@discord.com/api/webhooks/123456789/abcdefghij"));
        assert!(!is_valid("https://discord.com/api/webhooks/123456789/abcdefghij?wait=true"));
        assert!(!is_configured(""));
    }
}
