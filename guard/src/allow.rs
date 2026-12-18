//! Public GETs the shell may make. Discord is not on this list.

const KILL_WINDOWS: [u64; 5] = [3600, 21_600, 86_400, 259_200, 604_800];

pub fn assert_public_get(url: &str) -> Result<(), &'static str> {
    if url.contains("..") || url.contains('\\') || url.contains('\n') || url.contains('\r') {
        return Err("bad url");
    }
    if !url.starts_with("https://") {
        return Err("only https");
    }
    let rest = &url["https://".len()..];
    if rest.contains('@') {
        return Err("credentials in url are not allowed");
    }
    let (host, after) = rest.split_once('/').ok_or("bad url")?;
    if host.is_empty() || host.contains(':') {
        return Err("unexpected port");
    }
    let path = format!("/{after}");

    if host == "zkillboard.com" {
        return zkill_kills(&path);
    }
    if host == "zkillredisq.zkillboard.com" {
        return redisq(&path);
    }
    Err("that address is not allowed")
}

fn zkill_kills(path: &str) -> Result<(), &'static str> {
    if path.contains('?') {
        return Err("that zKill address is not allowed");
    }
    let mut parts = path.trim_start_matches('/').split('/');
    if parts.next() != Some("api")
        || parts.next() != Some("kills")
        || parts.next() != Some("solarSystemID")
    {
        return Err("that zKill address is not allowed");
    }
    let system = parts.next().ok_or("that zKill address is not allowed")?;
    if parts.next() != Some("pastSeconds") {
        return Err("that zKill address is not allowed");
    }
    let window = parts.next().ok_or("that zKill address is not allowed")?;
    if parts.next() != Some("") || parts.next().is_some() {
        return Err("that zKill address is not allowed");
    }
    parse_id(system, 2_147_483_647).map_err(|_| "bad system id")?;
    let seconds: u64 = window.parse().map_err(|_| "bad kill window")?;
    if !KILL_WINDOWS.contains(&seconds) {
        return Err("bad kill window");
    }
    Ok(())
}

fn redisq(path: &str) -> Result<(), &'static str> {
    let (pathname, query) = path.split_once('?').ok_or("bad redisq request")?;
    if pathname != "/listen.php" {
        return Err("that zKill address is not allowed");
    }
    let mut queue = None;
    let mut ttw = None;
    for pair in query.split('&') {
        let (key, value) = pair.split_once('=').ok_or("bad redisq request")?;
        if key == "queueID" && queue.is_none() {
            queue = Some(value);
        } else if key == "ttw" && ttw.is_none() {
            ttw = Some(value);
        } else {
            return Err("bad redisq request");
        }
    }
    let queue = queue.ok_or("bad queue id")?;
    let len = queue.len();
    if !(8..=64).contains(&len) || !queue.bytes().all(queue_byte) {
        return Err("bad queue id");
    }
    if ttw != Some("10") {
        return Err("bad redisq request");
    }
    Ok(())
}

fn queue_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'-'
}

fn parse_id(text: &str, max: u64) -> Result<u64, ()> {
    if text.is_empty() || (text.len() > 1 && text.starts_with('0')) {
        return Err(());
    }
    let id: u64 = text.parse().map_err(|_| ())?;
    if id == 0 || id > max {
        return Err(());
    }
    Ok(id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_zkill_system_kills_and_redisq_only() {
        assert!(assert_public_get(
            "https://zkillboard.com/api/kills/solarSystemID/30000142/pastSeconds/3600/"
        )
        .is_ok());
        assert!(assert_public_get(
            "https://zkillredisq.zkillboard.com/listen.php?queueID=foxhaul-local-queue&ttw=10"
        )
        .is_ok());
        assert!(assert_public_get("https://zkillboard.com/api/kills/characterID/1/").is_err());
        assert!(assert_public_get(
            "http://zkillboard.com/api/kills/solarSystemID/1/pastSeconds/3600/"
        )
        .is_err());
        assert!(assert_public_get(
            "https://evil.test/api/kills/solarSystemID/1/pastSeconds/3600/"
        )
        .is_err());
        assert!(assert_public_get(
            "https://user:pass@zkillboard.com/api/kills/solarSystemID/1/pastSeconds/3600/"
        )
        .is_err());
        assert!(assert_public_get("file:///etc/passwd").is_err());
        assert!(assert_public_get("https://discord.com/api/webhooks/1/token").is_err());
        assert!(assert_public_get(
            "https://zkillboard.com/api/kills/solarSystemID/1/pastSeconds/3600/?x=1"
        )
        .is_err());
        assert!(assert_public_get("https://zkillboard.com:443/api/kills/solarSystemID/1/pastSeconds/3600/").is_err());
    }
}
