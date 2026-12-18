pub fn redact(text: &str) -> String {
    let without_bearer = strip_bearer(text);
    let without_access = strip_assignment(&without_bearer, "access_token");
    let without_refresh = strip_assignment(&without_access, "refresh_token");
    strip_webhooks(&without_refresh)
}

fn strip_bearer(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let bytes = text.as_bytes();
    let mut index = 0;
    while index < bytes.len() {
        if starts_with_ignore_ascii(text, index, "Bearer") {
            let mut cursor = index + "Bearer".len();
            let mut spaces = 0;
            while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
                cursor += 1;
                spaces += 1;
            }
            if spaces > 0 {
                let token_end = take_token(bytes, cursor);
                if token_end > cursor {
                    out.push_str("Bearer [redacted]");
                    index = token_end;
                    continue;
                }
            }
        }
        let ch = text[index..].chars().next().unwrap();
        out.push(ch);
        index += ch.len_utf8();
    }
    out
}

fn strip_assignment(text: &str, key: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let bytes = text.as_bytes();
    let mut index = 0;
    while index < bytes.len() {
        if starts_with_ignore_ascii(text, index, key) {
            let mut cursor = index + key.len();
            while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
                cursor += 1;
            }
            if cursor < bytes.len() && (bytes[cursor] == b'=' || bytes[cursor] == b':') {
                cursor += 1;
                while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
                    cursor += 1;
                }
                let token_end = take_until_space(bytes, cursor);
                if token_end > cursor {
                    out.push_str(key);
                    out.push_str("=[redacted]");
                    index = token_end;
                    continue;
                }
            }
        }
        let ch = text[index..].chars().next().unwrap();
        out.push(ch);
        index += ch.len_utf8();
    }
    out
}

fn strip_webhooks(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut index = 0;
    let marker = "https://";
    while index < text.len() {
        if text[index..].starts_with(marker) {
            let rest = &text[index + marker.len()..];
            let host_end = rest.find(['/', ' ', '\t', '\n', '\r']).unwrap_or(rest.len());
            let host = &rest[..host_end];
            let host_name = host.split(':').next().unwrap_or(host);
            if host_name.eq_ignore_ascii_case("discord.com") || host_name.eq_ignore_ascii_case("discordapp.com") {
                let after_host = &rest[host_end..];
                if after_host.to_ascii_lowercase().starts_with("/api/webhooks/") {
                    let end = take_until_space(text.as_bytes(), index);
                    out.push_str("[webhook redacted]");
                    index = end;
                    continue;
                }
            }
        }
        let ch = text[index..].chars().next().unwrap();
        out.push(ch);
        index += ch.len_utf8();
    }
    out
}

fn starts_with_ignore_ascii(text: &str, index: usize, needle: &str) -> bool {
    text[index..].len() >= needle.len() && text[index..index + needle.len()].eq_ignore_ascii_case(needle)
}

fn take_token(bytes: &[u8], start: usize) -> usize {
    let mut cursor = start;
    while cursor < bytes.len() && is_token_byte(bytes[cursor]) {
        cursor += 1;
    }
    cursor
}

fn take_until_space(bytes: &[u8], start: usize) -> usize {
    let mut cursor = start;
    while cursor < bytes.len() && !bytes[cursor].is_ascii_whitespace() {
        cursor += 1;
    }
    cursor
}

fn is_token_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'_' | b'~' | b'+' | b'/' | b'-' | b'=')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_tokens_and_webhook_urls() {
        let text = redact("Bearer abc.def-ghi access_token=secret refresh_token=longer-secret https://discord.com/api/webhooks/1/token");
        assert!(!text.contains("abc.def"));
        assert!(!text.contains("secret"));
        assert!(!text.contains("longer-secret"));
        assert!(!text.contains("discord.com/api/webhooks"));
        assert!(text.contains("Bearer [redacted]"));
        assert!(text.contains("[webhook redacted]"));
    }
}
